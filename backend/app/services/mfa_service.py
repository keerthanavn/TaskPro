"""The second login step for admins: a 6-digit code from a phone app."""

import hashlib
import secrets
import time
from datetime import datetime, timedelta, timezone

import pyotp
from fastapi import HTTPException

from app.database import users_collection
from app.services import email_service
from app.utils import rate_limit, token_crypto


def _ready():
    if not token_crypto.is_ready():
        raise HTTPException(503, "TOKEN_ENCRYPTION_KEY is not set on this server")


EMAIL_CODE_MINUTES = 10


def _digest(code):
    return hashlib.sha256(code.encode()).hexdigest()


def _send_email_code(user):
    code = f"{secrets.randbelow(10**6):06d}"
    users_collection.update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "admin_setup_code": _digest(code),
                "admin_setup_expires": datetime.now(timezone.utc)
                + timedelta(minutes=EMAIL_CODE_MINUTES),
            }
        },
    )

    try:
        email_service.send_email(
            user["email"],
            "Your TaskPro admin setup code",
            f"Your setup code is {code}\n\nIt works for {EMAIL_CODE_MINUTES} minutes. "
            "If you did not ask for it, change your password now.",
        )
    except Exception:
        raise HTTPException(502, "The email with your setup code could not be sent")


def start_setup(user, email_code=None):
    """A new secret, kept aside until the first code from it is entered.

    When the server can send email, a code sent to the person is needed first,
    so knowing only their password is not enough to link a phone.
    """
    _ready()

    if user.get("admin_mfa_secret"):
        raise HTTPException(400, "The login code is already set up")

    if email_service.is_configured():
        if not email_code:
            _send_email_code(user)
            return {"email_sent": True}

        expires = user.get("admin_setup_expires")

        if (
            not expires
            or expires.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc)
            or not secrets.compare_digest(user.get("admin_setup_code", ""), _digest(email_code.strip()))
        ):
            raise HTTPException(400, "Wrong or old email code")

        users_collection.update_one(
            {"_id": user["_id"]},
            {"$unset": {"admin_setup_code": "", "admin_setup_expires": ""}},
        )

    secret = pyotp.random_base32()
    users_collection.update_one(
        {"_id": user["_id"]}, {"$set": {"admin_mfa_pending": token_crypto.encrypt(secret)}}
    )
    return {
        "secret": secret,
        "uri": pyotp.TOTP(secret).provisioning_uri(user["email"], issuer_name="TaskPro Admin"),
    }


def check_code(user, code):
    """Refuses a wrong code, and a code that was already used."""
    _ready()
    rate_limit.hit(("admin-code", user["_id"]), 8, 300)
    stored = user.get("admin_mfa_secret") or user.get("admin_mfa_pending")

    if not stored:
        raise HTTPException(400, "Set up the login code first")

    totp = pyotp.TOTP(token_crypto.decrypt(stored))
    now = int(time.time() // 30)

    for step in (now - 1, now, now + 1):
        if totp.at(step * 30) == code.strip():
            # The filter makes sure two requests cannot use the same code
            used = users_collection.update_one(
                {
                    "_id": user["_id"],
                    "$or": [
                        {"admin_mfa_last_step": {"$exists": False}},
                        {"admin_mfa_last_step": {"$lt": step}},
                    ],
                },
                {
                    "$set": {"admin_mfa_last_step": step, "admin_mfa_secret": stored},
                    "$unset": {"admin_mfa_pending": ""},
                },
            )

            if not used.matched_count:
                raise HTTPException(400, "That code was used. Wait for the next one.")

            return

    raise HTTPException(400, "Wrong code")
