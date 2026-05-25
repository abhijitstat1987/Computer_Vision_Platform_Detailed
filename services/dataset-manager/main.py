"""
Dataset Manager — FastAPI service, port 5003.
Routes:
  GET  /ds-api/health
  GET  /ds-api/coco/categories
  POST /ds-api/chat                 — LLM instruction → action + optional job
  POST /ds-api/download             — direct download trigger
  GET  /ds-api/datasets             — list local datasets
  DELETE /ds-api/datasets/{name}    — delete dataset folder
  POST /ds-api/datasets/upload      — upload labeled zip
  GET  /ds-api/jobs                 — list jobs
  GET  /ds-api/jobs/{id}            — job status
  POST /ds-api/training/start       — start YOLOv8 training
  GET  /ds-api/training/{id}/export — download best.pt
  WS   /ws/ds/{job_id}              — log streaming
"""
from __future__ import annotations
import asyncio
import json
import shutil
import zipfile
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

import yaml
from fastapi import FastAPI, Depends, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from config import get_settings
from jobs import JOBS, JOB_QUEUES, Job, new_job, log_line, emit
from chat import parse_instruction, COCO_CATEGORIES
from downloader import download_coco, download_imagenet
from trainer import train_yolo

settings = get_settings()
DATA_ROOT = Path(settings.data_root)
_executor = ThreadPoolExecutor(max_workers=3, thread_name_prefix="ds-worker")


@asynccontextmanager
async def lifespan(app: FastAPI):
    DATA_ROOT.mkdir(parents=True, exist_ok=True)
    (DATA_ROOT / "datasets").mkdir(exist_ok=True)
    (DATA_ROOT / "cache").mkdir(exist_ok=True)
    (DATA_ROOT / "uploads").mkdir(exist_ok=True)
    (DATA_ROOT / "training").mkdir(exist_ok=True)
    yield


app = FastAPI(title="Dataset Manager", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Schemas ───────────────────────────────────────────────────────────────────

class ChatRequest(BaseModel):
    message: str
    history: list[dict] = []
    auto_download: bool = True


class DownloadRequest(BaseModel):
    source: str = "coco"           # coco | imagenet
    categories: list[str]
    max_images: int = 100
    split: str = "val"             # train | val
    labeled: bool = True


class TrainRequest(BaseModel):
    dataset_name: str              # name of a local dataset in DATA_ROOT/datasets/
    base_model: str = "yolov8n.pt" # yolov8n | yolov8s | yolov8m | yolov8l
    epochs: int = 30
    batch: int = 16
    img_size: int = 640


# ── Helpers ───────────────────────────────────────────────────────────────────

def _list_datasets() -> list[dict]:
    ds_dir = DATA_ROOT / "datasets"
    result = []
    for d in sorted(ds_dir.iterdir()):
        if not d.is_dir():
            continue
        yaml_path = d / "dataset.yaml"
        meta: dict = {}
        if yaml_path.exists():
            with open(yaml_path) as f:
                meta = yaml.safe_load(f) or {}
        imgs = list((d / "images").glob("*.*")) if (d / "images").exists() else list(d.glob("**/*.jpg")) + list(d.glob("**/*.png"))
        labels_dir = d / "labels"
        label_count = len(list(labels_dir.glob("*.txt"))) if labels_dir.exists() else 0
        result.append({
            "name": d.name,
            "path": str(d),
            "source": meta.get("source", "unknown"),
            "split": meta.get("split", "?"),
            "image_count": len(imgs),
            "label_count": label_count,
            "classes": meta.get("names", []),
            "nc": meta.get("nc", 0),
            "labeled": label_count > 0,
            "yaml": str(yaml_path) if yaml_path.exists() else None,
            "size_mb": round(sum(f.stat().st_size for f in d.rglob("*") if f.is_file()) / 1e6, 1),
        })
    return result


def _run_download(job: Job, req: DownloadRequest, loop: asyncio.AbstractEventLoop):
    db = None
    try:
        job.status = "running"
        if req.source == "coco":
            result = download_coco(
                job, req.categories, req.max_images, req.split,
                req.labeled, DATA_ROOT, loop,
            )
        elif req.source == "imagenet":
            result = download_imagenet(
                job, req.categories, req.max_images, req.split,
                req.labeled, DATA_ROOT, settings.hf_token, loop,
            )
        else:
            raise ValueError(f"Unknown source '{req.source}'")
        job.result = result
        job.status = "completed"
        log_line(job, f"✓ Dataset '{result['name']}' ready.", loop)
        emit(job.id, {"done": True, "success": True, "result": result}, loop)
    except Exception as e:
        job.status = "failed"
        job.error = str(e)
        log_line(job, f"✗ Download failed: {e}", loop)
        emit(job.id, {"done": True, "success": False, "error": str(e)}, loop)


def _run_training(job: Job, req: TrainRequest, loop: asyncio.AbstractEventLoop):
    try:
        job.status = "running"
        ds_dir = DATA_ROOT / "datasets" / req.dataset_name
        yaml_path = ds_dir / "dataset.yaml"
        if not yaml_path.exists():
            raise FileNotFoundError(f"dataset.yaml not found in {ds_dir}")

        result = train_yolo(
            job, str(yaml_path), req.base_model, req.epochs,
            req.batch, req.img_size, DATA_ROOT / "training", loop,
        )
        job.result = result
        job.status = "completed"
        emit(job.id, {"done": True, "success": True, "result": result}, loop)
    except Exception as e:
        job.status = "failed"
        job.error = str(e)
        log_line(job, f"✗ Training failed: {e}", loop)
        emit(job.id, {"done": True, "success": False, "error": str(e)}, loop)


# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/ds-api/health")
def health():
    return {"status": "ok", "service": "dataset-manager"}


@app.get("/ds-api/coco/categories")
def coco_categories():
    return {"categories": COCO_CATEGORIES}


@app.get("/ds-api/datasets")
def list_datasets():
    return _list_datasets()


@app.delete("/ds-api/datasets/{name}", status_code=204)
def delete_dataset(name: str):
    ds_dir = DATA_ROOT / "datasets" / name
    if not ds_dir.exists():
        raise HTTPException(404, "Dataset not found")
    shutil.rmtree(ds_dir)


@app.post("/ds-api/datasets/upload")
async def upload_dataset(file: UploadFile):
    if not file.filename.endswith(".zip"):
        raise HTTPException(400, "Only .zip files accepted")
    stem = Path(file.filename).stem
    dest_dir = DATA_ROOT / "datasets" / stem
    dest_dir.mkdir(parents=True, exist_ok=True)
    zip_path = DATA_ROOT / "uploads" / file.filename
    with open(zip_path, "wb") as f:
        f.write(await file.read())
    with zipfile.ZipFile(zip_path) as zf:
        zf.extractall(dest_dir)
    zip_path.unlink(missing_ok=True)
    # Auto-detect images count
    imgs = list(dest_dir.rglob("*.jpg")) + list(dest_dir.rglob("*.png"))
    labels = list(dest_dir.rglob("*.txt"))
    return {
        "name": stem,
        "path": str(dest_dir),
        "image_count": len(imgs),
        "label_count": len(labels),
        "message": "Dataset uploaded and extracted successfully",
    }


@app.get("/ds-api/jobs")
def list_jobs():
    return [j.to_dict() for j in JOBS.values()]


@app.get("/ds-api/jobs/{job_id}")
def get_job(job_id: str):
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    return job.to_dict()


# ── Chat (LLM instruction layer) ──────────────────────────────────────────────

@app.post("/ds-api/chat")
async def chat(req: ChatRequest):
    action = await parse_instruction(req.message, req.history, settings.anthropic_api_key)

    job_id: Optional[str] = None
    if req.auto_download and action.get("categories"):
        try:
            dl_req = DownloadRequest(
                source=action.get("source") or "coco",
                categories=action["categories"],
                max_images=int(action.get("max_images") or 100),
                split=action.get("split") or "val",
                labeled=bool(action.get("labeled", True)),
            )
            job = new_job("download", f"{dl_req.source}:{','.join(dl_req.categories)}")
            job_id = job.id
            loop = asyncio.get_running_loop()
            loop.run_in_executor(_executor, _run_download, job, dl_req, loop)
        except Exception as e:
            action["_download_error"] = str(e)

    return {
        "reply": action.get("reply", "Understood."),
        "action": action,
        "job_id": job_id,
    }


# ── Download ──────────────────────────────────────────────────────────────────

@app.post("/ds-api/download")
async def start_download(req: DownloadRequest):
    job = new_job("download", f"{req.source}:{','.join(req.categories)}")
    loop = asyncio.get_running_loop()
    loop.run_in_executor(_executor, _run_download, job, req, loop)
    return {"job_id": job.id, "status": "started"}


# ── Training ──────────────────────────────────────────────────────────────────

@app.post("/ds-api/training/start")
async def start_training(req: TrainRequest):
    job = new_job("training", f"{req.dataset_name}·{req.base_model}·{req.epochs}ep")
    loop = asyncio.get_running_loop()
    loop.run_in_executor(_executor, _run_training, job, req, loop)
    return {"job_id": job.id, "status": "started"}


@app.get("/ds-api/training/{job_id}/export")
def export_weights(job_id: str):
    job = JOBS.get(job_id)
    if not job or job.type != "training":
        raise HTTPException(404, "Training job not found")
    best_pt = job.result.get("best_pt") if job.result else None
    if not best_pt or not Path(best_pt).exists():
        raise HTTPException(404, "Weights not available yet")
    return FileResponse(best_pt, filename=f"{job.name.replace(':', '_')}_best.pt", media_type="application/octet-stream")


# ── WebSocket log streaming ───────────────────────────────────────────────────

@app.websocket("/ws/ds/{job_id}")
async def ws_job_logs(websocket: WebSocket, job_id: str):
    await websocket.accept()

    # Send buffered logs for reconnects
    job = JOBS.get(job_id)
    if job:
        for line in job.logs:
            await websocket.send_text(json.dumps({"log": line}))
        if job.status in ("completed", "failed"):
            await websocket.send_text(json.dumps({
                "done": True, "success": job.status == "completed",
                "result": job.result, "error": job.error,
            }))
            await websocket.close()
            return

    queue = JOB_QUEUES.get(job_id)
    if not queue:
        await websocket.send_text(json.dumps({"error": "Job not found or already finished"}))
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


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=settings.ds_api_port, reload=True)
