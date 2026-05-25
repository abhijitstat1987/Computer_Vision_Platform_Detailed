import cv2
import asyncio
import redis.asyncio as aioredis
import numpy as np
import time
import logging
import base64
from typing import Optional, Union
from config import FRAME_BUFFER_SIZE, JPEG_QUALITY, RTSP_TIMEOUT_SECS

logger = logging.getLogger(__name__)

RECONNECT_DELAYS = [5, 10, 30, 60]  # exponential backoff steps


def _parse_source(rtsp_url: str) -> Union[int, str]:
    """
    Detect camera source type:
      "0", "1"          → laptop/USB camera index (integer)
      "webcam://0"      → same, alternative syntax
      "rtsp://..."      → RTSP stream (string)
      "/dev/video0"     → Linux video device (string)
    """
    stripped = rtsp_url.strip()
    if stripped.startswith("webcam://"):
        try:
            return int(stripped[len("webcam://"):])
        except ValueError:
            return 0
    try:
        idx = int(stripped)
        return idx  # bare integer string like "0" or "1"
    except ValueError:
        return stripped  # RTSP URL or device path


class RTSPReader:
    def __init__(self, camera_id: str, rtsp_url: str, infer_fps: int, redis: aioredis.Redis):
        self.camera_id = camera_id
        self.rtsp_url = rtsp_url
        self.source = _parse_source(rtsp_url)
        self.is_local = isinstance(self.source, int)
        self.infer_fps = infer_fps
        self.redis = redis
        self.cap: Optional[cv2.VideoCapture] = None
        self.running = False
        self.frame_interval = 1.0 / infer_fps
        self._retry_count = 0

        if self.is_local:
            logger.info(f"Camera {camera_id}: local device index {self.source} (laptop/USB webcam)")

    async def start(self):
        self.running = True
        while self.running:
            try:
                await self._read_loop()
                self._retry_count = 0
            except ConnectionError as e:
                self._retry_count += 1
                await self.redis.set(f"camera:{self.camera_id}:status", "offline")
                await self.redis.set(f"camera:{self.camera_id}:fps", "0")
                if self.is_local:
                    # Local camera: retry quickly — user may have unplugged and re-plugged
                    delay = 3
                    logger.warning(f"Webcam {self.camera_id} lost: {e}. Retrying in {delay}s")
                else:
                    delay = RECONNECT_DELAYS[min(self._retry_count - 1, len(RECONNECT_DELAYS) - 1)]
                    logger.warning(f"Camera {self.camera_id} disconnected: {e}. Retrying in {delay}s (attempt {self._retry_count})")
                    if self._retry_count > 10:
                        await self._notify_offline()
                await asyncio.sleep(delay)
            except Exception as e:
                logger.error(f"Camera {self.camera_id} unexpected error: {e}")
                await asyncio.sleep(5)

    async def stop(self):
        self.running = False
        if self.cap:
            self.cap.release()

    async def _read_loop(self):
        if self.is_local:
            logger.info(f"Opening local camera {self.camera_id}: device index {self.source}")
            self.cap = cv2.VideoCapture(self.source)  # no CAP_FFMPEG for local devices
        else:
            logger.info(f"Connecting to camera {self.camera_id}: {self.rtsp_url}")
            self.cap = cv2.VideoCapture(self.rtsp_url, cv2.CAP_FFMPEG)
            self.cap.set(cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, RTSP_TIMEOUT_SECS * 1000)

        self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 2)

        # For local cameras set requested resolution
        if self.is_local:
            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
            self.cap.set(cv2.CAP_PROP_FPS, self.infer_fps)

        if not self.cap.isOpened():
            if self.is_local:
                raise ConnectionError(f"Cannot open local camera index {self.source}. Is a webcam connected?")
            raise ConnectionError(f"Cannot open RTSP: {self.rtsp_url}")

        await self.redis.set(f"camera:{self.camera_id}:status", "online")
        logger.info(f"Camera {self.camera_id} connected")

        last_frame_time = 0.0
        consecutive_fails = 0
        fps_counter = 0
        fps_window_start = time.time()

        while self.running:
            ret, frame = self.cap.read()

            if not ret:
                consecutive_fails += 1
                if consecutive_fails > 50:
                    raise ConnectionError(f"Camera {self.camera_id}: too many consecutive read failures")
                await asyncio.sleep(0.05)
                continue

            consecutive_fails = 0
            now = time.time()

            # Rate limit to inference FPS
            if now - last_frame_time < self.frame_interval:
                continue
            last_frame_time = now
            fps_counter += 1

            # Update live FPS every 10 seconds
            elapsed = now - fps_window_start
            if elapsed >= 10:
                live_fps = fps_counter / elapsed
                await self.redis.set(f"camera:{self.camera_id}:fps", f"{live_fps:.1f}")
                fps_counter = 0
                fps_window_start = now

            # Encode JPEG
            encode_params = [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY]
            ret_enc, buf = cv2.imencode('.jpg', frame, encode_params)
            if not ret_enc:
                continue

            # Push frame to Redis Stream
            await self.redis.xadd(
                f"stream:{self.camera_id}",
                {
                    "frame": buf.tobytes(),
                    "ts": str(now),
                    "camera_id": self.camera_id,
                    "w": str(frame.shape[1]),
                    "h": str(frame.shape[0]),
                },
                maxlen=FRAME_BUFFER_SIZE,
            )

            # Save latest snapshot (base64) for API endpoint
            await self.redis.set(f"camera:{self.camera_id}:snapshot", base64.b64encode(buf.tobytes()).decode())

        self.cap.release()
        self.cap = None

    async def _notify_offline(self):
        """After 10+ retries, mark camera as persistently offline in the API."""
        try:
            import httpx
            from config import PLATFORM_API_URL
            async with httpx.AsyncClient() as client:
                await client.put(
                    f"{PLATFORM_API_URL}/api/cameras/{self.camera_id}",
                    json={"status": "OFFLINE"},
                    timeout=5,
                )
        except Exception:
            pass
