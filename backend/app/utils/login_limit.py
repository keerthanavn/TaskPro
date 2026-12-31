"""Slows down password guessing.

Wrong tries are saved in the database, so they survive a restart and an admin
can unlock an account. Old ones are removed automatically.
"""

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.database import login_failures_collection

WINDOW_SECONDS = 15 * 60
MAX_PER_ACCOUNT = 5
MAX_PER_ADDRESS = 30
# From all addresses together, so changing address does not give endless guesses
MAX_PER_EMAIL = 20


def _now():
    return datetime.now(timezone.utc)


def _since():
    return _now() - timedelta(seconds=WINDOW_SECONDS)


def check(email, address):
    recent = {"at": {"$gt": _since()}, "address": address}

    if (
        login_failures_collection.count_documents({**recent, "email": email}) >= MAX_PER_ACCOUNT
        or login_failures_collection.count_documents(recent) >= MAX_PER_ADDRESS
        or login_failures_collection.count_documents({"at": {"$gt": _since()}, "email": email})
        >= MAX_PER_EMAIL
    ):
        raise HTTPException(
            status_code=429,
            detail="Too many wrong passwords. Try again in 15 minutes.",
        )


def failed(email, address):
    login_failures_collection.insert_one({"email": email, "address": address, "at": _now()})


def succeeded(email, address):
    login_failures_collection.delete_many({"email": email, "address": address})


def locked_emails():
    """Accounts that cannot log in right now because of wrong passwords."""
    counts, totals = {}, {}

    for item in login_failures_collection.find({"at": {"$gt": _since()}}):
        key = (item["email"], item["address"])
        counts[key] = counts.get(key, 0) + 1
        totals[item["email"]] = totals.get(item["email"], 0) + 1

    locked = {email for (email, _), count in counts.items() if count >= MAX_PER_ACCOUNT}
    locked |= {email for email, count in totals.items() if count >= MAX_PER_EMAIL}
    return sorted(locked)


def unlock(email):
    login_failures_collection.delete_many({"email": email})


def reset():
    login_failures_collection.delete_many({})
