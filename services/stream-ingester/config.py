import os
from dotenv import load_dotenv

load_dotenv()

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
DATABASE_URL = os.getenv("DATABASE_URL", "mysql://dsms:pass@localhost:3306/visionnxt")
PLATFORM_API_URL = os.getenv("PLATFORM_API_URL", "http://platform-api:3001")

RTSP_TIMEOUT_SECS = int(os.getenv("RTSP_TIMEOUT_SECS", "10"))
RECONNECT_DELAY_SECS = int(os.getenv("RECONNECT_DELAY_SECS", "5"))
FRAME_BUFFER_SIZE = int(os.getenv("FRAME_BUFFER_SIZE", "30"))
INFER_FPS_DEFAULT = int(os.getenv("INFER_FPS_DEFAULT", "10"))
JPEG_QUALITY = int(os.getenv("JPEG_QUALITY", "85"))
HEALTH_REPORT_INTERVAL = int(os.getenv("HEALTH_REPORT_INTERVAL", "30"))
TAMPER_CHECK_INTERVAL = int(os.getenv("TAMPER_CHECK_INTERVAL", "5"))

NAS_BASE_PATH = os.getenv("NAS_BASE_PATH", "/mnt/nas")
SNAPSHOT_PATH = f"{NAS_BASE_PATH}/snapshots"

LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")
