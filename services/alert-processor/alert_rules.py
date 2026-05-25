import redis.asyncio as aioredis
import httpx
import json
import logging
import time
from datetime import datetime

logger = logging.getLogger(__name__)


class AlertRulesEngine:
    """
    Applies cooldown, confidence threshold, max-per-hour, and schedule rules
    before a violation is saved and alerted.
    Prevents alert fatigue from repeated detections.
    """

    def __init__(self, redis: aioredis.Redis, api_url: str):
        self.redis = redis
        self.api_url = api_url
        self._rules_cache: dict = {}
        self._cache_ts: float = 0
        self._cache_ttl = 60  # seconds

    async def _get_rules(self) -> dict:
        now = time.time()
        if now - self._cache_ts > self._cache_ttl:
            try:
                async with httpx.AsyncClient() as client:
                    resp = await client.get(f"{self.api_url}/api/alerts/rules", timeout=10)
                    if resp.status_code == 200:
                        rules_list = resp.json()
                        # Index by usecase (global rules first, camera-zone rules override)
                        self._rules_cache = {}
                        for rule in rules_list:
                            uc = rule.get("usecaseType")
                            if rule.get("isGlobal"):
                                self._rules_cache[uc] = rule
                        for rule in rules_list:
                            uc = rule.get("usecaseType")
                            if not rule.get("isGlobal") and rule.get("isActive"):
                                # Camera-zone specific rule overrides global
                                key = f"{rule.get('cameraZoneId')}:{uc}"
                                self._rules_cache[key] = rule
                        self._cache_ts = now
            except Exception as e:
                logger.warning(f"Failed to refresh alert rules: {e}")

        return self._rules_cache

    async def should_alert(self, camera_id: str, usecase: str, confidence: float) -> bool:
        rules = await self._get_rules()
        rule = rules.get(usecase)  # global rule

        if not rule or not rule.get("isActive"):
            return False

        # Confidence threshold
        if confidence < rule.get("confidenceMin", 0.7):
            logger.debug(f"Suppressed: confidence {confidence:.2f} < {rule['confidenceMin']} for {usecase}")
            return False

        # Cooldown check
        cooldown_key = f"cooldown:{camera_id}:{usecase}"
        if await self.redis.exists(cooldown_key):
            logger.debug(f"Suppressed: cooldown active for {camera_id}:{usecase}")
            return False

        # Max alerts per hour
        hour_key = f"alert_count:{camera_id}:{usecase}:{time.strftime('%Y%m%d%H')}"
        count = await self.redis.incr(hour_key)
        await self.redis.expire(hour_key, 3600)
        if count > rule.get("maxAlertsPerHr", 10):
            logger.debug(f"Suppressed: max alerts/hr exceeded for {camera_id}:{usecase}")
            return False

        # Schedule check
        schedule = rule.get("schedule")
        if schedule and not self._is_within_schedule(schedule):
            logger.debug(f"Suppressed: outside schedule for {usecase}")
            return False

        # Set cooldown
        cooldown_secs = rule.get("cooldownSecs", 30)
        await self.redis.setex(cooldown_key, cooldown_secs, "1")

        return True

    def _is_within_schedule(self, schedule) -> bool:
        if isinstance(schedule, str):
            import json
            schedule = json.loads(schedule)

        if not schedule.get("enabled", True):
            return True  # no schedule = always active

        now = datetime.now()
        day_ok = (now.weekday() + 1) in schedule.get("days", list(range(1, 8)))
        if not day_ok:
            return False

        hours = schedule.get("hours", "00:00-23:59")
        try:
            start, end = hours.split("-")
            now_time = now.strftime("%H:%M")
            return start <= now_time <= end
        except Exception:
            return True

    async def get_notify_targets(self, usecase: str) -> dict:
        """Return notification targets (emails, phones, roles) for a usecase."""
        rules = await self._get_rules()
        rule = rules.get(usecase, {})
        return {
            "emails": json.loads(rule.get("notifyEmails", "[]")) if isinstance(rule.get("notifyEmails"), str) else rule.get("notifyEmails", []),
            "phones": json.loads(rule.get("notifyPhones", "[]")) if isinstance(rule.get("notifyPhones"), str) else rule.get("notifyPhones", []),
            "roles": json.loads(rule.get("notifyRoles", "[]")) if isinstance(rule.get("notifyRoles"), str) else rule.get("notifyRoles", []),
            "severity": rule.get("severity", "HIGH"),
        }
