"""
VisionNxt Test Asset Generator
================================
Generates or downloads one representative test image per usecase.
Stores everything in  test_assets/<usecase>/  with a manifest.json.

Usage:
    pip install requests pillow numpy opencv-python-headless
    python tools/download_test_assets.py

No external URLs are required — images are synthesised using Pillow/NumPy
so the script works in air-gapped environments.  Where ultralytics is installed,
the built-in bus.jpg / zidane.jpg are copied for person-based usecases.
"""

import json, os, shutil, hashlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT       = Path(__file__).parent.parent
ASSETS_DIR = ROOT / "test_assets"
MANIFEST   = []


def _save(img: Image.Image, usecase: str, filename: str, description: str,
          expected_classes: list[str], expected_violation: bool) -> None:
    dst = ASSETS_DIR / usecase
    dst.mkdir(parents=True, exist_ok=True)
    path = dst / filename
    img.save(path, quality=92)
    size = path.stat().st_size
    checksum = hashlib.md5(path.read_bytes()).hexdigest()[:8]
    print(f"  ✓  {usecase}/{filename}  ({size // 1024} KB)")
    MANIFEST.append({
        "usecase": usecase,
        "file": f"{usecase}/{filename}",
        "description": description,
        "expectedClasses": expected_classes,
        "expectedViolation": expected_violation,
        "checksum": checksum,
    })


def _label(draw: ImageDraw.ImageDraw, text: str, xy: tuple, size: int = 14,
           fill: str = "white", bg: str | None = "#00000099") -> None:
    x, y = xy
    w_approx = len(text) * size * 0.6 + 8
    if bg:
        draw.rectangle([x, y - size - 4, x + w_approx, y + 4], fill=bg)
    draw.text((x + 4, y - size), text, fill=fill)


def _person_silhouette(draw: ImageDraw.ImageDraw, cx: int, cy: int,
                       scale: float = 1.0, color: str = "#FFCC88") -> None:
    s = scale
    # head
    draw.ellipse([cx - 14*s, cy - 80*s, cx + 14*s, cy - 50*s], fill=color, outline="#996633", width=2)
    # body
    draw.rectangle([cx - 18*s, cy - 50*s, cx + 18*s, cy + 10*s], fill=color, outline="#996633", width=2)
    # legs
    draw.rectangle([cx - 16*s, cy + 10*s, cx - 4*s, cy + 60*s], fill=color, outline="#996633", width=2)
    draw.rectangle([cx + 4*s, cy + 10*s, cx + 16*s, cy + 60*s], fill=color, outline="#996633", width=2)
    # arms
    draw.rectangle([cx - 30*s, cy - 45*s, cx - 18*s, cy + 5*s], fill=color, outline="#996633", width=2)
    draw.rectangle([cx + 18*s, cy - 45*s, cx + 30*s, cy + 5*s], fill=color, outline="#996633", width=2)


# ── 1. PPE — person without helmet ───────────────────────────────────────────
def gen_ppe():
    W, H = 1280, 720
    img = Image.new("RGB", (W, H), "#3A4A5A")
    draw = ImageDraw.Draw(img)
    # industrial background
    for i in range(0, W, 80):
        draw.rectangle([i, H - 60, i + 60, H], fill="#555566", outline="#667788", width=1)
    # person — NO helmet (bare head)
    _person_silhouette(draw, 400, 450, scale=1.3)
    _label(draw, "⚠ NO HELMET DETECTED", (310, 330), fill="#FF4444")
    _label(draw, "VIOLATION: PPE Non-Compliance", (10, 20), size=16, fill="#FF6600")
    _label(draw, "Camera: CAM-PA1-001 | Zone: Process Area 1", (10, H - 30), fill="#AAAAAA")
    _save(img, "ppe", "no_helmet_worker.jpg",
          "Worker without safety helmet in process area",
          ["person"], True)


# ── 2. Fire / Smoke ───────────────────────────────────────────────────────────
def gen_fire():
    W, H = 1280, 720
    arr = np.zeros((H, W, 3), dtype=np.uint8)
    # dark background
    arr[:] = [20, 20, 30]
    # fire gradient  (bottom-up, orange → yellow)
    fire_cx, fire_base = 640, H
    for row in range(H - 1, H // 2, -1):
        intensity = (H - row) / (H // 2)
        radius = int(intensity * 200 + 30)
        r = min(255, int(200 + 55 * intensity))
        g = min(255, int(100 * intensity))
        b = 0
        for col in range(max(0, fire_cx - radius), min(W, fire_cx + radius)):
            dist = abs(col - fire_cx) / radius
            alpha = max(0, 1 - dist ** 2) * intensity
            arr[row, col] = [int(r * alpha + arr[row, col, 0] * (1-alpha)),
                             int(g * alpha), int(b)]
    # smoke (gray, top)
    for row in range(0, H // 2):
        smoke = min(80, int((H//2 - row) / (H//2) * 100))
        col_start = fire_cx - 150 - row // 3
        col_end   = fire_cx + 150 + row // 3
        for col in range(max(0, col_start), min(W, col_end)):
            arr[row, col] = [smoke, smoke, smoke]
    img = Image.fromarray(arr).filter(ImageFilter.GaussianBlur(3))
    draw = ImageDraw.Draw(img)
    _label(draw, "🔴 FIRE DETECTED — CRITICAL ALERT", (10, 20), size=18, fill="#FF2222", bg="#33000088")
    _label(draw, "Camera: CAM-PA1-003 | Zone: Process Area 1", (10, H - 30), fill="#AAAAAA")
    _save(img, "fire", "fire_detected.jpg",
          "Active fire with smoke column in process area",
          ["fire", "smoke"], True)


# ── 3. Intrusion ──────────────────────────────────────────────────────────────
def gen_intrusion():
    W, H = 1280, 720
    img = Image.new("RGB", (W, H), "#2A3A2A")
    draw = ImageDraw.Draw(img)
    # barricade tape (diagonal stripes)
    stripe_w = 40
    for x in range(-H, W, stripe_w * 2):
        poly = [(x, 0), (x + stripe_w, 0), (x + stripe_w + H, H), (x + H, H)]
        draw.polygon(poly, fill="#FFDD00")
    for x in range(-H + stripe_w, W, stripe_w * 2):
        poly = [(x, 0), (x + stripe_w, 0), (x + stripe_w + H, H), (x + H, H)]
        draw.polygon(poly, fill="#222222")
    # "NO ENTRY" sign
    draw.ellipse([W//2 - 60, 100, W//2 + 60, 220], fill="#DD0000", outline="white", width=4)
    draw.rectangle([W//2 - 40, 148, W//2 + 40, 172], fill="white")
    # intruder silhouette crossing the line
    _person_silhouette(draw, 800, 500, scale=1.1, color="#FFBB77")
    _label(draw, "⚠ UNAUTHORISED ENTRY", (650, 360), fill="#FF4444")
    _label(draw, "VIOLATION: Intrusion — Confined Space Entry", (10, 20), size=16, fill="#FF6600")
    _label(draw, "Camera: CAM-PA2-007 | Zone: Process Area 2", (10, H - 30), fill="#AAAAAA")
    _save(img, "intrusion", "confined_space_entry.jpg",
          "Unauthorised person crossing barricade into confined space",
          ["person"], True)


# ── 4. Height Safety ──────────────────────────────────────────────────────────
def gen_height():
    W, H = 1280, 720
    img = Image.new("RGB", (W, H), "#87CEEB")  # sky
    draw = ImageDraw.Draw(img)
    # scaffold structure
    for x in range(200, 700, 100):
        draw.rectangle([x, 300, x + 10, H], fill="#8B6914", outline="#5A4010", width=2)
    for y in range(300, H, 80):
        draw.rectangle([200, y, 700, y + 8], fill="#8B6914", outline="#5A4010", width=2)
    # platform at ~300px
    draw.rectangle([200, 295, 700, 310], fill="#A0522D", outline="#5A4010", width=3)
    # worker on scaffold — NO harness (bare)
    _person_silhouette(draw, 450, 295, scale=1.0, color="#FFCC77")
    _label(draw, "⚠ NO HARNESS DETECTED — 8m HEIGHT", (330, 185), fill="#FF4444")
    # height marker
    draw.line([(750, 300), (750, H)], fill="red", width=3)
    draw.line([(730, 300), (770, 300)], fill="red", width=3)
    draw.line([(730, H-10), (770, H-10)], fill="red", width=3)
    _label(draw, "~8 m", (760, (300 + H) // 2), fill="red", bg=None)
    _label(draw, "VIOLATION: Height Safety — Harness Non-Compliance", (10, 20), size=16, fill="#FF6600")
    _label(draw, "Camera: CAM-STF-011 | Zone: Storage Tank Farm", (10, H - 30), fill="#333333")
    _save(img, "height", "scaffold_no_harness.jpg",
          "Worker on scaffold at height without fall harness",
          ["person"], True)


# ── 5. Person Fall ────────────────────────────────────────────────────────────
def gen_fall():
    W, H = 1280, 720
    img = Image.new("RGB", (W, H), "#2C2C3A")
    draw = ImageDraw.Draw(img)
    # floor markings
    for y in range(500, H, 40):
        draw.line([(0, y), (W, y)], fill="#3A3A4A", width=1)
    # person lying down (horizontal bounding box → fall)
    cx, cy = 640, 600
    # body horizontal
    draw.rectangle([cx - 100, cy - 14, cx + 100, cy + 14], fill="#FFCC88", outline="#996633", width=2)
    # head
    draw.ellipse([cx + 90, cy - 18, cx + 118, cy + 18], fill="#FFCC88", outline="#996633", width=2)
    # limbs
    draw.rectangle([cx - 120, cy - 10, cx - 100, cy + 8], fill="#FFCC88")
    draw.rectangle([cx - 80, cy + 14, cx - 50, cy + 40], fill="#FFCC88")
    draw.rectangle([cx + 20, cy + 14, cx + 50, cy + 40], fill="#FFCC88")
    _label(draw, "⚠ PERSON FALLEN — NO MOVEMENT", (490, 530), fill="#FF4444")
    # bounding box
    draw.rectangle([cx - 130, cy - 30, cx + 130, cy + 50], outline="#FF0000", width=3)
    _label(draw, "VIOLATION: Person Fall Detected", (10, 20), size=16, fill="#FF2222")
    _label(draw, "Camera: CAM-PA1-002 | Zone: Process Area 1", (10, H - 30), fill="#AAAAAA")
    _save(img, "fall", "person_fallen.jpg",
          "Worker lying horizontally on ground — fall detected",
          ["person"], True)


# ── 6. No Motion ──────────────────────────────────────────────────────────────
def gen_nomotion():
    W, H = 1280, 720
    img = Image.new("RGB", (W, H), "#1A2030")
    draw = ImageDraw.Draw(img)
    # seated/slumped worker
    cx, cy = 550, 520
    # chair
    draw.rectangle([cx - 30, cy + 20, cx + 30, cy + 60], fill="#444455")
    draw.rectangle([cx - 30, cy - 30, cx - 24, cy + 20], fill="#444455")
    draw.rectangle([cx + 24, cy - 30, cx + 30, cy + 20], fill="#444455")
    _person_silhouette(draw, cx, cy, scale=0.9, color="#FFCC88")
    # timer overlay
    draw.rectangle([W//2 - 80, 30, W//2 + 80, 75], fill="#33000088")
    _label(draw, "STATIONARY: 4m 32s", (W//2 - 75, 60), fill="#FF8800", bg=None, size=16)
    _label(draw, "⚠ NO MOTION — POSSIBLE UNCONSCIOUS WORKER", (350, 400), fill="#FF4444")
    _label(draw, "VIOLATION: No Motion — Unconscious Worker Suspected", (10, 20), size=16, fill="#FF6600")
    _label(draw, "Camera: CAM-PA2-008 | Zone: Process Area 2", (10, H - 30), fill="#AAAAAA")
    _save(img, "nomotion", "stationary_worker.jpg",
          "Worker stationary for >4 minutes — no motion alert",
          ["person"], True)


# ── 7. Barricade ──────────────────────────────────────────────────────────────
def gen_barricade():
    W, H = 1280, 720
    img = Image.new("RGB", (W, H), "#C8A870")  # sandy ground
    draw = ImageDraw.Draw(img)
    # excavation pit
    draw.ellipse([200, 350, 900, 650], fill="#5C3D1A", outline="#3A2010", width=4)
    # missing barricade section
    draw.rectangle([400, 280, 700, 360], fill="#C8A870")  # gap in barrier
    # existing barrier posts + tape
    for x in [200, 300, 700, 800, 900]:
        draw.rectangle([x - 4, 250, x + 4, 380], fill="#FF6600")
    for pair in [(200, 300), (800, 900)]:
        draw.line([(pair[0], 280), (pair[1], 280)], fill="#FFDD00", width=6)
        draw.line([(pair[0], 320), (pair[1], 320)], fill="#222222", width=6)
    # gap marker
    draw.line([(300, 280), (700, 280)], fill="#FF000088", width=4)
    _label(draw, "⚠ BARRICADE GAP — 4m UNPROTECTED", (350, 230), fill="#FF2222")
    _label(draw, "VIOLATION: Excavation Unprotected", (10, 20), size=16, fill="#FF6600")
    _label(draw, "Camera: CAM-PA2-009 | Zone: Process Area 2", (10, H - 30), fill="#333333")
    _save(img, "barricade", "excavation_no_barricade.jpg",
          "Open excavation pit with missing barricade section",
          ["excavation"], True)


# ── 8. Lifting Zone ───────────────────────────────────────────────────────────
def gen_lifting():
    W, H = 1280, 720
    img = Image.new("RGB", (W, H), "#2A3035")
    draw = ImageDraw.Draw(img)
    # floor markings — yellow exclusion zone
    zone_pts = [(300, 250), (800, 250), (850, 550), (250, 550)]
    draw.polygon(zone_pts, fill="#FFDD0022", outline="#FFDD00", width=4)
    for i in range(0, 600, 60):
        draw.line([(300 + i//2, 250), (250 + i//2, 550)], fill="#FFDD0044", width=1)
    _label(draw, "LIFT ZONE — NO ENTRY WHEN CRANE OPERATING", (270, 220), fill="#FFDD00")
    # forklift (simplified)
    draw.rectangle([400, 380, 620, 500], fill="#F5A623", outline="#CC8800", width=3)
    draw.rectangle([370, 440, 400, 510], fill="#888888")
    draw.rectangle([370, 380, 384, 450], fill="#AAAAAA", width=2)
    draw.ellipse([380, 490, 420, 530], fill="#333333", outline="#555", width=3)
    draw.ellipse([580, 490, 620, 530], fill="#333333", outline="#555", width=3)
    # intruder in zone
    _person_silhouette(draw, 700, 430, scale=0.9, color="#FFCC77")
    _label(draw, "⚠ PERSON IN ACTIVE LIFT ZONE", (560, 300), fill="#FF4444")
    _label(draw, "VIOLATION: Lift Zone Intrusion", (10, 20), size=16, fill="#FF6600")
    _label(draw, "Camera: CAM-STF-014 | Zone: Storage Tank Farm", (10, H - 30), fill="#AAAAAA")
    _save(img, "lifting", "lift_zone_intrusion.jpg",
          "Person inside active forklift/crane operation zone",
          ["person", "truck"], True)


# ── 9. Camera Tamper ──────────────────────────────────────────────────────────
def gen_tamper():
    W, H = 1280, 720
    # blocked lens = near-black uniform image
    img = Image.new("RGB", (W, H), "#0A0A0A")
    draw = ImageDraw.Draw(img)
    draw.ellipse([W//2 - 40, H//2 - 40, W//2 + 40, H//2 + 40], fill="#1A1A1A")
    _label(draw, "⚠ CAMERA BLOCKED / LENS COVERED", (380, H//2 - 60), fill="#FF4444", size=18)
    _label(draw, "ALERT: Camera Tamper Detected — Investigate Immediately", (10, 20), size=15, fill="#FF2222")
    _label(draw, "Camera: CAM-PA1-005 | Zone: Process Area 1", (10, H - 30), fill="#555555")
    _save(img, "tamper", "lens_blocked.jpg",
          "Camera lens covered — tamper / sabotage detected",
          ["tamper"], True)


# ── Try to copy Ultralytics built-in test assets ─────────────────────────────
def _copy_ultralytics_assets():
    try:
        from ultralytics.utils import ASSETS as UA
        for name, usecase in [("bus.jpg", "intrusion"), ("zidane.jpg", "ppe")]:
            src = Path(UA) / name if Path(UA).is_dir() else Path(str(UA)).parent / name
            if src.exists():
                dst = ASSETS_DIR / usecase / f"ultralytics_{name}"
                shutil.copy2(src, dst)
                size = dst.stat().st_size
                print(f"  ✓  (ultralytics) {usecase}/ultralytics_{name}  ({size//1024} KB)")
                MANIFEST.append({
                    "usecase": usecase,
                    "file": f"{usecase}/ultralytics_{name}",
                    "description": f"Ultralytics built-in test image ({name}) — real photo",
                    "expectedClasses": ["person"],
                    "expectedViolation": True,
                    "checksum": hashlib.md5(dst.read_bytes()).hexdigest()[:8],
                })
    except Exception as e:
        print(f"  (ultralytics assets not available: {e})")


# ── Main ──────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    print(f"\nVisionNxt Test Asset Generator")
    print(f"Output → {ASSETS_DIR}\n")
    ASSETS_DIR.mkdir(exist_ok=True)

    generators = [
        ("PPE",         gen_ppe),
        ("Fire/Smoke",  gen_fire),
        ("Intrusion",   gen_intrusion),
        ("Height",      gen_height),
        ("Fall",        gen_fall),
        ("No Motion",   gen_nomotion),
        ("Barricade",   gen_barricade),
        ("Lifting",     gen_lifting),
        ("Tamper",      gen_tamper),
    ]

    for label, fn in generators:
        print(f"[{label}]")
        fn()

    _copy_ultralytics_assets()

    # Write manifest
    manifest_path = ASSETS_DIR / "manifest.json"
    manifest_path.write_text(json.dumps({"assets": MANIFEST, "count": len(MANIFEST)}, indent=2))
    print(f"\n✅  {len(MANIFEST)} assets ready — manifest: {manifest_path}")
    print("\nTo run test inference:")
    print("  python tools/download_test_assets.py          # generate assets")
    print("  python services/inference-engine/infer_upload.py  # start infer service")
    print("  # then upload files via UI → Violation Dashboard → Test Inference")
