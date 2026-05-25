from typing import List, Tuple
from zone_filter import filter_detections


class TamperDetector:
    """
    UC-02: Camera Tampering
    5 scenarios: hand block, blackout, object cover, low frequency, low illumination.
    Note: blackout/frozen/low_illumination are also caught by stream_health.py heuristics.
    This detector handles object-based tampering (hand in front, object placed).
    """

    VIOLATION_CLASSES = {"hand_block", "object_cover", "camera_blocked"}

    def process(self, detections: List[dict], zone_polygon: List[Tuple] = None) -> List[dict]:
        violations = []
        for det in detections:
            cls = det.get("class_name", "")
            if cls in self.VIOLATION_CLASSES and det["conf"] >= 0.75:
                violations.append({
                    "usecase": "tamper",
                    "sub_type": cls,
                    "confidence": det["conf"],
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": "HIGH",
                    "description": f"Camera tampering detected: {cls.replace('_', ' ')}",
                })
        return violations
