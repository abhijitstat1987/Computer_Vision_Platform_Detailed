"""
Demo Violation Injector
Injects realistic synthetic violations directly into the detections Redis Streams,
simulating the inference engine output for all 9 usecases across 16 cameras.

Generates 1-3 violations per minute per camera, randomised across usecases.

Usage:
  python demo_violation_injector.py [--rate 2] [--cameras 16]
"""

import asyncio
import argparse
import redis.asyncio as aioredis
import json
import random
import time
import logging
import os

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("demo-injector")

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")

DEMO_VIOLATIONS = [
    {"usecase": "ppe", "sub_type": "no_helmet", "severity": "HIGH", "conf_range": (0.75, 0.95)},
    {"usecase": "ppe", "sub_type": "no_jacket", "severity": "HIGH", "conf_range": (0.70, 0.92)},
    {"usecase": "ppe", "sub_type": "no_shoe", "severity": "MEDIUM", "conf_range": (0.68, 0.88)},
    {"usecase": "fire", "sub_type": "fire_visible", "severity": "CRITICAL", "conf_range": (0.85, 0.98)},
    {"usecase": "fire", "sub_type": "smoke_detected", "severity": "HIGH", "conf_range": (0.72, 0.90)},
    {"usecase": "intrusion", "sub_type": "confined_space_entry", "severity": "HIGH", "conf_range": (0.80, 0.95)},
    {"usecase": "intrusion", "sub_type": "excavation_crossing", "severity": "HIGH", "conf_range": (0.78, 0.93)},
    {"usecase": "height", "sub_type": "scaffold_safety", "severity": "CRITICAL", "conf_range": (0.82, 0.96)},
    {"usecase": "height", "sub_type": "harness_compliance", "severity": "CRITICAL", "conf_range": (0.80, 0.95)},
    {"usecase": "height", "sub_type": "ladder_safety", "severity": "HIGH", "conf_range": (0.74, 0.90)},
    {"usecase": "fall", "sub_type": "person_fallen", "severity": "CRITICAL", "conf_range": (0.88, 0.98)},
    {"usecase": "tamper", "sub_type": "blocked_lens", "severity": "HIGH", "conf_range": (0.85, 0.97)},
    {"usecase": "barricade", "sub_type": "excavation_unprotected", "severity": "HIGH", "conf_range": (0.75, 0.92)},
    {"usecase": "barricade", "sub_type": "floor_opening", "severity": "HIGH", "conf_range": (0.73, 0.90)},
    {"usecase": "nomotion", "sub_type": "unconscious_worker", "severity": "CRITICAL", "conf_range": (0.80, 0.95)},
    {"usecase": "lifting", "sub_type": "lift_zone_intrusion", "severity": "CRITICAL", "conf_range": (0.83, 0.96)},
    {"usecase": "lifting", "sub_type": "path_obstruction", "severity": "HIGH", "conf_range": (0.75, 0.90)},
]

def random_bbox(frame_w=1280, frame_h=720):
    w = random.randint(80, 250)
    h = random.randint(100, 320)
    x = random.randint(w // 2, frame_w - w // 2)
    y = random.randint(h // 2, frame_h - h // 2)
    return {"x": float(x), "y": float(y), "w": float(w), "h": float(h)}


def generate_violation(camera_id: str, vdef: dict) -> dict:
    conf = round(random.uniform(*vdef["conf_range"]), 4)
    return {
        "usecase": vdef["usecase"],
        "sub_type": vdef["sub_type"],
        "confidence": conf,
        "severity": vdef["severity"],
        "description": f"[DEMO] {vdef['usecase'].upper()} violation: {vdef['sub_type']}",
        "bbox": random_bbox(),
        "camera_id": camera_id,
        "ts": time.time(),
        "demo": True,
    }


async def inject_for_camera(camera_id: str, rate_per_min: float, redis: aioredis.Redis):
    """Continuously inject random violations for one camera."""
    interval = 60.0 / rate_per_min
    logger.info(f"Injecting violations for {camera_id} every {interval:.1f}s avg")

    while True:
        # Random jitter: actual interval varies ±50% around mean
        sleep_time = interval * random.uniform(0.5, 1.5)
        await asyncio.sleep(sleep_time)

        # Pick a random violation type
        vdef = random.choice(DEMO_VIOLATIONS)
        violation = generate_violation(camera_id, vdef)

        # Push to detections stream (same format inference_worker outputs)
        await redis.xadd(
            f"detections:{camera_id}",
            {
                "violations": json.dumps([violation]),
                "camera_id": camera_id,
                "ts": str(violation["ts"]),
                "inference_ms": str(random.randint(15, 80)),
                "frame_count": str(random.randint(100, 50000)),
                "demo": "1",
            },
            maxlen=50,
        )

        logger.debug(f"[DEMO] Injected {vdef['usecase']}/{vdef['sub_type']} on {camera_id} (conf={violation['confidence']:.2f})")


async def main():
    parser = argparse.ArgumentParser(description="VisionNxt Demo Violation Injector")
    parser.add_argument("--rate", type=float, default=2.0, help="Average violations per minute per camera")
    parser.add_argument("--cameras", type=int, default=16, help="Number of cameras to simulate")
    args = parser.parse_args()

    redis_client = aioredis.from_url(REDIS_URL, decode_responses=False)

    camera_ids = [f"cam-{str(i+1).zfill(3)}" for i in range(args.cameras)]

    logger.info(f"Starting demo injector: {args.cameras} cameras @ {args.rate} violations/min each")
    logger.info(f"Simulating usecases: {list(set(v['usecase'] for v in DEMO_VIOLATIONS))}")

    tasks = [
        asyncio.create_task(inject_for_camera(cam_id, args.rate, redis_client))
        for cam_id in camera_ids
    ]

    try:
        await asyncio.gather(*tasks)
    except (asyncio.CancelledError, KeyboardInterrupt):
        pass
    finally:
        for t in tasks:
            t.cancel()
        await redis_client.aclose()
        logger.info("Demo injector stopped.")


if __name__ == "__main__":
    asyncio.run(main())
