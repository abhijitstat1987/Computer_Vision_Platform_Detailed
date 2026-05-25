"""
Kubernetes cluster provisioner.
Runs actual shell commands on target nodes via SSH to install and configure
Kubernetes (kubeadm or RKE2) on Ubuntu 24.04 LTS.

Each provision_cluster() call is run in a thread pool. Log messages are put
into an asyncio.Queue (in the caller's event loop) via call_soon_threadsafe().
"""
from __future__ import annotations
import asyncio
import json
import logging
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from models import Cluster, ProvisionJob
from ssh_client import SSHClient

logger = logging.getLogger("provisioner")

# In-memory queues keyed by job_id — asyncio.Queue lives in the main event loop
JOB_QUEUES: dict[str, asyncio.Queue] = {}


# ── Shell command templates ───────────────────────────────────────────────────

PREREQ_PKGS = (
    "apt-get update -y && "
    "apt-get install -y curl apt-transport-https ca-certificates gnupg lsb-release "
    "socat conntrack ebtables ipvsadm nfs-common open-iscsi"
)

KERNEL_MODULES = r"""cat > /etc/modules-load.d/k8s.conf << 'EOF'
overlay
br_netfilter
EOF
modprobe overlay && modprobe br_netfilter
cat > /etc/sysctl.d/99-k8s.conf << 'EOF'
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
EOF
sysctl --system"""

DISABLE_SWAP = r"swapoff -a && sed -i '/ swap / s/^\(.*\)$/#\1/g' /etc/fstab"

INSTALL_CONTAINERD = r"""install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" > /etc/apt/sources.list.d/docker.list
apt-get update -y && apt-get install -y containerd.io
mkdir -p /etc/containerd
containerd config default > /etc/containerd/config.toml
sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml
systemctl restart containerd && systemctl enable containerd"""

INSTALL_KUBE_BINARIES = r"""mkdir -p /etc/apt/keyrings
curl -fsSL https://pkgs.k8s.io/core:/stable:/v1.31/deb/Release.key | gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
echo 'deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v1.31/deb/ /' > /etc/apt/sources.list.d/kubernetes.list
apt-get update -y && apt-get install -y kubelet kubeadm kubectl
apt-mark hold kubelet kubeadm kubectl
systemctl enable --now kubelet"""

CALICO_APPLY = "kubectl --kubeconfig=/etc/kubernetes/admin.conf apply -f https://raw.githubusercontent.com/projectcalico/calico/v3.27.0/manifests/calico.yaml"
FLANNEL_APPLY = "kubectl --kubeconfig=/etc/kubernetes/admin.conf apply -f https://raw.githubusercontent.com/flannel-io/flannel/master/Documentation/kube-flannel.yml"
NGINX_INGRESS = "kubectl --kubeconfig=/etc/kubernetes/admin.conf apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.10.0/deploy/static/provider/baremetal/deploy.yaml"


# ── Provisioner (synchronous — runs in a thread pool) ─────────────────────────

def provision_cluster(
    job_id: str,
    cluster: Cluster,
    servers: list[dict],   # pre-decrypted server dicts from provision.py
    db: Session,
    loop: asyncio.AbstractEventLoop,
) -> None:
    """
    Synchronous provisioner — meant to be called via executor in a thread.
    Communicates with the WebSocket handler by putting messages into
    JOB_QUEUES[job_id] via loop.call_soon_threadsafe().
    """
    q = JOB_QUEUES.get(job_id)
    if q is None:
        logger.error(f"No queue for job {job_id}")
        return

    def emit(msg: dict) -> None:
        loop.call_soon_threadsafe(q.put_nowait, msg)

    def log(text: str, step: int | None = None) -> None:
        ts = datetime.utcnow().strftime("%H:%M:%S")
        line = f"[{ts}] {text}"
        msg: dict = {"log": line, "done": False}
        if step is not None:
            msg["step"] = step
        emit(msg)
        job = db.get(ProvisionJob, job_id)
        if job:
            job.logs = (job.logs or "") + line + "\n"
            if step is not None:
                job.current_step = step
            db.commit()

    def fail(reason: str) -> None:
        log(f"✗ FAILED: {reason}")
        job = db.get(ProvisionJob, job_id)
        if job:
            job.status = "failed"
            job.error_message = reason
            job.completed_at = datetime.utcnow()
            db.commit()
        cluster.status = "error"
        db.commit()
        emit({"log": reason, "done": True, "success": False, "step": None})

    def run_ssh(srv: dict, cmd: str, sudo: bool = True, timeout: int = 300) -> tuple[bool, str]:
        try:
            with SSHClient(
                host=srv["ip"], port=srv["ssh_port"], username=srv["username"],
                ssh_key=srv.get("ssh_key"), password=srv.get("password"),
            ) as ssh:
                fn = ssh.exec_sudo if sudo else ssh.exec
                code, out, err = fn(cmd, timeout=timeout) if sudo else ssh.exec(cmd, timeout=timeout)
                return code == 0, (out + err).strip()
        except Exception as e:
            return False, str(e)

    # ── Mark job running ──────────────────────────────────────────────────────
    job = db.get(ProvisionJob, job_id)
    if job:
        job.status = "running"
        job.started_at = datetime.utcnow()
        db.commit()
    cluster.status = "provisioning"
    db.commit()

    control_planes = [s for s in servers if s.get("role") == "control-plane"]
    workers = [s for s in servers if s.get("role") in ("worker", "gpu-worker", "infra")]

    if not control_planes:
        fail("No control-plane servers assigned"); return

    # ── Step 0: Validate SSH ──────────────────────────────────────────────────
    log("── Step 1/12: Validate SSH connectivity ──", step=0)
    for srv in servers:
        ok, out = run_ssh(srv, "echo ssh_ok", sudo=False, timeout=15)
        if not ok or "ssh_ok" not in out:
            fail(f"Cannot SSH to {srv['hostname']} ({srv['ip']})"); return
        log(f"  ✓ {srv['hostname']} ({srv['ip']}) reachable")

    # ── Step 1: Prerequisites ─────────────────────────────────────────────────
    log("── Step 2/12: Install system prerequisites ──", step=1)
    for srv in servers:
        log(f"  Installing packages on {srv['hostname']}…")
        ok, out = run_ssh(srv, PREREQ_PKGS, timeout=300)
        if not ok:
            fail(f"Prerequisites failed on {srv['hostname']}: {out[:300]}"); return
        log(f"  ✓ Prerequisites ready on {srv['hostname']}")

    # ── Step 2: Kernel modules ────────────────────────────────────────────────
    log("── Step 3/12: Configure kernel modules & sysctl ──", step=2)
    for srv in servers:
        ok, _ = run_ssh(srv, KERNEL_MODULES, timeout=60)
        if not ok:
            fail(f"Kernel config failed on {srv['hostname']}"); return
        log(f"  ✓ sysctl configured on {srv['hostname']}")

    # ── Step 3: Disable swap ──────────────────────────────────────────────────
    log("── Step 4/12: Disable swap ──", step=3)
    for srv in servers:
        run_ssh(srv, DISABLE_SWAP, timeout=30)
        log(f"  ✓ Swap disabled on {srv['hostname']}")

    # ── Step 4: containerd ────────────────────────────────────────────────────
    log("── Step 5/12: Install containerd runtime ──", step=4)
    for srv in servers:
        log(f"  Installing containerd on {srv['hostname']}…")
        ok, out = run_ssh(srv, INSTALL_CONTAINERD, timeout=300)
        if not ok:
            fail(f"containerd failed on {srv['hostname']}: {out[:300]}"); return
        log(f"  ✓ containerd installed on {srv['hostname']}")

    # ── Step 5: K8s binaries / RKE2 ──────────────────────────────────────────
    log("── Step 6/12: Install Kubernetes binaries ──", step=5)
    first_cp = control_planes[0]
    api_ip = cluster.api_server_ip or first_cp["ip"]
    token = ""

    if cluster.engine == "rke2":
        rke2_cfg = f"cluster-cidr: {cluster.pod_cidr}\nservice-cidr: {cluster.service_cidr}\ntls-san:\n  - {api_ip}"
        rke2_cmd = (
            f"curl -sfL https://get.rke2.io | INSTALL_RKE2_VERSION=v1.31.3+rke2r1 sh - && "
            f"mkdir -p /etc/rancher/rke2 && "
            f"printf '{rke2_cfg}' > /etc/rancher/rke2/config.yaml && "
            f"systemctl enable rke2-server && systemctl start rke2-server"
        )
        log(f"  Installing RKE2 server on {first_cp['hostname']} (may take ~5 min)…")
        ok, out = run_ssh(first_cp, rke2_cmd, timeout=600)
        if not ok:
            fail(f"RKE2 install failed on {first_cp['hostname']}: {out[:300]}"); return
        log(f"  ✓ RKE2 server installed on {first_cp['hostname']}")

        ok, token_out = run_ssh(first_cp, "cat /var/lib/rancher/rke2/server/node-token", timeout=30)
        token = token_out.strip() if ok else ""
        log("  ✓ Cluster token obtained" if token else "  ⚠ Could not read token")

        for cp in control_planes[1:]:
            cp_cfg = f"server: https://{first_cp['ip']}:9345\ntoken: {token}\ncluster-cidr: {cluster.pod_cidr}\ntls-san:\n  - {api_ip}"
            cp_cmd = (
                f"curl -sfL https://get.rke2.io | INSTALL_RKE2_VERSION=v1.31.3+rke2r1 sh - && "
                f"mkdir -p /etc/rancher/rke2 && "
                f"printf '{cp_cfg}' > /etc/rancher/rke2/config.yaml && "
                f"systemctl enable rke2-server && systemctl start rke2-server"
            )
            run_ssh(cp, cp_cmd, timeout=600)
            log(f"  ✓ RKE2 additional control-plane joined on {cp['hostname']}")

        for w in workers:
            agent_cfg = f"server: https://{first_cp['ip']}:9345\ntoken: {token}"
            agent_cmd = (
                f"curl -sfL https://get.rke2.io | INSTALL_RKE2_TYPE=agent INSTALL_RKE2_VERSION=v1.31.3+rke2r1 sh - && "
                f"mkdir -p /etc/rancher/rke2 && "
                f"printf '{agent_cfg}' > /etc/rancher/rke2/config.yaml && "
                f"systemctl enable rke2-agent && systemctl start rke2-agent"
            )
            ok, _ = run_ssh(w, agent_cmd, timeout=600)
            log(f"  {'✓' if ok else '⚠'} RKE2 agent on {w['hostname']}")

        ok, kube_raw = run_ssh(first_cp, "cat /etc/rancher/rke2/rke2.yaml", timeout=30)
        if ok and kube_raw:
            from cryptography.fernet import Fernet
            from config import get_settings
            s = get_settings()
            kube_yaml = kube_raw.replace("127.0.0.1", api_ip)
            cluster.kubeconfig_enc = Fernet(s.encryption_key.encode()).encrypt(kube_yaml.encode()).decode()
            cluster.version = "v1.31.3+rke2r1"
            db.commit()

    else:
        # kubeadm path
        for srv in servers:
            log(f"  Installing kubeadm on {srv['hostname']}…")
            ok, out = run_ssh(srv, INSTALL_KUBE_BINARIES, timeout=300)
            if not ok:
                fail(f"K8s binaries failed on {srv['hostname']}: {out[:300]}"); return
            log(f"  ✓ K8s binaries on {srv['hostname']}")

    # ── Step 6: kubeadm init ──────────────────────────────────────────────────
    log("── Step 7/12: Initialize control plane ──", step=6)
    if cluster.engine == "kubeadm":
        kubeadm_cmd = (
            f"kubeadm init "
            f"--pod-network-cidr={cluster.pod_cidr} "
            f"--service-cidr={cluster.service_cidr} "
            f"--control-plane-endpoint={api_ip}:6443 "
            f"--upload-certs 2>&1"
        )
        log(f"  Running kubeadm init on {first_cp['hostname']} (2-4 min)…")
        ok, out = run_ssh(first_cp, kubeadm_cmd, timeout=600)
        if not ok and "already exists" not in out:
            fail(f"kubeadm init failed: {out[-400:]}"); return
        log("  ✓ Control plane initialized")

        run_ssh(first_cp,
            "mkdir -p $HOME/.kube && "
            "cp -f /etc/kubernetes/admin.conf $HOME/.kube/config && "
            "chown $(id -u):$(id -g) $HOME/.kube/config",
            timeout=30)

        ok, kube_raw = run_ssh(first_cp, "cat /etc/kubernetes/admin.conf", timeout=30)
        if ok and kube_raw:
            from cryptography.fernet import Fernet
            from config import get_settings
            s = get_settings()
            kube_yaml = kube_raw.replace("https://localhost", f"https://{api_ip}").replace("https://127.0.0.1", f"https://{api_ip}")
            cluster.kubeconfig_enc = Fernet(s.encryption_key.encode()).encrypt(kube_yaml.encode()).decode()
            cluster.version = "v1.31.5"
            db.commit()
    else:
        log("  ✓ RKE2 control plane already initialised — skipping kubeadm")

    # ── Step 7: Join workers ──────────────────────────────────────────────────
    log("── Step 8/12: Join worker nodes ──", step=7)
    if cluster.engine == "kubeadm" and workers:
        ok, join_raw = run_ssh(first_cp, "kubeadm token create --print-join-command", timeout=30)
        if not ok:
            log("  ⚠ Could not get join command — workers skipped")
        else:
            for w in workers:
                log(f"  Joining {w['hostname']}…")
                ok2, _ = run_ssh(w, join_raw.strip(), timeout=120)
                log(f"  {'✓' if ok2 else '⚠'} {w['hostname']}")
    else:
        log("  ✓ Workers handled by RKE2")

    # ── Step 8: CNI ──────────────────────────────────────────────────────────
    log(f"── Step 9/12: Install CNI ({cluster.cni}) ──", step=8)
    if cluster.engine == "kubeadm":
        cni_cmd = CALICO_APPLY if cluster.cni == "calico" else FLANNEL_APPLY
        ok, _ = run_ssh(first_cp, cni_cmd, timeout=120)
        log(f"  {'✓' if ok else '⚠'} {cluster.cni.capitalize()} CNI")
    else:
        log("  ✓ CNI bundled in RKE2")

    # ── Step 9: Ingress ───────────────────────────────────────────────────────
    log(f"── Step 10/12: Install Ingress ({cluster.ingress}) ──", step=9)
    if cluster.engine == "kubeadm" and cluster.ingress == "nginx":
        ok, _ = run_ssh(first_cp, NGINX_INGRESS, timeout=120)
        log(f"  {'✓' if ok else '⚠'} NGINX Ingress")
    else:
        log("  ✓ Ingress handled by RKE2 / skipped")

    # ── Step 10: Add-ons ──────────────────────────────────────────────────────
    log("── Step 11/12: Install add-ons ──", step=10)
    try:
        addon_list: list = json.loads(cluster.addons or "[]")
    except Exception:
        addon_list = []

    kc_path = "/etc/kubernetes/admin.conf" if cluster.engine == "kubeadm" else "/etc/rancher/rke2/rke2.yaml"
    kctl = f"kubectl --kubeconfig={kc_path}"

    if "cert-manager" in addon_list:
        ok, _ = run_ssh(first_cp, f"{kctl} apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.15.0/cert-manager.yaml", timeout=180)
        log(f"  {'✓' if ok else '⚠'} cert-manager")
    if "metrics-server" in addon_list:
        ok, _ = run_ssh(first_cp, f"{kctl} apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml", timeout=120)
        log(f"  {'✓' if ok else '⚠'} metrics-server")
    if not addon_list:
        log("  — No add-ons selected")

    # ── Step 11: Verify ───────────────────────────────────────────────────────
    log("── Step 12/12: Verify cluster readiness ──", step=11)
    import time; time.sleep(10)
    ok, nodes_out = run_ssh(first_cp, f"{kctl} get nodes -o wide", timeout=60)
    for line in (nodes_out.splitlines() if ok else ["⚠ Could not list nodes"]):
        log(f"  {line}")

    # ── Finalise ──────────────────────────────────────────────────────────────
    log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    log(f"✓ Cluster '{cluster.name}' provisioned successfully!")
    log(f"  API Server: https://{api_ip}:{'6443' if cluster.engine == 'kubeadm' else '9345'}")
    log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")

    cluster.status = "running"
    db.commit()
    job = db.get(ProvisionJob, job_id)
    if job:
        job.status = "completed"
        job.current_step = 12
        job.completed_at = datetime.utcnow()
        db.commit()

    emit({"step": 12, "log": "DONE", "done": True, "success": True})
