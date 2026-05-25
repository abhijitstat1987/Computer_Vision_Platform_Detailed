"""
COCO + ImageNet (HuggingFace) dataset downloader.
Runs in a thread pool. Persists images + YOLO-format labels.
Progress is pushed to the job queue via loop.call_soon_threadsafe().
"""
from __future__ import annotations
import asyncio
import json
import os
import shutil
import urllib.request
import zipfile
from pathlib import Path
from typing import Optional

import requests
import yaml

from jobs import Job, log_line, emit

COCO_ANN_URL = "http://images.cocodataset.org/annotations/annotations_trainval2017.zip"
COCO_ANN_VAL_ONLY = "http://images.cocodataset.org/annotations/annotations_val2017.zip"

# ── Helpers ───────────────────────────────────────────────────────────────────

def _ensure_dir(p: Path) -> Path:
    p.mkdir(parents=True, exist_ok=True)
    return p


def _download_file(url: str, dest: Path, job: Job, loop, desc: str = "") -> None:
    resp = requests.get(url, stream=True, timeout=60)
    resp.raise_for_status()
    total = int(resp.headers.get("content-length", 0))
    downloaded = 0
    with open(dest, "wb") as f:
        for chunk in resp.iter_content(chunk_size=65536):
            if chunk:
                f.write(chunk)
                downloaded += len(chunk)
                if total:
                    pct = int(downloaded * 100 / total)
                    emit(job.id, {"log": f"  {desc} {pct}%…", "progress": pct, "total": 100}, loop)


# ── COCO ──────────────────────────────────────────────────────────────────────

def _ensure_coco_annotations(cache_dir: Path, split: str, job: Job, loop) -> dict:
    """Download and cache COCO annotation JSON. Returns parsed JSON."""
    ann_file = cache_dir / f"instances_{split}2017.json"
    if ann_file.exists():
        log_line(job, f"  ✓ COCO annotations cached ({ann_file.name})", loop)
        with open(ann_file) as f:
            return json.load(f)

    log_line(job, "  Downloading COCO 2017 annotations (~25 MB)…", loop)
    _ensure_dir(cache_dir)

    zip_path = cache_dir / "annotations.zip"
    url = COCO_ANN_VAL_ONLY if split == "val" else COCO_ANN_URL
    _download_file(url, zip_path, job, loop, "Annotations zip")

    log_line(job, "  Extracting annotations…", loop)
    with zipfile.ZipFile(zip_path) as zf:
        zf.extractall(cache_dir)
    zip_path.unlink(missing_ok=True)

    # Move nested annotations/instances_*.json up one level
    nested = cache_dir / "annotations" / f"instances_{split}2017.json"
    if nested.exists():
        shutil.move(str(nested), str(ann_file))
    nested_dir = cache_dir / "annotations"
    if nested_dir.exists():
        shutil.rmtree(nested_dir, ignore_errors=True)

    log_line(job, "  ✓ COCO annotations ready", loop)
    with open(ann_file) as f:
        return json.load(f)


def _coco_bbox_to_yolo(bbox: list, img_w: int, img_h: int) -> tuple:
    """Convert COCO [x, y, w, h] (absolute) to YOLO [xc, yc, w, h] (normalised)."""
    x, y, w, h = bbox
    xc = (x + w / 2) / img_w
    yc = (y + h / 2) / img_h
    wn = w / img_w
    hn = h / img_h
    return round(xc, 6), round(yc, 6), round(wn, 6), round(hn, 6)


def download_coco(
    job: Job,
    categories: list[str],
    max_images: int,
    split: str,
    labeled: bool,
    data_root: Path,
    loop: asyncio.AbstractEventLoop,
) -> dict:
    """Download COCO images (+ optional YOLO labels). Returns dataset info dict."""

    cache_dir = data_root / "cache" / "coco"
    _ensure_dir(cache_dir)

    log_line(job, f"── COCO {split}2017 · {', '.join(categories)} · {max_images} imgs/cat ──", loop)

    ann = _ensure_coco_annotations(cache_dir, split, job, loop)

    # Build category name → id map
    cat_map = {c["name"].lower(): c["id"] for c in ann["categories"]}
    cat_ids_wanted: list[int] = []
    for req in categories:
        req_l = req.lower()
        if req_l in cat_map:
            cat_ids_wanted.append(cat_map[req_l])
        else:
            # fuzzy match
            match = next((v for k, v in cat_map.items() if req_l in k or k in req_l), None)
            if match:
                cat_ids_wanted.append(match)
                log_line(job, f"  Mapped '{req}' → '{next(k for k,v in cat_map.items() if v==match)}'", loop)
            else:
                log_line(job, f"  ⚠ '{req}' not found in COCO categories — skipping", loop)

    if not cat_ids_wanted:
        raise ValueError("None of the requested categories found in COCO")

    # Collect image ids per category
    img_to_anns: dict[int, list] = {}
    for a in ann["annotations"]:
        if a["category_id"] in cat_ids_wanted:
            img_to_anns.setdefault(a["image_id"], []).append(a)

    # Build image id → meta map
    img_meta = {img["id"]: img for img in ann["images"]}

    # Take up to max_images total (spread across categories)
    selected_ids = list(img_to_anns.keys())[:max_images]

    # Invert category id → name
    id_to_name = {c["id"]: c["name"] for c in ann["categories"]}
    # Ordered list for dataset.yaml
    used_cats = sorted({a["category_id"] for imgs_ann in img_to_anns.values() for a in imgs_ann if imgs_ann[0]["image_id"] in selected_ids})
    cat_index = {cid: i for i, cid in enumerate(used_cats)}

    # Dataset directory
    safe_cats = "_".join(c.replace(" ", "-") for c in categories[:3])
    ds_name = f"coco_{safe_cats}_{len(selected_ids)}_{split}"
    ds_dir = _ensure_dir(data_root / "datasets" / ds_name)
    imgs_dir = _ensure_dir(ds_dir / "images")
    labels_dir = _ensure_dir(ds_dir / "labels")

    log_line(job, f"  Downloading {len(selected_ids)} images to {ds_dir.name}…", loop)
    job.total = len(selected_ids)
    job.progress = 0

    failed = 0
    for i, img_id in enumerate(selected_ids):
        meta = img_meta.get(img_id)
        if not meta:
            continue
        img_url = meta.get("coco_url") or f"http://images.cocodataset.org/{split}2017/{meta['file_name']}"
        dest_img = imgs_dir / meta["file_name"]
        if not dest_img.exists():
            try:
                urllib.request.urlretrieve(img_url, dest_img)
            except Exception as e:
                failed += 1
                continue

        if labeled:
            label_path = labels_dir / (Path(meta["file_name"]).stem + ".txt")
            with open(label_path, "w") as lf:
                for ann_item in img_to_anns.get(img_id, []):
                    cid = ann_item["category_id"]
                    if cid not in cat_index:
                        continue
                    xc, yc, w, h = _coco_bbox_to_yolo(
                        ann_item["bbox"], meta["width"], meta["height"]
                    )
                    lf.write(f"{cat_index[cid]} {xc} {yc} {w} {h}\n")

        job.progress = i + 1
        if (i + 1) % max(1, len(selected_ids) // 20) == 0:
            log_line(job, f"  {i+1}/{len(selected_ids)} downloaded…", loop)
        emit(job.id, {"progress": job.progress, "total": job.total, "log": ""}, loop)

    # Write dataset.yaml
    names = [id_to_name[cid] for cid in used_cats]
    yaml_path = ds_dir / "dataset.yaml"
    with open(yaml_path, "w") as yf:
        yaml.dump({
            "path": str(ds_dir),
            "train": "images",
            "val": "images",
            "nc": len(names),
            "names": names,
            "source": "coco",
            "split": split,
        }, yf)

    log_line(job, f"  ✓ {len(selected_ids) - failed} images, {len(names)} classes, labels={labeled}", loop)

    return {
        "name": ds_name,
        "path": str(ds_dir),
        "source": "coco",
        "split": split,
        "image_count": len(selected_ids) - failed,
        "classes": names,
        "labeled": labeled,
        "yaml": str(yaml_path),
    }


# ── ImageNet (HuggingFace) ────────────────────────────────────────────────────

def download_imagenet(
    job: Job,
    categories: list[str],
    max_images: int,
    split: str,
    labeled: bool,
    data_root: Path,
    hf_token: str,
    loop: asyncio.AbstractEventLoop,
) -> dict:
    """Stream images from HuggingFace imagenet-1k dataset."""

    if not hf_token:
        raise ValueError(
            "HuggingFace token required for ImageNet. "
            "Set HF_TOKEN in services/dataset-manager/.env"
        )

    try:
        from datasets import load_dataset
    except ImportError:
        raise RuntimeError("Install 'datasets' package: pip install datasets")

    log_line(job, f"── ImageNet (HuggingFace) · {', '.join(categories)} · {max_images} imgs ──", loop)
    log_line(job, "  Loading dataset (streaming — no full download)…", loop)

    safe_cats = "_".join(c.replace(" ", "-") for c in categories[:3])
    ds_name = f"imagenet_{safe_cats}_{max_images}_{split}"
    ds_dir = _ensure_dir(data_root / "datasets" / ds_name)
    imgs_dir = _ensure_dir(ds_dir / "images")

    ds = load_dataset(
        "ILSVRC/imagenet-1k",
        split="validation" if split == "val" else "train",
        streaming=True,
        token=hf_token,
        trust_remote_code=True,
    )

    # HuggingFace imagenet-1k has "label" (int) and "image" (PIL)
    # Load class names
    ds_info = ds.info if hasattr(ds, "info") else None
    label_names: list[str] = []
    if ds_info and hasattr(ds_info, "features"):
        feat = ds_info.features.get("label")
        if hasattr(feat, "names"):
            label_names = feat.names

    # Filter by keyword match against label names
    target_indices: set[int] = set()
    for cat in categories:
        cat_l = cat.lower()
        for i, name in enumerate(label_names):
            if cat_l in name.lower() or name.lower() in cat_l:
                target_indices.add(i)

    saved = 0
    job.total = max_images
    for sample in ds:
        if saved >= max_images:
            break
        lbl = sample.get("label", -1)
        if target_indices and lbl not in target_indices:
            continue
        img = sample["image"]
        fname = f"{saved:06d}_{lbl}.jpg"
        img.save(imgs_dir / fname)
        saved += 1
        job.progress = saved
        if saved % max(1, max_images // 20) == 0:
            log_line(job, f"  {saved}/{max_images} images saved…", loop)
        emit(job.id, {"progress": saved, "total": max_images, "log": ""}, loop)

    # dataset.yaml
    names = [label_names[i] for i in sorted(target_indices)] if target_indices else categories
    yaml_path = ds_dir / "dataset.yaml"
    with open(yaml_path, "w") as yf:
        yaml.dump({
            "path": str(ds_dir),
            "train": "images",
            "val": "images",
            "nc": len(names),
            "names": names,
            "source": "imagenet",
            "split": split,
        }, yf)

    log_line(job, f"  ✓ {saved} images saved", loop)

    return {
        "name": ds_name,
        "path": str(ds_dir),
        "source": "imagenet",
        "split": split,
        "image_count": saved,
        "classes": names,
        "labeled": False,  # ImageNet classification labels only
        "yaml": str(yaml_path),
    }
