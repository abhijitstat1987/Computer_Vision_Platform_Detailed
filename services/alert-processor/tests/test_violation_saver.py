"""
Tests for violation_saver.py — MySQL insertion via mysql-connector-python.
All DB connections are mocked.
"""
import sys
import os
import unittest
from unittest.mock import MagicMock, patch, call

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


class TestViolationSaverParseURL(unittest.TestCase):
    """Test DATABASE_URL parsing without importing the full module."""

    def _parse(self, url: str) -> dict:
        import re
        m = re.match(
            r"mysql://(?P<user>[^:]+):(?P<password>[^@]*)@(?P<host>[^:]+):(?P<port>\d+)/(?P<db>.+)",
            url,
        )
        if not m:
            raise ValueError(f"Cannot parse DATABASE_URL: {url}")
        return m.groupdict()

    def test_standard_url(self):
        result = self._parse("mysql://dsms:dsms_secret@mysql:3306/visionnxt")
        assert result["user"] == "dsms"
        assert result["password"] == "dsms_secret"
        assert result["host"] == "mysql"
        assert result["port"] == "3306"
        assert result["db"] == "visionnxt"

    def test_localhost_url(self):
        result = self._parse("mysql://root:pass@localhost:3306/testdb")
        assert result["host"] == "localhost"

    def test_empty_password(self):
        result = self._parse("mysql://root:@localhost:3306/db")
        assert result["password"] == ""

    def test_invalid_url_raises(self):
        with self.assertRaises(ValueError):
            self._parse("postgres://user:pass@host:5432/db")


class TestViolationSaverSave(unittest.TestCase):
    def setUp(self):
        """Mock mysql.connector before importing violation_saver."""
        self.mock_connection = MagicMock()
        self.mock_cursor = MagicMock()
        self.mock_connection.cursor.return_value.__enter__ = MagicMock(return_value=self.mock_cursor)
        self.mock_connection.cursor.return_value.__exit__ = MagicMock(return_value=False)
        self.mock_cursor.lastrowid = None
        self.mock_cursor.fetchone = MagicMock(return_value=("viol-test-uuid",))

        self.connector_patcher = patch.dict(
            "sys.modules",
            {
                "mysql": MagicMock(),
                "mysql.connector": MagicMock(connect=MagicMock(return_value=self.mock_connection)),
            },
        )
        self.connector_patcher.start()

        config_stub = MagicMock()
        config_stub.DATABASE_URL = "mysql://dsms:secret@localhost:3306/visionnxt"
        sys.modules["config"] = config_stub

    def tearDown(self):
        self.connector_patcher.stop()
        if "violation_saver" in sys.modules:
            del sys.modules["violation_saver"]

    def _make_violation(self, **overrides):
        base = {
            "camera_id": "cam-001",
            "zone_id": "zone-pa01",
            "usecase_type": "ppe",
            "sub_type": "no_helmet",
            "severity": "HIGH",
            "confidence": 0.91,
            "bbox": {"x": 50, "y": 50, "w": 30, "h": 30},
            "description": "Worker missing helmet",
            "frame_ts": 1716000000.0,
        }
        base.update(overrides)
        return base

    def test_save_returns_uuid(self):
        from violation_saver import ViolationSaver
        saver = ViolationSaver()
        violation_id = saver.save(self._make_violation())
        assert violation_id == "viol-test-uuid"
        self.mock_cursor.execute.assert_called()

    def test_save_passes_correct_usecase_type(self):
        from violation_saver import ViolationSaver
        saver = ViolationSaver()
        saver.save(self._make_violation(usecase_type="fire"))
        call_args = self.mock_cursor.execute.call_args
        # The SQL params tuple should include 'fire'
        params = call_args[0][1]
        assert "fire" in params

    def test_update_paths_updates_screenshot_and_clip(self):
        from violation_saver import ViolationSaver
        saver = ViolationSaver()
        saver.update_paths("viol-test-uuid", screenshot="/mnt/nas/shot.jpg", clip="/mnt/nas/clip.mp4")
        self.mock_cursor.execute.assert_called()
        call_args_str = str(self.mock_cursor.execute.call_args_list)
        assert "viol-test-uuid" in call_args_str

    def test_connection_committed_after_save(self):
        from violation_saver import ViolationSaver
        saver = ViolationSaver()
        saver.save(self._make_violation())
        self.mock_connection.commit.assert_called()


class TestViolationSaverRetry(unittest.TestCase):
    """Connection failures should not crash the saver silently."""

    def setUp(self):
        import types
        mysql_stub = types.ModuleType("mysql")
        connector_stub = types.ModuleType("mysql.connector")
        connector_stub.connect = MagicMock(side_effect=Exception("Connection refused"))
        connector_stub.Error = Exception
        mysql_stub.connector = connector_stub
        sys.modules["mysql"] = mysql_stub
        sys.modules["mysql.connector"] = connector_stub

        config_stub = MagicMock()
        config_stub.DATABASE_URL = "mysql://dsms:secret@localhost:3306/visionnxt"
        sys.modules["config"] = config_stub

    def tearDown(self):
        if "violation_saver" in sys.modules:
            del sys.modules["violation_saver"]

    def test_save_raises_on_connection_failure(self):
        from violation_saver import ViolationSaver
        saver = ViolationSaver()
        with self.assertRaises(Exception):
            saver.save({
                "camera_id": "cam-001",
                "usecase_type": "ppe",
                "severity": "HIGH",
                "confidence": 0.9,
                "bbox": {},
                "description": "test",
                "frame_ts": 0.0,
            })


if __name__ == "__main__":
    unittest.main()
