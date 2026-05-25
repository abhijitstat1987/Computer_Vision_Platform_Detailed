"""
COCO + ImageNet (HuggingFace) dataset downloader.
Runs in a thread pool. Persists images + YOLO-format labels.
Progress is pushed to the job queue via loop.call_soon_threadsafe().
"""
from __future__ import annotations
import asyncio
import json
import shutil
import zipfile
from pathlib import Path

import requests
import yaml

from jobs import Job, log_line, emit

# Only one official annotation archive exists — it contains both train and val JSON files.
COCO_ANN_URL = "http://images.cocodataset.org/annotations/annotations_trainval2017.zip"

_HEADERS = {"User-Agent": "VisionNxt-DatasetManager/1.0"}

# ── Helpers ───────────────────────────────────────────────────────────────────

def _ensure_dir(p: Path) -> Path:
    p.mkdir(parents=True, exist_ok=True)
    return p


def _download_file(url: str, dest: Path, job: Job, loop, desc: str = "") -> None:
    resp = requests.get(url, stream=True, timeout=120, headers=_HEADERS)
    resp.raise_for_status()
    total = int(resp.headers.get("content-length", 0))
    downloaded = 0
    last_pct = -1
    with open(dest, "wb") as f:
        for chunk in resp.iter_content(chunk_size=131072):
            if chunk:
                f.write(chunk)
                downloaded += len(chunk)
                if total:
                    pct = int(downloaded * 100 / total)
                    if pct != last_pct:
                        last_pct = pct
                        emit(job.id, {"log": f"  {desc}: {pct}%", "progress": pct, "total": 100}, loop)


def _download_image(url: str, dest: Path) -> bool:
    """Download a single image with requests. Returns True on success."""
    try:
        resp = requests.get(url, timeout=30, headers=_HEADERS, stream=True)
        resp.raise_for_status()
        with open(dest, "wb") as f:
            for chunk in resp.iter_content(chunk_size=65536):
                if chunk:
                    f.write(chunk)
        return dest.stat().st_size > 0
    except Exception:
        if dest.exists():
            dest.unlink(missing_ok=True)
        return False


# ── COCO ──────────────────────────────────────────────────────────────────────

def _ensure_coco_annotations(cache_dir: Path, split: str, job: Job, loop) -> dict:
    """Download and cache COCO annotation JSON. Returns parsed JSON dict."""
    ann_file = cache_dir / f"instances_{split}2017.json"
    if ann_file.exists():
        log_line(job, f"  ✓ COCO {split} annotations cached", loop)
        with open(ann_file) as f:
            return json.load(f)

    log_line(job, "  Downloading COCO 2017 annotations (~241 MB, one-time)…", loop)
    _ensure_dir(cache_dir)

    zip_path = cache_dir / "annotations_trainval2017.zip"
    if not zip_path.exists():
        _download_file(COCO_ANN_URL, zip_path, job, loop, "Annotations")

    log_line(job, "  Extracting annotations…", loop)
    with zipfile.ZipFile(zip_path) as zf:
        # Extract only the instances JSON files (skip captions/stuff to save time)
        targets = [
            "annotations/instances_train2017.json",
            "annotations/instances_val2017.json",
        ]
        for member in zf.namelist():
            if member in targets:
                zf.extract(member, cache_dir)

    # Move both JSON files up one level so they are at cache_dir root
    src_dir = cache_dir / "annotations"
    for f in ["instances_train2017.json", "instances_val2017.json"]:
        src = src_dir / f
        if src.exists():
            shutil.move(str(src), str(cache_dir / f))
    if src_dir.exists():
        shutil.rmtree(src_dir, ignore_errors=True)

    # Keep the zip cached so we don't re-download if the other split is requested later
    log_line(job, "  ✓ COCO annotations ready", loop)
    with open(ann_file) as f:
        return json.load(f)


def _coco_bbox_to_yolo(bbox: list, img_w: int, img_h: int) -> tuple:
    """Convert COCO [x, y, w, h] (absolute) to YOLO [xc, yc, w, h] (normalised)."""
    x, y, w, h = bbox
    xc = (x + w / 2) / img_w
    yc = (y + h / 2) / img_h
    return round(xc, 6), round(yc, 6), round(w / img_w, 6), round(h / img_h, 6)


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

    log_line(job, f"── COCO {split}2017 · {', '.join(categories)} · max {max_images} imgs ──", loop)

    ann = _ensure_coco_annotations(cache_dir, split, job, loop)

    # Build category name → id map
    cat_map = {c["name"].lower(): c["id"] for c in ann["categories"]}
    cat_ids_wanted: list[int] = []
    for req_cat in categories:
        req_l = req_cat.lower()
        if req_l in cat_map:
            cat_ids_wanted.append(cat_map[req_l])
        else:
            match = next((v for k, v in cat_map.items() if req_l in k or k in req_l), None)
            if match:
                cat_ids_wanted.append(match)
                matched_name = next(k for k, v in cat_map.items() if v == match)
                log_line(job, f"  Mapped '{req_cat}' → '{matched_name}'", loop)
            else:
                log_line(job, f"  ⚠ '{req_cat}' not found in COCO — skipping", loop)

    if not cat_ids_wanted:
        raise ValueError(
            f"None of the requested categories found in COCO. "
            f"Available: {', '.join(sorted(cat_map.keys()))}"
        )

    # Collect image ids that have annotations for the wanted categories
    img_to_anns: dict[int, list] = {}
    for a in ann["annotations"]:
        if a["category_id"] in cat_ids_wanted:
            img_to_anns.setdefault(a["image_id"], []).append(a)

    img_meta = {img["id"]: img for img in ann["images"]}
    selected_ids = list(img_to_anns.keys())[:max_images]

    if not selected_ids:
        raise ValueError("No images found for the requested categories in this split")

    id_to_name = {c["id"]: c["name"] for c in ann["categories"]}
    selected_ids_set = set(selected_ids)
    used_cat_ids = sorted({
        a["category_id"]
        for img_id, anns in img_to_anns.items()
        if img_id in selected_ids_set
        for a in anns
    })
    cat_index = {cid: i for i, cid in enumerate(used_cat_ids)}

    safe_cats = "_".join(c.replace(" ", "-") for c in categories[:3])
    ds_name = f"coco_{safe_cats}_{len(selected_ids)}_{split}"
    ds_dir = _ensure_dir(data_root / "datasets" / ds_name)
    imgs_dir = _ensure_dir(ds_dir / "images")
    labels_dir = _ensure_dir(ds_dir / "labels")

    log_line(job, f"  Downloading {len(selected_ids)} images…", loop)
    job.total = len(selected_ids)
    job.progress = 0

    failed = 0
    for i, img_id in enumerate(selected_ids):
        meta = img_meta.get(img_id)
        if not meta:
            failed += 1
            continue

        img_url = (
            meta.get("coco_url")
            or f"http://images.cocodataset.org/{split}2017/{meta['file_name']}"
        )
        dest_img = imgs_dir / meta["file_name"]

        if not dest_img.exists():
            ok = _download_image(img_url, dest_img)
            if not ok:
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
        emit(job.id, {"progress": job.progress, "total": job.total}, loop)
        if (i + 1) % max(1, len(selected_ids) // 10) == 0:
            log_line(job, f"  {i+1}/{len(selected_ids)} downloaded ({failed} failed)", loop)

    names = [id_to_name[cid] for cid in used_cat_ids]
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

    ds_info = ds.info if hasattr(ds, "info") else None
    label_names: list[str] = []
    if ds_info and hasattr(ds_info, "features"):
        feat = ds_info.features.get("label")
        if hasattr(feat, "names"):
            label_names = feat.names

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
        emit(job.id, {"progress": saved, "total": max_images}, loop)
        if saved % max(1, max_images // 10) == 0:
            log_line(job, f"  {saved}/{max_images} images saved…", loop)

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
        "labeled": False,
        "yaml": str(yaml_path),
    }
