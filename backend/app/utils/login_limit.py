"""Slows down password guessing.

Kept in memory: it resets when the server restarts and is not shared between
several server processes.
"""

import threading
import time

from fastapi import HTTPException

WINDOW_SECONDS = 15 * 60
MAX_PER_ACCOUNT = 5
MAX_PER_ADDRESS = 30

_failures = {}
_lock = threading.Lock()


def _recent(key, now):
    times = [t for t in _failures.get(key, []) if now - t < WINDOW_SECONDS]

    if times:
        _failures[key] = times
    else:
        _failures.pop(key, None)

    return times


def check(email, address):
    now = time.monotonic()

    with _lock:
        if (
            len(_recent(("account", email, address), now)) >= MAX_PER_ACCOUNT
            or len(_recent(("address", address), now)) >= MAX_PER_ADDRESS
        ):
            raise HTTPException(
                status_code=429,
                detail="Too many wrong passwords. Try again in 15 minutes.",
            )


def failed(email, address):
    now = time.monotonic()

    with _lock:
        for key in (("account", email, address), ("address", address)):
            _failures.setdefault(key, []).append(now)


def succeeded(email, address):
    with _lock:
        _failures.pop(("account", email, address), None)


def reset():
    with _lock:
        _failures.clear()
