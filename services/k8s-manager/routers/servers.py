"""
Server CRUD + SSH test endpoints.
"""
from __future__ import annotations
import base64
import os
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from cryptography.fernet import Fernet

from database import get_db
from models import Server
from schemas import ServerCreate, ServerUpdate, ServerOut, SSHTestRequest, SSHTestResult
from ssh_client import test_ssh_connection
from config import get_settings

router = APIRouter(prefix="/servers", tags=["servers"])
settings = get_settings()
_fernet = Fernet(settings.encryption_key.encode())


def _enc(plain: str | None) -> str | None:
    if plain is None:
        return None
    return _fernet.encrypt(plain.encode()).decode()


def _dec(cipher: str | None) -> str | None:
    if cipher is None:
        return None
    return _fernet.decrypt(cipher.encode()).decode()


# ── List ──────────────────────────────────────────────────────────────────────

@router.get("/", response_model=list[ServerOut])
def list_servers(
    environment: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Server)
    if environment:
        q = q.filter(Server.environment == environment)
    if status:
        q = q.filter(Server.status == status)
    return q.order_by(Server.created_at.desc()).all()


# ── Create ────────────────────────────────────────────────────────────────────

@router.post("/", response_model=ServerOut, status_code=status.HTTP_201_CREATED)
def create_server(body: ServerCreate, db: Session = Depends(get_db)):
    if db.query(Server).filter(Server.ip == body.ip).first():
        raise HTTPException(409, f"Server with IP {body.ip} already registered")

    srv = Server(
        hostname=body.hostname,
        ip=body.ip,
        ssh_port=body.ssh_port,
        username=body.username,
        auth_type=body.auth_type,
        ssh_key_enc=_enc(body.ssh_key),
        password_enc=_enc(body.password),
        environment=body.environment,
        rack=body.rack,
        tags=body.tags,
    )
    db.add(srv)
    db.commit()
    db.refresh(srv)
    return srv


# ── Get ───────────────────────────────────────────────────────────────────────

@router.get("/{server_id}", response_model=ServerOut)
def get_server(server_id: str, db: Session = Depends(get_db)):
    srv = db.query(Server).filter(Server.id == server_id).first()
    if not srv:
        raise HTTPException(404, "Server not found")
    return srv


# ── Update ────────────────────────────────────────────────────────────────────

@router.patch("/{server_id}", response_model=ServerOut)
def update_server(server_id: str, body: ServerUpdate, db: Session = Depends(get_db)):
    srv = db.query(Server).filter(Server.id == server_id).first()
    if not srv:
        raise HTTPException(404, "Server not found")

    data = body.model_dump(exclude_unset=True)
    if "ssh_key" in data:
        srv.ssh_key_enc = _enc(data.pop("ssh_key"))
    if "password" in data:
        srv.password_enc = _enc(data.pop("password"))
    for k, v in data.items():
        setattr(srv, k, v)

    db.commit()
    db.refresh(srv)
    return srv


# ── Delete ────────────────────────────────────────────────────────────────────

@router.delete("/{server_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_server(server_id: str, db: Session = Depends(get_db)):
    srv = db.query(Server).filter(Server.id == server_id).first()
    if not srv:
        raise HTTPException(404, "Server not found")
    db.delete(srv)
    db.commit()


# ── SSH test (stateless — does not require server to be in DB) ────────────────

@router.post("/test-ssh", response_model=SSHTestResult)
def test_ssh(body: SSHTestRequest):
    return test_ssh_connection(
        ip=body.ip,
        port=body.ssh_port,
        username=body.username,
        ssh_key=body.ssh_key,
        password=body.password,
    )


# ── Preflight (server already in DB) ─────────────────────────────────────────

@router.post("/{server_id}/preflight", response_model=SSHTestResult)
def preflight_server(server_id: str, db: Session = Depends(get_db)):
    srv = db.query(Server).filter(Server.id == server_id).first()
    if not srv:
        raise HTTPException(404, "Server not found")

    result = test_ssh_connection(
        ip=srv.ip,
        port=srv.ssh_port,
        username=srv.username,
        ssh_key=_dec(srv.ssh_key_enc),
        password=_dec(srv.password_enc),
    )

    # Persist hardware info back to DB
    from datetime import datetime
    srv.ssh_reachable = result["connected"]
    srv.last_seen_at = datetime.utcnow()
    if result.get("os"):
        srv.os = result["os"]
    if result.get("cpu_cores") is not None:
        srv.cpu_cores = result["cpu_cores"]
    if result.get("ram_gb") is not None:
        srv.ram_gb = result["ram_gb"]
    if result.get("disk_gb") is not None:
        srv.disk_gb = result["disk_gb"]
    if result.get("gpu"):
        srv.gpu = result["gpu"]
    if result["connected"]:
        srv.status = "online"
    db.commit()

    return result
