"""Background work: send emails, create reminders, sync Google Calendar.

It runs inside the API server, so no extra terminal is needed. To run it on its
own instead, set RUN_BACKGROUND_WORKER=false for the API and start:
    python -m app.worker
"""

import logging
import os
import threading

from app.services import calendar_sync_service, notification_service, worker_signal

INTERVAL_SECONDS = 30
logger = logging.getLogger(__name__)


def run_once():
    for step in (
        notification_service.release_stuck,
        notification_service.queue_reminders,
        notification_service.deliver_pending,
        calendar_sync_service.sync_all,
    ):
        try:
            step()
        except Exception as error:
            logger.warning("Background step %s failed (%s)", step.__name__, type(error).__name__)


def run(stop: threading.Event):
    while not stop.is_set():
        run_once()
        worker_signal.wait(INTERVAL_SECONDS)


def start():
    """Returns a function that stops the worker."""
    if (os.getenv("RUN_BACKGROUND_WORKER") or "true").lower() == "false":
        return lambda: None

    stop = threading.Event()
    threading.Thread(target=run, args=(stop,), daemon=True, name="taskpro-worker").start()

    def finish():
        stop.set()
        worker_signal.wake()

    return finish


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run(threading.Event())
