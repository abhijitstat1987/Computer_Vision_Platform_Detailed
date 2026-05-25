"""
Demo Stream Generator
Reads a local MP4 file in a loop and injects frames directly into Redis Streams
for each configured camera — simulating 16 RTSP cameras without real hardware.

Usage:
  python demo_stream_generator.py [--video path/to/sample.mp4] [--fps 10] [--cameras 16]
"""

import asyncio
import argparse
import redis.asyncio as aioredis
import cv2
import numpy as np
import time
import logging
import os
import sys

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("demo-stream")

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
JPEG_QUALITY = 80
FRAME_MAXLEN = 30

DEMO_CAMERA_IDS = [f"cam-{str(i+1).padStart_like(3)}" for i in range(16)]


def pad(n: int, width: int = 3) -> str:
    return str(n).zfill(width)


DEMO_CAMERAS = [f"cam-{pad(i+1)}" for i in range(16)]


def draw_hud(frame: np.ndarray, camera_id: str, ts: float, frame_num: int) -> np.ndarray:
    """Draw camera ID, timestamp, and frame number overlay on frame."""
    annotated = frame.copy()
    h, w = annotated.shape[:2]

    # Semi-transparent overlay bar
    overlay = annotated.copy()
    cv2.rectangle(overlay, (0, 0), (w, 40), (0, 0, 0), -1)
    cv2.addWeighted(overlay, 0.6, annotated, 0.4, 0, annotated)

    from datetime import datetime
    dt_str = datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M:%S")
    cv2.putText(annotated, f"DEMO | {camera_id.upper()} | {dt_str} | Frame: {frame_num}",
                (10, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1)

    # Blinking "DEMO" badge
    if int(ts * 2) % 2 == 0:
        cv2.rectangle(annotated, (w - 85, 8), (w - 8, 32), (0, 0, 200), -1)
        cv2.putText(annotated, "DEMO", (w - 78, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1)

    return annotated


async def stream_camera(camera_id: str, video_path: str, fps: int, redis: aioredis.Redis, offset_frames: int = 0):
    """Push frames from video to Redis Stream for one camera."""
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        logger.error(f"Cannot open video: {video_path}")
        return

    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    # Stagger cameras so they don't all show the same frame
    cap.set(cv2.CAP_PROP_POS_FRAMES, offset_frames % max(total_frames, 1))

    frame_interval = 1.0 / fps
    frame_num = offset_frames
    await redis.set(f"camera:{camera_id}:status", "online")
    logger.info(f"Demo stream started: {camera_id} @ {fps}fps")

    while True:
        ret, frame = cap.read()
        if not ret:
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            frame_num = 0
            ret, frame = cap.read()
            if not ret:
                break

        # Resize to 1280x720 for consistency
        frame = cv2.resize(frame, (1280, 720))
        ts = time.time()
        annotated = draw_hud(frame, camera_id, ts, frame_num)

        _, buf = cv2.imencode('.jpg', annotated, [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY])

        await redis.xadd(
            f"stream:{camera_id}",
            {
                "frame": buf.tobytes(),
                "ts": str(ts),
                "camera_id": camera_id,
                "w": "1280",
                "h": "720",
            },
            maxlen=FRAME_MAXLEN,
        )

        import base64
        await redis.set(f"camera:{camera_id}:snapshot", base64.b64encode(buf.tobytes()).decode())
        await redis.set(f"camera:{camera_id}:fps", str(fps))

        frame_num += 1
        await asyncio.sleep(frame_interval)

    cap.release()


async def main():
    parser = argparse.ArgumentParser(description="VisionNxt Demo Stream Generator")
    parser.add_argument("--video", default="sample.mp4", help="Path to sample MP4 video")
    parser.add_argument("--fps", type=int, default=10, help="Frames per second to inject")
    parser.add_argument("--cameras", type=int, default=16, help="Number of camera streams to simulate")
    args = parser.parse_args()

    if not os.path.exists(args.video):
        logger.error(f"Video file not found: {args.video}")
        logger.info("Download a sample: curl -L https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4 -o sample.mp4")
        sys.exit(1)

    redis_client = aioredis.from_url(REDIS_URL, decode_responses=False)
    camera_ids = DEMO_CAMERAS[:args.cameras]

    logger.info(f"Starting demo streams for {len(camera_ids)} cameras @ {args.fps}fps")

    # Get total frames to stagger camera offsets
    cap = cv2.VideoCapture(args.video)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    cap.release()

    tasks = [
        asyncio.create_task(
            stream_camera(cam_id, args.video, args.fps, redis_client, i * (total_frames // len(camera_ids)))
        )
        for i, cam_id in enumerate(camera_ids)
    ]

    logger.info(f"All {len(camera_ids)} demo streams running. Press Ctrl+C to stop.")

    try:
        await asyncio.gather(*tasks)
    except asyncio.CancelledError:
        pass
    finally:
        for t in tasks:
            t.cancel()
        await redis_client.aclose()
        logger.info("Demo streams stopped.")


if __name__ == "__main__":
    asyncio.run(main())
