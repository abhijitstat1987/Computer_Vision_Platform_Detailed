"""
Model Hub — multi-source AI model & dataset discovery with LLM query parsing.

Sources searched:
  Models   : HuggingFace Hub, GitHub repositories
  Datasets : HuggingFace Datasets, Roboflow Universe (links), Kaggle (if key present)
  Images   : HuggingFace dataset viewer, Pexels (if PEXELS_API_KEY set)

LLM parsing:
  Primary  : Claude API (ANTHROPIC_API_KEY env var)
  Fallback : rule-based keyword extraction
"""

import os
import json
import time
import shutil
import threading
import urllib.request
import urllib.parse
from pathlib import Path
from typing import Optional

IMAGES_DIR = Path(__file__).parent / "test_images"

# ── LLM query parsing ─────────────────────────────────────────────────────────

def parse_request(message: str) -> dict:
    """Convert natural language → structured search parameters."""
    api_key = os.getenv("ANTHROPIC_API_KEY", "")
    if api_key:
        try:
            return _llm_claude(message, api_key)
        except Exception as e:
            print(f"[hub] LLM parse failed ({e}), using rule-based")
    return _rule_based(message)


def _llm_claude(message: str, api_key: str) -> dict:
    body = json.dumps({
        "model": "claude-haiku-4-5-20251001",
        "max_tokens": 300,
        "messages": [{
            "role": "user",
            "content": (
                f'Extract model search parameters from: "{message}"\n\n'
                'Return ONLY valid JSON:\n'
                '{\n'
                '  "search_query": "concise search string for HuggingFace/GitHub",\n'
                '  "usecase": "ppe|fire|intrusion|fall|height|barricade|lifting|nomotion|tamper|general",\n'
                '  "model_size": "small|medium|large|any",\n'
                '  "framework": "yolo|pytorch|tensorflow|onnx|any",\n'
                '  "want_dataset": true|false,\n'
                '  "want_images": true|false,\n'
                '  "want_model": true|false,\n'
                '  "explanation": "one sentence describing what you are looking for"\n'
                '}'
            )
        }]
    }).encode()

    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=body,
        headers={
            "x-api-key":             api_key,
            "anthropic-version":     "2023-06-01",
            "content-type":          "application/json",
        },
        method="POST"
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        result = json.loads(resp.read())
        text = result["content"][0]["text"].strip()
        # Strip markdown code fences if present
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        return json.loads(text.strip())


def _rule_based(message: str) -> dict:
    p = message.lower()
    usecase_keywords = {
        "ppe":       ["ppe", "helmet", "hardhat", "vest", "glove", "boot", "safety gear", "protective equipment"],
        "fire":      ["fire", "smoke", "flame", "blaze", "burning"],
        "intrusion": ["intrusion", "trespass", "unauthorized", "access control", "perimeter"],
        "fall":      ["fall", "fallen", "person down", "collapse"],
        "height":    ["height", "scaffold", "ladder", "harness", "working at height"],
        "barricade": ["barricade", "excavation", "barrier", "floor opening"],
        "lifting":   ["lifting", "crane", "forklift", "lift zone"],
        "nomotion":  ["no motion", "stationary", "unconscious", "immobile"],
        "tamper":    ["tamper", "camera blocked", "lens covered"],
    }
    usecase = "general"
    for uc, kws in usecase_keywords.items():
        if any(kw in p for kw in kws):
            usecase = uc
            break

    size_map = {
        "small": ["small", "fast", "nano", "lite", "light", "mobile", "n model"],
        "large": ["large", "accurate", "medium", "best", "heavy", "full"],
    }
    size = "any"
    for s, kws in size_map.items():
        if any(kw in p for kw in kws):
            size = s
            break

    framework = "yolo"
    if "tensorflow" in p or " tf " in p:  framework = "tensorflow"
    elif "onnx" in p:                      framework = "onnx"
    elif "torch" in p:                     framework = "pytorch"

    query_map = {
        "ppe":       "PPE hardhat safety vest detection yolo",
        "fire":      "fire smoke detection yolo",
        "intrusion": "person intrusion detection yolo",
        "fall":      "person fall detection yolo",
        "height":    "height safety scaffold detection yolo",
        "barricade": "excavation barricade detection yolo",
        "lifting":   "forklift lifting zone detection yolo",
        "general":   f"{message[:60]} detection yolo pytorch",
    }

    want_images  = any(w in p for w in ["image", "photo", "annotated", "sample", "dataset", "training"])
    want_dataset = any(w in p for w in ["dataset", "annotated", "labels", "training data"])
    want_model   = not (want_images and not any(w in p for w in ["model", "download", "yolo", "detect"]))

    return {
        "search_query":  query_map.get(usecase, query_map["general"]),
        "usecase":       usecase,
        "model_size":    size,
        "framework":     framework,
        "want_dataset":  want_dataset,
        "want_images":   want_images,
        "want_model":    want_model,
        "explanation":   f"Looking for {usecase} detection model ({framework}, {size} size)",
    }


# ── HuggingFace model search ──────────────────────────────────────────────────

def search_hf_models(query: str, limit: int = 12) -> list[dict]:
    encoded = urllib.parse.quote(query)
    url = f"https://huggingface.co/api/models?search={encoded}&filter=pytorch&sort=downloads&limit={limit}"
    headers = {"Accept": "application/json", "User-Agent": "VisionNxt/1.0"}
    if tok := os.getenv("HF_TOKEN", ""):
        headers["Authorization"] = f"Bearer {tok}"
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read())
        return [
            {
                "id":            m.get("id", ""),
                "name":          m.get("id", "").split("/")[-1],
                "author":        m.get("id", "").split("/")[0] if "/" in m.get("id", "") else "",
                "downloads":     m.get("downloads", 0),
                "likes":         m.get("likes", 0),
                "tags":          m.get("tags", []),
                "pipeline_tag":  m.get("pipeline_tag", ""),
                "source":        "huggingface",
                "page_url":      f"https://huggingface.co/{m.get('id','')}",
                "last_modified": m.get("lastModified", ""),
            }
            for m in data
        ]
    except Exception as e:
        print(f"[hub] HF model search failed: {e}")
        return []


def find_hf_pt_files(model_id: str) -> list[dict]:
    """List downloadable .pt/.pth/.onnx/.weights files in a HF model repo."""
    url = f"https://huggingface.co/api/models/{urllib.parse.quote(model_id, safe='/')}"
    headers = {"Accept": "application/json", "User-Agent": "VisionNxt/1.0"}
    if tok := os.getenv("HF_TOKEN", ""):
        headers["Authorization"] = f"Bearer {tok}"
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=15) as resp:
            info = json.loads(resp.read())
        files = []
        for s in info.get("siblings", []):
            fn = s.get("rfilename", "")
            if fn.endswith((".pt", ".pth", ".weights", ".onnx", ".bin")):
                files.append({
                    "filename":     fn,
                    "download_url": f"https://huggingface.co/{model_id}/resolve/main/{fn}",
                    "size_bytes":   s.get("size", 0),
                    "size_mb":      round(s.get("size", 0) / 1_000_000, 1),
                })
        return files
    except Exception as e:
        print(f"[hub] HF file list failed for {model_id}: {e}")
        return []


# ── GitHub repo search ────────────────────────────────────────────────────────

def search_github(query: str, limit: int = 8) -> list[dict]:
    encoded = urllib.parse.quote(f"{query} yolo pytorch model")
    url = f"https://api.github.com/search/repositories?q={encoded}&sort=stars&per_page={limit}"
    headers = {
        "Accept":     "application/vnd.github.v3+json",
        "User-Agent": "VisionNxt/1.0",
    }
    if tok := os.getenv("GITHUB_TOKEN", ""):
        headers["Authorization"] = f"token {tok}"
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read())
        return [
            {
                "id":          r.get("full_name", ""),
                "name":        r.get("name", ""),
                "author":      r.get("owner", {}).get("login", ""),
                "stars":       r.get("stargazers_count", 0),
                "description": r.get("description", "") or "",
                "topics":      r.get("topics", []),
                "language":    r.get("language", ""),
                "source":      "github",
                "page_url":    r.get("html_url", ""),
            }
            for r in data.get("items", [])
        ]
    except Exception as e:
        print(f"[hub] GitHub search failed: {e}")
        return []


def find_github_releases(owner: str, repo: str) -> list[dict]:
    """Find .pt files in GitHub releases."""
    url = f"https://api.github.com/repos/{owner}/{repo}/releases"
    headers = {"Accept": "application/vnd.github.v3+json", "User-Agent": "VisionNxt/1.0"}
    if tok := os.getenv("GITHUB_TOKEN", ""):
        headers["Authorization"] = f"token {tok}"
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=10) as resp:
            releases = json.loads(resp.read())
        files = []
        for rel in releases[:3]:
            for asset in rel.get("assets", []):
                fn = asset.get("name", "")
                if fn.endswith((".pt", ".pth", ".weights", ".onnx")):
                    files.append({
                        "filename":     fn,
                        "download_url": asset.get("browser_download_url", ""),
                        "size_mb":      round(asset.get("size", 0) / 1_000_000, 1),
                        "release":      rel.get("tag_name", ""),
                    })
        return files
    except Exception:
        return []


# ── HuggingFace dataset search ────────────────────────────────────────────────

def search_hf_datasets(query: str, limit: int = 8) -> list[dict]:
    encoded = urllib.parse.quote(query)
    url = f"https://huggingface.co/api/datasets?search={encoded}&sort=downloads&limit={limit}"
    headers = {"Accept": "application/json", "User-Agent": "VisionNxt/1.0"}
    try:
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read())
        return [
            {
                "id":        d.get("id", ""),
                "name":      d.get("id", "").split("/")[-1],
                "author":    d.get("id", "").split("/")[0] if "/" in d.get("id", "") else "",
                "downloads": d.get("downloads", 0),
                "likes":     d.get("likes", 0),
                "tags":      d.get("tags", []),
                "source":    "huggingface_dataset",
                "page_url":  f"https://huggingface.co/datasets/{d.get('id','')}",
            }
            for d in data
        ]
    except Exception as e:
        print(f"[hub] HF dataset search failed: {e}")
        return []


def get_roboflow_links(query: str) -> list[dict]:
    """Return Roboflow Universe search links (no auth needed to browse)."""
    encoded = urllib.parse.quote(query)
    return [{
        "id":        f"roboflow:{query}",
        "name":      f"Roboflow Universe — {query}",
        "author":    "Roboflow",
        "downloads": 0,
        "tags":      ["annotated", "object-detection", "yolo"],
        "source":    "roboflow",
        "page_url":  f"https://universe.roboflow.com/search?q={encoded}",
        "note":      "Browse hundreds of annotated safety datasets. Free download with account.",
    }]


def get_kaggle_links(query: str) -> list[dict]:
    """Return Kaggle dataset search links."""
    encoded = urllib.parse.quote(query)
    results = [{
        "id":       f"kaggle:{query}",
        "name":     f"Kaggle Datasets — {query}",
        "author":   "Kaggle",
        "source":   "kaggle",
        "page_url": f"https://www.kaggle.com/search?q={encoded}+in%3Adatasets",
        "note":     "Search Kaggle for annotated datasets.",
    }]
    # If kaggle credentials present, add programmatic results
    kaggle_json = Path.home() / ".kaggle" / "kaggle.json"
    if kaggle_json.exists():
        try:
            from kaggle.api.kaggle_api_extended import KaggleApi
            api = KaggleApi()
            api.authenticate()
            datasets = api.dataset_list(search=query, sort_by="votes", page=1)
            for d in list(datasets)[:5]:
                results.append({
                    "id":       str(d),
                    "name":     str(d).split("/")[-1],
                    "author":   str(d).split("/")[0],
                    "source":   "kaggle",
                    "page_url": f"https://www.kaggle.com/datasets/{d}",
                    "votes":    getattr(d, "voteCount", 0),
                    "size":     str(getattr(d, "totalBytes", "")) + " bytes",
                })
        except Exception:
            pass
    return results


# ── Sample image download ─────────────────────────────────────────────────────

def download_hf_dataset_images(dataset_id: str, n: int = 20) -> list[str]:
    """Download sample images from a HuggingFace dataset viewer."""
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    encoded = urllib.parse.quote(dataset_id, safe="/")
    url = (
        f"https://datasets-server.huggingface.co/rows"
        f"?dataset={encoded}&config=default&split=train&offset=0&limit={n}"
    )
    saved = []
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "VisionNxt/1.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read())

        rows = data.get("rows", [])
        for i, row in enumerate(rows):
            for col_name, val in row.get("row", {}).items():
                img_url = None
                if isinstance(val, dict) and val.get("src"):
                    img_url = val["src"]
                elif isinstance(val, str) and val.startswith("http") and any(val.endswith(ext) for ext in [".jpg", ".jpeg", ".png"]):
                    img_url = val

                if img_url:
                    ext  = ".jpg" if "jpeg" in img_url or "jpg" in img_url else ".png"
                    dest = IMAGES_DIR / f"{dataset_id.replace('/', '_')}_{i}{ext}"
                    try:
                        req2 = urllib.request.Request(img_url, headers={"User-Agent": "VisionNxt/1.0"})
                        with urllib.request.urlopen(req2, timeout=15) as r:
                            data2 = r.read()
                        with open(dest, "wb") as f:
                            f.write(data2)
                        saved.append(str(dest))
                    except Exception:
                        pass
                    break
    except Exception as e:
        print(f"[hub] HF dataset image download failed: {e}")
    return saved


def download_from_url(url: str, save_as: str) -> dict:
    """Download any model file from a direct URL into models/."""
    from model_manager import _base_dir, _progress, _lock
    dest = _base_dir() / save_as
    tmp  = dest.with_suffix(".tmp")
    headers = {"User-Agent": "VisionNxt-ModelHub/1.0"}

    with _lock:
        _progress[save_as] = {"status": "downloading", "pct": 0, "source": url, "error": None}

    def _worker():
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
                        pct = int(done * 100 / total) if total else min(done // 65536, 99)
                        with _lock:
                            _progress[save_as]["pct"] = pct

            if tmp.stat().st_size < 100_000:
                raise ValueError(f"File too small ({tmp.stat().st_size} bytes)")

            shutil.move(str(tmp), str(dest))
            with _lock:
                _progress[save_as] = {"status": "done", "pct": 100, "source": url, "error": None}
            print(f"[hub] Downloaded {save_as} ({dest.stat().st_size // 1000} KB)")
        except Exception as exc:
            if tmp.exists():
                tmp.unlink(missing_ok=True)
            with _lock:
                _progress[save_as] = {"status": "failed", "pct": 0, "source": url, "error": str(exc)}

    threading.Thread(target=_worker, daemon=True).start()
    return {"success": True, "status": "downloading", "save_as": save_as}


# ── Main chat handler ─────────────────────────────────────────────────────────

def handle_chat(message: str) -> dict:
    """
    Process a natural language request and return structured results.
    Returns shape expected by ModelHubChat.tsx.
    """
    t0 = time.time()
    params = parse_request(message)

    hf_models_raw:  list[dict] = []
    gh_repos_raw:   list[dict] = []
    hf_datasets_raw:list[dict] = []
    roboflow_raw:   list[dict] = []
    kaggle_raw:     list[dict] = []

    msg_lower    = message.lower()
    want_model   = params.get("want_model", True)
    want_dataset = params.get("want_dataset", False) or params.get("want_images", False)

    if not want_model and not want_dataset:
        want_model = True
    if any(w in msg_lower for w in ("dataset", "image", "annotated", "sample", "training")):
        want_dataset = True

    query   = params.get("search_query", message)
    usecase = params.get("usecase", "general")

    if want_model:
        hf_models_raw = search_hf_models(query, limit=10)
        gh_repos_raw  = search_github(usecase if usecase != "general" else query, limit=6)
        # Fetch .pt file list for top 3 HF models
        for m in hf_models_raw[:3]:
            m["pt_files_detail"] = find_hf_pt_files(m["id"])

    if want_dataset:
        hf_datasets_raw = search_hf_datasets(query, limit=8)
        roboflow_raw    = get_roboflow_links(usecase if usecase != "general" else query)
        kaggle_raw      = get_kaggle_links(usecase if usecase != "general" else query)

    # ── Shape for TypeScript ModelHubChat.tsx ──────────────────────────────────
    hf_models = [
        {
            "id":          m["id"],
            "name":        m.get("name", m["id"].split("/")[-1]),
            "downloads":   m.get("downloads", 0),
            "likes":       m.get("likes", 0),
            "tags":        m.get("tags", []),
            "url":         m.get("page_url", f"https://huggingface.co/{m['id']}"),
            "pt_files":    [f["filename"] for f in m.get("pt_files_detail", [])],
            "description": m.get("pipeline_tag", ""),
        }
        for m in hf_models_raw
    ]

    github_repos = [
        {
            "full_name":    r.get("id", r.get("full_name", "")),
            "description":  r.get("description", ""),
            "stars":        r.get("stars", 0),
            "url":          r.get("page_url", ""),
            "releases_url": f"https://github.com/{r.get('id', '')}/releases",
            "release_assets": [],   # populated lazily — user clicks "View releases"
        }
        for r in gh_repos_raw
    ]

    hf_datasets = [
        {
            "id":        d["id"],
            "downloads": d.get("downloads", 0),
            "likes":     d.get("likes", 0),
            "tags":      d.get("tags", []),
            "url":       d.get("page_url", f"https://huggingface.co/datasets/{d['id']}"),
            "sample_images": [],
        }
        for d in hf_datasets_raw
    ]

    roboflow = [
        {
            "query":       r.get("name", ""),
            "url":         r.get("page_url", ""),
            "description": r.get("note", ""),
        }
        for r in roboflow_raw
    ]

    kaggle = [
        {
            "query":       k.get("name", ""),
            "url":         k.get("page_url", ""),
            "description": k.get("note", k.get("name", "")),
        }
        for k in kaggle_raw
    ]

    annotated_image_links = []
    if want_dataset:
        annotated_image_links = [
            {"source": "Roboflow", "url": r["url"], "description": r["description"]} for r in roboflow
        ] + [
            {"source": "Kaggle",   "url": k["url"], "description": k["description"]} for k in kaggle
        ]

    # Summary message
    n_models = len(hf_models) + len(github_repos)
    n_ds     = len(hf_datasets) + len(roboflow) + len(kaggle)
    parts    = []
    if n_models:
        parts.append(f"Found **{n_models} model sources** for *{usecase}* detection")
    if n_ds:
        parts.append(f"**{n_ds} dataset/image sources**")
    elapsed = round(time.time() - t0, 1)
    summary = (", ".join(parts) or "No results found") + f" (searched in {elapsed}s)"

    return {
        "message":               summary,
        "parsed":                params,
        "hf_models":             hf_models,
        "github_repos":          github_repos,
        "hf_datasets":           hf_datasets,
        "roboflow":              roboflow,
        "kaggle":                kaggle,
        "annotated_image_links": annotated_image_links,
        "total_models_found":    n_models,
        "total_datasets_found":  n_ds,
    }
