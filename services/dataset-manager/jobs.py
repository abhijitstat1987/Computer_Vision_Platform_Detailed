"""
In-memory job registry for download and training jobs.
Each job has an asyncio.Queue for WebSocket log streaming.
"""
from __future__ import annotations
import asyncio
import json
import uuid
from dataclasses import dataclass, field, asdict
from datetime import datetime
from pathlib import Path
from typing import Any


@dataclass
class Job:
    id: str
    type: str          # "download" | "training"
    name: str
    status: str = "pending"   # pending | running | completed | failed
    progress: int = 0
    total: int = 100
    logs: list[str] = field(default_factory=list)
    result: dict = field(default_factory=dict)
    error: str = ""
    created_at: str = field(default_factory=lambda: datetime.utcnow().isoformat())

    def to_dict(self) -> dict:
        return asdict(self)


JOBS: dict[str, Job] = {}
JOB_QUEUES: dict[str, asyncio.Queue] = {}


def new_job(job_type: str, name: str) -> Job:
    job = Job(id=str(uuid.uuid4()), type=job_type, name=name)
    JOBS[job.id] = job
    JOB_QUEUES[job.id] = asyncio.Queue()
    return job


def emit(job_id: str, msg: dict, loop: asyncio.AbstractEventLoop | None = None) -> None:
    """Thread-safe emit to the job's WebSocket queue."""
    q = JOB_QUEUES.get(job_id)
    if q is None:
        return
    if loop:
        loop.call_soon_threadsafe(q.put_nowait, msg)
    else:
        try:
            q.put_nowait(msg)
        except Exception:
            pass


def log_line(job: Job, text: str, loop: asyncio.AbstractEventLoop | None = None) -> None:
    ts = datetime.utcnow().strftime("%H:%M:%S")
    line = f"[{ts}] {text}"
    job.logs.append(line)
    emit(job.id, {"log": line, "progress": job.progress, "total": job.total}, loop)
