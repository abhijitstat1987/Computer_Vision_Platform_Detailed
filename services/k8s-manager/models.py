import uuid
from datetime import datetime
from sqlalchemy import String, Integer, Boolean, Text, DateTime, Enum, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from database import Base


def gen_id() -> str:
    return str(uuid.uuid4())


class Server(Base):
    __tablename__ = "k8s_servers"

    id: Mapped[str]          = mapped_column(String(36), primary_key=True, default=gen_id)
    hostname: Mapped[str]    = mapped_column(String(255), nullable=False)
    ip: Mapped[str]          = mapped_column(String(45), unique=True, nullable=False)
    ssh_port: Mapped[int]    = mapped_column(Integer, default=22)
    username: Mapped[str]    = mapped_column(String(255), default="ubuntu")
    # Credentials stored encrypted
    auth_type: Mapped[str]   = mapped_column(Enum("key", "password"), default="key")
    ssh_key_enc: Mapped[str | None]  = mapped_column(Text, nullable=True)   # encrypted PEM
    password_enc: Mapped[str | None] = mapped_column(Text, nullable=True)   # encrypted pwd

    os: Mapped[str | None]         = mapped_column(String(255), nullable=True)
    cpu_cores: Mapped[int | None]  = mapped_column(Integer, nullable=True)
    ram_gb: Mapped[int | None]     = mapped_column(Integer, nullable=True)
    disk_gb: Mapped[int | None]    = mapped_column(Integer, nullable=True)
    gpu: Mapped[str | None]        = mapped_column(String(255), nullable=True)

    status: Mapped[str]        = mapped_column(Enum("online", "offline", "maintenance", "unknown"), default="unknown")
    ssh_reachable: Mapped[bool] = mapped_column(Boolean, default=False)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    role: Mapped[str | None]   = mapped_column(Enum("control-plane", "worker", "gpu-worker", "infra"), nullable=True)
    cluster_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("k8s_clusters.id", use_alter=True), nullable=True)

    environment: Mapped[str]   = mapped_column(String(50), default="production")
    rack: Mapped[str | None]   = mapped_column(String(100), nullable=True)
    tags: Mapped[str | None]   = mapped_column(Text, nullable=True)  # JSON string

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Cluster(Base):
    __tablename__ = "k8s_clusters"

    id: Mapped[str]          = mapped_column(String(36), primary_key=True, default=gen_id)
    name: Mapped[str]        = mapped_column(String(255), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    engine: Mapped[str]    = mapped_column(Enum("rke2", "kubeadm", "k3s"), default="rke2")
    version: Mapped[str | None] = mapped_column(String(100), nullable=True)
    status: Mapped[str]    = mapped_column(
        Enum("pending", "provisioning", "running", "degraded", "error", "upgrading", "deleting"),
        default="pending"
    )
    topology: Mapped[str]  = mapped_column(Enum("single", "multi", "ha", "gpu", "edge"), default="ha")
    environment: Mapped[str] = mapped_column(Enum("production", "staging", "development"), default="production")
    business_unit: Mapped[str | None] = mapped_column(String(255), nullable=True)
    owner: Mapped[str | None]         = mapped_column(String(255), nullable=True)

    api_server_ip: Mapped[str | None] = mapped_column(String(45), nullable=True)
    ha_proxy: Mapped[bool]            = mapped_column(Boolean, default=True)
    ha_vip: Mapped[str | None]        = mapped_column(String(45), nullable=True)
    pod_cidr: Mapped[str]             = mapped_column(String(50), default="10.244.0.0/16")
    service_cidr: Mapped[str]         = mapped_column(String(50), default="10.96.0.0/12")
    dns_domain: Mapped[str]           = mapped_column(String(255), default="cluster.local")
    mtu: Mapped[int]                  = mapped_column(Integer, default=1500)
    http_proxy: Mapped[str | None]    = mapped_column(String(512), nullable=True)

    cni: Mapped[str]     = mapped_column(Enum("calico", "cilium", "flannel"), default="calico")
    ingress: Mapped[str] = mapped_column(Enum("nginx", "traefik"), default="nginx")
    addons: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON

    # Stored kubeconfig (base64 encoded) — written by provisioner after cluster is up
    kubeconfig_enc: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by: Mapped[str | None] = mapped_column(String(255), nullable=True)

    provision_jobs: Mapped[list["ProvisionJob"]] = relationship("ProvisionJob", back_populates="cluster",
                                                                 cascade="all, delete-orphan")


class ProvisionJob(Base):
    __tablename__ = "k8s_provision_jobs"

    id: Mapped[str]          = mapped_column(String(36), primary_key=True, default=gen_id)
    cluster_id: Mapped[str]  = mapped_column(String(36), ForeignKey("k8s_clusters.id"), nullable=False)
    status: Mapped[str]      = mapped_column(Enum("pending", "running", "completed", "failed"), default="pending")
    current_step: Mapped[int] = mapped_column(Integer, default=0)
    total_steps: Mapped[int]  = mapped_column(Integer, default=12)
    logs: Mapped[str | None]  = mapped_column(Text, nullable=True)      # newline-separated log lines
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    started_at: Mapped[datetime | None]   = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    cluster: Mapped["Cluster"] = relationship("Cluster", back_populates="provision_jobs")
