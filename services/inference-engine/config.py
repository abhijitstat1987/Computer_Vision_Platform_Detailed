import os
from dotenv import load_dotenv

load_dotenv()

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
PLATFORM_API_URL = os.getenv("PLATFORM_API_URL", "http://platform-api:3001")

CUDA_DEVICE = os.getenv("CUDA_DEVICE", "cpu")  # "cuda:0" on GPU machines
MODELS_PATH = os.getenv("MODELS_PATH", "/app/models")
INFERENCE_BATCH_SIZE = int(os.getenv("INFERENCE_BATCH_SIZE", "1"))
YOLO_CONFIDENCE_DEFAULT = float(os.getenv("YOLO_CONFIDENCE_DEFAULT", "0.6"))
YOLO_IOU = float(os.getenv("YOLO_IOU", "0.45"))
YOLO_INPUT_SIZE = int(os.getenv("YOLO_INPUT_SIZE", "640"))

STREAM_READ_TIMEOUT_MS = int(os.getenv("STREAM_READ_TIMEOUT_MS", "100"))
WORKER_COUNT = int(os.getenv("WORKER_COUNT", "2"))

NMS_IOU_THRESHOLD = float(os.getenv("NMS_IOU_THRESHOLD", "0.5"))
MAX_QUEUE_DEPTH = int(os.getenv("MAX_QUEUE_DEPTH", "100"))

LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")
