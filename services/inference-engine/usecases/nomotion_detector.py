import time
from typing import List, Dict, Tuple
import numpy as np


class NoMotionDetector:
    """
    UC-08: No Motion / Collapsed Person Detection
    Detects a person who has been motionless for longer than the configured threshold.
    Uses bounding box position history to detect lack of movement.
    """

    DEFAULT_THRESHOLD_SECS = 30  # alert after 30s of no movement

    def __init__(self, threshold_secs: int = DEFAULT_THRESHOLD_SECS):
        self.threshold_secs = threshold_secs
        self.person_last_moved: Dict[str, float] = {}
        self.person_last_bbox: Dict[str, Tuple] = {}
        self.MOVEMENT_DELTA = 10  # pixels center must move to count as motion

    def process(self, detections: List[dict], camera_id: str = "default") -> List[dict]:
        violations = []
        now = time.time()

        person_dets = [d for d in detections if d.get("class_name") in {"person", "worker"}]

        # Simple tracking: match person by nearest bbox center
        current_persons = set()
        for det in person_dets:
            pid = self._track_person(det, camera_id)
            current_persons.add(pid)

            last_bbox = self.person_last_bbox.get(pid)
            if last_bbox:
                dx = abs(det["x"] - last_bbox[0])
                dy = abs(det["y"] - last_bbox[1])
                if dx > self.MOVEMENT_DELTA or dy > self.MOVEMENT_DELTA:
                    self.person_last_moved[pid] = now

            self.person_last_bbox[pid] = (det["x"], det["y"])

            if pid not in self.person_last_moved:
                self.person_last_moved[pid] = now
                continue

            stationary_secs = now - self.person_last_moved[pid]
            if stationary_secs >= self.threshold_secs:
                violations.append({
                    "usecase": "nomotion",
                    "sub_type": "unconscious_worker",
                    "confidence": min(0.85 + (stationary_secs - self.threshold_secs) / 60, 0.98),
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": "CRITICAL",
                    "description": f"Person motionless for {stationary_secs:.0f}s — may be unconscious",
                })

        # Prune persons no longer visible
        to_remove = [pid for pid in self.person_last_bbox if pid not in current_persons]
        for pid in to_remove:
            self.person_last_bbox.pop(pid, None)
            self.person_last_moved.pop(pid, None)

        return violations

    def _track_person(self, det: dict, camera_id: str) -> str:
        return f"{camera_id}_{int(det['x'] / 50)}_{int(det['y'] / 50)}"
