import asyncio
import logging
import signal
import httpx
import redis.asyncio as aioredis
from config import REDIS_URL, PLATFORM_API_URL, LOG_LEVEL
from rtsp_reader import RTSPReader
from stream_health import StreamHealthMonitor
from frame_publisher import FramePublisher

logging.basicConfig(
    level=getattr(logging, LOG_LEVEL, logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("stream-ingester")


async def fetch_cameras(api_url: str) -> list:
    """Fetch active cameras from Platform API."""
    async with httpx.AsyncClient() as client:
        resp = await client.get(f"{api_url}/api/cameras?active=true", timeout=15)
        resp.raise_for_status()
        cameras = resp.json()
        return [c for c in cameras if c.get("isActive")]


async def main():
    redis_client = aioredis.from_url(REDIS_URL, decode_responses=False)
    health_monitor = StreamHealthMonitor(redis_client)

    # Poll cameras from API on startup (and re-poll every 5 minutes)
    cameras = []
    readers: dict[str, RTSPReader] = {}
    tasks: dict[str, asyncio.Task] = {}

    async def start_reader(cam: dict):
        cam_id = cam["id"]
        rtsp_url = cam.get("rtspUrl", "")
        infer_fps = cam.get("inferFps", 10)

        if not rtsp_url:
            logger.warning(f"Camera {cam_id} has no RTSP URL, skipping")
            return

        publisher = FramePublisher(cam_id, redis_client, health_monitor)
        reader = RTSPReader(cam_id, rtsp_url, infer_fps, redis_client)
        readers[cam_id] = reader
        tasks[cam_id] = asyncio.create_task(reader.start(), name=f"reader-{cam_id}")
        logger.info(f"Started reader for camera {cam_id} @ {infer_fps}fps")

    async def camera_poll_loop():
        while True:
            try:
                active = await fetch_cameras(PLATFORM_API_URL)
                active_ids = {c["id"] for c in active}

                # Start new cameras
                for cam in active:
                    if cam["id"] not in readers:
                        await start_reader(cam)

                # Stop removed cameras
                for cam_id in list(readers.keys()):
                    if cam_id not in active_ids:
                        logger.info(f"Camera {cam_id} removed, stopping reader")
                        await readers[cam_id].stop()
                        tasks[cam_id].cancel()
                        del readers[cam_id]
                        del tasks[cam_id]

            except Exception as e:
                logger.error(f"Camera poll error: {e}")

            await asyncio.sleep(300)  # re-poll every 5 minutes

    async def health_reporter():
        while True:
            await asyncio.sleep(30)
            cam_ids = list(readers.keys())
            await health_monitor.run_periodic_reporter(cam_ids)

    # Initial camera load
    try:
        cameras = await fetch_cameras(PLATFORM_API_URL)
        for cam in cameras:
            await start_reader(cam)
        logger.info(f"Started {len(cameras)} camera readers")
    except Exception as e:
        logger.error(f"Initial camera fetch failed: {e}. Will retry via poll loop.")

    # Run all loops concurrently
    loop = asyncio.get_event_loop()
    shutdown_event = asyncio.Event()

    def handle_shutdown(sig, frame):
        logger.info(f"Shutdown signal received ({sig})")
        shutdown_event.set()

    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, handle_shutdown, sig, None)

    poll_task = asyncio.create_task(camera_poll_loop())
    health_task = asyncio.create_task(health_reporter())

    await shutdown_event.wait()

    logger.info("Shutting down stream ingester...")
    poll_task.cancel()
    health_task.cancel()
    for reader in readers.values():
        await reader.stop()
    for task in tasks.values():
        task.cancel()
    await redis_client.aclose()
    logger.info("Stream ingester stopped.")


if __name__ == "__main__":
    asyncio.run(main())
