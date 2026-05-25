"""
Tests for stream_health.py — tamper detection heuristics and health recording.
Uses synthetic numpy frames; no real camera required.
"""
import asyncio
import sys
import types
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

import numpy as np

# ── Stubs ──────────────────────────────────────────────────────────────────────
config_stub = types.ModuleType("config")
config_stub.HEALTH_REPORT_INTERVAL = 30
config_stub.TAMPER_CHECK_INTERVAL = 5
config_stub.PLATFORM_API_URL = "http://localhost:3001"
sys.modules.setdefault("config", config_stub)

from stream_health import StreamHealthMonitor  # noqa: E402


def make_frame(brightness: int = 128, uniform: bool = False, w: int = 64, h: int = 64) -> np.ndarray:
    """Create an BGR frame with the requested mean brightness."""
    if uniform:
        return np.full((h, w, 3), brightness, dtype=np.uint8)
    frame = np.random.randint(max(0, brightness - 30), min(255, brightness + 30), (h, w, 3), dtype=np.uint8)
    # Force mean close to requested brightness
    diff = int(brightness - frame.mean())
    frame = np.clip(frame.astype(int) + diff, 0, 255).astype(np.uint8)
    return frame


class TestTamperDetectionBlackout(unittest.IsolatedAsyncioTestCase):
    async def test_all_black_frame_triggers_blackout(self):
        redis = AsyncMock()
        redis.get = AsyncMock(return_value=None)
        monitor = StreamHealthMonitor(redis)
        frame = make_frame(brightness=0, uniform=True)
        detected = await monitor.check_tamper(frame, "cam-001")
        assert detected is True
        redis.set.assert_any_call("tamper:cam-001", "blackout", ex=300)

    async def test_normal_frame_clears_tamper_flag(self):
        redis = AsyncMock()
        redis.get = AsyncMock(return_value=None)
        redis.delete = AsyncMock()
        monitor = StreamHealthMonitor(redis)
        frame = make_frame(brightness=128)
        detected = await monitor.check_tamper(frame, "cam-001")
        assert detected is False
        redis.delete.assert_called_with("tamper:cam-001")


class TestTamperDetectionLowIllumination(unittest.IsolatedAsyncioTestCase):
    async def test_dim_frame_triggers_low_illumination(self):
        redis = AsyncMock()
        redis.get = AsyncMock(return_value=None)
        monitor = StreamHealthMonitor(redis)
        frame = make_frame(brightness=15, uniform=True)
        detected = await monitor.check_tamper(frame, "cam-002")
        assert detected is True
        redis.set.assert_any_call("tamper:cam-002", "low_illumination", ex=300)


class TestTamperDetectionBlocked(unittest.IsolatedAsyncioTestCase):
    async def test_very_uniform_bright_frame_triggers_blocked(self):
        redis = AsyncMock()
        redis.get = AsyncMock(return_value=None)
        monitor = StreamHealthMonitor(redis)
        # Uniform white — high brightness, std dev ≈ 0
        frame = np.full((64, 64, 3), 220, dtype=np.uint8)
        detected = await monitor.check_tamper(frame, "cam-003")
        assert detected is True
        redis.set.assert_any_call("tamper:cam-003", "blocked", ex=300)

    async def test_uniform_dark_frame_triggers_blackout_not_blocked(self):
        """Blocked requires mean brightness > 200; dark uniform → blackout."""
        redis = AsyncMock()
        redis.get = AsyncMock(return_value=None)
        monitor = StreamHealthMonitor(redis)
        frame = np.zeros((64, 64, 3), dtype=np.uint8)
        detected = await monitor.check_tamper(frame, "cam-004")
        assert detected is True
        # Should be blackout, not blocked
        calls = [str(c) for c in redis.set.call_args_list]
        assert any("blackout" in c for c in calls)
        assert not any("blocked" in c for c in calls)


class TestTamperDetectionFrozen(unittest.IsolatedAsyncioTestCase):
    async def test_identical_frames_triggers_frozen_after_15(self):
        redis = AsyncMock()
        redis.get = AsyncMock(return_value=None)
        redis.delete = AsyncMock()
        monitor = StreamHealthMonitor(redis)

        # Use a normal-brightness, identical frame 20 times
        frame = make_frame(brightness=128, uniform=False)
        # Ensure it's *identical* every iteration by fixing values
        frame[:] = 128  # uniform mid-grey but mean=128 > 25 and std=0 < 5...
        # Hmm, that would trigger blocked (std<5 and bright>200 doesn't apply here)
        # Let's use brightness=128 and non-uniform
        np.random.seed(42)
        frame = (np.random.rand(64, 64, 3) * 50 + 100).astype(np.uint8)

        results = []
        for _ in range(20):
            result = await monitor.check_tamper(frame.copy(), "cam-005")
            results.append(result)

        # At some point after 15 identical frames, frozen should trigger
        assert any(results[15:])

    async def test_changing_frames_do_not_trigger_frozen(self):
        redis = AsyncMock()
        redis.get = AsyncMock(return_value=None)
        redis.delete = AsyncMock()
        monitor = StreamHealthMonitor(redis)

        np.random.seed(0)
        for _ in range(20):
            frame = (np.random.rand(64, 64, 3) * 200 + 28).astype(np.uint8)
            result = await monitor.check_tamper(frame, "cam-006")
            assert result is False


class TestTamperFlagDeduplication(unittest.IsolatedAsyncioTestCase):
    async def test_already_flagged_tamper_not_republished(self):
        redis = AsyncMock()
        redis.get = AsyncMock(return_value=b"blackout")  # already flagged
        monitor = StreamHealthMonitor(redis)
        frame = make_frame(brightness=0, uniform=True)
        await monitor.check_tamper(frame, "cam-007")
        # set should NOT be called again (already flagged)
        redis.set.assert_not_called()


class TestRecordFrame(unittest.IsolatedAsyncioTestCase):
    async def test_record_frame_stores_to_redis_hash(self):
        redis = AsyncMock()
        monitor = StreamHealthMonitor(redis)
        await monitor.record_frame("cam-001", fps=9.8, latency_ms=42, dropped=1)
        redis.hSet.assert_called_once_with(
            "stream_health:cam-001",
            {
                "fps": "9.8",
                "latency_ms": "42",
                "dropped": "1",
                "is_connected": "1",
                "ts": unittest.mock.ANY,
            },
        )
        redis.expire.assert_called_once_with("stream_health:cam-001", 120)


if __name__ == "__main__":
    unittest.main()
