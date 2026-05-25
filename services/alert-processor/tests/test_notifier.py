"""
Tests for notifier.py — SMTP email and Twilio SMS notification dispatch.
All network calls mocked; no real credentials required.
"""
import sys
import os
import types
import unittest
from unittest.mock import AsyncMock, MagicMock, patch

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

# ── Stub heavy dependencies before import ─────────────────────────────────────
twilio_stub = types.ModuleType("twilio")
twilio_rest = types.ModuleType("twilio.rest")
twilio_rest.Client = MagicMock
twilio_stub.rest = twilio_rest
sys.modules.setdefault("twilio", twilio_stub)
sys.modules.setdefault("twilio.rest", twilio_rest)

config_stub = types.ModuleType("config")
config_stub.SMTP_HOST = "smtp.example.com"
config_stub.SMTP_PORT = 587
config_stub.SMTP_USER = "noreply@dsms.io"
config_stub.SMTP_PASSWORD = "secret"
config_stub.SMTP_FROM = "VisionNxt DSMS <noreply@dsms.io>"
config_stub.TWILIO_SID = "ACTEST"
config_stub.TWILIO_TOKEN = "authtoken"
config_stub.TWILIO_FROM = "+10000000000"
config_stub.PLATFORM_API_URL = "http://localhost:3001"
sys.modules.setdefault("config", config_stub)

from notifier import Notifier  # noqa: E402


VIOLATION = {
    "id": "viol-001",
    "usecase_type": "ppe",
    "sub_type": "no_helmet",
    "severity": "HIGH",
    "camera_id": "cam-001",
    "description": "Worker missing helmet",
    "frame_ts": 1716000000.0,
}

TARGETS = {
    "emails": ["hse@dsms.io", "supervisor@dsms.io"],
    "phones": ["+91-9999999999"],
    "roles": ["HSE_MANAGER"],
    "severity": "HIGH",
}


class TestEmailNotification(unittest.IsolatedAsyncioTestCase):
    async def test_sends_email_to_all_targets(self):
        notifier = Notifier()

        with patch("smtplib.SMTP") as MockSMTP:
            mock_server = MagicMock()
            MockSMTP.return_value.__enter__ = MagicMock(return_value=mock_server)
            MockSMTP.return_value.__exit__ = MagicMock(return_value=False)

            await notifier.send_email(VIOLATION, TARGETS["emails"])

            mock_server.sendmail.assert_called()
            call_args = mock_server.sendmail.call_args
            # Recipient should include all target emails
            recipients = call_args[0][1]
            assert "hse@dsms.io" in recipients or recipients == TARGETS["emails"]

    async def test_no_emails_skips_smtp(self):
        notifier = Notifier()
        with patch("smtplib.SMTP") as MockSMTP:
            await notifier.send_email(VIOLATION, [])
            MockSMTP.assert_not_called()

    async def test_smtp_error_does_not_crash(self):
        notifier = Notifier()
        with patch("smtplib.SMTP", side_effect=Exception("SMTP unavailable")):
            try:
                await notifier.send_email(VIOLATION, ["hse@dsms.io"])
            except Exception:
                self.fail("send_email should not propagate SMTP exceptions")


class TestSMSNotification(unittest.IsolatedAsyncioTestCase):
    async def test_sends_sms_to_all_phones(self):
        notifier = Notifier()
        mock_client = MagicMock()
        notifier._twilio = mock_client

        await notifier.send_sms(VIOLATION, TARGETS["phones"])

        mock_client.messages.create.assert_called()
        call_kwargs = mock_client.messages.create.call_args[1]
        assert call_kwargs["to"] == "+91-9999999999"
        assert "VisionNxt" in call_kwargs["body"] or "ALERT" in call_kwargs["body"].upper()

    async def test_no_phones_skips_sms(self):
        notifier = Notifier()
        mock_client = MagicMock()
        notifier._twilio = mock_client
        await notifier.send_sms(VIOLATION, [])
        mock_client.messages.create.assert_not_called()

    async def test_twilio_error_does_not_crash(self):
        notifier = Notifier()
        mock_client = MagicMock()
        mock_client.messages.create.side_effect = Exception("Twilio error")
        notifier._twilio = mock_client
        try:
            await notifier.send_sms(VIOLATION, ["+91-9999999999"])
        except Exception:
            self.fail("send_sms should not propagate Twilio exceptions")


class TestNotifyDispatch(unittest.IsolatedAsyncioTestCase):
    async def test_notify_calls_both_email_and_sms(self):
        notifier = Notifier()
        notifier.send_email = AsyncMock()
        notifier.send_sms = AsyncMock()

        await notifier.notify(VIOLATION, TARGETS)

        notifier.send_email.assert_awaited_once_with(VIOLATION, TARGETS["emails"])
        notifier.send_sms.assert_awaited_once_with(VIOLATION, TARGETS["phones"])

    async def test_notify_skips_email_when_list_empty(self):
        notifier = Notifier()
        notifier.send_email = AsyncMock()
        notifier.send_sms = AsyncMock()
        targets = {**TARGETS, "emails": []}

        await notifier.notify(VIOLATION, targets)

        notifier.send_email.assert_not_awaited()
        notifier.send_sms.assert_awaited()

    async def test_notify_skips_sms_when_list_empty(self):
        notifier = Notifier()
        notifier.send_email = AsyncMock()
        notifier.send_sms = AsyncMock()
        targets = {**TARGETS, "phones": []}

        await notifier.notify(VIOLATION, targets)

        notifier.send_email.assert_awaited()
        notifier.send_sms.assert_not_awaited()

    async def test_severity_filter_blocks_low_severity(self):
        """When violation severity < target minSeverity, do not notify."""
        notifier = Notifier()
        notifier.send_email = AsyncMock()
        notifier.send_sms   = AsyncMock()

        low_violation = {**VIOLATION, "severity": "LOW"}
        targets_high  = {**TARGETS, "severity": "HIGH"}

        await notifier.notify(low_violation, targets_high)

        notifier.send_email.assert_not_awaited()
        notifier.send_sms.assert_not_awaited()


if __name__ == "__main__":
    unittest.main()
