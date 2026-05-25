import mysql.connector
import json
import uuid
import logging
from datetime import datetime
from config import DATABASE_URL

logger = logging.getLogger(__name__)


def _parse_db_url(url: str) -> dict:
    """Parse mysql://user:pass@host:port/db into connector kwargs."""
    import re
    m = re.match(r"mysql://([^:]+):([^@]*)@([^:/]+):?(\d+)?/(.+)", url)
    if not m:
        raise ValueError(f"Invalid DATABASE_URL: {url}")
    return {
        "user": m.group(1),
        "password": m.group(2),
        "host": m.group(3),
        "port": int(m.group(4) or 3306),
        "database": m.group(5),
    }


class ViolationSaver:
    def __init__(self, db_url: str = DATABASE_URL):
        self.conn_kwargs = _parse_db_url(db_url)

    def _get_connection(self):
        return mysql.connector.connect(**self.conn_kwargs, autocommit=True)

    async def save(self, violation_data: dict) -> str:
        """Persist a violation to MySQL. Returns the generated violation ID."""
        violation_id = str(uuid.uuid4())

        try:
            conn = self._get_connection()
            cursor = conn.cursor()

            sql = """
                INSERT INTO Violation (
                    id, cameraId, zoneId, usecaseType, subType, severity, confidence,
                    detectedAt, screenshotPath, clipPath, boundingBoxes,
                    status, notifSent, cloudSynced, tags, metadata, createdAt, updatedAt
                ) VALUES (
                    %s, %s, %s, %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    'OPEN', 0, 0, %s, %s, NOW(), NOW()
                )
            """

            values = (
                violation_id,
                violation_data.get("camera_id"),
                violation_data.get("zone_id"),
                violation_data.get("usecase"),
                violation_data.get("sub_type"),
                violation_data.get("severity", "HIGH"),
                violation_data.get("confidence", 0.0),
                datetime.fromtimestamp(violation_data.get("ts", 0)),
                violation_data.get("screenshot_path"),
                violation_data.get("clip_path"),
                json.dumps(violation_data.get("bboxes", [])),
                json.dumps([]),  # tags
                json.dumps(violation_data.get("metadata", {})),
            )

            cursor.execute(sql, values)
            conn.close()

            logger.info(f"Violation saved: {violation_id} | {violation_data.get('usecase')} | {violation_data.get('camera_id')}")
            return violation_id

        except mysql.connector.Error as e:
            logger.error(f"DB error saving violation: {e}")
            raise

    async def update_paths(self, violation_id: str, screenshot_path: str = None, clip_path: str = None, clip_url: str = None):
        """Update screenshot/clip paths after files are saved."""
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            updates = []
            values = []
            if screenshot_path:
                updates.append("screenshotPath = %s")
                values.append(screenshot_path)
            if clip_path:
                updates.append("clipPath = %s")
                values.append(clip_path)
            if clip_url:
                updates.append("clipUrl = %s")
                values.append(clip_url)
            if updates:
                values.append(violation_id)
                cursor.execute(f"UPDATE Violation SET {', '.join(updates)}, updatedAt=NOW() WHERE id = %s", values)
            conn.close()
        except Exception as e:
            logger.error(f"Failed to update violation paths {violation_id}: {e}")

    async def mark_notified(self, violation_id: str):
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            cursor.execute("UPDATE Violation SET notifSent=1, notifSentAt=NOW(), updatedAt=NOW() WHERE id=%s", (violation_id,))
            conn.close()
        except Exception as e:
            logger.error(f"Failed to mark notified {violation_id}: {e}")

    async def get_zone_id_for_camera(self, camera_id: str) -> str | None:
        try:
            conn = self._get_connection()
            cursor = conn.cursor(dictionary=True)
            cursor.execute("SELECT zoneId FROM Camera WHERE id = %s", (camera_id,))
            row = cursor.fetchone()
            conn.close()
            return row["zoneId"] if row else None
        except Exception:
            return None
