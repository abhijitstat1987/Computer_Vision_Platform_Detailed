"""
Model Manager — loads, registers, and auto-downloads AI models.
Supports multi-source fallback: Ultralytics GitHub → Hugging Face → CDN mirrors.

Two APIs:
  1. ModelManager class — used by main.py / inference_worker.py streaming pipeline
  2. Module-level functions (download_model, auto_init …) — used by infer_upload.py HTTP service
"""

import os
import shutil
import threading
import urllib.request
import logging
import torch
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from config import MODELS_PATH, CUDA_DEVICE, YOLO_INPUT_SIZE

logger = logging.getLogger(__name__)

try:
    from ultralytics import YOLO
    YOLO_AVAILABLE = True
except Exception:
    YOLO_AVAILABLE = False
    logger.warning("ultralytics not available — running in mock inference mode")


# ══════════════════════════════════════════════════════════════════════════════
# Model catalog — each entry has multiple download sources tried in order
# ══════════════════════════════════════════════════════════════════════════════

CATALOG: Dict[str, dict] = {
    "yolov8n": {
        "name":        "YOLOv8 Nano",
        "description": "Fast general object detection · 80 COCO classes · 6 MB",
        "filename":    "yolov8n.pt",
        "size_mb":     6.2,
        "type":        "yolo",
        "usecase_fit": ["ppe", "intrusion", "height", "fall", "nomotion", "barricade", "lifting"],
        "sources": [
            {"url": "https://github.com/ultralytics/assets/releases/download/v0.0.0/yolov8n.pt",
             "label": "Ultralytics GitHub (latest)"},
            {"url": "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8n.pt",
             "label": "Ultralytics GitHub v8.3"},
            {"url": "https://huggingface.co/Ultralytics/assets/resolve/main/yolov8n.pt",
             "label": "Hugging Face Mirror"},
        ],
    },
    "yolov8s": {
        "name":        "YOLOv8 Small",
        "description": "Better accuracy than Nano · 80 COCO classes · 22 MB",
        "filename":    "yolov8s.pt",
        "size_mb":     22.4,
        "type":        "yolo",
        "usecase_fit": ["ppe", "intrusion", "height", "fall", "nomotion", "barricade", "lifting"],
        "sources": [
            {"url": "https://github.com/ultralytics/assets/releases/download/v0.0.0/yolov8s.pt",
             "label": "Ultralytics GitHub (latest)"},
            {"url": "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8s.pt",
             "label": "Ultralytics GitHub v8.3"},
            {"url": "https://huggingface.co/Ultralytics/assets/resolve/main/yolov8s.pt",
             "label": "Hugging Face Mirror"},
        ],
    },
    "yolov8m": {
        "name":        "YOLOv8 Medium",
        "description": "High-accuracy general detection · 80 COCO classes · 50 MB",
        "filename":    "yolov8m.pt",
        "size_mb":     49.7,
        "type":        "yolo",
        "usecase_fit": ["ppe", "intrusion", "height", "fall", "nomotion", "barricade", "lifting"],
        "sources": [
            {"url": "https://github.com/ultralytics/assets/releases/download/v0.0.0/yolov8m.pt",
             "label": "Ultralytics GitHub (latest)"},
            {"url": "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8m.pt",
             "label": "Ultralytics GitHub v8.3"},
            {"url": "https://huggingface.co/Ultralytics/assets/resolve/main/yolov8m.pt",
             "label": "Hugging Face Mirror"},
        ],
    },
    "yolov8n-ppe": {
        "name":        "YOLOv8n PPE (fine-tuned)",
        "description": "Specialized for PPE: hardhat, vest, gloves, boots · 6 MB",
        "filename":    "yolov8n-ppe.pt",
        "size_mb":     6.5,
        "type":        "yolo",
        "usecase_fit": ["ppe"],
        "sources": [
            # keremberke models now require HF auth — set HF_TOKEN env var to use them
            {"url": "https://huggingface.co/keremberke/yolov8n-ppe-detection/resolve/main/best.pt",
             "label": "HuggingFace keremberke/yolov8n-ppe-detection (needs HF_TOKEN)",
             "hf_auth": True},
            {"url": "https://huggingface.co/keremberke/yolov8s-ppe-detection/resolve/main/best.pt",
             "label": "HuggingFace keremberke/yolov8s-ppe-detection (needs HF_TOKEN)",
             "hf_auth": True},
            # Public fallback: generic nano model still detects persons for PPE logic
            {"url": "https://github.com/ultralytics/assets/releases/download/v0.0.0/yolov8n.pt",
             "label": "Ultralytics yolov8n (public fallback — person detection for PPE)"},
            {"url": "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8n.pt",
             "label": "Ultralytics yolov8n v8.3 (public fallback)"},
        ],
    },
    "yolov8m-ppe": {
        "name":        "YOLOv8m PPE (fine-tuned)",
        "description": "High-accuracy PPE: hardhat, vest, gloves, boots · 50 MB",
        "filename":    "yolov8m-ppe.pt",
        "size_mb":     50.5,
        "type":        "yolo",
        "usecase_fit": ["ppe"],
        "sources": [
            # keremberke models now require HF auth — set HF_TOKEN env var to use them
            {"url": "https://huggingface.co/keremberke/yolov8m-ppe-detection/resolve/main/best.pt",
             "label": "HuggingFace keremberke/yolov8m-ppe-detection (needs HF_TOKEN)",
             "hf_auth": True},
            # Public fallback
            {"url": "https://github.com/ultralytics/assets/releases/download/v0.0.0/yolov8m.pt",
             "label": "Ultralytics yolov8m (public fallback — person detection for PPE)"},
            {"url": "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8m.pt",
             "label": "Ultralytics yolov8m v8.3 (public fallback)"},
        ],
    },
}

_DOWNLOAD_PRIORITY = ["yolov8n", "yolov8s", "yolov8m", "yolov8n-ppe", "yolov8m-ppe"]

# ── Runtime state ──────────────────────────────────────────────────────────────
_lock      = threading.Lock()
_progress: Dict[str, dict] = {}   # model_id → {status, pct, bytes_done, total, source, error}
_loaded:   Dict[str, Any]  = {}   # model_id → YOLO object
_hf_token: str = os.getenv("HF_TOKEN", "")   # runtime-settable; survives process restart via env


def set_hf_token(token: str) -> None:
    global _hf_token
    _hf_token = token.strip()
    os.environ["HF_TOKEN"] = _hf_token   # persist in process env so subprocesses also see it
    logger.info(f"[model_manager] HF token updated (length={len(_hf_token)})")


def get_hf_token_status() -> dict:
    t = _hf_token
    return {
        "set":    bool(t),
        "prefix": (t[:8] + "…") if len(t) > 8 else ("" if not t else t),
    }


# ── Path helpers ───────────────────────────────────────────────────────────────

def _base_dir() -> Path:
    d = Path(MODELS_PATH) if os.path.isabs(MODELS_PATH) else Path(__file__).parent / "models"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _pt_path(model_id: str) -> Path:
    return _base_dir() / CATALOG[model_id]["filename"]


def _on_disk(model_id: str) -> bool:
    return model_id in CATALOG and _pt_path(model_id).exists()


def _mb(path: Path) -> float:
    return round(path.stat().st_size / 1_000_000, 1) if path.exists() else 0.0


# ── Status ─────────────────────────────────────────────────────────────────────

def get_status(model_id: str) -> dict:
    spec = CATALOG.get(model_id)
    if not spec:
        return {"id": model_id, "status": "unknown"}

    path   = _pt_path(model_id)
    exists = path.exists()

    with _lock:
        prog = dict(_progress.get(model_id, {}))

    if prog.get("status") == "downloading":
        status = "downloading"
    elif model_id in _loaded:
        status = "loaded"
    elif prog.get("status") == "failed":
        status = "failed"
    elif exists:
        status = "cached"
    else:
        status = "not_downloaded"

    return {
        "id":                model_id,
        "name":              spec["name"],
        "description":       spec["description"],
        "filename":          spec["filename"],
        "size_mb":           spec["size_mb"],
        "type":              spec["type"],
        "usecase_fit":       spec["usecase_fit"],
        "sources_count":     len(spec["sources"]),
        "sources":           spec["sources"],
        "status":            status,
        "file_exists":       exists,
        "file_size_mb":      _mb(path),
        "download_progress": prog.get("pct", 100 if exists else 0),
        "download_source":   prog.get("source", ""),
        "error":             prog.get("error"),
    }


def list_all() -> List[dict]:
    catalog_entries = [get_status(mid) for mid in CATALOG]
    # Also surface any .pt files on disk that are not in the catalog
    known_filenames = {s["filename"] for s in CATALOG.values()}
    for p in sorted(_base_dir().glob("*.pt")):
        if p.name not in known_filenames:
            custom_id = f"custom:{p.name}"
            size_mb   = round(p.stat().st_size / 1_000_000, 1)
            is_loaded = custom_id in _loaded
            catalog_entries.append({
                "id":                custom_id,
                "name":              p.stem,
                "description":       f"Custom model on disk · {size_mb} MB",
                "filename":          p.name,
                "size_mb":           size_mb,
                "type":              "yolo",
                "usecase_fit":       [],
                "sources_count":     0,
                "sources":           [],
                "status":            "loaded" if is_loaded else "cached",
                "file_exists":       True,
                "file_size_mb":      size_mb,
                "download_progress": 100,
                "download_source":   "custom",
                "error":             None,
            })
    return catalog_entries


def scan_disk() -> dict:
    """Scan models dir; return known IDs present + any unknown .pt files."""
    known   = [mid for mid in CATALOG if _on_disk(mid)]
    unknown = [
        p.name for p in _base_dir().glob("*.pt")
        if p.name not in {s["filename"] for s in CATALOG.values()}
    ]
    return {"known": known, "unknown": unknown}


def load_model_file(filename: str) -> Tuple[Any, Optional[str]]:
    """Load any .pt file from the models dir by filename (for custom/hub downloads)."""
    path = _base_dir() / filename
    if not path.exists():
        return None, f"File not found in models dir: {filename}"
    if not YOLO_AVAILABLE:
        return None, "ultralytics not installed. Run: pip install ultralytics"
    custom_id = f"custom:{filename}"
    if custom_id in _loaded:
        return _loaded[custom_id], None
    try:
        import numpy as np
        logger.info(f"[model_manager] Loading custom model {filename} …")
        m = YOLO(str(path))
        m(np.zeros((64, 64, 3), dtype=np.uint8), verbose=False)
        with _lock:
            _loaded[custom_id] = m
        logger.info(f"[model_manager] {filename} ready — device: {m.device}")
        return m, None
    except Exception as exc:
        return None, str(exc)


# ── Download ───────────────────────────────────────────────────────────────────

def _download_worker(model_id: str) -> None:
    spec     = CATALOG[model_id]
    dest     = _pt_path(model_id)
    tmp      = dest.with_suffix(".tmp")
    hf_token = _hf_token or os.getenv("HF_TOKEN", "")

    last_err = "no sources defined"
    for src in spec["sources"]:
        url, label = src["url"], src["label"]
        needs_auth = src.get("hf_auth", False)

        # Skip auth-gated sources if no HF token configured
        if needs_auth and not hf_token:
            last_err = "HF_TOKEN not set — skipping gated source. Set HF_TOKEN env var to use keremberke models."
            logger.info(f"[model_manager] {model_id}: skipping {label} (no HF_TOKEN)")
            continue

        logger.info(f"[model_manager] {model_id}: trying {label}")

        with _lock:
            _progress[model_id].update(status="downloading", pct=0, source=label, error=None)

        headers = {"User-Agent": "VisionNxt-ModelManager/1.0"}
        if needs_auth and hf_token:
            headers["Authorization"] = f"Bearer {hf_token}"

        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=180) as resp:
                total = int(resp.headers.get("Content-Length", 0))
                done  = 0
                with open(tmp, "wb") as f:
                    while True:
                        chunk = resp.read(65_536)
                        if not chunk:
                            break
                        f.write(chunk)
                        done += len(chunk)
                        pct  = int(done * 100 / total) if total else min(done // 65536, 99)
                        with _lock:
                            _progress[model_id].update(pct=pct, bytes_done=done, total=total)

            # Sanity-check: .pt files are at least 1 MB
            size = tmp.stat().st_size if tmp.exists() else 0
            if size < 1_000_000:
                raise ValueError(f"Downloaded file too small ({size} bytes) — likely an error page")

            shutil.move(str(tmp), str(dest))
            with _lock:
                _progress[model_id].update(status="done", pct=100, error=None)
            logger.info(f"[model_manager] {model_id}: saved {_mb(dest)} MB from {label}")
            return   # success

        except Exception as exc:
            last_err = str(exc)
            logger.warning(f"[model_manager] {model_id}: source failed ({label}): {exc}")
            if tmp.exists():
                tmp.unlink(missing_ok=True)

    # All sources failed
    with _lock:
        _progress[model_id].update(status="failed", pct=0, error=last_err)
    logger.error(f"[model_manager] {model_id}: all sources exhausted — {last_err}")


def download_model(model_id: str) -> dict:
    if model_id not in CATALOG:
        return {"success": False, "error": f"Unknown model '{model_id}'"}

    if _on_disk(model_id):
        return {"success": True, "message": "Already on disk", "status": "cached"}

    with _lock:
        if _progress.get(model_id, {}).get("status") == "downloading":
            return {"success": True, "message": "Already downloading", "status": "downloading"}
        _progress[model_id] = {"status": "downloading", "pct": 0, "source": "", "error": None}

    t = threading.Thread(target=_download_worker, args=(model_id,), daemon=True)
    t.start()
    return {
        "success": True,
        "message": f"Download started for {CATALOG[model_id]['name']}",
        "status":  "downloading",
        "model_id": model_id,
    }


# ── Load into memory ───────────────────────────────────────────────────────────

def load_model(model_id: str) -> Tuple[Any, Optional[str]]:
    """Load model from disk into memory. Returns (model_object, error_msg)."""
    if model_id in _loaded:
        return _loaded[model_id], None

    if not _on_disk(model_id):
        return None, "Model file not found on disk. Download it first."

    if not YOLO_AVAILABLE:
        return None, "ultralytics not installed. Run: pip install ultralytics"

    try:
        import numpy as np
        logger.info(f"[model_manager] Loading {model_id} …")
        m = YOLO(str(_pt_path(model_id)))
        m(np.zeros((64, 64, 3), dtype=np.uint8), verbose=False)   # warm-up
        with _lock:
            _loaded[model_id] = m
        logger.info(f"[model_manager] {model_id} ready — device: {m.device}")
        return m, None
    except Exception as exc:
        return None, str(exc)


def unload_model(model_id: str) -> None:
    with _lock:
        _loaded.pop(model_id, None)


# ── Auto-init (called at service startup) ─────────────────────────────────────

def auto_init() -> Tuple[Any, Optional[str]]:
    """
    Scans models dir for any existing .pt file (priority order).
    If one is found, loads it and returns (model, model_id).
    If none found, starts background download of yolov8n and returns (None, None).
    """
    for mid in _DOWNLOAD_PRIORITY:
        if _on_disk(mid):
            m, err = load_model(mid)
            if m:
                return m, mid
            logger.warning(f"[model_manager] Could not load {mid}: {err}")

    logger.info("[model_manager] No model on disk — auto-downloading yolov8n …")
    download_model("yolov8n")
    return None, None


# ══════════════════════════════════════════════════════════════════════════════
# ModelManager class — used by main.py / inference_worker.py (streaming pipeline)
# ══════════════════════════════════════════════════════════════════════════════

class ModelManager:
    def __init__(self, device: str = CUDA_DEVICE):
        self.device = device
        self.models: Dict[str, object] = {}
        self.model_configs: Dict[str, dict] = {}

    def load_model(self, usecase: str, model_path: str, imgsz: int = YOLO_INPUT_SIZE):
        if usecase in self.models:
            return

        if not os.path.exists(model_path):
            logger.warning(f"Model file not found: {model_path} — {usecase} will use mock detections")
            self.models[usecase] = None
            return

        if not YOLO_AVAILABLE:
            self.models[usecase] = None
            return

        try:
            model = YOLO(model_path)
            model.to(self.device)
            dummy = torch.zeros(1, 3, imgsz, imgsz).to(self.device)
            for _ in range(3):
                model.predict(dummy, verbose=False)
            self.models[usecase] = model
            self.model_configs[usecase] = {"imgsz": imgsz, "path": model_path}
            logger.info(f"Loaded model for {usecase} on {self.device}")
        except Exception as exc:
            logger.error(f"Failed to load model for {usecase}: {exc}")
            self.models[usecase] = None

    def unload_model(self, usecase: str):
        if usecase in self.models:
            del self.models[usecase]
            if torch.cuda.is_available():
                torch.cuda.empty_cache()

    def infer(self, usecase: str, frame, conf: float = 0.5, iou: float = 0.45) -> List[dict]:
        model = self.models.get(usecase)
        if model is None:
            return []
        try:
            results = model.predict(frame, conf=conf, iou=iou, verbose=False, device=self.device)
            detections = []
            for r in results:
                for box in r.boxes:
                    detections.append({
                        "x": float(box.xywh[0][0]),
                        "y": float(box.xywh[0][1]),
                        "w": float(box.xywh[0][2]),
                        "h": float(box.xywh[0][3]),
                        "conf": float(box.conf[0]),
                        "class_id": int(box.cls[0]),
                        "class_name": r.names[int(box.cls[0])],
                    })
            return detections
        except Exception as exc:
            logger.error(f"Inference error for {usecase}: {exc}")
            return []

    def load_from_registry(self, enabled_usecases: List[str], registry: Dict[str, str]):
        for uc in enabled_usecases:
            path = registry.get(uc, os.path.join(MODELS_PATH, uc, f"{uc}.pt"))
            self.load_model(uc, path)

    def get_loaded(self) -> List[str]:
        return [uc for uc, m in self.models.items() if m is not None]

    def memory_summary(self) -> dict:
        if torch.cuda.is_available():
            return {
                "allocated_gb": torch.cuda.memory_allocated() / 1e9,
                "reserved_gb": torch.cuda.memory_reserved() / 1e9,
                "device": self.device,
            }
        return {"device": "cpu"}
