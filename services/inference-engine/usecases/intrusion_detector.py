from typing import List, Tuple
from zone_filter import filter_detections, point_in_polygon


class IntrusionDetector:
    """
    UC-04: Intrusion Detection
    Detects unauthorized persons in confined space or excavation zones.
    Violation raised when a person's center falls inside a restricted polygon zone.
    """

    PERSON_CLASSES = {"person", "worker"}

    def process(self, detections: List[dict], zone_polygon: List[Tuple], zone_name: str = "restricted") -> List[dict]:
        if not zone_polygon:
            return []

        violations = []
        for det in detections:
            cls = det.get("class_name", "")
            if cls not in self.PERSON_CLASSES:
                continue

            if point_in_polygon(det["x"], det["y"], zone_polygon):
                sub_type = "confined_space_entry" if "confined" in zone_name.lower() or "space" in zone_name.lower() else "excavation_crossing"
                violations.append({
                    "usecase": "intrusion",
                    "sub_type": sub_type,
                    "confidence": det["conf"],
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": "HIGH",
                    "description": f"Unauthorized intrusion into {zone_name}",
                })
        return violations
