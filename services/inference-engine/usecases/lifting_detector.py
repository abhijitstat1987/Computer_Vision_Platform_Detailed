from typing import List, Tuple
from zone_filter import filter_detections, point_in_polygon


class LiftingDetector:
    """
    UC-09: Lifting Safety
    4 sub-scenarios:
    1. Intrusion in lift zone (person inside lifting radius)
    2. Barricade absence around lift zone
    3. Unsafe worker positioning (under suspended load)
    4. Path obstruction during lifting operation
    """

    INTRUSION_CLASSES = {"person", "worker"}
    BARRICADE_ABSENT_CLASSES = {"no_barricade_lift"}
    UNSAFE_POS_CLASSES = {"worker_under_load", "unsafe_lift_position"}
    OBSTRUCTION_CLASSES = {"path_obstruction", "blocked_lift_path"}

    def process(self, detections: List[dict], lift_zone_polygon: List[Tuple] = None) -> List[dict]:
        violations = []

        for det in detections:
            cls = det.get("class_name", "")

            if cls in self.INTRUSION_CLASSES and lift_zone_polygon:
                if point_in_polygon(det["x"], det["y"], lift_zone_polygon):
                    violations.append({
                        "usecase": "lifting",
                        "sub_type": "lift_zone_intrusion",
                        "confidence": det["conf"],
                        "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                        "severity": "CRITICAL",
                        "description": "Person detected inside active lifting zone",
                    })

            elif cls in self.BARRICADE_ABSENT_CLASSES:
                violations.append({
                    "usecase": "lifting",
                    "sub_type": "no_barricade",
                    "confidence": det["conf"],
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": "HIGH",
                    "description": "Missing barricade around lifting operation",
                })

            elif cls in self.UNSAFE_POS_CLASSES:
                violations.append({
                    "usecase": "lifting",
                    "sub_type": "unsafe_worker_position",
                    "confidence": det["conf"],
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": "CRITICAL",
                    "description": "Worker in unsafe position during lifting operation",
                })

            elif cls in self.OBSTRUCTION_CLASSES:
                violations.append({
                    "usecase": "lifting",
                    "sub_type": "path_obstruction",
                    "confidence": det["conf"],
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": "HIGH",
                    "description": "Obstruction detected in lifting path",
                })

        return violations
