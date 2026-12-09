"""Send one plain-text email over SMTP. Blocking: callers run it with asyncio.to_thread.

Without SMTP_HOST (development and tests) nothing goes out: the mail is appended to
EMAIL_DEV_OUTBOX_DIR/outbox.jsonl when that is set, otherwise written to the log, and never
in production (the settings refuse to start there without SMTP_HOST).
Tests replace `send_email` with a fake outbox (tests/conftest.py).
"""
import json
import logging
import smtplib
from email.message import EmailMessage
from pathlib import Path

from app.core.config import settings

logger = logging.getLogger(__name__)


class EmailNotConfigured(RuntimeError):
    """There is no SMTP server and this is production, so the mail cannot go anywhere."""


def smtp_configured() -> bool:
    return bool(settings.SMTP_HOST)


def send_email(to: str, subject: str, body: str) -> None:
    if not smtp_configured():
        _deliver_locally(to, subject, body)
        return

    msg = EmailMessage()
    msg["From"] = settings.SMTP_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)

    timeout = settings.SMTP_TIMEOUT_SECONDS
    if settings.SMTP_PORT == 465:
        server = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=timeout)
    else:
        server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=timeout)
    with server:
        if settings.SMTP_USE_TLS and settings.SMTP_PORT != 465:
            server.starttls()
        if settings.SMTP_USER:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)


def _deliver_locally(to: str, subject: str, body: str) -> None:
    if settings.is_production:
        raise EmailNotConfigured("SMTP_HOST is not set")
    if settings.EMAIL_DEV_OUTBOX_DIR:
        path = Path(settings.EMAIL_DEV_OUTBOX_DIR) / "outbox.jsonl"
        with path.open("a", encoding="utf-8") as f:
            f.write(json.dumps({"to": to, "subject": subject, "body": body}) + "\n")
        return
    # WARNING so it shows under uvicorn's default log level. Development only.
    logger.warning("email.dev_delivery (SMTP not configured) to=%s subject=%r body=%r", to, subject, body)
