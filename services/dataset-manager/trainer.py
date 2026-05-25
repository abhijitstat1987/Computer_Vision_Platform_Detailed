"""
YOLOv8 model trainer.
Runs ultralytics training in a thread pool, streams logs to a job queue.
"""
from __future__ import annotations
import asyncio
import subprocess
import sys
import time
from pathlib import Path

from jobs import Job, log_line, emit


def train_yolo(
    job: Job,
    dataset_yaml: str,
    base_model: str,          # yolov8n.pt | yolov8s.pt | yolov8m.pt | yolov8l.pt
    epochs: int,
    batch: int,
    img_size: int,
    output_dir: Path,
    loop: asyncio.AbstractEventLoop,
) -> dict:
    """
    Runs YOLOv8 training via subprocess so stdout/stderr can be streamed.
    Returns paths to best.pt and results.csv.
    """
    run_name = job.id[:8]
    project_dir = output_dir / "runs"

    cmd = [
        sys.executable, "-m", "ultralytics",
        "train",
        f"model={base_model}",
        f"data={dataset_yaml}",
        f"epochs={epochs}",
        f"batch={batch}",
        f"imgsz={img_size}",
        f"project={project_dir}",
        f"name={run_name}",
        "exist_ok=True",
        "verbose=False",
        "plots=True",
    ]

    log_line(job, "── YOLOv8 Training ──────────────────────────────────", loop)
    log_line(job, f"  Model    : {base_model}", loop)
    log_line(job, f"  Dataset  : {dataset_yaml}", loop)
    log_line(job, f"  Epochs   : {epochs}  Batch: {batch}  Img: {img_size}", loop)
    log_line(job, f"  Output   : {project_dir}/{run_name}", loop)
    log_line(job, "─────────────────────────────────────────────────────", loop)

    job.total = epochs
    job.progress = 0

    proc = subprocess.Popen(
        cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, bufsize=1,
    )

    results_rows: list[dict] = []

    for raw_line in proc.stdout:
        line = raw_line.rstrip()
        if not line:
            continue

        # Parse epoch progress lines: "      1/50     0G   0.032  ..."
        import re
        ep_match = re.match(r"\s+(\d+)/(\d+)\s+", line)
        if ep_match:
            current_ep = int(ep_match.group(1))
            total_ep = int(ep_match.group(2))
            job.progress = current_ep
            job.total = total_ep

        # Parse metric lines for live chart data
        if "box_loss" in line or "dfl_loss" in line or "mAP" in line.lower():
            emit(job.id, {"metric_line": line, "log": line, "progress": job.progress, "total": job.total}, loop)
        else:
            log_line(job, line, loop)

    proc.wait()

    if proc.returncode != 0:
        raise RuntimeError(f"Training process exited with code {proc.returncode}")

    # Locate output files
    run_dir = project_dir / run_name
    best_pt = run_dir / "weights" / "best.pt"
    last_pt = run_dir / "weights" / "last.pt"
    results_csv = run_dir / "results.csv"

    # Parse results.csv for final metrics
    metrics: dict = {}
    if results_csv.exists():
        import csv
        with open(results_csv) as f:
            rows = list(csv.DictReader(f))
            if rows:
                last = rows[-1]
                metrics = {k.strip(): v.strip() for k, v in last.items()}

    log_line(job, "── Training complete ─────────────────────────────────", loop)
    if best_pt.exists():
        log_line(job, f"  ✓ Best weights : {best_pt}", loop)
    if metrics:
        map50 = metrics.get("metrics/mAP50(B)", "?")
        map50_95 = metrics.get("metrics/mAP50-95(B)", "?")
        log_line(job, f"  mAP50={map50}  mAP50-95={map50_95}", loop)

    return {
        "run_dir": str(run_dir),
        "best_pt": str(best_pt) if best_pt.exists() else None,
        "last_pt": str(last_pt) if last_pt.exists() else None,
        "results_csv": str(results_csv) if results_csv.exists() else None,
        "metrics": metrics,
    }
