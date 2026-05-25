from __future__ import annotations
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


# ── Server schemas ────────────────────────────────────────────────────────────

class ServerCreate(BaseModel):
    hostname: str
    ip: str
    ssh_port: int = 22
    username: str = "ubuntu"
    auth_type: str = "key"          # "key" | "password"
    ssh_key: Optional[str] = None   # PEM private key text
    password: Optional[str] = None
    environment: str = "production"
    rack: Optional[str] = None
    tags: Optional[str] = None


class ServerUpdate(BaseModel):
    hostname: Optional[str] = None
    ssh_port: Optional[int] = None
    username: Optional[str] = None
    auth_type: Optional[str] = None
    ssh_key: Optional[str] = None
    password: Optional[str] = None
    environment: Optional[str] = None
    rack: Optional[str] = None
    tags: Optional[str] = None
    role: Optional[str] = None
    cluster_id: Optional[str] = None


class ServerOut(BaseModel):
    id: str
    hostname: str
    ip: str
    ssh_port: int
    username: str
    auth_type: str
    os: Optional[str]
    cpu_cores: Optional[int]
    ram_gb: Optional[int]
    disk_gb: Optional[int]
    gpu: Optional[str]
    status: str
    ssh_reachable: bool
    last_seen_at: Optional[datetime]
    role: Optional[str]
    cluster_id: Optional[str]
    environment: str
    rack: Optional[str]
    tags: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


# ── SSH test schemas ──────────────────────────────────────────────────────────

class SSHTestRequest(BaseModel):
    ip: str
    ssh_port: int = 22
    username: str = "ubuntu"
    auth_type: str = "key"
    ssh_key: Optional[str] = None
    password: Optional[str] = None


class SSHTestResult(BaseModel):
    connected: bool
    latency_ms: Optional[float]
    hostname: Optional[str]
    os: Optional[str]
    cpu_cores: Optional[int]
    ram_gb: Optional[int]
    disk_gb: Optional[int]
    gpu: Optional[str]
    containerd_installed: bool
    k8s_installed: bool
    swap_enabled: bool
    kernel_version: Optional[str]
    errors: list[str]
    warnings: list[str]
    preflight_passed: bool


# ── Cluster schemas ───────────────────────────────────────────────────────────

class NodeAssignment(BaseModel):
    server_id: str
    role: str   # control-plane | worker | gpu-worker | infra


class ClusterCreate(BaseModel):
    name: str
    description: Optional[str] = None
    engine: str = "rke2"
    topology: str = "ha"
    environment: str = "production"
    business_unit: Optional[str] = None
    owner: Optional[str] = None
    api_server_ip: Optional[str] = None
    ha_proxy: bool = True
    ha_vip: Optional[str] = None
    pod_cidr: str = "10.244.0.0/16"
    service_cidr: str = "10.96.0.0/12"
    dns_domain: str = "cluster.local"
    mtu: int = 1500
    http_proxy: Optional[str] = None
    cni: str = "calico"
    ingress: str = "nginx"
    addons: Optional[str] = None   # JSON string
    node_assignments: list[NodeAssignment] = Field(default_factory=list)


class ClusterOut(BaseModel):
    id: str
    name: str
    description: Optional[str]
    engine: str
    version: Optional[str]
    status: str
    topology: str
    environment: str
    business_unit: Optional[str]
    owner: Optional[str]
    api_server_ip: Optional[str]
    ha_proxy: bool
    ha_vip: Optional[str]
    pod_cidr: str
    service_cidr: str
    dns_domain: str
    mtu: int
    cni: str
    ingress: str
    addons: Optional[str]
    has_kubeconfig: bool = False
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Provision schemas ─────────────────────────────────────────────────────────

class ProvisionJobOut(BaseModel):
    id: str
    cluster_id: str
    status: str
    current_step: int
    total_steps: int
    logs: Optional[str]
    error_message: Optional[str]
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


# ── K8s resource schemas ──────────────────────────────────────────────────────

class K8sNode(BaseModel):
    name: str
    status: str
    roles: list[str]
    age: str
    version: str
    os_image: str
    cpu: Optional[str]
    memory: Optional[str]
    conditions: list[dict]


class K8sPod(BaseModel):
    name: str
    namespace: str
    status: str
    node: str
    restarts: int
    age: str
    ip: Optional[str]
    containers: list[str]


class K8sDeployment(BaseModel):
    name: str
    namespace: str
    ready: str
    up_to_date: int
    available: int
    age: str
