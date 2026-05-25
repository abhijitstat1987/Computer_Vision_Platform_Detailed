import asyncio
import logging
import signal
import json
import os
import redis.asyncio as aioredis
import httpx
from model_manager import ModelManager
from inference_worker import InferenceWorker
from config import REDIS_URL, PLATFORM_API_URL, CUDA_DEVICE, MODELS_PATH, WORKER_COUNT, LOG_LEVEL

logging.basicConfig(
    level=getattr(logging, LOG_LEVEL, logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("inference-engine")

MODEL_FILE_MAP = {
    "ppe": os.path.join(MODELS_PATH, "ppe", "ppe.pt"),
    "tamper": os.path.join(MODELS_PATH, "tamper", "tamper.pt"),
    "fire": os.path.join(MODELS_PATH, "fire", "fire.pt"),
    "intrusion": os.path.join(MODELS_PATH, "intrusion", "intrusion.pt"),
    "barricade": os.path.join(MODELS_PATH, "barricade", "barricade.pt"),
    "height": os.path.join(MODELS_PATH, "height", "height.pt"),
    "fall": os.path.join(MODELS_PATH, "fall", "fall.pt"),
    "nomotion": os.path.join(MODELS_PATH, "nomotion", "nomotion.pt"),
    "lifting": os.path.join(MODELS_PATH, "lifting", "lifting.pt"),
}


async def fetch_cameras_with_config(api_url: str) -> list:
    async with httpx.AsyncClient() as client:
        resp = await client.get(f"{api_url}/api/cameras?active=true", timeout=15)
        resp.raise_for_status()
        cameras = resp.json()

        enriched = []
        for cam in cameras:
            try:
                zones_resp = await client.get(f"{api_url}/api/cameras/{cam['id']}/zones", timeout=10)
                cam["cameraZones"] = zones_resp.json() if zones_resp.status_code == 200 else []
            except Exception:
                cam["cameraZones"] = []
            enriched.append(cam)

        return [c for c in enriched if c.get("isActive")]


async def handle_model_deploy(redis_client: aioredis.Redis, model_manager: ModelManager):
    """Listen for model deploy events and hot-reload models."""
    pubsub = redis_client.pubsub()
    await pubsub.subscribe("model:deploy")
    async for message in pubsub.listen():
        if message["type"] != "message":
            continue
        try:
            data = json.loads(message["data"])
            usecase = data.get("usecaseType")
            file_path = data.get("filePath")
            if usecase and file_path:
                logger.info(f"Hot-reloading model for {usecase} from {file_path}")
                model_manager.unload_model(usecase)
                model_manager.load_model(usecase, file_path)
        except Exception as e:
            logger.error(f"Model deploy handler error: {e}")


async def main():
    redis_client = aioredis.from_url(REDIS_URL, decode_responses=False)

    # Load models
    model_manager = ModelManager(device=CUDA_DEVICE)
    all_usecases = list(MODEL_FILE_MAP.keys())
    for uc, path in MODEL_FILE_MAP.items():
        model_manager.load_model(uc, path)

    loaded = model_manager.get_loaded()
    logger.info(f"Models loaded: {loaded} | GPU memory: {model_manager.memory_summary()}")

    # Fetch cameras
    try:
        cameras = await fetch_cameras_with_config(PLATFORM_API_URL)
        logger.info(f"Fetched {len(cameras)} active cameras")
    except Exception as e:
        logger.error(f"Failed to fetch cameras: {e}. Starting with empty camera list.")
        cameras = []

    # Build camera config map
    camera_configs = {cam["id"]: cam for cam in cameras}

    # Split cameras across workers
    camera_ids = list(camera_configs.keys())
    chunk_size = max(1, len(camera_ids) // max(WORKER_COUNT, 1))
    camera_chunks = [camera_ids[i:i + chunk_size] for i in range(0, len(camera_ids), chunk_size)]

    if not camera_chunks:
        camera_chunks = [[]]

    workers = [
        InferenceWorker(
            worker_id=f"worker-{i}",
            camera_ids=chunk,
            redis=redis_client,
            model_manager=model_manager,
            camera_configs=camera_configs,
        )
        for i, chunk in enumerate(camera_chunks)
    ]

    tasks = [asyncio.create_task(w.start(), name=f"worker-{i}") for i, w in enumerate(workers)]

    # Model deploy listener
    deploy_task = asyncio.create_task(handle_model_deploy(redis_client, model_manager))

    shutdown_event = asyncio.Event()
    loop = asyncio.get_event_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, shutdown_event.set)

    await shutdown_event.wait()
    logger.info("Shutting down inference engine...")
    for w in workers:
        await w.stop()
    for t in tasks:
        t.cancel()
    deploy_task.cancel()
    await redis_client.aclose()
    logger.info("Inference engine stopped.")


if __name__ == "__main__":
    asyncio.run(main())
