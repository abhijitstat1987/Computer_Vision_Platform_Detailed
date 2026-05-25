import boto3
import httpx
import logging
import os
from config import S3_BUCKET, S3_REGION

logger = logging.getLogger(__name__)

CLOUD_API_URL = os.getenv("CLOUD_API_URL", "")
CLOUD_API_KEY = os.getenv("CLOUD_API_KEY", "")


async def push_violation_to_cloud(violation_id: str, violation_data: dict) -> bool:
    """Push violation metadata to cloud DB replica."""
    if not CLOUD_API_URL:
        return False
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{CLOUD_API_URL}/api/violations",
                json={**violation_data, "id": violation_id, "site": "BPCL-BINA"},
                headers={"x-api-key": CLOUD_API_KEY},
                timeout=10,
            )
            return resp.status_code in (200, 201)
    except Exception as e:
        logger.error(f"Cloud push failed for {violation_id}: {e}")
        return False


async def upload_clip_to_s3(violation_id: str, local_path: str) -> str | None:
    """Upload clip to AWS S3. Returns public URL."""
    try:
        s3 = boto3.client("s3", region_name=S3_REGION)
        key = f"clips/{violation_id}.mp4"
        s3.upload_file(local_path, S3_BUCKET, key, ExtraArgs={"ContentType": "video/mp4"})
        url = f"https://{S3_BUCKET}.s3.{S3_REGION}.amazonaws.com/{key}"
        logger.info(f"Clip uploaded to S3: {url}")
        return url
    except Exception as e:
        logger.error(f"S3 upload failed for {violation_id}: {e}")
        return None


async def upload_screenshot_to_s3(violation_id: str, local_path: str) -> str | None:
    """Upload screenshot to AWS S3."""
    try:
        s3 = boto3.client("s3", region_name=S3_REGION)
        key = f"screenshots/{violation_id}.jpg"
        s3.upload_file(local_path, S3_BUCKET, key, ExtraArgs={"ContentType": "image/jpeg"})
        return f"https://{S3_BUCKET}.s3.{S3_REGION}.amazonaws.com/{key}"
    except Exception as e:
        logger.error(f"Screenshot S3 upload failed: {e}")
        return None
