
import hashlib
import logging
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials

from app.schemas.user_schema import UserLogin
from app.database import login_events_collection, revoked_tokens_collection, users_collection
from app.config import app_url
from app.services import email_service
from app.utils import login_limit, rate_limit
from app.utils.auth import get_current_user, security
from app.utils.accounts import find_by_email, normalize_email
from app.utils.security import hash_password, verify_password
from app.utils.jwt_handler import ALGORITHM, SECRET_KEY, create_access_token
from app.schemas.user_schema import ForgotPassword, ResetPassword, password_problem


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


def _note_login(email, ok):
    login_events_collection.insert_one(
        {"email": email, "ok": ok, "at": datetime.now(timezone.utc)}
    )


@router.post("/login")
def login_user(user: UserLogin, request: Request):

    email = normalize_email(user.email)
    address = request.client.host if request.client else "unknown"
    login_limit.check(email, address)

    # Find the account whose password matches
    db_user = next(
        (
            account for account in find_by_email(user.email)
            if verify_password(user.password, account["password"])
        ),
        None
    )

    if not db_user:
        login_limit.failed(email, address)
        _note_login(email, False)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    login_limit.succeeded(email, address)

    if db_user.get("status") == "blocked":
        _note_login(email, False)
        raise HTTPException(403, "This account is blocked. Contact the administrator.")

    _note_login(email, True)
    users_collection.update_one(
        {"_id": db_user["_id"]}, {"$set": {"last_login_at": datetime.now(timezone.utc)}}
    )

    # Generate JWT token
    access_token = create_access_token({
        "sub": str(db_user["_id"]),
        "ver": db_user.get("token_version", 0)
    })

    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
         "name": db_user["name"],
         "email": db_user["email"]
    }
    }


@router.post("/logout")
def logout_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    current_user: dict = Depends(get_current_user),
):
    """This login stops working, even if someone copied it."""
    payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])

    if payload.get("jti"):
        revoked_tokens_collection.update_one(
            {"jti": payload["jti"]},
            {"$set": {"expires_at": datetime.fromtimestamp(payload["exp"], timezone.utc)}},
            upsert=True,
        )
    else:
        # A login made before this change can only be ended with all the others
        users_collection.update_one(
            {"_id": current_user["_id"]}, {"$inc": {"token_version": 1}}
        )

    return {"message": "Logged out"}


RESET_MINUTES = 30
NEUTRAL = "If an account uses that email, a reset link has been sent to it."


def _hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def _send_reset(to, name, link):
    try:
        email_service.send_email(
            to,
            "Reset your TaskPro password",
            f"Hello {name},\n\nOpen this link to choose a new password:\n{link}\n\n"
            f"It works once, for {RESET_MINUTES} minutes. If you did not ask for "
            "this, ignore this email.",
        )
    except Exception as error:
        logging.getLogger(__name__).warning(
            "Reset email was not sent (%s)", type(error).__name__
        )


def start_reset(user, later):
    """Save a one-time link for this account and email it."""
    token = secrets.token_urlsafe(32)
    users_collection.update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "reset_token_hash": _hash(token),
                "reset_expires": datetime.now(timezone.utc) + timedelta(minutes=RESET_MINUTES),
            }
        },
    )
    later.add_task(
        _send_reset,
        user["email"],
        user.get("name", ""),
        f"{app_url()}/reset-password?token={token}",
    )


@router.post("/forgot-password")
def forgot_password(data: ForgotPassword, request: Request, later: BackgroundTasks):
    address = request.client.host if request.client else "unknown"
    email = normalize_email(data.email)
    rate_limit.hit(("forgot-address", address), 10, 3600)
    rate_limit.hit(("forgot-email", email), 3, 3600)

    if not email_service.is_configured():
        raise HTTPException(503, "Email is not set up on this server")

    accounts = find_by_email(email)

    if accounts:
        start_reset(accounts[0], later)

    # The same answer either way, so nobody can test which emails have accounts
    return {"message": NEUTRAL}


@router.post("/reset-password")
def reset_password(data: ResetPassword):
    problem = password_problem(data.new_password)

    if problem:
        raise HTTPException(400, problem)

    changed = users_collection.update_one(
        {
            "reset_token_hash": _hash(data.token),
            "reset_expires": {"$gt": datetime.now(timezone.utc)},
        },
        {
            "$set": {"password": hash_password(data.new_password)},
            "$unset": {"reset_token_hash": "", "reset_expires": ""},
            "$inc": {"token_version": 1},
        },
    )

    if not changed.modified_count:
        raise HTTPException(400, "This reset link is not valid any more. Ask for a new one.")

    return {"message": "Password changed. You can log in now."}
