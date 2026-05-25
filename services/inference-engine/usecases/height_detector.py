from typing import List, Tuple, Dict
from zone_filter import filter_detections


class WorkAtHeightDetector:
    """
    UC-06: Working at Height — 13 sub-usecases
    Sub 1-4: Scaffold safety violations
    Sub 5-8: Ladder/walkway safety violations
    Sub 9-13: Harness and hook compliance violations
    """

    SCAFFOLD_CLASSES = {
        "unsafe_scaffold_work": ("scaffold_safety", "CRITICAL"),
        "worker_on_scaffold_no_harness": ("scaffold_no_harness", "CRITICAL"),
        "scaffold_incomplete": ("scaffold_incomplete", "HIGH"),
        "scaffold_overloaded": ("scaffold_overloaded", "HIGH"),
    }

    HARNESS_CLASSES = {
        "no_harness": ("harness_missing", "CRITICAL"),
        "unattached_harness": ("harness_unattached", "CRITICAL"),
        "improper_harness": ("harness_improper", "HIGH"),
        "no_lanyard": ("lanyard_missing", "CRITICAL"),
        "unattached_lanyard": ("lanyard_unattached", "CRITICAL"),
    }

    LADDER_CLASSES = {
        "unsafe_ladder_use": ("ladder_safety", "HIGH"),
        "3point_violation": ("ladder_3point", "HIGH"),
        "unsafe_walkway": ("walkway_safety", "MEDIUM"),
        "walkway_no_guard": ("walkway_no_guard", "HIGH"),
    }

    def process(self, detections: List[dict], zone_polygon: List[Tuple] = None) -> List[dict]:
        if zone_polygon:
            detections = filter_detections(detections, zone_polygon)

        violations = []
        for det in detections:
            cls = det.get("class_name", "")
            matched = (
                self.SCAFFOLD_CLASSES.get(cls) or
                self.HARNESS_CLASSES.get(cls) or
                self.LADDER_CLASSES.get(cls)
            )
            if matched:
                sub_type, severity = matched
                violations.append({
                    "usecase": "height",
                    "sub_type": sub_type,
                    "confidence": det["conf"],
                    "bbox": {"x": det["x"], "y": det["y"], "w": det["w"], "h": det["h"]},
                    "severity": severity,
                    "description": f"Working at height violation: {sub_type.replace('_', ' ')}",
                })
        return violations
