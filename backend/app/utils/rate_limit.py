"""A simple request limit, kept in memory (one server process)."""

import threading
import time

from fastapi import HTTPException

_hits = {}
_lock = threading.Lock()


def hit(key, limit, window_seconds):
    """Count one request and refuse it when there were too many."""
    now = time.monotonic()

    with _lock:
        times = [t for t in _hits.get(key, []) if now - t < window_seconds]

        if len(times) >= limit:
            _hits[key] = times
            raise HTTPException(429, "Too many requests. Please try again later.")

        times.append(now)
        _hits[key] = times


def reset():
    with _lock:
        _hits.clear()
