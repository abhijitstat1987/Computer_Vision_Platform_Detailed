"""
WebSocket kubectl terminal — streams interactive shell output from
the control-plane node via SSH invoke_shell().
"""
from __future__ import annotations
import asyncio
import logging
import select
import threading
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
from cryptography.fernet import Fernet

from database import SessionLocal
from models import Cluster, Server
from ssh_client import open_interactive_shell
from config import get_settings

router = APIRouter(tags=["terminal"])
settings = get_settings()
logger = logging.getLogger("terminal")


@router.websocket("/ws/terminal/{cluster_id}")
async def ws_terminal(websocket: WebSocket, cluster_id: str):
    await websocket.accept()

    db = SessionLocal()
    try:
        cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
        if not cluster:
            await websocket.send_text("\r\n[Error] Cluster not found\r\n")
            await websocket.close()
            return

        # Find the primary control-plane server
        cp_server = (
            db.query(Server)
            .filter(Server.cluster_id == cluster_id, Server.role == "control-plane")
            .first()
        )
        if not cp_server:
            await websocket.send_text("\r\n[Error] No control-plane node assigned\r\n")
            await websocket.close()
            return

        fernet = Fernet(settings.encryption_key.encode())
        ssh_key = fernet.decrypt(cp_server.ssh_key_enc.encode()).decode() if cp_server.ssh_key_enc else None
        password = fernet.decrypt(cp_server.password_enc.encode()).decode() if cp_server.password_enc else None
    finally:
        db.close()

    try:
        ssh_client, channel = open_interactive_shell(
            ip=cp_server.ip,
            port=cp_server.ssh_port,
            username=cp_server.username,
            ssh_key=ssh_key,
            password=password,
        )
    except Exception as e:
        await websocket.send_text(f"\r\n[SSH Error] {e}\r\n")
        await websocket.close()
        return

    # Set KUBECONFIG so kubectl works immediately
    await asyncio.sleep(0.5)
    channel.send("export KUBECONFIG=/etc/kubernetes/admin.conf\n")

    output_queue: asyncio.Queue[str | None] = asyncio.Queue()
    loop = asyncio.get_event_loop()
    stop_event = threading.Event()

    def _reader():
        while not stop_event.is_set():
            if channel.exit_status_ready():
                loop.call_soon_threadsafe(output_queue.put_nowait, None)
                break
            r, _, _ = select.select([channel], [], [], 0.1)
            if r:
                data = channel.recv(4096)
                if data:
                    loop.call_soon_threadsafe(output_queue.put_nowait, data.decode("utf-8", errors="replace"))

    reader_thread = threading.Thread(target=_reader, daemon=True)
    reader_thread.start()

    try:
        while True:
            # Read output from SSH → send to browser
            output_task = asyncio.create_task(output_queue.get())
            recv_task = asyncio.create_task(websocket.receive_text())

            done, pending = await asyncio.wait(
                [output_task, recv_task],
                return_when=asyncio.FIRST_COMPLETED,
            )

            for t in pending:
                t.cancel()

            if output_task in done:
                chunk = output_task.result()
                if chunk is None:
                    break
                await websocket.send_text(chunk)

            if recv_task in done:
                try:
                    user_input = recv_task.result()
                    channel.send(user_input)
                except WebSocketDisconnect:
                    break

    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.exception(f"Terminal WS error: {e}")
    finally:
        stop_event.set()
        channel.close()
        ssh_client.close()
