from typing import List, Tuple
from zone_filter import filter_detections


class PPEDetector:
    """
    UC-01: PPE Detection
    Detects workers missing helmet, safety jacket, or safety shoes.
    Violation raised when class_name is one of the VIOLATION_CLASSES.
    """

    VIOLATION_CLASSES = {"no_helmet", "no_jacket", "no_shoe"}
    SEVERITY_MAP = {"no_helmet": "HIGH", "no_jacket": "HIGH", "no_shoe": "MEDIUM"}

    def process(self, detections: List[dict], zone_polygon: List[Tuple] = None) -> List[dict]:
        if zone_polygon:
            detections = filter_detections(detections, zone_polygon)

        violations = []
        for det in detections:
            cls = det.get("class_name", "")
            if cls in self.VIOLATION_CLASSES:
                violations.append({
                    "usecase": "ppe",
                    "sub_type": cls,
                    "confidence": det["conf"],
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": self.SEVERITY_MAP.get(cls, "HIGH"),
                    "description": f"Worker detected without {cls.replace('no_', '').replace('_', ' ')}",
                })
        return violations
