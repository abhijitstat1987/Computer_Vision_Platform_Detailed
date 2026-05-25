import asyncio
import redis.asyncio as aioredis
import numpy as np
import cv2
import json
import logging
import time
from typing import Dict, List, Optional
from model_manager import ModelManager
from zone_filter import parse_polygon_json
from nms_processor import nms
from usecases import DETECTOR_MAP
from config import (
    YOLO_CONFIDENCE_DEFAULT, YOLO_IOU, STREAM_READ_TIMEOUT_MS, MAX_QUEUE_DEPTH
)

logger = logging.getLogger(__name__)


class InferenceWorker:
    def __init__(
        self,
        worker_id: str,
        camera_ids: List[str],
        redis: aioredis.Redis,
        model_manager: ModelManager,
        camera_configs: Dict[str, dict],  # camera_id -> {enabledUsecases, zones, ...}
    ):
        self.worker_id = worker_id
        self.camera_ids = camera_ids
        self.redis = redis
        self.model_manager = model_manager
        self.camera_configs = camera_configs
        self.running = False
        self.detectors = {uc: cls() for uc, cls in DETECTOR_MAP.items()}
        self.last_read_ids: Dict[str, str] = {cam_id: "$" for cam_id in camera_ids}
        self.frame_counts: Dict[str, int] = {cam_id: 0 for cam_id in camera_ids}

    async def start(self):
        self.running = True
        logger.info(f"Worker {self.worker_id} started for cameras: {self.camera_ids}")

        while self.running:
            try:
                await self._process_batch()
            except Exception as e:
                logger.error(f"Worker {self.worker_id} error: {e}")
                await asyncio.sleep(1)

    async def stop(self):
        self.running = False

    async def _process_batch(self):
        # Read from Redis Streams for all assigned cameras
        streams = {f"stream:{cam_id}": self.last_read_ids[cam_id] for cam_id in self.camera_ids}

        if not streams:
            await asyncio.sleep(0.1)
            return

        results = await self.redis.xread(streams=streams, count=1, block=STREAM_READ_TIMEOUT_MS)
        if not results:
            return

        for stream_key, messages in results:
            stream_name = stream_key if isinstance(stream_key, str) else stream_key.decode()
            camera_id = stream_name.replace("stream:", "")

            for msg_id, msg_data in messages:
                self.last_read_ids[camera_id] = msg_id if isinstance(msg_id, str) else msg_id.decode()
                self.frame_counts[camera_id] = self.frame_counts.get(camera_id, 0) + 1

                # Check queue depth — drop old frames under backpressure
                queue_info = await self.redis.xlen(stream_name)
                if queue_info > MAX_QUEUE_DEPTH:
                    logger.warning(f"Queue backpressure on {camera_id}: {queue_info} frames — dropping oldest")
                    continue

                await self._run_inference(camera_id, msg_data)

    async def _run_inference(self, camera_id: str, msg_data: dict):
        try:
            frame_bytes = msg_data.get(b"frame") or msg_data.get("frame")
            ts_raw = msg_data.get(b"ts") or msg_data.get("ts", b"0")
            ts = float(ts_raw if isinstance(ts_raw, str) else ts_raw.decode())

            if not frame_bytes:
                return

            nparr = np.frombuffer(frame_bytes, np.uint8)
            frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            if frame is None:
                return

            cam_cfg = self.camera_configs.get(camera_id, {})
            enabled_usecases = cam_cfg.get("enabledUsecases", [])
            if isinstance(enabled_usecases, str):
                enabled_usecases = json.loads(enabled_usecases)

            camera_zones = cam_cfg.get("cameraZones", [])
            inference_start = time.time()

            all_violations = []

            for usecase in enabled_usecases:
                raw_detections = self.model_manager.infer(
                    usecase, frame, conf=YOLO_CONFIDENCE_DEFAULT, iou=YOLO_IOU
                )

                if not raw_detections:
                    continue

                detector = self.detectors.get(usecase)
                if not detector:
                    continue

                # Find matching zone polygon for this usecase
                zone_polygon = None
                for zone in camera_zones:
                    if zone.get("usecaseType") == usecase and zone.get("isActive"):
                        zone_polygon = parse_polygon_json(zone.get("polygonJson"))
                        break

                try:
                    if usecase == "fall":
                        # Fall detector expects pose results format
                        violations = detector.process([])
                    elif usecase == "nomotion":
                        violations = detector.process(raw_detections, camera_id)
                    elif usecase in ("intrusion", "lifting"):
                        violations = detector.process(raw_detections, zone_polygon or [])
                    else:
                        violations = detector.process(raw_detections, zone_polygon)
                except Exception as e:
                    logger.error(f"Detector error for {usecase} on {camera_id}: {e}")
                    continue

                for v in violations:
                    v["camera_id"] = camera_id
                    v["ts"] = ts

                all_violations.extend(violations)

            # NMS deduplication across usecases
            deduped = nms(all_violations, iou_threshold=0.5)

            inference_ms = int((time.time() - inference_start) * 1000)

            if deduped:
                await self.redis.xadd(
                    f"detections:{camera_id}",
                    {
                        "violations": json.dumps(deduped),
                        "camera_id": camera_id,
                        "ts": str(ts),
                        "inference_ms": str(inference_ms),
                        "frame_count": str(self.frame_counts[camera_id]),
                    },
                    maxlen=50,
                )

            # Update inference FPS metrics
            for usecase in enabled_usecases:
                fps_key = f"inference:{usecase}:fps"
                await self.redis.set(fps_key, f"{1000 / max(inference_ms, 1):.1f}", ex=60)
                await self.redis.set(f"inference:{usecase}:last_ts", str(time.time()), ex=60)

        except Exception as e:
            logger.error(f"Inference error for camera {camera_id}: {e}")
