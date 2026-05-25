"""
SSH client wrapper using paramiko.
Handles key-based and password-based auth.
Provides sync exec + streaming exec for provisioning.
"""
from __future__ import annotations
import io
import time
import socket
import threading
from typing import Generator, Optional
import paramiko


class SSHClient:
    def __init__(
        self,
        host: str,
        port: int = 22,
        username: str = "ubuntu",
        ssh_key: Optional[str] = None,   # PEM text
        password: Optional[str] = None,
        timeout: int = 20,
    ):
        self.host = host
        self.port = port
        self.username = username
        self.ssh_key = ssh_key
        self.password = password
        self.timeout = timeout
        self._client: paramiko.SSHClient | None = None

    def connect(self) -> None:
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        connect_kwargs: dict = {
            "hostname": self.host,
            "port": self.port,
            "username": self.username,
            "timeout": self.timeout,
            "allow_agent": False,
            "look_for_keys": False,
        }
        if self.ssh_key:
            pkey = paramiko.RSAKey.from_private_key(io.StringIO(self.ssh_key))
            connect_kwargs["pkey"] = pkey
        elif self.password:
            connect_kwargs["password"] = self.password
        else:
            raise ValueError("Either ssh_key or password must be provided")
        client.connect(**connect_kwargs)
        self._client = client

    def close(self) -> None:
        if self._client:
            self._client.close()
            self._client = None

    def __enter__(self):
        self.connect()
        return self

    def __exit__(self, *_):
        self.close()

    def exec(self, cmd: str, timeout: int = 120) -> tuple[int, str, str]:
        """Run a command and return (exit_code, stdout, stderr)."""
        if not self._client:
            raise RuntimeError("Not connected")
        stdin, stdout, stderr = self._client.exec_command(cmd, timeout=timeout, get_pty=True)
        out = stdout.read().decode("utf-8", errors="replace")
        err = stderr.read().decode("utf-8", errors="replace")
        code = stdout.channel.recv_exit_status()
        return code, out, err

    def exec_sudo(self, cmd: str, timeout: int = 300) -> tuple[int, str, str]:
        """Run a command with sudo."""
        return self.exec(f"sudo -n bash -c '{cmd}'", timeout=timeout)

    def stream_exec(self, cmd: str, sudo: bool = True, timeout: int = 600) -> Generator[str, None, int]:
        """
        Yields output lines in real time.
        Raises StopIteration with the exit code as value.
        """
        if not self._client:
            raise RuntimeError("Not connected")
        full_cmd = f"sudo -n bash -c '{cmd}'" if sudo else cmd
        transport = self._client.get_transport()
        chan = transport.open_session()
        chan.set_combine_stderr(True)
        chan.settimeout(timeout)
        chan.exec_command(full_cmd)

        buffer = b""
        deadline = time.time() + timeout
        while not chan.exit_status_ready():
            if time.time() > deadline:
                chan.close()
                raise TimeoutError(f"Command timed out after {timeout}s")
            if chan.recv_ready():
                chunk = chan.recv(4096)
                buffer += chunk
                while b"\n" in buffer:
                    line, buffer = buffer.split(b"\n", 1)
                    yield line.decode("utf-8", errors="replace")
            else:
                time.sleep(0.05)

        # Drain remaining
        while chan.recv_ready():
            chunk = chan.recv(4096)
            buffer += chunk
        if buffer:
            yield buffer.decode("utf-8", errors="replace")

        return chan.recv_exit_status()


def test_ssh_connection(
    ip: str,
    port: int,
    username: str,
    ssh_key: Optional[str],
    password: Optional[str],
) -> dict:
    """
    Attempt SSH connection and collect hardware info.
    Returns a dict matching SSHTestResult schema.
    """
    result = {
        "connected": False,
        "latency_ms": None,
        "hostname": None,
        "os": None,
        "cpu_cores": None,
        "ram_gb": None,
        "disk_gb": None,
        "gpu": None,
        "containerd_installed": False,
        "k8s_installed": False,
        "swap_enabled": False,
        "kernel_version": None,
        "errors": [],
        "warnings": [],
        "preflight_passed": False,
    }

    try:
        t0 = time.time()
        with SSHClient(ip, port, username, ssh_key=ssh_key, password=password, timeout=15) as client:
            result["connected"] = True
            result["latency_ms"] = round((time.time() - t0) * 1000, 1)

            # Hostname
            _, out, _ = client.exec("hostname -f", timeout=10)
            result["hostname"] = out.strip() or None

            # OS
            _, out, _ = client.exec("cat /etc/os-release | grep PRETTY_NAME | cut -d= -f2 | tr -d '\"'", timeout=10)
            result["os"] = out.strip() or None

            # Kernel
            _, out, _ = client.exec("uname -r", timeout=10)
            result["kernel_version"] = out.strip() or None

            # CPU cores
            _, out, _ = client.exec("nproc", timeout=10)
            try:
                result["cpu_cores"] = int(out.strip())
            except ValueError:
                pass

            # RAM
            _, out, _ = client.exec("free -g | awk '/^Mem:/{print $2}'", timeout=10)
            try:
                result["ram_gb"] = int(out.strip())
            except ValueError:
                pass

            # Disk (root filesystem)
            _, out, _ = client.exec("df -BG / | awk 'NR==2{print $2}' | tr -d 'G'", timeout=10)
            try:
                result["disk_gb"] = int(out.strip())
            except ValueError:
                pass

            # GPU
            _, out, _ = client.exec("lspci 2>/dev/null | grep -i 'nvidia\\|tesla' | head -3", timeout=15)
            if out.strip():
                result["gpu"] = out.strip().split("\n")[0]

            # containerd
            _, out, _ = client.exec("which containerd 2>/dev/null && containerd --version 2>/dev/null || echo ''", timeout=10)
            result["containerd_installed"] = bool(out.strip())

            # K8s already installed
            _, out, _ = client.exec("which kubectl 2>/dev/null || echo ''", timeout=10)
            result["k8s_installed"] = bool(out.strip())

            # Swap
            _, out, _ = client.exec("swapon --show 2>/dev/null | wc -l", timeout=10)
            try:
                result["swap_enabled"] = int(out.strip()) > 0
            except ValueError:
                pass

            # Validate minimums
            if result["cpu_cores"] is not None and result["cpu_cores"] < 2:
                result["errors"].append(f"CPU cores too low: {result['cpu_cores']} (minimum 2 required)")
            if result["ram_gb"] is not None and result["ram_gb"] < 2:
                result["errors"].append(f"RAM too low: {result['ram_gb']} GB (minimum 2 GB required)")
            if result["disk_gb"] is not None and result["disk_gb"] < 20:
                result["errors"].append(f"Disk too small: {result['disk_gb']} GB (minimum 20 GB required)")
            if result["k8s_installed"]:
                result["warnings"].append("Kubernetes binaries already installed — may conflict with fresh provisioning")
            if result["swap_enabled"]:
                result["warnings"].append("Swap is enabled — will be disabled during provisioning")
            if result["os"] and "24.04" not in result["os"] and "22.04" not in result["os"]:
                result["warnings"].append(f"OS '{result['os']}' is not Ubuntu 24.04 LTS — compatibility not guaranteed")

            result["preflight_passed"] = len(result["errors"]) == 0

    except paramiko.AuthenticationException:
        result["errors"].append("SSH authentication failed — check username and credentials")
    except (socket.timeout, paramiko.ssh_exception.NoValidConnectionsError, ConnectionRefusedError) as e:
        result["errors"].append(f"Cannot reach {ip}:{port} — {str(e)}")
    except Exception as e:
        result["errors"].append(f"Unexpected error: {str(e)}")

    return result


def open_interactive_shell(
    ip: str,
    port: int,
    username: str,
    ssh_key: Optional[str],
    password: Optional[str],
):
    """Returns a connected paramiko SSHClient with an interactive channel."""
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    connect_kwargs: dict = {
        "hostname": ip,
        "port": port,
        "username": username,
        "timeout": 20,
        "allow_agent": False,
        "look_for_keys": False,
    }
    if ssh_key:
        pkey = paramiko.RSAKey.from_private_key(io.StringIO(ssh_key))
        connect_kwargs["pkey"] = pkey
    elif password:
        connect_kwargs["password"] = password
    client.connect(**connect_kwargs)
    channel = client.invoke_shell(term="xterm", width=220, height=50)
    return client, channel
