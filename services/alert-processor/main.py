import asyncio
import json
import logging
import signal
import time
import redis.asyncio as aioredis
import httpx
from alert_rules import AlertRulesEngine
from violation_saver import ViolationSaver
from screenshot_saver import save_screenshot
from clip_extractor import extract_clip
from notifier import send_email, send_sms, build_violation_email, build_violation_sms
from ws_broadcaster import broadcast_violation, broadcast_tamper
from cloud_publisher import push_violation_to_cloud, upload_clip_to_s3, upload_screenshot_to_s3
from config import REDIS_URL, PLATFORM_API_URL, LOG_LEVEL

logging.basicConfig(
    level=getattr(logging, LOG_LEVEL, logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("alert-processor")


async def fetch_camera_info(camera_id: str, api_url: str) -> dict:
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(f"{api_url}/api/cameras/{camera_id}", timeout=5)
            return resp.json() if resp.status_code == 200 else {}
    except Exception:
        return {}


async def process_detections(redis_client: aioredis.Redis, rules: AlertRulesEngine, saver: ViolationSaver):
    """Main loop: read from detections:* streams and process each violation."""
    camera_stream_ids: dict = {}

    while True:
        try:
            # Discover active detection streams
            keys = await redis_client.keys("detections:*")
            if not keys:
                await asyncio.sleep(0.5)
                continue

            # Decode key bytes if needed
            stream_keys = [k.decode() if isinstance(k, bytes) else k for k in keys]
            streams = {sk: camera_stream_ids.get(sk, "$") for sk in stream_keys}

            results = await redis_client.xread(streams=streams, count=5, block=200)
            if not results:
                continue

            for stream_key, messages in results:
                sk = stream_key.decode() if isinstance(stream_key, bytes) else stream_key
                camera_id = sk.replace("detections:", "")

                for msg_id, msg_data in messages:
                    mid = msg_id.decode() if isinstance(msg_id, bytes) else msg_id
                    camera_stream_ids[sk] = mid

                    try:
                        violations_raw = msg_data.get(b"violations") or msg_data.get("violations", "[]")
                        if isinstance(violations_raw, bytes):
                            violations_raw = violations_raw.decode()
                        violations = json.loads(violations_raw)
                        ts_raw = msg_data.get(b"ts") or msg_data.get("ts", b"0")
                        ts = float(ts_raw.decode() if isinstance(ts_raw, bytes) else ts_raw)

                        for v in violations:
                            await process_single_violation(
                                v, camera_id, ts, redis_client, rules, saver
                            )
                    except Exception as e:
                        logger.error(f"Error processing detection from {camera_id}: {e}")

        except Exception as e:
            logger.error(f"Detection loop error: {e}")
            await asyncio.sleep(1)


async def process_single_violation(
    violation: dict,
    camera_id: str,
    ts: float,
    redis: aioredis.Redis,
    rules: AlertRulesEngine,
    saver: ViolationSaver,
):
    usecase = violation.get("usecase", "unknown")
    confidence = violation.get("confidence", 0.0)

    # Apply alert rules (cooldown, max/hr, schedule, confidence threshold)
    if not await rules.should_alert(camera_id, usecase, confidence):
        return

    # Fetch camera metadata
    cam_info = await fetch_camera_info(camera_id, PLATFORM_API_URL)
    camera_name = cam_info.get("name", camera_id)
    zone_id = cam_info.get("zoneId") or await saver.get_zone_id_for_camera(camera_id)
    zone_name = cam_info.get("zone", {}).get("name", "Unknown Zone") if cam_info else "Unknown Zone"

    # Get frame for screenshot
    frame_data = await redis.get(f"camera:{camera_id}:snapshot")
    frame_bytes = None
    if frame_data:
        import base64
        frame_bytes = base64.b64decode(frame_data)

    # 1. Save violation to DB first (get ID)
    violation["camera_id"] = camera_id
    violation["zone_id"] = zone_id
    violation["ts"] = ts
    violation["bboxes"] = [violation.get("bbox", {})]

    violation_id = await saver.save(violation)

    # 2. Save annotated screenshot to NAS
    screenshot_path = None
    if frame_bytes:
        screenshot_path = await save_screenshot(frame_bytes, violation_id, [violation])

    # 3. Extract video clip
    clip_path = await extract_clip(camera_id, ts, violation_id)

    # 4. Update DB paths
    await saver.update_paths(violation_id, screenshot_path=screenshot_path, clip_path=clip_path)

    # 5. Upload to S3 (async, non-blocking)
    clip_url = None
    if clip_path:
        clip_url = await upload_clip_to_s3(violation_id, clip_path)
        if clip_url:
            await saver.update_paths(violation_id, clip_url=clip_url)

    # 6. Broadcast via WebSocket
    await broadcast_violation({
        "id": violation_id,
        "cameraId": camera_id,
        "cameraName": camera_name,
        "zoneName": zone_name,
        "usecaseType": usecase,
        "subType": violation.get("sub_type"),
        "severity": violation.get("severity", "HIGH"),
        "confidence": confidence,
        "screenshotUrl": screenshot_path,
        "detectedAt": ts,
        "status": "OPEN",
    })

    # 7. Send notifications
    notify = await rules.get_notify_targets(usecase)
    violation["id"] = violation_id

    if notify["emails"]:
        subject, body = build_violation_email(violation, camera_name, zone_name)
        await send_email(notify["emails"], subject, body)

    if notify["phones"]:
        sms = build_violation_sms(violation, camera_name)
        send_sms(notify["phones"], sms)

    await saver.mark_notified(violation_id)

    # 8. Cloud sync (async)
    if clip_url:
        await push_violation_to_cloud(violation_id, {**violation, "clipUrl": clip_url})

    logger.info(f"Processed violation {violation_id}: {usecase}/{violation.get('sub_type')} on {camera_name}")


async def process_tamper_events(redis_client: aioredis.Redis):
    """Listen for tamper:detected pub/sub events from stream-ingester."""
    pubsub = redis_client.pubsub()
    await pubsub.subscribe("tamper:detected")
    async for message in pubsub.listen():
        if message.get("type") != "message":
            continue
        try:
            data_raw = message["data"]
            if isinstance(data_raw, bytes):
                data_raw = data_raw.decode()
            data = json.loads(data_raw)
            await broadcast_tamper(data["camera_id"], data["tamper_type"], data["ts"])
        except Exception as e:
            logger.error(f"Tamper event error: {e}")


async def main():
    redis_client = aioredis.from_url(REDIS_URL, decode_responses=False)
    rules = AlertRulesEngine(redis_client, PLATFORM_API_URL)
    saver = ViolationSaver()

    logger.info("Alert processor started")

    shutdown_event = asyncio.Event()
    loop = asyncio.get_event_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, shutdown_event.set)

    tasks = [
        asyncio.create_task(process_detections(redis_client, rules, saver)),
        asyncio.create_task(process_tamper_events(redis_client)),
    ]

    await shutdown_event.wait()
    logger.info("Shutting down alert processor...")
    for t in tasks:
        t.cancel()
    await redis_client.aclose()
    logger.info("Alert processor stopped.")


if __name__ == "__main__":
    asyncio.run(main())
