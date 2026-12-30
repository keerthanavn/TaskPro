"""Lets the request code tell the background worker there is something to do."""

import threading

_event = threading.Event()


def wake():
    _event.set()


def wait(seconds):
    _event.wait(seconds)
    _event.clear()
