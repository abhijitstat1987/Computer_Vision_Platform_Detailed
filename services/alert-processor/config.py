import os
from dotenv import load_dotenv

load_dotenv()

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
DATABASE_URL = os.getenv("DATABASE_URL", "mysql://dsms:pass@localhost:3306/visionnxt")
PLATFORM_API_URL = os.getenv("PLATFORM_API_URL", "http://platform-api:3001")

NAS_BASE_PATH = os.getenv("NAS_BASE_PATH", "/mnt/nas")
CLIP_DURATION_SECS = int(os.getenv("CLIP_DURATION_SECS", "10"))
CLIP_PRE_SECS = int(os.getenv("CLIP_PRE_SECS", "5"))
FFMPEG_PATH = os.getenv("FFMPEG_PATH", "ffmpeg")

# Email
SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "alerts@dsms.io")
SMTP_PASS = os.getenv("SMTP_PASS", "")
SMTP_FROM = os.getenv("SMTP_FROM", "VisionNxt Alerts <alerts@dsms.io>")

# Twilio SMS
TWILIO_SID = os.getenv("TWILIO_SID", "")
TWILIO_TOKEN = os.getenv("TWILIO_TOKEN", "")
TWILIO_FROM = os.getenv("TWILIO_FROM", "")

# AWS S3
S3_BUCKET = os.getenv("CLOUD_S3_BUCKET", "visionnxt-clips")
S3_REGION = os.getenv("AWS_REGION", "ap-south-1")

SOCKET_URL = os.getenv("SOCKET_URL", "http://platform-api:3001")

LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")
