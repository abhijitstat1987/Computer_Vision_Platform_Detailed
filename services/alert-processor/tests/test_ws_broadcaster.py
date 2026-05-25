"""
Tests for ws_broadcaster.py — HTTP proxy to platform-api Socket.io broadcast endpoints.
All HTTP calls are mocked; no running API required.
"""
import sys
import os
import types
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

config_stub = types.ModuleType("config")
config_stub.PLATFORM_API_URL = "http://platform-api:3001"
sys.modules.setdefault("config", config_stub)

from ws_broadcaster import WSBroadcaster  # noqa: E402

VIOLATION = {
    "id": "viol-001",
    "usecase_type": "ppe",
    "severity": "HIGH",
    "camera_id": "cam-001",
}


class TestBroadcastViolation(unittest.IsolatedAsyncioTestCase):
    async def test_posts_to_broadcast_violation_endpoint(self):
        broadcaster = WSBroadcaster()
        with patch("httpx.AsyncClient") as MockClient:
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_client = MockClient.return_value.__aenter__.return_value
            mock_client.post = AsyncMock(return_value=mock_resp)

            await broadcaster.broadcast_violation(VIOLATION)

            mock_client.post.assert_awaited_once()
            url = mock_client.post.call_args[0][0]
            assert "/api/internal/broadcast/violation" in url

    async def test_passes_violation_payload_as_json(self):
        broadcaster = WSBroadcaster()
        with patch("httpx.AsyncClient") as MockClient:
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_client = MockClient.return_value.__aenter__.return_value
            mock_client.post = AsyncMock(return_value=mock_resp)

            await broadcaster.broadcast_violation(VIOLATION)

            call_kwargs = mock_client.post.call_args[1]
            assert call_kwargs["json"] == VIOLATION

    async def test_api_error_does_not_crash(self):
        broadcaster = WSBroadcaster()
        with patch("httpx.AsyncClient") as MockClient:
            mock_client = MockClient.return_value.__aenter__.return_value
            mock_client.post = AsyncMock(side_effect=Exception("Connection refused"))
            try:
                await broadcaster.broadcast_violation(VIOLATION)
            except Exception:
                self.fail("broadcast_violation must not propagate HTTP exceptions")


class TestBroadcastTamper(unittest.IsolatedAsyncioTestCase):
    async def test_posts_to_tamper_endpoint(self):
        broadcaster = WSBroadcaster()
        with patch("httpx.AsyncClient") as MockClient:
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_client = MockClient.return_value.__aenter__.return_value
            mock_client.post = AsyncMock(return_value=mock_resp)

            await broadcaster.broadcast_tamper("cam-001", "blackout")

            url = mock_client.post.call_args[0][0]
            assert "/api/internal/broadcast/tamper" in url
            payload = mock_client.post.call_args[1]["json"]
            assert payload["cameraId"] == "cam-001"
            assert payload["tamperType"] == "blackout"


class TestBroadcastCameraStatus(unittest.IsolatedAsyncioTestCase):
    async def test_posts_camera_status_fields(self):
        broadcaster = WSBroadcaster()
        with patch("httpx.AsyncClient") as MockClient:
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_client = MockClient.return_value.__aenter__.return_value
            mock_client.post = AsyncMock(return_value=mock_resp)

            await broadcaster.broadcast_camera_status("cam-001", "ONLINE", fps=9.8, latency_ms=45)

            payload = mock_client.post.call_args[1]["json"]
            assert payload["cameraId"] == "cam-001"
            assert payload["status"] == "ONLINE"
            assert payload["fps"] == 9.8
            assert payload["latencyMs"] == 45


class TestBroadcastVAMetrics(unittest.IsolatedAsyncioTestCase):
    async def test_posts_va_metrics(self):
        broadcaster = WSBroadcaster()
        metrics = {"cpuPct": 30.0, "ramPct": 45.0, "gpuPct": 60.0, "fps": 24.0}
        with patch("httpx.AsyncClient") as MockClient:
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_client = MockClient.return_value.__aenter__.return_value
            mock_client.post = AsyncMock(return_value=mock_resp)

            await broadcaster.broadcast_va_metrics("va-server-01", metrics)

            payload = mock_client.post.call_args[1]["json"]
            assert payload["serverId"] == "va-server-01"
            assert payload["metrics"] == metrics


class TestRetryOnFailure(unittest.IsolatedAsyncioTestCase):
    async def test_retries_on_http_500(self):
        broadcaster = WSBroadcaster()
        with patch("httpx.AsyncClient") as MockClient:
            mock_500 = MagicMock(status_code=500)
            mock_200 = MagicMock(status_code=200)
            mock_client = MockClient.return_value.__aenter__.return_value
            # First call returns 500, second returns 200
            mock_client.post = AsyncMock(side_effect=[mock_500, mock_200])

            await broadcaster.broadcast_violation(VIOLATION)

            assert mock_client.post.call_count == 2


if __name__ == "__main__":
    unittest.main()
