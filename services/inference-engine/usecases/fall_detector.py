from typing import List, Dict, Optional
from collections import deque


class PersonFallDetector:
    """
    UC-07: Person Falling Detection
    Uses pose keypoint orientation to detect sudden vertical→horizontal shift.
    Requires YOLOv8-pose output (keypoints per person).
    High precision mode: must be horizontal for min_frames consecutive frames.
    """

    MIN_FRAMES = 3
    VERTICAL_THRESHOLD = 0.6    # shoulder-hip ratio indicating upright
    HORIZONTAL_THRESHOLD = 0.3  # ratio indicating fallen
    CONFIDENCE_SCORE = 0.92

    def __init__(self):
        self.person_history: Dict[str, deque] = {}

    def process(self, pose_results: List[dict]) -> List[dict]:
        """
        pose_results: list of {person_id, keypoints: {name: [x, y, conf]}}
        """
        violations = []

        for person in pose_results:
            person_id = person.get("person_id", "unknown")
            keypoints = person.get("keypoints", {})

            orientation = self._compute_orientation(keypoints)
            if orientation is None:
                continue

            if person_id not in self.person_history:
                self.person_history[person_id] = deque(maxlen=10)

            history = self.person_history[person_id]
            history.append(orientation)

            if len(history) >= self.MIN_FRAMES + 1:
                was_vertical = len(history) >= 4 and history[-4] > self.VERTICAL_THRESHOLD
                is_horizontal = all(h < self.HORIZONTAL_THRESHOLD for h in list(history)[-self.MIN_FRAMES:])

                if was_vertical and is_horizontal:
                    violations.append({
                        "usecase": "fall",
                        "sub_type": "person_fallen",
                        "confidence": self.CONFIDENCE_SCORE,
                        "bbox": person.get("bbox", {"x": 0, "y": 0, "w": 0, "h": 0}),
                        "severity": "CRITICAL",
                        "description": "Person fall detected — immediate response required",
                    })

        # Cleanup stale person IDs
        if len(self.person_history) > 50:
            oldest = list(self.person_history.keys())[0]
            del self.person_history[oldest]

        return violations

    def _compute_orientation(self, keypoints: dict) -> Optional[float]:
        """Returns 0=horizontal, 1=vertical. None if insufficient keypoints."""
        shoulder = keypoints.get("left_shoulder") or keypoints.get("right_shoulder")
        hip = keypoints.get("left_hip") or keypoints.get("right_hip")
        if not shoulder or not hip:
            return None
        dy = abs(shoulder[1] - hip[1])
        dx = abs(shoulder[0] - hip[0])
        return dy / (dy + dx + 1e-6)
