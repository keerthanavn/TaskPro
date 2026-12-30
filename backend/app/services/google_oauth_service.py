"""Connecting a user's Google account (OAuth 2.0 with state and PKCE).

The client secret and tokens stay on the server. The browser only ever gets the
Google sign-in link.
"""

import base64
import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx

from app.database import (
    calendar_events_collection,
    google_accounts_collection,
    oauth_states_collection,
)
from app.utils import token_crypto

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
# Only calendars that TaskPro creates, never the user's other calendars
SCOPE = "https://www.googleapis.com/auth/calendar.app.created"
TIMEOUT = 20


class ReconnectNeeded(Exception):
    """Google no longer accepts the saved permission."""


def redirect_uri():
    return (
        os.getenv("GOOGLE_REDIRECT_URI")
        or "http://127.0.0.1:8000/integrations/google/callback"
    )


def is_configured():
    return bool(
        os.getenv("GOOGLE_CLIENT_ID")
        and os.getenv("GOOGLE_CLIENT_SECRET")
        and token_crypto.is_ready()
    )


def _hash(value):
    return hashlib.sha256(value.encode()).hexdigest()


def authorization_url(user_id):
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(
        hashlib.sha256(verifier.encode()).digest()
    ).rstrip(b"=").decode()

    oauth_states_collection.delete_many({"user_id": user_id})
    oauth_states_collection.insert_one(
        {
            "state_hash": _hash(state),
            "user_id": user_id,
            "code_verifier": verifier,
            "expires_at": datetime.now(timezone.utc) + timedelta(minutes=10),
        }
    )

    return AUTH_URL + "?" + urlencode(
        {
            "client_id": os.getenv("GOOGLE_CLIENT_ID"),
            "redirect_uri": redirect_uri(),
            "response_type": "code",
            "scope": SCOPE,
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
    )


def finish_connecting(state, code):
    """Returns True when the account was connected."""
    # Deleting first makes each state usable once
    saved = oauth_states_collection.find_one_and_delete({"state_hash": _hash(state or "")})

    if not saved or not code:
        return False

    expires = saved["expires_at"]

    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)

    if expires < datetime.now(timezone.utc):
        return False

    response = httpx.post(
        TOKEN_URL,
        data={
            "client_id": os.getenv("GOOGLE_CLIENT_ID"),
            "client_secret": os.getenv("GOOGLE_CLIENT_SECRET"),
            "code": code,
            "code_verifier": saved["code_verifier"],
            "grant_type": "authorization_code",
            "redirect_uri": redirect_uri(),
        },
        timeout=TIMEOUT,
    )
    body = response.json() if response.status_code == 200 else {}

    if not body.get("refresh_token") or SCOPE not in body.get("scope", SCOPE):
        return False

    google_accounts_collection.update_one(
        {"user_id": saved["user_id"]},
        {
            "$set": {
                "refresh_token_encrypted": token_crypto.encrypt(body["refresh_token"]),
                "status": "connected",
                "connected_at": datetime.now(timezone.utc),
            }
        },
        upsert=True,
    )

    return True


def access_token(account):
    response = httpx.post(
        TOKEN_URL,
        data={
            "client_id": os.getenv("GOOGLE_CLIENT_ID"),
            "client_secret": os.getenv("GOOGLE_CLIENT_SECRET"),
            "refresh_token": token_crypto.decrypt(account["refresh_token_encrypted"]),
            "grant_type": "refresh_token",
        },
        timeout=TIMEOUT,
    )

    if response.status_code == 400 and "invalid_grant" in response.text:
        raise ReconnectNeeded()

    response.raise_for_status()
    return response.json()["access_token"]


def status(user_id):
    account = google_accounts_collection.find_one({"user_id": user_id})
    state = (account or {}).get("status", "disconnected")

    return {
        "configured": is_configured(),
        "status": state,
        "last_error": (account or {}).get("last_error"),
    }


def forget_token(user_id, forget_calendar):
    account = google_accounts_collection.find_one({"user_id": user_id})

    if not account:
        return

    try:
        httpx.post(
            REVOKE_URL,
            data={"token": token_crypto.decrypt(account["refresh_token_encrypted"])},
            timeout=TIMEOUT,
        )
    except Exception:
        pass  # Disconnecting must work even when Google cannot be reached

    unset = {"refresh_token_encrypted": "", "last_error": ""}

    if forget_calendar:
        unset["calendar_id"] = ""
        calendar_events_collection.delete_many({"user_id": user_id})

    google_accounts_collection.update_one(
        {"user_id": user_id},
        {"$set": {"status": "disconnected"}, "$unset": unset},
    )
