"""Single-use email recovery for accounts with a SmartDoc password."""
import asyncio
import hashlib
import secrets
import smtplib
import ssl
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from html import escape
from urllib.parse import urlsplit

from fastapi import HTTPException

from app.core.config import get_settings
from app.core.database import mongo_manager
from app.core.logger import get_logger
from app.models.collections import Collections

logger = get_logger("password_recovery")


def validate_mail_config():
    settings = get_settings()
    origin = settings.PASSWORD_RESET_ORIGIN.rstrip("/")
    unavailable = HTTPException(503, "Password recovery is unavailable. Please try again later.")
    try:
        url = urlsplit(origin)
        _ = url.port
    except ValueError:
        raise unavailable from None
    local = url.hostname in {"127.0.0.1", "localhost", "::1"}
    if (not settings.GMAIL_SENDER.strip() or not settings.GMAIL_APP_PASSWORD.strip()
            or not url.hostname or url.username is not None or origin != f"{url.scheme}://{url.netloc}"
            or any(c.isspace() for c in origin) or "\\" in origin
            or (local and settings.secure_cookies)
            or not (url.scheme == "https" or (local and url.scheme == "http"))):
        raise unavailable


def reset_filter(token):
    uid, secret = token.split(".", 1)
    return {"_id": uid, "is_active": {"$ne": False},
            "password_reset.digest": hashlib.sha256(secret.encode()).hexdigest(),
            "password_reset.expires_at": {"$gt": datetime.now(timezone.utc)}}


def _deliver(email, token):
    settings = get_settings()
    message = EmailMessage()
    message["Subject"] = "Reset your SmartDoc password"
    message["From"] = settings.GMAIL_SENDER
    message["To"] = email
    # Fragments keep the token out of access logs and referrer headers.
    link = f"{settings.PASSWORD_RESET_ORIGIN.rstrip('/')}/reset-password#{token}"
    message.set_content(
        f"Use this link within 15 minutes to reset your SmartDoc password:\n\n{link}\n\n"
        "This link works once. If you did not request it, ignore this email."
    )
    message.add_alternative(
        '<div style="max-width:480px;margin:24px auto;font:16px/1.6 Arial,sans-serif;color:#152035">'
        '<strong>SmartDoc</strong><h2>Reset your password</h2>'
        '<p>This link works once and expires in 15 minutes.</p>'
        f'<a href="{escape(link)}" style="display:inline-block;background:#204ad4;color:white;'
        'padding:12px 20px;border-radius:8px;text-decoration:none">Reset password</a>'
        '<p>If you did not request this, you can ignore this email. Your password is unchanged.</p>'
        '</div>', subtype="html",
    )
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=12) as smtp:
        smtp.login(settings.GMAIL_SENDER, settings.GMAIL_APP_PASSWORD.replace(" ", ""))
        smtp.send_message(message)


async def queue_reset_email(email):
    try:
        secret = secrets.token_urlsafe(32)
        record = {"digest": hashlib.sha256(secret.encode()).hexdigest(),
                  "expires_at": datetime.now(timezone.utc) + timedelta(minutes=15)}
        user = await mongo_manager.db[Collections.USERS].find_one_and_update(
            {"email": email, "is_active": {"$ne": False}, "password_hash": {"$type": "string", "$ne": ""}},
            {"$set": {"password_reset": record}}, projection={"_id": 1},
        )
        if user:
            await asyncio.to_thread(_deliver, email, f"{user['_id']}.{secret}")
    except smtplib.SMTPAuthenticationError:
        logger.error("Gmail rejected the password recovery sender credentials.")
    except (smtplib.SMTPException, OSError):
        logger.error("Password recovery email delivery failed. Check Gmail SMTP connectivity and limits.")
    except Exception:
        # SMTP errors can contain email addresses and message content.
        logger.error("Password recovery failed. Check MongoDB and Gmail delivery settings.")
