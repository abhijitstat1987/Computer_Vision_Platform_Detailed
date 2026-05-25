"""
Standalone webcam → Redis test (runs directly on Windows, no Docker required).

Usage:
    pip install opencv-python redis
    python tools/webcam_test.py [--camera 0] [--fps 10] [--redis redis://localhost:6379] [--camera-id cam-001]

What it does:
    1. Opens the laptop/USB webcam at the given device index.
    2. Encodes each captured frame as JPEG.
    3. Pushes it to the Redis Stream  stream:{camera_id}  (same format the stream-ingester uses).
    4. Saves a base64 snapshot to  camera:{camera_id}:snapshot  (for the live-view API).
    5. Reports live FPS every 10 seconds.

Press Ctrl-C to stop.
"""

import argparse
import asyncio
import base64
import logging
import time

import cv2
import redis.asyncio as aioredis

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("webcam_test")

FRAME_BUFFER_SIZE = 300   # max entries in Redis Stream
JPEG_QUALITY      = 75


async def run(camera_index: int, infer_fps: int, redis_url: str, camera_id: str):
    r = aioredis.from_url(redis_url, decode_responses=False)

    cap = cv2.VideoCapture(camera_index)
    if not cap.isOpened():
        logger.error(f"Cannot open webcam at index {camera_index}. Is a webcam connected?")
        return

    cap.set(cv2.CAP_PROP_FRAME_WIDTH,  1280)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
    cap.set(cv2.CAP_PROP_FPS,          infer_fps)
    cap.set(cv2.CAP_PROP_BUFFERSIZE,   2)

    actual_w  = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    actual_h  = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    actual_fps = cap.get(cv2.CAP_PROP_FPS)
    logger.info(f"Webcam opened: {actual_w}x{actual_h} @ {actual_fps:.0f} fps (device index {camera_index})")

    await r.set(f"camera:{camera_id}:status", "online")

    frame_interval   = 1.0 / infer_fps
    last_frame_time  = 0.0
    fps_counter      = 0
    fps_window_start = time.time()
    frame_count      = 0

    logger.info(f"Streaming to Redis stream:  stream:{camera_id}")
    logger.info("Press Ctrl-C to stop.\n")

    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                logger.warning("Frame read failed — webcam disconnected?")
                await asyncio.sleep(0.1)
                continue

            now = time.time()
            if now - last_frame_time < frame_interval:
                await asyncio.sleep(0.005)
                continue
            last_frame_time = now

            # Encode JPEG
            ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY])
            if not ok:
                continue

            raw = buf.tobytes()
            frame_count += 1
            fps_counter  += 1

            # Push to Redis Stream
            await r.xadd(
                f"stream:{camera_id}",
                {
                    "frame":     raw,
                    "ts":        str(now),
                    "camera_id": camera_id.encode(),
                    "w":         str(frame.shape[1]).encode(),
                    "h":         str(frame.shape[0]).encode(),
                },
                maxlen=FRAME_BUFFER_SIZE,
            )

            # Save snapshot for live-view API
            await r.set(f"camera:{camera_id}:snapshot", base64.b64encode(raw).decode())

            # Report FPS every 10 s
            elapsed = now - fps_window_start
            if elapsed >= 10:
                live_fps = fps_counter / elapsed
                await r.set(f"camera:{camera_id}:fps", f"{live_fps:.1f}")
                logger.info(f"[{camera_id}] Pushed {frame_count} frames total | live {live_fps:.1f} fps")
                fps_counter      = 0
                fps_window_start = now

    except (KeyboardInterrupt, asyncio.CancelledError):
        logger.info("Stopping.")
    finally:
        cap.release()
        await r.set(f"camera:{camera_id}:status", "offline")
        await r.set(f"camera:{camera_id}:fps", "0")
        await r.aclose()
        logger.info(f"Done. Total frames pushed: {frame_count}")


def main():
    parser = argparse.ArgumentParser(description="Push laptop webcam frames into Redis (VisionNxt test mode)")
    parser.add_argument("--camera",    type=int, default=0,                        help="Webcam device index (default 0)")
    parser.add_argument("--fps",       type=int, default=10,                       help="Inference FPS (default 10)")
    parser.add_argument("--redis",     default="redis://localhost:6379",            help="Redis URL")
    parser.add_argument("--camera-id", dest="camera_id", default="cam-001",        help="Camera ID in the database (default cam-001)")
    args = parser.parse_args()

    asyncio.run(run(args.camera, args.fps, args.redis, args.camera_id))


if __name__ == "__main__":
    main()
