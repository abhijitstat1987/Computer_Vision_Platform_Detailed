import cv2
import asyncio
import numpy as np
import redis.asyncio as aioredis
import logging
import time
from typing import Dict
from config import HEALTH_REPORT_INTERVAL, TAMPER_CHECK_INTERVAL

logger = logging.getLogger(__name__)

TAMPER_TYPES = {
    "blackout": "Mean brightness < 10",
    "low_illumination": "Mean brightness < 25",
    "frozen": "Frame hash identical for 15+ frames",
    "blocked": "High uniform color coverage",
}


class StreamHealthMonitor:
    def __init__(self, redis: aioredis.Redis):
        self.redis = redis
        self.frozen_counts: Dict[str, int] = {}
        self.last_hashes: Dict[str, bytes] = {}
        self.frame_counts: Dict[str, int] = {}
        self.dropped_counts: Dict[str, int] = {}
        self.last_report_time: Dict[str, float] = {}

    async def check_tamper(self, frame: np.ndarray, camera_id: str) -> bool:
        """Run tamper detection heuristics. Returns True if tamper detected."""
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        mean_brightness = float(np.mean(gray))

        # Blackout
        if mean_brightness < 10:
            await self._flag_tamper(camera_id, "blackout")
            return True

        # Low illumination
        if mean_brightness < 25:
            await self._flag_tamper(camera_id, "low_illumination")
            return True

        # Blocked lens — uniform color (std dev < threshold)
        if float(np.std(gray)) < 5.0 and mean_brightness > 200:
            await self._flag_tamper(camera_id, "blocked")
            return True

        # Frozen frame — perceptual hash comparison
        resized = cv2.resize(gray, (8, 8))
        flat = resized.flatten()
        mean_val = float(np.mean(flat))
        phash = bytes([1 if p > mean_val else 0 for p in flat])

        prev_hash = self.last_hashes.get(camera_id)
        if prev_hash is not None:
            diff = sum(a != b for a, b in zip(phash, prev_hash))
            if diff == 0:
                self.frozen_counts[camera_id] = self.frozen_counts.get(camera_id, 0) + 1
                if self.frozen_counts[camera_id] >= 15:
                    await self._flag_tamper(camera_id, "frozen")
                    return True
            else:
                self.frozen_counts[camera_id] = 0

        self.last_hashes[camera_id] = phash

        # Clear tamper flag if all checks pass
        await self.redis.delete(f"tamper:{camera_id}")
        return False

    async def _flag_tamper(self, camera_id: str, tamper_type: str):
        key = f"tamper:{camera_id}"
        already_flagged = await self.redis.get(key)
        if not already_flagged:
            await self.redis.set(key, tamper_type, ex=300)
            await self.redis.set(f"camera:{camera_id}:status", "TAMPERING_DETECTED")
            logger.warning(f"TAMPER DETECTED on camera {camera_id}: {tamper_type}")

            # Publish tamper event for alert processor
            import json
            await self.redis.publish("tamper:detected", json.dumps({
                "camera_id": camera_id,
                "tamper_type": tamper_type,
                "ts": time.time(),
            }))

    async def record_frame(self, camera_id: str, fps: float, latency_ms: int, dropped: int = 0):
        """Store stream health metrics to Redis for periodic DB flush."""
        await self.redis.hSet(f"stream_health:{camera_id}", {
            "fps": str(fps),
            "latency_ms": str(latency_ms),
            "dropped": str(dropped),
            "is_connected": "1",
            "ts": str(time.time()),
        })
        await self.redis.expire(f"stream_health:{camera_id}", 120)

    async def run_periodic_reporter(self, camera_ids: list):
        """Push stream health to platform API every 30s."""
        import httpx
        from config import PLATFORM_API_URL

        while True:
            await asyncio.sleep(HEALTH_REPORT_INTERVAL)
            for cam_id in camera_ids:
                try:
                    data = await self.redis.hGetAll(f"stream_health:{cam_id}")
                    if not data:
                        continue
                    async with httpx.AsyncClient() as client:
                        await client.post(
                            f"{PLATFORM_API_URL}/api/health/stream",
                            json={
                                "cameraId": cam_id,
                                "fps": float(data.get("fps", 0)),
                                "latencyMs": int(data.get("latency_ms", 0)),
                                "droppedFrames": int(data.get("dropped", 0)),
                                "isConnected": data.get("is_connected") == "1",
                            },
                            timeout=5,
                        )
                except Exception as e:
                    logger.debug(f"Health report failed for {cam_id}: {e}")
