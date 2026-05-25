import cv2
import numpy as np
import os
import logging
from config import NAS_BASE_PATH

logger = logging.getLogger(__name__)

SCREENSHOTS_DIR = os.path.join(NAS_BASE_PATH, "screenshots")
os.makedirs(SCREENSHOTS_DIR, exist_ok=True)

# Color palette per usecase for bounding box annotations
USECASE_COLORS = {
    "ppe": (0, 0, 231),         # Red (BGR)
    "fire": (0, 140, 230),      # Orange
    "intrusion": (176, 68, 142),# Purple
    "height": (203, 128, 41),   # Blue
    "fall": (0, 0, 192),        # Dark Red
    "tamper": (0, 196, 243),    # Yellow
    "barricade": (0, 83, 211),  # Dark Orange
    "nomotion": (128, 128, 127),# Gray
    "lifting": (160, 188, 26),  # Teal-green
}


def annotate_frame(frame: np.ndarray, violations: list) -> np.ndarray:
    """Draw bounding boxes and labels on frame."""
    annotated = frame.copy()
    for v in violations:
        bbox = v.get("bbox", {})
        x = int(bbox.get("x", 0))
        y = int(bbox.get("y", 0))
        w = int(bbox.get("w", 0))
        h = int(bbox.get("h", 0))
        usecase = v.get("usecase", "unknown")
        sub_type = v.get("sub_type", "")
        conf = v.get("confidence", 0)

        color = USECASE_COLORS.get(usecase, (0, 0, 255))
        x1, y1 = max(0, x - w // 2), max(0, y - h // 2)
        x2, y2 = x1 + w, y1 + h

        cv2.rectangle(annotated, (x1, y1), (x2, y2), color, 2)

        label = f"{usecase.upper()}: {sub_type} ({conf*100:.0f}%)"
        label_size, _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
        lx, ly = x1, max(y1 - 5, label_size[1] + 5)
        cv2.rectangle(annotated, (lx, ly - label_size[1] - 3), (lx + label_size[0] + 4, ly + 3), color, -1)
        cv2.putText(annotated, label, (lx + 2, ly), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)

    return annotated


async def save_screenshot(frame_bytes: bytes, violation_id: str, violations: list) -> str | None:
    """Annotate and save screenshot to NAS. Returns file path."""
    try:
        nparr = np.frombuffer(frame_bytes, np.uint8)
        frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if frame is None:
            return None

        annotated = annotate_frame(frame, violations)
        path = os.path.join(SCREENSHOTS_DIR, f"{violation_id}.jpg")
        cv2.imwrite(path, annotated, [cv2.IMWRITE_JPEG_QUALITY, 90])
        logger.debug(f"Screenshot saved: {path}")
        return path
    except Exception as e:
        logger.error(f"Screenshot save failed for {violation_id}: {e}")
        return None
