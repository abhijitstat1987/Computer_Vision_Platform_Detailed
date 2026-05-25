import httpx
import logging
from config import PLATFORM_API_URL

logger = logging.getLogger(__name__)


async def broadcast_violation(violation_payload: dict):
    """
    Call the platform API internal endpoint to trigger Socket.io broadcast.
    The platform API owns the Socket.io server, so alert-processor proxies through it.
    """
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{PLATFORM_API_URL}/api/internal/broadcast/violation",
                json=violation_payload,
                timeout=5,
            )
            if resp.status_code not in (200, 201, 204):
                logger.warning(f"Broadcast returned {resp.status_code}: {resp.text[:100]}")
    except Exception as e:
        logger.error(f"Broadcast failed for violation {violation_payload.get('id')}: {e}")


async def broadcast_tamper(camera_id: str, tamper_type: str, ts: float):
    try:
        async with httpx.AsyncClient() as client:
            await client.post(
                f"{PLATFORM_API_URL}/api/internal/broadcast/tamper",
                json={"cameraId": camera_id, "tamperType": tamper_type, "detectedAt": ts},
                timeout=5,
            )
    except Exception as e:
        logger.error(f"Tamper broadcast failed: {e}")
