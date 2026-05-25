from typing import List, Tuple, Dict
from collections import deque
from zone_filter import filter_detections


class FireDetector:
    """
    UC-03: Fire & Smoke Detection
    Temporal filter: smoke must persist for >= 3 frames before alerting.
    Fire alerts immediately.
    """

    SMOKE_PERSISTENCE_FRAMES = 3

    def __init__(self):
        self.smoke_history: Dict[str, deque] = {}  # key: camera_id

    def process(self, detections: List[dict], zone_polygon: List[Tuple] = None, camera_id: str = "default") -> List[dict]:
        if zone_polygon:
            detections = filter_detections(detections, zone_polygon)

        if camera_id not in self.smoke_history:
            self.smoke_history[camera_id] = deque(maxlen=self.SMOKE_PERSISTENCE_FRAMES + 2)

        has_fire = any(d.get("class_name") == "fire" for d in detections)
        has_smoke = any(d.get("class_name") == "smoke" for d in detections)

        self.smoke_history[camera_id].append(has_smoke)

        violations = []

        if has_fire:
            fire_det = next((d for d in detections if d["class_name"] == "fire"), None)
            if fire_det:
                violations.append({
                    "usecase": "fire",
                    "sub_type": "fire_visible",
                    "confidence": fire_det["conf"],
                    "bbox": {"x": fire_det["x"], "y": fire_det["y"], "w": fire_det["w"], "h": fire_det["h"]},
                    "severity": "CRITICAL",
                    "description": "Visible fire detected — immediate evacuation required",
                })

        # Smoke alert only after persistence threshold
        smoke_persistent = sum(1 for s in self.smoke_history[camera_id] if s) >= self.SMOKE_PERSISTENCE_FRAMES
        if smoke_persistent and not has_fire:
            smoke_det = next((d for d in detections if d["class_name"] == "smoke"), None)
            if smoke_det:
                violations.append({
                    "usecase": "fire",
                    "sub_type": "smoke_detected",
                    "confidence": smoke_det["conf"],
                    "bbox": {"x": smoke_det["x"], "y": smoke_det["y"], "w": smoke_det["w"], "h": smoke_det["h"]},
                    "severity": "HIGH",
                    "description": "Persistent smoke detected",
                })

        return violations
