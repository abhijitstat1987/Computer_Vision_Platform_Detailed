"""
Tests for all 9 AI safety use-case detectors.
No YOLO model or GPU required — detectors operate on pre-parsed detection dicts.
"""
import sys
import os
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "usecases"))

# zone_filter must be importable from the parent package
from zone_filter import filter_detections  # noqa: F401


def det(class_name, conf=0.9, x=50.0, y=50.0, w=20.0, h=20.0):
    return {"class_name": class_name, "conf": conf, "x": x, "y": y, "w": w, "h": h}


# ─────────────────────────────────────────────────────────────────────────────
# UC-01  PPE Detector
# ─────────────────────────────────────────────────────────────────────────────
from usecases.ppe_detector import PPEDetector  # noqa: E402


class TestPPEDetector(unittest.TestCase):
    def setUp(self):
        self.detector = PPEDetector()

    def test_no_helmet_triggers_violation(self):
        results = self.detector.process([det("no_helmet")])
        assert len(results) == 1
        assert results[0]["sub_type"] == "no_helmet"
        assert results[0]["severity"] == "HIGH"

    def test_no_jacket_triggers_violation(self):
        results = self.detector.process([det("no_jacket")])
        assert len(results) == 1
        assert results[0]["sub_type"] == "no_jacket"
        assert results[0]["severity"] == "HIGH"

    def test_no_shoe_triggers_medium_violation(self):
        results = self.detector.process([det("no_shoe")])
        assert len(results) == 1
        assert results[0]["severity"] == "MEDIUM"

    def test_compliant_worker_no_violation(self):
        results = self.detector.process([det("person"), det("helmet"), det("jacket")])
        assert results == []

    def test_multiple_violations_in_one_frame(self):
        results = self.detector.process([det("no_helmet"), det("no_jacket"), det("no_shoe")])
        assert len(results) == 3

    def test_zone_filter_applied(self):
        # Detection at (200, 200) — outside SQUARE polygon (0-100)
        square = [(0, 0), (100, 0), (100, 100), (0, 100)]
        results = self.detector.process([det("no_helmet", x=200.0, y=200.0)], zone_polygon=square)
        assert results == []

    def test_description_references_missing_item(self):
        results = self.detector.process([det("no_helmet")])
        assert "helmet" in results[0]["description"].lower()

    def test_empty_detections_returns_empty(self):
        assert self.detector.process([]) == []


# ─────────────────────────────────────────────────────────────────────────────
# UC-03  Fire & Smoke Detector
# ─────────────────────────────────────────────────────────────────────────────
from usecases.fire_detector import FireDetector  # noqa: E402


class TestFireDetector(unittest.TestCase):
    def setUp(self):
        self.detector = FireDetector()

    def test_fire_alerts_immediately(self):
        results = self.detector.process([det("fire", conf=0.95)], camera_id="cam-01")
        assert len(results) == 1
        assert results[0]["sub_type"] == "fire_visible"
        assert results[0]["severity"] == "CRITICAL"

    def test_single_smoke_frame_no_alert(self):
        results = self.detector.process([det("smoke", conf=0.85)], camera_id="cam-02")
        assert results == []

    def test_smoke_persists_3_frames_triggers_alert(self):
        for _ in range(2):
            r = self.detector.process([det("smoke", conf=0.85)], camera_id="cam-03")
            assert r == []
        results = self.detector.process([det("smoke", conf=0.85)], camera_id="cam-03")
        assert len(results) == 1
        assert results[0]["sub_type"] == "smoke_detected"
        assert results[0]["severity"] == "HIGH"

    def test_fire_and_smoke_same_frame_only_fire_reported(self):
        """Fire takes priority — smoke alert suppressed when fire present."""
        results = self.detector.process([det("fire"), det("smoke")], camera_id="cam-04")
        sub_types = [r["sub_type"] for r in results]
        assert "fire_visible" in sub_types
        assert "smoke_detected" not in sub_types

    def test_smoke_counter_resets_after_gap(self):
        """Smoke gap resets persistence counter → no alert resumes."""
        for _ in range(2):
            self.detector.process([det("smoke")], camera_id="cam-05")
        self.detector.process([], camera_id="cam-05")  # gap frame
        results = self.detector.process([det("smoke")], camera_id="cam-05")
        # Counter reset, 1 frame not enough
        assert results == []

    def test_empty_detections_returns_empty(self):
        assert self.detector.process([], camera_id="cam-06") == []


# ─────────────────────────────────────────────────────────────────────────────
# UC-07  Fall Detector
# ─────────────────────────────────────────────────────────────────────────────
from usecases.fall_detector import PersonFallDetector  # noqa: E402


def pose(person_id, shoulder_y, hip_y, shoulder_x=10.0, hip_x=10.0):
    return {
        "person_id": person_id,
        "keypoints": {
            "left_shoulder": [shoulder_x, shoulder_y, 0.9],
            "left_hip":      [hip_x,      hip_y,      0.9],
        },
        "bbox": {"x": 0, "y": 0, "w": 50, "h": 100},
    }


class TestPersonFallDetector(unittest.TestCase):
    def setUp(self):
        self.detector = PersonFallDetector()

    def test_no_keypoints_skipped_gracefully(self):
        results = self.detector.process([{"person_id": "p1", "keypoints": {}}])
        assert results == []

    def test_upright_person_no_violation(self):
        # shoulder_y << hip_y → large dy → vertical orientation ≈ 1.0
        results = []
        for _ in range(5):
            results = self.detector.process([pose("p1", shoulder_y=20.0, hip_y=80.0)])
        assert results == []

    def test_fallen_person_triggers_violation(self):
        """
        Simulate: 4 vertical frames, then 3+ horizontal frames.
        Vertical: dy >> dx (shoulder/hip vertically separated)
        Horizontal: dx >> dy (shoulder/hip at similar height)
        """
        detector = PersonFallDetector()
        # Vertical frames (shoulder much higher than hip)
        for _ in range(4):
            detector.process([pose("p1", shoulder_y=20.0, hip_y=80.0, shoulder_x=10.0, hip_x=10.0)])
        # Horizontal frames (shoulder and hip at same height, separated horizontally)
        results = []
        for _ in range(3):
            results = detector.process([pose("p1", shoulder_y=50.0, hip_y=52.0, shoulder_x=10.0, hip_x=80.0)])

        # At some point a fall must be detected
        assert len(results) > 0
        assert results[0]["sub_type"] == "person_fallen"
        assert results[0]["severity"] == "CRITICAL"

    def test_empty_pose_list_returns_empty(self):
        assert self.detector.process([]) == []

    def test_multiple_persons_tracked_independently(self):
        detector = PersonFallDetector()
        for _ in range(4):
            detector.process([
                pose("p1", shoulder_y=20.0, hip_y=80.0, shoulder_x=10.0, hip_x=10.0),
                pose("p2", shoulder_y=20.0, hip_y=80.0, shoulder_x=10.0, hip_x=10.0),
            ])
        for _ in range(3):
            results = detector.process([
                pose("p1", shoulder_y=50.0, hip_y=52.0, shoulder_x=10.0, hip_x=80.0),  # fallen
                pose("p2", shoulder_y=20.0, hip_y=80.0, shoulder_x=10.0, hip_x=10.0),  # upright
            ])
        person_ids = {r.get("person_id") for r in results}
        # p2 upright — should not be flagged
        assert "p2" not in person_ids


# ─────────────────────────────────────────────────────────────────────────────
# UC-02  Camera Tamper Detector
# ─────────────────────────────────────────────────────────────────────────────
from usecases.tamper_detector import TamperDetector  # noqa: E402


class TestTamperDetector(unittest.TestCase):
    def setUp(self):
        self.detector = TamperDetector()

    def test_tampering_class_triggers_violation(self):
        results = self.detector.process([det("camera_tamper", conf=0.88)])
        assert len(results) == 1
        assert results[0]["severity"] == "CRITICAL"

    def test_no_tamper_class_no_violation(self):
        assert self.detector.process([det("person")]) == []

    def test_empty_returns_empty(self):
        assert self.detector.process([]) == []


# ─────────────────────────────────────────────────────────────────────────────
# UC-04  Intrusion Detector
# ─────────────────────────────────────────────────────────────────────────────
from usecases.intrusion_detector import IntrusionDetector  # noqa: E402


class TestIntrusionDetector(unittest.TestCase):
    def setUp(self):
        self.detector = IntrusionDetector()

    def test_person_in_restricted_zone_triggers(self):
        # IntrusionDetector detects any person class — violation depends on zone being restricted
        results = self.detector.process([det("person", conf=0.85)])
        assert len(results) == 1
        assert results[0]["usecase"] == "intrusion"

    def test_zone_filter_excludes_outside_detection(self):
        square = [(0, 0), (100, 0), (100, 100), (0, 100)]
        results = self.detector.process([det("person", x=200.0, y=200.0)], zone_polygon=square)
        assert results == []

    def test_empty_returns_empty(self):
        assert self.detector.process([]) == []


# ─────────────────────────────────────────────────────────────────────────────
# UC-05  Barricade Detector
# ─────────────────────────────────────────────────────────────────────────────
from usecases.barricade_detector import BarricadeDetector  # noqa: E402


class TestBarricadeDetector(unittest.TestCase):
    def setUp(self):
        self.detector = BarricadeDetector()

    def test_no_barricade_in_work_zone_triggers(self):
        results = self.detector.process([det("no_barricade", conf=0.82)])
        assert len(results) >= 1
        assert results[0]["usecase"] == "barricade"

    def test_barricade_present_no_violation(self):
        results = self.detector.process([det("barricade", conf=0.90)])
        assert results == []

    def test_empty_returns_empty(self):
        assert self.detector.process([]) == []


# ─────────────────────────────────────────────────────────────────────────────
# UC-06  Height / Working at Height Detector
# ─────────────────────────────────────────────────────────────────────────────
from usecases.height_detector import HeightDetector  # noqa: E402


class TestHeightDetector(unittest.TestCase):
    def setUp(self):
        self.detector = HeightDetector()

    def test_no_harness_at_height_triggers(self):
        results = self.detector.process([det("no_harness", conf=0.87)])
        assert len(results) == 1
        assert results[0]["usecase"] == "height"

    def test_harness_worn_no_violation(self):
        results = self.detector.process([det("harness", conf=0.90)])
        assert results == []

    def test_empty_returns_empty(self):
        assert self.detector.process([]) == []


# ─────────────────────────────────────────────────────────────────────────────
# UC-08  No Motion Detector
# ─────────────────────────────────────────────────────────────────────────────
from usecases.nomotion_detector import NoMotionDetector  # noqa: E402


class TestNoMotionDetector(unittest.TestCase):
    def setUp(self):
        self.detector = NoMotionDetector()

    def test_stationary_person_triggers_after_threshold(self):
        """Person bbox center must stay in same position for 30s (mocked with many calls)."""
        import time
        # Patch time.time to advance 31 seconds in 2 calls
        original_time = time.time
        call_count = [0]

        def fake_time():
            call_count[0] += 1
            return call_count[0] * 16.0  # each call advances 16s

        time.time = fake_time
        try:
            results_history = []
            for _ in range(4):
                r = self.detector.process([det("person", x=50.0, y=50.0)])
                results_history.extend(r)
        finally:
            time.time = original_time

        assert any(v["usecase"] == "nomotion" for v in results_history)

    def test_moving_person_no_violation(self):
        results = []
        for x_pos in range(0, 200, 10):  # person moving across frame
            results.extend(self.detector.process([det("person", x=float(x_pos), y=50.0)]))
        assert results == []

    def test_empty_detections_returns_empty(self):
        assert self.detector.process([]) == []


# ─────────────────────────────────────────────────────────────────────────────
# UC-09  Lifting Safety Detector
# ─────────────────────────────────────────────────────────────────────────────
from usecases.lifting_detector import LiftingDetector  # noqa: E402


class TestLiftingDetector(unittest.TestCase):
    def setUp(self):
        self.detector = LiftingDetector()

    def test_improper_lift_posture_triggers(self):
        results = self.detector.process([det("improper_lift", conf=0.83)])
        assert len(results) == 1
        assert results[0]["usecase"] == "lifting"

    def test_proper_lift_no_violation(self):
        results = self.detector.process([det("proper_lift", conf=0.90)])
        assert results == []

    def test_empty_returns_empty(self):
        assert self.detector.process([]) == []


if __name__ == "__main__":
    unittest.main()
