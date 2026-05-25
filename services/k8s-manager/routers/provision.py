"""
Provisioning endpoints + WebSocket log streaming.
"""
from __future__ import annotations
import asyncio
import json
import logging
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
from cryptography.fernet import Fernet

from database import get_db, SessionLocal
from models import Cluster, Server, ProvisionJob
from schemas import ProvisionJobOut
from provisioner import provision_cluster, JOB_QUEUES
from config import get_settings

router = APIRouter(tags=["provision"])
ws_router = APIRouter(tags=["provision-ws"])  # registered without /k8s-api prefix
settings = get_settings()
logger = logging.getLogger("provision")

_executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="provisioner")


# ── Start provisioning ────────────────────────────────────────────────────────

@router.post("/provision/{cluster_id}", response_model=ProvisionJobOut, status_code=202)
async def start_provision(cluster_id: str, db: Session = Depends(get_db)):
    cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
    if not cluster:
        raise HTTPException(404, "Cluster not found")
    if cluster.status == "provisioning":
        raise HTTPException(409, "Cluster is already being provisioned")

    servers = db.query(Server).filter(Server.cluster_id == cluster_id).all()
    if not servers:
        raise HTTPException(400, "No servers assigned to this cluster")

    job = ProvisionJob(
        cluster_id=cluster_id,
        status="pending",
        total_steps=12,
        started_at=datetime.utcnow(),
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    # Create asyncio.Queue in the running event loop
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()
    JOB_QUEUES[job.id] = queue

    # Decrypt credentials for each server before handing to thread
    fernet = Fernet(settings.encryption_key.encode())
    server_list = []
    for srv in servers:
        server_list.append({
            "id": srv.id,
            "hostname": srv.hostname,
            "ip": srv.ip,
            "ssh_port": srv.ssh_port,
            "username": srv.username,
            "auth_type": srv.auth_type,
            "ssh_key": fernet.decrypt(srv.ssh_key_enc.encode()).decode() if srv.ssh_key_enc else None,
            "password": fernet.decrypt(srv.password_enc.encode()).decode() if srv.password_enc else None,
            "role": srv.role,
        })

    job_id = job.id

    def _run():
        db2 = SessionLocal()
        try:
            cluster2 = db2.query(Cluster).filter(Cluster.id == cluster_id).first()
            provision_cluster(job_id, cluster2, server_list, db2, loop)
        except Exception as e:
            logger.exception(f"Provisioner error: {e}")
            loop.call_soon_threadsafe(queue.put_nowait, {
                "log": f"[FATAL] {e}", "done": True, "success": False, "step": None,
            })
        finally:
            db2.close()

    loop.run_in_executor(_executor, _run)

    return ProvisionJobOut.model_validate(job)


# ── Job status ────────────────────────────────────────────────────────────────

@router.get("/provision/{job_id}/status", response_model=ProvisionJobOut)
def get_job_status(job_id: str, db: Session = Depends(get_db)):
    job = db.query(ProvisionJob).filter(ProvisionJob.id == job_id).first()
    if not job:
        raise HTTPException(404, "Job not found")
    return job


@router.get("/provision/cluster/{cluster_id}/jobs", response_model=list[ProvisionJobOut])
def list_cluster_jobs(cluster_id: str, db: Session = Depends(get_db)):
    return (
        db.query(ProvisionJob)
        .filter(ProvisionJob.cluster_id == cluster_id)
        .order_by(ProvisionJob.created_at.desc())
        .all()
    )


# ── WebSocket: provision log streaming ────────────────────────────────────────
# Registered on ws_router (no /k8s-api prefix) so Vite proxy /ws/provision → port 5002 works.

@ws_router.websocket("/ws/provision/{job_id}")
async def ws_provision_logs(websocket: WebSocket, job_id: str):
    await websocket.accept()

    # Send historical logs if reconnecting after a brief drop
    db = SessionLocal()
    try:
        job = db.query(ProvisionJob).filter(ProvisionJob.id == job_id).first()
        if job and job.logs:
            for line in job.logs.split("\n"):
                if line.strip():
                    await websocket.send_text(json.dumps({"log": line, "step": job.current_step}))
        if job and job.status in ("completed", "failed"):
            await websocket.send_text(json.dumps({
                "done": True, "success": job.status == "completed",
                "step": job.current_step,
            }))
            await websocket.close()
            return
    finally:
        db.close()

    queue = JOB_QUEUES.get(job_id)
    if not queue:
        await websocket.send_text(json.dumps({"error": "No active provisioning job found"}))
        await websocket.close()
        return

    try:
        while True:
            try:
                msg = await asyncio.wait_for(queue.get(), timeout=60.0)
                await websocket.send_text(json.dumps(msg))
                if msg.get("done"):
                    break
            except asyncio.TimeoutError:
                await websocket.send_text(json.dumps({"ping": True}))
    except WebSocketDisconnect:
        pass
    finally:
        JOB_QUEUES.pop(job_id, None)
