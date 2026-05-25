"""
Tests for alert_rules.py — AlertRulesEngine.
All HTTP and Redis calls are mocked; no running infrastructure required.
"""
import asyncio
import json
import sys
import os
import time
import unittest
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from alert_rules import AlertRulesEngine  # noqa: E402


def make_rule(**overrides):
    base = {
        "usecaseType": "ppe",
        "isGlobal": True,
        "isActive": True,
        "confidenceMin": 0.7,
        "cooldownSecs": 30,
        "maxAlertsPerHr": 10,
        "severity": "HIGH",
        "notifyEmails": json.dumps(["hse@dsms.io"]),
        "notifyPhones": json.dumps([]),
        "notifyRoles": json.dumps(["HSE_MANAGER"]),
        "schedule": None,
    }
    base.update(overrides)
    return base


class TestShouldAlertBasic(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.redis = AsyncMock()
        self.redis.exists = AsyncMock(return_value=0)
        self.redis.incr  = AsyncMock(return_value=1)
        self.redis.expire = AsyncMock()
        self.redis.setex = AsyncMock()
        self.engine = AlertRulesEngine(self.redis, "http://localhost:3001")

    async def _inject_rules(self, rules):
        with patch("httpx.AsyncClient") as MockClient:
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_resp.json.return_value = rules
            MockClient.return_value.__aenter__.return_value.get = AsyncMock(return_value=mock_resp)
            self.engine._cache_ts = 0  # force refresh
            await self.engine._get_rules()

    async def test_allows_alert_when_all_conditions_met(self):
        await self._inject_rules([make_rule()])
        result = await self.engine.should_alert("cam-001", "ppe", 0.85)
        assert result is True
        self.redis.setex.assert_called_once_with("cooldown:cam-001:ppe", 30, "1")

    async def test_blocks_when_no_active_rule(self):
        await self._inject_rules([make_rule(isActive=False)])
        result = await self.engine.should_alert("cam-001", "ppe", 0.85)
        assert result is False

    async def test_blocks_when_rule_not_found(self):
        await self._inject_rules([])
        result = await self.engine.should_alert("cam-001", "ppe", 0.85)
        assert result is False

    async def test_blocks_below_confidence_threshold(self):
        await self._inject_rules([make_rule(confidenceMin=0.8)])
        result = await self.engine.should_alert("cam-001", "ppe", 0.75)
        assert result is False

    async def test_passes_above_confidence_threshold(self):
        await self._inject_rules([make_rule(confidenceMin=0.7)])
        result = await self.engine.should_alert("cam-001", "ppe", 0.70)
        assert result is True

    async def test_blocks_when_cooldown_active(self):
        self.redis.exists = AsyncMock(return_value=1)  # cooldown key present
        await self._inject_rules([make_rule()])
        result = await self.engine.should_alert("cam-001", "ppe", 0.85)
        assert result is False

    async def test_blocks_when_max_alerts_per_hour_exceeded(self):
        self.redis.incr = AsyncMock(return_value=11)  # > maxAlertsPerHr=10
        await self._inject_rules([make_rule(maxAlertsPerHr=10)])
        result = await self.engine.should_alert("cam-001", "ppe", 0.85)
        assert result is False


class TestScheduleCheck(unittest.TestCase):
    def setUp(self):
        self.redis = AsyncMock()
        self.engine = AlertRulesEngine(self.redis, "http://localhost:3001")

    def _schedule(self, enabled=True, days=None, hours="00:00-23:59"):
        return {"enabled": enabled, "days": days or [1, 2, 3, 4, 5, 6, 7], "hours": hours}

    def test_no_schedule_returns_true(self):
        assert self.engine._is_within_schedule({"enabled": False}) is True

    def test_within_hours_returns_true(self):
        sched = self._schedule(hours="00:00-23:59")
        assert self.engine._is_within_schedule(sched) is True

    def test_outside_hours_returns_false(self):
        sched = self._schedule(hours="01:00-01:01")
        now = datetime.now().strftime("%H:%M")
        result = self.engine._is_within_schedule(sched)
        if now < "01:00" or now > "01:01":
            assert result is False

    def test_json_string_schedule_parsed(self):
        sched = json.dumps({"enabled": False})
        assert self.engine._is_within_schedule(sched) is True

    def test_day_filtering(self):
        sched = {"enabled": True, "days": [], "hours": "00:00-23:59"}
        assert self.engine._is_within_schedule(sched) is False

    def test_all_days_and_hours_returns_true(self):
        sched = {"enabled": True, "days": [1, 2, 3, 4, 5, 6, 7], "hours": "00:00-23:59"}
        assert self.engine._is_within_schedule(sched) is True


class TestRulesCaching(unittest.IsolatedAsyncioTestCase):
    async def test_rules_cached_within_ttl(self):
        redis = AsyncMock()
        engine = AlertRulesEngine(redis, "http://localhost:3001")
        rules = [make_rule()]

        with patch("httpx.AsyncClient") as MockClient:
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_resp.json.return_value = rules
            mock_client = MockClient.return_value.__aenter__.return_value
            mock_client.get = AsyncMock(return_value=mock_resp)

            engine._cache_ts = 0
            await engine._get_rules()
            await engine._get_rules()  # second call within TTL

            # HTTP should only be called once (cached on second call)
            assert mock_client.get.call_count == 1

    async def test_rules_refreshed_after_ttl(self):
        redis = AsyncMock()
        engine = AlertRulesEngine(redis, "http://localhost:3001")
        engine._cache_ttl = 0  # expire immediately
        rules = [make_rule()]

        with patch("httpx.AsyncClient") as MockClient:
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_resp.json.return_value = rules
            mock_client = MockClient.return_value.__aenter__.return_value
            mock_client.get = AsyncMock(return_value=mock_resp)

            await engine._get_rules()
            await engine._get_rules()

            assert mock_client.get.call_count == 2


class TestGetNotifyTargets(unittest.IsolatedAsyncioTestCase):
    async def test_returns_parsed_targets(self):
        redis = AsyncMock()
        engine = AlertRulesEngine(redis, "http://localhost:3001")
        engine._rules_cache = {
            "ppe": make_rule(
                notifyEmails=json.dumps(["a@b.com"]),
                notifyPhones=json.dumps(["+91-9999999999"]),
                notifyRoles=json.dumps(["SUPERVISOR"]),
            )
        }
        engine._cache_ts = time.time() + 9999

        targets = await engine.get_notify_targets("ppe")
        assert targets["emails"] == ["a@b.com"]
        assert targets["phones"] == ["+91-9999999999"]
        assert targets["roles"] == ["SUPERVISOR"]
        assert targets["severity"] == "HIGH"

    async def test_unknown_usecase_returns_empty_targets(self):
        redis = AsyncMock()
        engine = AlertRulesEngine(redis, "http://localhost:3001")
        engine._rules_cache = {}
        engine._cache_ts = time.time() + 9999

        targets = await engine.get_notify_targets("nonexistent")
        assert targets["emails"] == []
        assert targets["phones"] == []
        assert targets["roles"] == []


if __name__ == "__main__":
    unittest.main()
