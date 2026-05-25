"""
Tests for rtsp_reader.py — _parse_source() helper and RTSPReader reconnect logic.
No actual camera or Redis connection required (all I/O is mocked).
"""
import asyncio
import sys
import types
import unittest
from unittest.mock import AsyncMock, MagicMock, patch, PropertyMock

# ── Provide lightweight stubs for cv2 and redis so we can import without GPU ──
cv2_stub = types.ModuleType("cv2")
cv2_stub.VideoCapture = MagicMock
cv2_stub.CAP_FFMPEG = 1900
cv2_stub.CAP_PROP_BUFFERSIZE = 38
cv2_stub.CAP_PROP_FRAME_WIDTH = 3
cv2_stub.CAP_PROP_FRAME_HEIGHT = 4
cv2_stub.CAP_PROP_FPS = 5
cv2_stub.CAP_PROP_OPEN_TIMEOUT_MSEC = 11250
cv2_stub.IMWRITE_JPEG_QUALITY = 1
cv2_stub.imencode = MagicMock(return_value=(True, MagicMock(tobytes=lambda: b"\xff\xd8")))
sys.modules.setdefault("cv2", cv2_stub)

redis_stub = types.ModuleType("redis")
redis_asyncio = types.ModuleType("redis.asyncio")
redis_asyncio.Redis = MagicMock
sys.modules.setdefault("redis", redis_stub)
sys.modules.setdefault("redis.asyncio", redis_asyncio)

config_stub = types.ModuleType("config")
config_stub.FRAME_BUFFER_SIZE = 30
config_stub.JPEG_QUALITY = 75
config_stub.RTSP_TIMEOUT_SECS = 10
config_stub.PLATFORM_API_URL = "http://localhost:3001"
sys.modules.setdefault("config", config_stub)

from rtsp_reader import _parse_source, RTSPReader  # noqa: E402


class TestParseSource(unittest.TestCase):
    def test_integer_string_returns_int(self):
        assert _parse_source("0") == 0
        assert _parse_source("1") == 1
        assert _parse_source("  2  ") == 2

    def test_webcam_scheme_returns_int(self):
        assert _parse_source("webcam://0") == 0
        assert _parse_source("webcam://2") == 2

    def test_webcam_scheme_bad_index_defaults_to_zero(self):
        assert _parse_source("webcam://abc") == 0

    def test_rtsp_url_returns_string(self):
        url = "rtsp://192.168.1.10:554/stream1"
        assert _parse_source(url) == url

    def test_linux_device_path_returns_string(self):
        assert _parse_source("/dev/video0") == "/dev/video0"

    def test_empty_string_returns_empty_string(self):
        # Empty string can't be an int — returned as-is
        assert _parse_source("") == ""


class TestRTSPReaderInit(unittest.TestCase):
    def _make_reader(self, rtsp_url: str):
        redis_mock = AsyncMock()
        return RTSPReader("cam-001", rtsp_url, 10, redis_mock)

    def test_local_flag_for_integer_source(self):
        reader = self._make_reader("0")
        assert reader.is_local is True
        assert reader.source == 0

    def test_local_flag_for_webcam_scheme(self):
        reader = self._make_reader("webcam://1")
        assert reader.is_local is True
        assert reader.source == 1

    def test_not_local_for_rtsp(self):
        reader = self._make_reader("rtsp://192.168.1.10:554/s1")
        assert reader.is_local is False
        assert isinstance(reader.source, str)

    def test_frame_interval(self):
        reader = self._make_reader("0")
        assert abs(reader.frame_interval - 0.1) < 1e-9  # 1/10 fps


class TestRTSPReaderStop(unittest.IsolatedAsyncioTestCase):
    async def test_stop_sets_running_false(self):
        redis_mock = AsyncMock()
        reader = RTSPReader("cam-001", "0", 10, redis_mock)
        reader.cap = MagicMock()
        reader.running = True
        await reader.stop()
        assert reader.running is False
        reader.cap.release.assert_called_once()

    async def test_stop_without_cap_does_not_raise(self):
        redis_mock = AsyncMock()
        reader = RTSPReader("cam-001", "0", 10, redis_mock)
        reader.running = True
        await reader.stop()  # cap is None — must not raise
        assert reader.running is False


class TestRTSPReaderConnectionError(unittest.IsolatedAsyncioTestCase):
    async def test_local_camera_retries_on_connection_error(self):
        """When _read_loop raises ConnectionError for a local camera, start()
        should set status=offline and schedule a 3-second retry (not exponential)."""
        redis_mock = AsyncMock()
        reader = RTSPReader("cam-001", "0", 10, redis_mock)

        call_count = 0

        async def fake_read_loop():
            nonlocal call_count
            call_count += 1
            if call_count == 1:
                raise ConnectionError("webcam lost")
            # Second call: stop the loop
            reader.running = False

        reader._read_loop = fake_read_loop

        with patch("asyncio.sleep", new_callable=AsyncMock) as mock_sleep:
            await reader.start()

        # Local camera uses 3s fixed delay
        mock_sleep.assert_any_call(3)
        redis_mock.set.assert_any_call("camera:cam-001:status", "offline")

    async def test_rtsp_camera_uses_exponential_backoff(self):
        """RTSP cameras should use RECONNECT_DELAYS list for retry."""
        redis_mock = AsyncMock()
        reader = RTSPReader("cam-001", "rtsp://192.168.1.10:554/s1", 10, redis_mock)

        call_count = 0

        async def fake_read_loop():
            nonlocal call_count
            call_count += 1
            if call_count < 3:
                raise ConnectionError("RTSP disconnected")
            reader.running = False

        reader._read_loop = fake_read_loop

        with patch("asyncio.sleep", new_callable=AsyncMock) as mock_sleep:
            await reader.start()

        sleep_args = [c.args[0] for c in mock_sleep.call_args_list]
        # First retry: 5s, second retry: 10s (RECONNECT_DELAYS[0], [1])
        assert 5 in sleep_args
        assert 10 in sleep_args


class TestRTSPReaderReadLoop(unittest.IsolatedAsyncioTestCase):
    async def test_cannot_open_local_camera_raises_connection_error(self):
        redis_mock = AsyncMock()
        reader = RTSPReader("cam-001", "0", 10, redis_mock)

        cap_mock = MagicMock()
        cap_mock.isOpened.return_value = False
        cap_mock.set = MagicMock()
        cap_mock.read = MagicMock(return_value=(False, None))
        cap_mock.release = MagicMock()

        with patch("cv2.VideoCapture", return_value=cap_mock):
            with self.assertRaises(ConnectionError) as ctx:
                await reader._read_loop()
            assert "Cannot open local camera" in str(ctx.exception)

    async def test_cannot_open_rtsp_raises_connection_error(self):
        redis_mock = AsyncMock()
        reader = RTSPReader("cam-001", "rtsp://1.2.3.4:554/s", 10, redis_mock)

        cap_mock = MagicMock()
        cap_mock.isOpened.return_value = False
        cap_mock.set = MagicMock()
        cap_mock.release = MagicMock()

        with patch("cv2.VideoCapture", return_value=cap_mock):
            with self.assertRaises(ConnectionError) as ctx:
                await reader._read_loop()
            assert "Cannot open RTSP" in str(ctx.exception)

    async def test_consecutive_read_failures_raise_connection_error(self):
        redis_mock = AsyncMock()
        reader = RTSPReader("cam-001", "0", 10, redis_mock)
        reader.running = True

        cap_mock = MagicMock()
        cap_mock.isOpened.return_value = True
        cap_mock.set = MagicMock()
        cap_mock.release = MagicMock()
        cap_mock.read = MagicMock(return_value=(False, None))  # always fail

        with patch("cv2.VideoCapture", return_value=cap_mock):
            with patch("asyncio.sleep", new_callable=AsyncMock):
                with self.assertRaises(ConnectionError) as ctx:
                    await reader._read_loop()
                assert "consecutive read failures" in str(ctx.exception)


if __name__ == "__main__":
    unittest.main()
