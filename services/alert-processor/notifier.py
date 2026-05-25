import aiosmtplib
import logging
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from config import SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM

logger = logging.getLogger(__name__)


async def send_email(to_emails: list, subject: str, body_html: str):
    if not to_emails or not SMTP_USER:
        return

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = SMTP_FROM
        msg["To"] = ", ".join(to_emails)
        msg.attach(MIMEText(body_html, "html"))

        await aiosmtplib.send(
            msg,
            hostname=SMTP_HOST,
            port=SMTP_PORT,
            username=SMTP_USER,
            password=SMTP_PASS,
            start_tls=True,
        )
        logger.info(f"Email sent to {to_emails}: {subject}")
    except Exception as e:
        logger.error(f"Email send failed to {to_emails}: {e}")


def send_sms(to_phones: list, message: str):
    if not to_phones or not TWILIO_SID:
        return
    try:
        from twilio.rest import Client
        client = Client(TWILIO_SID, TWILIO_TOKEN)
        for phone in to_phones:
            client.messages.create(body=message, from_=TWILIO_FROM, to=phone)
            logger.info(f"SMS sent to {phone}")
    except Exception as e:
        logger.error(f"SMS send failed: {e}")


def build_violation_email(violation: dict, camera_name: str, zone_name: str) -> tuple[str, str]:
    severity = violation.get("severity", "HIGH")
    usecase = violation.get("usecase", "unknown")
    sub_type = violation.get("sub_type", "")
    conf = violation.get("confidence", 0)
    ts = violation.get("ts", 0)
    vid = violation.get("id", "")

    severity_colors = {"CRITICAL": "#C0392B", "HIGH": "#E67E22", "MEDIUM": "#F1C40F", "LOW": "#27AE60"}
    color = severity_colors.get(severity, "#E74C3C")

    from datetime import datetime
    dt = datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M:%S IST") if ts else "N/A"

    subject = f"[{severity}] VisionNxt Alert: {usecase.upper()} — {camera_name}"
    body = f"""
    <html><body>
    <div style="font-family:Arial;max-width:600px;margin:0 auto">
      <div style="background:{color};color:white;padding:16px;border-radius:8px 8px 0 0">
        <h2 style="margin:0">{severity} Safety Alert</h2>
      </div>
      <div style="border:1px solid #ddd;padding:16px;border-radius:0 0 8px 8px">
        <table style="width:100%;border-collapse:collapse">
          <tr><td style="padding:4px;font-weight:bold;width:40%">Violation Type</td><td>{usecase.upper()} / {sub_type}</td></tr>
          <tr style="background:#f9f9f9"><td style="padding:4px;font-weight:bold">Camera</td><td>{camera_name}</td></tr>
          <tr><td style="padding:4px;font-weight:bold">Zone</td><td>{zone_name}</td></tr>
          <tr style="background:#f9f9f9"><td style="padding:4px;font-weight:bold">Confidence</td><td>{conf*100:.1f}%</td></tr>
          <tr><td style="padding:4px;font-weight:bold">Detected At</td><td>{dt}</td></tr>
          <tr style="background:#f9f9f9"><td style="padding:4px;font-weight:bold">Violation ID</td><td style="font-family:monospace;font-size:12px">{vid}</td></tr>
        </table>
        <div style="margin-top:16px">
          <a href="{_get_dashboard_url()}/violations/{vid}"
             style="background:{color};color:white;padding:10px 20px;border-radius:4px;text-decoration:none;font-weight:bold">
            View in Dashboard →
          </a>
        </div>
        <p style="color:#888;font-size:12px;margin-top:16px">
          This is an automated alert from VisionNxt DSMS — BPCL Bina Refinery.<br>
          To manage notification preferences, visit the dashboard.
        </p>
      </div>
    </div>
    </body></html>
    """
    return subject, body


def build_violation_sms(violation: dict, camera_name: str) -> str:
    severity = violation.get("severity", "HIGH")
    usecase = violation.get("usecase", "unknown")
    sub_type = violation.get("sub_type", "")
    conf = violation.get("confidence", 0)
    return (
        f"[VisionNxt {severity}] {usecase.upper()} alert: {sub_type} "
        f"on {camera_name}. Confidence: {conf*100:.0f}%. "
        f"Check dashboard immediately."
    )


def _get_dashboard_url() -> str:
    import os
    return os.getenv("DASHBOARD_URL", "http://localhost:5173")
