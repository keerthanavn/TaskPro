"""The second login step for admins: a 6-digit code from a phone app."""

import time

import pyotp
from fastapi import HTTPException

from app.database import users_collection
from app.utils import rate_limit, token_crypto


def _ready():
    if not token_crypto.is_ready():
        raise HTTPException(503, "TOKEN_ENCRYPTION_KEY is not set on this server")


def start_setup(user):
    """A new secret, kept aside until the first code from it is entered."""
    _ready()

    if user.get("admin_mfa_secret"):
        raise HTTPException(400, "The login code is already set up")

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
