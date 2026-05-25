"""
VisionNxt Inference Upload Service  —  port 5001

POST  /infer                      — upload file + usecase_type → detections + violations
GET   /health                     — health / model status
GET   /usecases                   — list supported usecase types

GET   /models                     — list all models in catalog with download status
GET   /models/{model_id}/status   — single model status + download progress
POST  /models/download/{model_id} — trigger background download from multi-source fallback
POST  /models/load/{model_id}     — load a cached model into memory & make it active
POST  /models/scan                — scan models/ dir for any .pt files
DELETE /models/{model_id}         — remove model file from disk
"""

import os
import time
import uuid
import tempfile
import hashlib
import random
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uvicorn
import numpy as np

# ── Request models ─────────────────────────────────────────────────────────────
class TokenRequest(BaseModel):
    token: str

class HubChatRequest(BaseModel):
    message: str

class HubDownloadUrlRequest(BaseModel):
    url: str
    save_as: str

class HubDownloadImagesRequest(BaseModel):
    dataset_id: str
    n: int = 20

import model_manager   # our multi-source download + registry module
import model_hub       # LLM-assisted multi-source model/dataset discovery

# ── Startup: find or download a model ─────────────────────────────────────────
MOCK_MODE   = os.getenv("MOCK_INFERENCE", "false").lower() == "true"
YOLO_MODEL  = None
ACTIVE_MODEL_ID: Optional[str] = None

if not MOCK_MODE:
    try:
        YOLO_MODEL, ACTIVE_MODEL_ID = model_manager.auto_init()
        if YOLO_MODEL is None:
            print("[infer_upload] No model loaded yet — yolov8n download in progress; running MOCK until ready")
            MOCK_MODE = True
        else:
            print(f"[infer_upload] Active model: {ACTIVE_MODEL_ID} — device: {YOLO_MODEL.device}")
    except Exception as exc:
        print(f"[infer_upload] Model init failed ({exc}), switching to MOCK mode")
        MOCK_MODE = True

# ── Usecase config ─────────────────────────────────────────────────────────────
USECASES = {
    "ppe":       {"subtypes": ["no_helmet", "no_jacket", "no_shoe"],                    "severity": "HIGH",     "trigger": ["person"]},
    "intrusion": {"subtypes": ["confined_space_entry", "excavation_crossing"],          "severity": "CRITICAL", "trigger": ["person"]},
    "fire":      {"subtypes": ["fire_visible", "smoke_detected"],                       "severity": "CRITICAL", "trigger": ["fire", "smoke", "person"]},
    "height":    {"subtypes": ["scaffold_safety", "harness_compliance", "ladder_safety"], "severity": "HIGH",   "trigger": ["person"]},
    "fall":      {"subtypes": ["person_fallen"],                                        "severity": "CRITICAL", "trigger": ["person"]},
    "nomotion":  {"subtypes": ["unconscious_worker"],                                   "severity": "CRITICAL", "trigger": ["person"]},
    "barricade": {"subtypes": ["excavation_unprotected", "floor_opening"],              "severity": "HIGH",     "trigger": ["person", "car", "truck"]},
    "lifting":   {"subtypes": ["lift_zone_intrusion", "path_obstruction"],              "severity": "HIGH",     "trigger": ["person", "truck"]},
    "tamper":    {"subtypes": ["blocked_lens", "camera_moved"],                         "severity": "MEDIUM",   "trigger": []},
}

COCO_NAMES = [
    "person","bicycle","car","motorcycle","airplane","bus","train","truck","boat",
    "traffic light","fire hydrant","stop sign","parking meter","bench","bird","cat",
    "dog","horse","sheep","cow","elephant","bear","zebra","giraffe","backpack",
    "umbrella","handbag","tie","suitcase","frisbee","skis","snowboard","sports ball",
    "kite","baseball bat","baseball glove","skateboard","surfboard","tennis racket",
    "bottle","wine glass","cup","fork","knife","spoon","bowl","banana","apple",
    "sandwich","orange","broccoli","carrot","hot dog","pizza","donut","cake","chair",
    "couch","potted plant","bed","dining table","toilet","tv","laptop","mouse",
    "remote","keyboard","cell phone","microwave","oven","toaster","sink","refrigerator",
    "book","clock","vase","scissors","teddy bear","hair drier","toothbrush",
]

app = FastAPI(title="VisionNxt Inference Upload Service", version="2.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# ── Frame helpers ──────────────────────────────────────────────────────────────

def _analyse_frame(img: np.ndarray) -> dict:
    gray = img.mean(axis=2) if img.ndim == 3 else img
    return {
        "brightness": float(gray.mean()),
        "std":        float(gray.std()),
        "is_dark":    float(gray.mean()) < 15,
        "is_uniform": float(gray.std()) < 6,
    }


def _mock_infer(img: np.ndarray, usecase_type: str) -> list:
    cfg  = USECASES.get(usecase_type, USECASES["ppe"])
    seed = int(hashlib.md5(img.tobytes()[:2048]).hexdigest(), 16) % 10000

    if usecase_type == "tamper":
        stats = _analyse_frame(img)
        if stats["is_dark"] or stats["is_uniform"]:
            return [{"class": "tamper", "confidence": 0.91, "bbox": [0, 0, 1, 1],
                     "violation": True, "subType": "blocked_lens"}]
        return []

    if usecase_type == "fire":
        red_pct = float((img[:, :, 0].astype(float) > img[:, :, 2].astype(float) * 1.5).mean())
        if red_pct > 0.12:
            return [{"class": "fire", "confidence": round(0.7 + red_pct * 0.5, 2),
                     "bbox": [0.1, 0.1, 0.9, 0.9], "violation": True, "subType": "fire_visible"}]

    rng = random.Random(seed)
    n   = rng.randint(1, 3)
    results = []
    for _ in range(n):
        x1 = round(rng.uniform(0.05, 0.55), 3)
        y1 = round(rng.uniform(0.05, 0.45), 3)
        x2 = round(min(x1 + rng.uniform(0.15, 0.35), 0.98), 3)
        y2 = round(min(y1 + rng.uniform(0.30, 0.55), 0.98), 3)
        results.append({
            "class":      "person",
            "confidence": round(rng.uniform(0.62, 0.95), 3),
            "bbox":       [x1, y1, x2, y2],
            "violation":  True,
            "subType":    rng.choice(cfg["subtypes"]),
        })
    return results


# PPE-specialized model class → violation mapping (keremberke + similar models)
_PPE_VIOLATION_MAP = {
    "NO-Hardhat":     "no_helmet",
    "NO-Safety Vest": "no_jacket",
    "NO-Mask":        "no_mask",
    "NO-Boots":       "no_shoe",
    "NO-Gloves":      "no_glove",
    "no_helmet":      "no_helmet",
    "no_vest":        "no_jacket",
    "no_jacket":      "no_jacket",
    "no_shoe":        "no_shoe",
    "no_hardhat":     "no_helmet",
}
_PPE_COMPLIANT_CLASSES = {
    "Hardhat", "Safety Vest", "Mask", "Boots", "Gloves",
    "hardhat", "vest", "mask", "boots", "gloves",
}


def _model_class_names() -> set:
    """Return the set of class names the active model knows."""
    if YOLO_MODEL is None:
        return set()
    try:
        return set(YOLO_MODEL.names.values())
    except Exception:
        return set()


def _yolo_infer(img: np.ndarray, usecase_type: str) -> list:
    global YOLO_MODEL
    cfg = USECASES[usecase_type]

    if usecase_type == "tamper":
        stats = _analyse_frame(img)
        if stats["is_dark"] or stats["is_uniform"]:
            return [{"class": "tamper", "confidence": 0.93, "bbox": [0, 0, 1, 1],
                     "violation": True, "subType": cfg["subtypes"][0]}]
        return []

    if usecase_type == "fire":
        red_pct = float((img[:, :, 0].astype(float) > img[:, :, 2].astype(float) * 1.5).mean())
        if red_pct > 0.12:
            return [{"class": "fire", "confidence": round(min(0.6 + red_pct * 2, 0.97), 2),
                     "bbox": [0.05, 0.05, 0.95, 0.95], "violation": True, "subType": "fire_visible"}]

    results_yolo = YOLO_MODEL(img, verbose=False, conf=0.35)
    detections   = []

    # Detect whether this is a PPE-specialized model or a generic COCO model
    model_classes   = _model_class_names()
    is_ppe_model    = bool(model_classes & set(_PPE_VIOLATION_MAP.keys()))

    if usecase_type == "ppe" and is_ppe_model:
        # ── PPE-specialized model (keremberke / similar) ──────────────────────
        # These models output classes like "Hardhat", "NO-Hardhat", "Safety Vest" etc.
        for r in results_yolo:
            for box in r.boxes:
                cls_name        = r.names[int(box.cls[0])]
                conf            = float(box.conf[0])
                x1, y1, x2, y2 = (float(v) for v in box.xyxyn[0])
                is_violation    = cls_name in _PPE_VIOLATION_MAP
                subtype         = _PPE_VIOLATION_MAP.get(
                    cls_name,
                    cls_name.lower().replace(' ', '_').replace('-', '_')
                )
                detections.append({
                    "class":      cls_name,
                    "confidence": round(conf, 3),
                    "bbox":       [round(x1, 3), round(y1, 3), round(x2, 3), round(y2, 3)],
                    "violation":  is_violation,
                    "subType":    subtype,
                })

    elif usecase_type == "ppe" and not is_ppe_model:
        # ── Generic COCO model — cannot determine PPE compliance ──────────────
        # Detect persons but mark as non-violation with a warning subType
        for r in results_yolo:
            for box in r.boxes:
                cls_idx  = int(box.cls[0])
                cls_name = COCO_NAMES[cls_idx] if cls_idx < len(COCO_NAMES) else "unknown"
                if cls_name != "person":
                    continue
                conf            = float(box.conf[0])
                x1, y1, x2, y2 = (float(v) for v in box.xyxyn[0])
                detections.append({
                    "class":      "person",
                    "confidence": round(conf, 3),
                    "bbox":       [round(x1, 3), round(y1, 3), round(x2, 3), round(y2, 3)],
                    "violation":  False,
                    "subType":    "person_detected",
                })

    else:
        # ── Other use cases — trigger-class based detection ───────────────────
        trigger_set = set(cfg["trigger"])
        for r in results_yolo:
            for box in r.boxes:
                cls_idx  = int(box.cls[0])
                cls_name = r.names[int(box.cls[0])] if not is_ppe_model else (
                    COCO_NAMES[cls_idx] if cls_idx < len(COCO_NAMES) else "unknown"
                )
                if cls_name not in trigger_set:
                    continue
                conf            = float(box.conf[0])
                x1, y1, x2, y2 = (float(v) for v in box.xyxyn[0])
                is_violation    = True
                subtype         = cfg["subtypes"][0]

                if usecase_type == "fall":
                    aspect       = (x2 - x1) / max(y2 - y1, 0.01)
                    is_violation = aspect > 1.4
                    subtype      = "person_fallen"
                elif usecase_type == "nomotion":
                    subtype = "unconscious_worker"

                detections.append({
                    "class":      cls_name,
                    "confidence": round(conf, 3),
                    "bbox":       [round(x1, 3), round(y1, 3), round(x2, 3), round(y2, 3)],
                    "violation":  is_violation,
                    "subType":    subtype,
                })

    return detections


def _extract_frame(path: str) -> Optional[np.ndarray]:
    try:
        import cv2
        cap   = cv2.VideoCapture(path)
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        cap.set(cv2.CAP_PROP_POS_FRAMES, max(0, total // 4))
        ok, frame = cap.read()
        cap.release()
        return frame if ok else None
    except Exception:
        return None


# ══════════════════════════════════════════════════════════════════════════════
# Standard inference routes
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/health")
def health():
    return {
        "status":       "ok",
        "mockMode":     MOCK_MODE,
        "model":        ACTIVE_MODEL_ID or "none",
        "modelLoaded":  YOLO_MODEL is not None,
        "modelsOnDisk": model_manager.scan_disk()["known"],
    }


@app.get("/usecases")
def list_usecases():
    return [{"id": k, "subtypes": v["subtypes"], "severity": v["severity"]}
            for k, v in USECASES.items()]


@app.post("/infer")
async def infer(
    file:           UploadFile = File(...),
    usecase_type:   str        = Form("ppe"),
    confidence_min: float      = Form(0.4),
):
    global YOLO_MODEL, ACTIVE_MODEL_ID, MOCK_MODE

    if usecase_type not in USECASES:
        raise HTTPException(400, f"Unknown usecase '{usecase_type}'. Choose: {list(USECASES)}")

    content = await file.read()
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 50 MB)")

    # If a model finished downloading since startup, reload it now
    if MOCK_MODE and not YOLO_MODEL:
        scan = model_manager.scan_disk()
        if scan["known"]:
            m, mid = model_manager.auto_init()
            if m:
                YOLO_MODEL       = m
                ACTIVE_MODEL_ID  = mid
                MOCK_MODE        = False

    is_video = file.content_type and file.content_type.startswith("video/")
    img: Optional[np.ndarray] = None

    if is_video:
        with tempfile.NamedTemporaryFile(suffix=Path(file.filename or "v.mp4").suffix, delete=False) as tmp:
            tmp.write(content)
            tmp_path = tmp.name
        try:
            img = _extract_frame(tmp_path)
        finally:
            os.unlink(tmp_path)
    else:
        try:
            import cv2
            arr = np.frombuffer(content, np.uint8)
            img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        except Exception:
            pass

    if img is None:
        try:
            from PIL import Image
            import io
            pil = Image.open(io.BytesIO(content)).convert("RGB")
            img = np.array(pil)[:, :, ::-1]
        except Exception:
            raise HTTPException(422, "Could not decode file as image or video")

    h, w = img.shape[:2]
    t0   = time.perf_counter()

    detections = _mock_infer(img, usecase_type) if MOCK_MODE else _yolo_infer(img, usecase_type)
    detections = [d for d in detections if d["confidence"] >= confidence_min]
    violations = [d for d in detections if d.get("violation")]
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)

    severity = USECASES[usecase_type]["severity"] if violations else None
    sub_type = violations[0]["subType"] if violations else None

    # Warn when generic COCO model is used for PPE — it can't detect compliance
    warning = None
    if not MOCK_MODE and usecase_type == "ppe":
        model_classes = _model_class_names()
        is_ppe_model  = bool(model_classes & set(_PPE_VIOLATION_MAP.keys()))
        if not is_ppe_model:
            warning = (
                f"Active model '{ACTIVE_MODEL_ID}' is a general object detector — "
                "it cannot assess PPE compliance. Load a PPE-specific model (e.g. yolov8m-ppe) "
                "from the Model Registry for accurate results."
            )

    return {
        "usecaseType":       usecase_type,
        "subType":           sub_type,
        "severity":          severity,
        "violationDetected": len(violations) > 0,
        "confidence":        round(max((d["confidence"] for d in violations), default=0), 3),
        "detections":        detections,
        "imageWidth":        w,
        "imageHeight":       h,
        "inferenceMs":       elapsed_ms,
        "mockMode":          MOCK_MODE,
        "activeModel":       ACTIVE_MODEL_ID,
        "fileType":          "video" if is_video else "image",
        "warning":           warning,
    }


# ══════════════════════════════════════════════════════════════════════════════
# Model management routes
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/models")
def list_models():
    """List all models in catalog with download status and progress."""
    return model_manager.list_all()


@app.get("/models/{model_id}/status")
def model_status(model_id: str):
    if model_id not in model_manager.CATALOG:
        raise HTTPException(404, f"Unknown model '{model_id}'")
    return model_manager.get_status(model_id)


@app.post("/models/download/{model_id}")
def trigger_download(model_id: str):
    """Start background download from multi-source fallback list."""
    result = model_manager.download_model(model_id)
    if not result["success"]:
        raise HTTPException(400, result["error"])
    return result


@app.post("/models/load-file/{filename}")
def activate_model_file(filename: str):
    """Load any custom .pt file from models dir and make it the active inference model."""
    global YOLO_MODEL, ACTIVE_MODEL_ID, MOCK_MODE

    m, err = model_manager.load_model_file(filename)
    if err:
        raise HTTPException(400, err)

    YOLO_MODEL      = m
    ACTIVE_MODEL_ID = f"custom:{filename}"
    MOCK_MODE       = False

    return {
        "success": True,
        "model":   f"custom:{filename}",
        "name":    filename,
        "message": f"{filename} is now active",
        "device":  str(m.device) if hasattr(m, "device") else "cpu",
    }


@app.post("/models/load/{model_id}")
def activate_model(model_id: str):
    """Load a cached model into memory and make it the active inference model."""
    global YOLO_MODEL, ACTIVE_MODEL_ID, MOCK_MODE

    m, err = model_manager.load_model(model_id)
    if err:
        raise HTTPException(400, err)

    YOLO_MODEL      = m
    ACTIVE_MODEL_ID = model_id
    MOCK_MODE       = False

    return {
        "success":     True,
        "model":       model_id,
        "name":        model_manager.CATALOG[model_id]["name"],
        "message":     f"{model_id} is now active",
        "device":      str(m.device) if hasattr(m, "device") else "cpu",
    }


@app.post("/models/scan")
def scan_models():
    """Scan models/ directory for .pt files and return what was found."""
    result = model_manager.scan_disk()
    return {
        "found_known":   result["known"],
        "found_unknown": result["unknown"],
        "count":         len(result["known"]),
        "message":       f"Found {len(result['known'])} known models, {len(result['unknown'])} unrecognised .pt files",
    }


@app.delete("/models/delete-file/{filename}")
def delete_model_file(filename: str):
    """Remove a custom model file from disk."""
    path = model_manager._base_dir() / filename
    if not path.exists():
        raise HTTPException(404, f"File not found: {filename}")

    custom_id = f"custom:{filename}"
    model_manager.unload_model(custom_id)
    path.unlink()

    global YOLO_MODEL, ACTIVE_MODEL_ID, MOCK_MODE
    if ACTIVE_MODEL_ID == custom_id:
        YOLO_MODEL      = None
        ACTIVE_MODEL_ID = None
        MOCK_MODE       = True

    return {"success": True, "message": f"{filename} removed from disk"}


@app.delete("/models/{model_id}")
def delete_model(model_id: str):
    """Remove model file from disk (keeps it in catalog so it can be re-downloaded)."""
    if model_id not in model_manager.CATALOG:
        raise HTTPException(404, f"Unknown model '{model_id}'")

    path = model_manager._pt_path(model_id)
    if not path.exists():
        raise HTTPException(404, "Model file not on disk")

    model_manager.unload_model(model_id)
    path.unlink()

    global YOLO_MODEL, ACTIVE_MODEL_ID, MOCK_MODE
    if ACTIVE_MODEL_ID == model_id:
        YOLO_MODEL      = None
        ACTIVE_MODEL_ID = None
        MOCK_MODE       = True

    return {"success": True, "message": f"{model_id} removed from disk"}


# ══════════════════════════════════════════════════════════════════════════════
# Settings routes
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/settings")
def get_settings():
    """Return current runtime settings (non-sensitive parts)."""
    return {
        "hf_token": model_manager.get_hf_token_status(),
        "mock_mode": MOCK_MODE,
        "active_model": ACTIVE_MODEL_ID,
    }


@app.post("/settings/hf-token")
def save_hf_token(req: TokenRequest):
    """Set HuggingFace token at runtime — no restart needed."""
    model_manager.set_hf_token(req.token)
    status = model_manager.get_hf_token_status()
    return {"success": True, "token_set": status["set"], "prefix": status["prefix"]}


@app.delete("/settings/hf-token")
def clear_hf_token():
    """Clear the stored HuggingFace token."""
    model_manager.set_hf_token("")
    return {"success": True, "token_set": False}


# ══════════════════════════════════════════════════════════════════════════════
# Model Hub routes — LLM-assisted multi-source discovery
# ══════════════════════════════════════════════════════════════════════════════



@app.post("/hub/chat")
def hub_chat(req: HubChatRequest):
    """
    Natural-language model/dataset discovery.
    Send a message like 'find me a PPE detection model' or
    'download annotated fire images from HuggingFace'.
    Returns structured results: models, datasets, annotated_image_links.
    """
    try:
        return model_hub.handle_chat(req.message)
    except Exception as exc:
        raise HTTPException(500, str(exc))


@app.get("/hub/search/models")
def hub_search_models(q: str):
    """Search HuggingFace + GitHub for .pt / YOLO models matching query."""
    try:
        hf   = model_hub.search_hf_models(q, limit=10)
        gh   = model_hub.search_github(q, limit=6)
        return {"hf_models": hf, "github_repos": gh, "query": q}
    except Exception as exc:
        raise HTTPException(500, str(exc))


@app.get("/hub/search/datasets")
def hub_search_datasets(q: str):
    """Search HuggingFace datasets + Roboflow + Kaggle for annotated datasets."""
    try:
        hf       = model_hub.search_hf_datasets(q, limit=8)
        roboflow = model_hub.get_roboflow_links(q)
        kaggle   = model_hub.get_kaggle_links(q)
        return {"hf_datasets": hf, "roboflow": roboflow, "kaggle": kaggle, "query": q}
    except Exception as exc:
        raise HTTPException(500, str(exc))


@app.post("/hub/download-url")
def hub_download_url(req: HubDownloadUrlRequest):
    """Download a model from any direct URL and register it in the models/ dir."""
    try:
        result = model_hub.download_from_url(req.url, req.save_as)
        return result
    except Exception as exc:
        raise HTTPException(500, str(exc))


@app.post("/hub/download-images")
def hub_download_images(req: HubDownloadImagesRequest):
    """Download sample images from a HuggingFace dataset (for local testing)."""
    try:
        paths = model_hub.download_hf_dataset_images(req.dataset_id, req.n)
        return {"saved": paths, "count": len(paths), "dataset_id": req.dataset_id}
    except Exception as exc:
        raise HTTPException(500, str(exc))


# ── Start ──────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    port = int(os.getenv("INFER_PORT", "5001"))
    print(f"[infer_upload] Starting on port {port} — mock={MOCK_MODE}")
    uvicorn.run("infer_upload:app", host="0.0.0.0", port=port, reload=False)
