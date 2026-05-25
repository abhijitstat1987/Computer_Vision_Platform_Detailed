from typing import List, Tuple
from zone_filter import filter_detections


class BarricadeDetector:
    """
    UC-05: Barricade Absence Detection
    Detects missing/absent barricades around excavations, lifting zones, floor openings, etc.
    Model detects classes like 'no_barricade_excav', 'no_handrail', etc.
    """

    VIOLATION_CLASSES = {
        "no_barricade_excav": ("excavation_unprotected", "HIGH"),
        "no_barricade_lift": ("lifting_unprotected", "HIGH"),
        "no_handrail": ("no_handrail", "MEDIUM"),
        "no_grating": ("no_grating", "MEDIUM"),
        "floor_opening": ("floor_opening", "HIGH"),
    }

    def process(self, detections: List[dict], zone_polygon: List[Tuple] = None) -> List[dict]:
        if zone_polygon:
            detections = filter_detections(detections, zone_polygon)

        violations = []
        for det in detections:
            cls = det.get("class_name", "")
            if cls in self.VIOLATION_CLASSES:
                sub_type, severity = self.VIOLATION_CLASSES[cls]
                violations.append({
                    "usecase": "barricade",
                    "sub_type": sub_type,
                    "confidence": det["conf"],
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": severity,
                    "description": f"Barricade absence detected: {sub_type.replace('_', ' ')}",
                })
        return violations
