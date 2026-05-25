"""
Cluster CRUD + K8s resource read endpoints.
"""
from __future__ import annotations
import base64
import json
import subprocess
import tempfile
import os
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from cryptography.fernet import Fernet

from database import get_db
from models import Cluster, Server
from schemas import ClusterCreate, ClusterOut, K8sNode, K8sPod, K8sDeployment
from config import get_settings

router = APIRouter(prefix="/clusters", tags=["clusters"])
settings = get_settings()
_fernet = Fernet(settings.encryption_key.encode())


def _dec(cipher: str | None) -> str | None:
    if cipher is None:
        return None
    return _fernet.decrypt(cipher.encode()).decode()


def _kubeconfig_tempfile(cluster: Cluster):
    """Write decrypted kubeconfig to a temp file and return the path."""
    if not cluster.kubeconfig_enc:
        raise HTTPException(400, "Cluster has no kubeconfig — is it fully provisioned?")
    kube_yaml = _dec(cluster.kubeconfig_enc)
    tmp = tempfile.NamedTemporaryFile(mode="w", suffix=".yaml", delete=False)
    tmp.write(kube_yaml)
    tmp.flush()
    tmp.close()
    return tmp.name


def _kubectl(kubeconfig_path: str, args: list[str]) -> str:
    result = subprocess.run(
        ["kubectl", "--kubeconfig", kubeconfig_path] + args,
        capture_output=True, text=True, timeout=30,
    )
    if result.returncode != 0:
        raise HTTPException(502, f"kubectl error: {result.stderr.strip()}")
    return result.stdout


# ── List ──────────────────────────────────────────────────────────────────────

@router.get("/", response_model=list[ClusterOut])
def list_clusters(db: Session = Depends(get_db)):
    clusters = db.query(Cluster).order_by(Cluster.created_at.desc()).all()
    result = []
    for c in clusters:
        out = ClusterOut.model_validate(c)
        out.has_kubeconfig = c.kubeconfig_enc is not None
        result.append(out)
    return result


# ── Create ────────────────────────────────────────────────────────────────────

@router.post("/", response_model=ClusterOut, status_code=status.HTTP_201_CREATED)
def create_cluster(body: ClusterCreate, db: Session = Depends(get_db)):
    if db.query(Cluster).filter(Cluster.name == body.name).first():
        raise HTTPException(409, f"Cluster '{body.name}' already exists")

    cluster = Cluster(
        name=body.name,
        description=body.description,
        engine=body.engine,
        topology=body.topology,
        environment=body.environment,
        business_unit=body.business_unit,
        owner=body.owner,
        api_server_ip=body.api_server_ip,
        ha_proxy=body.ha_proxy,
        ha_vip=body.ha_vip,
        pod_cidr=body.pod_cidr,
        service_cidr=body.service_cidr,
        dns_domain=body.dns_domain,
        mtu=body.mtu,
        http_proxy=body.http_proxy,
        cni=body.cni,
        ingress=body.ingress,
        addons=body.addons,
        status="pending",
    )
    db.add(cluster)
    db.flush()  # get id before assigning servers

    # Assign server roles
    for assignment in body.node_assignments:
        srv = db.query(Server).filter(Server.id == assignment.server_id).first()
        if srv:
            srv.cluster_id = cluster.id
            srv.role = assignment.role

    db.commit()
    db.refresh(cluster)

    out = ClusterOut.model_validate(cluster)
    out.has_kubeconfig = False
    return out


# ── Get ───────────────────────────────────────────────────────────────────────

@router.get("/{cluster_id}", response_model=ClusterOut)
def get_cluster(cluster_id: str, db: Session = Depends(get_db)):
    cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
    if not cluster:
        raise HTTPException(404, "Cluster not found")
    out = ClusterOut.model_validate(cluster)
    out.has_kubeconfig = cluster.kubeconfig_enc is not None
    return out


# ── Delete ────────────────────────────────────────────────────────────────────

@router.delete("/{cluster_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_cluster(cluster_id: str, db: Session = Depends(get_db)):
    cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
    if not cluster:
        raise HTTPException(404, "Cluster not found")
    # Unassign servers
    db.query(Server).filter(Server.cluster_id == cluster_id).update(
        {"cluster_id": None, "role": None}
    )
    db.delete(cluster)
    db.commit()


# ── Download kubeconfig ───────────────────────────────────────────────────────

@router.get("/{cluster_id}/kubeconfig")
def download_kubeconfig(cluster_id: str, db: Session = Depends(get_db)):
    cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
    if not cluster:
        raise HTTPException(404, "Cluster not found")
    if not cluster.kubeconfig_enc:
        raise HTTPException(404, "Kubeconfig not available yet")
    from fastapi.responses import PlainTextResponse
    return PlainTextResponse(
        content=_dec(cluster.kubeconfig_enc),
        media_type="text/plain",
        headers={"Content-Disposition": f'attachment; filename="{cluster.name}.yaml"'},
    )


# ── K8s resource endpoints ────────────────────────────────────────────────────

@router.get("/{cluster_id}/nodes")
def get_nodes(cluster_id: str, db: Session = Depends(get_db)):
    cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
    if not cluster:
        raise HTTPException(404, "Cluster not found")
    kubeconfig = _kubeconfig_tempfile(cluster)
    try:
        raw = _kubectl(kubeconfig, ["get", "nodes", "-o", "json"])
        data = json.loads(raw)
        nodes = []
        for item in data.get("items", []):
            meta = item["metadata"]
            spec = item.get("spec", {})
            status_obj = item.get("status", {})
            conditions = status_obj.get("conditions", [])
            ready_cond = next((c for c in conditions if c["type"] == "Ready"), {})
            roles = [
                k.replace("node-role.kubernetes.io/", "")
                for k in meta.get("labels", {})
                if k.startswith("node-role.kubernetes.io/")
            ] or ["<none>"]
            capacity = status_obj.get("capacity", {})
            node_info = status_obj.get("nodeInfo", {})
            from datetime import datetime, timezone
            creation = meta.get("creationTimestamp", "")
            age = "?"
            if creation:
                try:
                    delta = datetime.now(timezone.utc) - datetime.fromisoformat(creation.replace("Z", "+00:00"))
                    age = f"{delta.days}d" if delta.days > 0 else f"{delta.seconds // 3600}h"
                except Exception:
                    pass
            nodes.append({
                "name": meta["name"],
                "status": "Ready" if ready_cond.get("status") == "True" else "NotReady",
                "roles": roles,
                "age": age,
                "version": node_info.get("kubeletVersion", ""),
                "os_image": node_info.get("osImage", ""),
                "cpu": capacity.get("cpu"),
                "memory": capacity.get("memory"),
                "conditions": [{"type": c["type"], "status": c["status"]} for c in conditions],
            })
        return nodes
    finally:
        os.unlink(kubeconfig)


@router.get("/{cluster_id}/pods")
def get_pods(cluster_id: str, namespace: str = "default", db: Session = Depends(get_db)):
    cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
    if not cluster:
        raise HTTPException(404, "Cluster not found")
    kubeconfig = _kubeconfig_tempfile(cluster)
    try:
        ns_args = ["--all-namespaces"] if namespace == "__all__" else ["-n", namespace]
        raw = _kubectl(kubeconfig, ["get", "pods"] + ns_args + ["-o", "json"])
        data = json.loads(raw)
        pods = []
        for item in data.get("items", []):
            meta = item["metadata"]
            spec = item.get("spec", {})
            status_obj = item.get("status", {})
            from datetime import datetime, timezone
            creation = meta.get("creationTimestamp", "")
            age = "?"
            if creation:
                try:
                    delta = datetime.now(timezone.utc) - datetime.fromisoformat(creation.replace("Z", "+00:00"))
                    age = f"{delta.days}d" if delta.days > 0 else f"{delta.seconds // 3600}h"
                except Exception:
                    pass
            containers = spec.get("containers", [])
            container_statuses = status_obj.get("containerStatuses", [])
            restarts = sum(cs.get("restartCount", 0) for cs in container_statuses)
            pods.append({
                "name": meta["name"],
                "namespace": meta.get("namespace", ""),
                "status": status_obj.get("phase", "Unknown"),
                "node": spec.get("nodeName", ""),
                "restarts": restarts,
                "age": age,
                "ip": status_obj.get("podIP"),
                "containers": [c["name"] for c in containers],
            })
        return pods
    finally:
        os.unlink(kubeconfig)


@router.get("/{cluster_id}/deployments")
def get_deployments(cluster_id: str, namespace: str = "default", db: Session = Depends(get_db)):
    cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
    if not cluster:
        raise HTTPException(404, "Cluster not found")
    kubeconfig = _kubeconfig_tempfile(cluster)
    try:
        ns_args = ["--all-namespaces"] if namespace == "__all__" else ["-n", namespace]
        raw = _kubectl(kubeconfig, ["get", "deployments"] + ns_args + ["-o", "json"])
        data = json.loads(raw)
        deploys = []
        for item in data.get("items", []):
            meta = item["metadata"]
            spec = item.get("spec", {})
            status_obj = item.get("status", {})
            from datetime import datetime, timezone
            creation = meta.get("creationTimestamp", "")
            age = "?"
            if creation:
                try:
                    delta = datetime.now(timezone.utc) - datetime.fromisoformat(creation.replace("Z", "+00:00"))
                    age = f"{delta.days}d" if delta.days > 0 else f"{delta.seconds // 3600}h"
                except Exception:
                    pass
            deploys.append({
                "name": meta["name"],
                "namespace": meta.get("namespace", ""),
                "ready": f"{status_obj.get('readyReplicas', 0)}/{spec.get('replicas', 0)}",
                "up_to_date": status_obj.get("updatedReplicas", 0),
                "available": status_obj.get("availableReplicas", 0),
                "age": age,
            })
        return deploys
    finally:
        os.unlink(kubeconfig)


@router.get("/{cluster_id}/namespaces")
def get_namespaces(cluster_id: str, db: Session = Depends(get_db)):
    cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
    if not cluster:
        raise HTTPException(404, "Cluster not found")
    kubeconfig = _kubeconfig_tempfile(cluster)
    try:
        raw = _kubectl(kubeconfig, ["get", "namespaces", "-o", "json"])
        data = json.loads(raw)
        return [
            {
                "name": item["metadata"]["name"],
                "status": item["status"].get("phase", "Unknown"),
            }
            for item in data.get("items", [])
        ]
    finally:
        os.unlink(kubeconfig)
