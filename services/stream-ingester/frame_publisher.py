import asyncio
import redis.asyncio as aioredis
import logging
import numpy as np
import cv2
import time
from stream_health import StreamHealthMonitor
from config import TAMPER_CHECK_INTERVAL

logger = logging.getLogger(__name__)


class FramePublisher:
    """
    Wraps RTSPReader to add tamper checking and health metrics before
    publishing frames to Redis Streams.
    """

    def __init__(self, camera_id: str, redis: aioredis.Redis, health_monitor: StreamHealthMonitor):
        self.camera_id = camera_id
        self.redis = redis
        self.health = health_monitor
        self.frame_count = 0
        self.tamper_check_counter = 0
        self.start_time = time.time()

    async def on_frame(self, frame: np.ndarray, ts: float):
        """Called per frame from RTSPReader. Runs tamper check and health tracking."""
        self.frame_count += 1
        self.tamper_check_counter += 1

        # Check tamper every N frames (not every frame for performance)
        if self.tamper_check_counter >= TAMPER_CHECK_INTERVAL:
            self.tamper_check_counter = 0
            await self.health.check_tamper(frame, self.camera_id)

        # Estimate latency: time since frame capture (approximate)
        latency_ms = int((time.time() - ts) * 1000)

        elapsed = time.time() - self.start_time
        fps = self.frame_count / elapsed if elapsed > 0 else 0

        await self.health.record_frame(self.camera_id, fps, latency_ms)

    async def publish_metadata(self, frame_width: int, frame_height: int):
        """Publish camera metadata to Redis on startup."""
        await self.redis.hSet(f"camera:{self.camera_id}:info", {
            "width": str(frame_width),
            "height": str(frame_height),
            "start_ts": str(time.time()),
        })
