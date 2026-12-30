"""One-way sync, TaskPro to Google Calendar.

Instead of reacting to each change, it compares what the calendar should show
with what was last sent. That covers new, edited, completed, reassigned,
cancelled and deleted tasks, and repairs itself after a failure.
"""

import hashlib
import logging
import threading
from datetime import date, timedelta
from urllib.parse import quote

import httpx

from app.database import (
    calendar_events_collection,
    google_accounts_collection,
    tasks_collection,
)
from app.services import google_oauth_service, task_access

API = "https://www.googleapis.com/calendar/v3"
_lock = threading.Lock()
logger = logging.getLogger(__name__)


class Calendar:
    """The few Google Calendar calls TaskPro needs."""

    def __init__(self, token):
        self.http = httpx.Client(
            base_url=API,
            headers={"Authorization": f"Bearer {token}"},
            timeout=google_oauth_service.TIMEOUT,
        )

    def close(self):
        self.http.close()

    def calendar_exists(self, calendar_id):
        response = self.http.get(f"/calendars/{quote(calendar_id, safe='')}")

        if response.status_code in (404, 410):
            return False

        response.raise_for_status()
        return True

    def create_calendar(self):
        response = self.http.post("/calendars", json={"summary": "TaskPro"})
        response.raise_for_status()
        return response.json()["id"]

    def delete_calendar(self, calendar_id):
        response = self.http.delete(f"/calendars/{quote(calendar_id, safe='')}")

        if response.status_code not in (404, 410):
            response.raise_for_status()

    def save_event(self, calendar_id, event):
        """Create the event, or update it when the id already exists."""
        events = f"/calendars/{quote(calendar_id, safe='')}/events"
        response = self.http.put(f"{events}/{event['id']}", json=event)

        if response.status_code == 404:
            response = self.http.post(events, json=event)

        response.raise_for_status()

    def delete_event(self, calendar_id, event_id):
        response = self.http.delete(
            f"/calendars/{quote(calendar_id, safe='')}/events/{event_id}"
        )

        if response.status_code not in (404, 410):
            response.raise_for_status()


def event_id(task_id):
    # Google accepts our own ids, so a retry can never create a second event
    return f"tp{task_id}"


def build_event(task):
    due = date.fromisoformat(task["due_date"])
    done = task.get("status") == "Completed"

    return {
        "id": event_id(task["_id"]),
        "status": "confirmed",
        "summary": ("\u2713 " if done else "") + task.get("title", "Task"),
        "description": "From TaskPro",
        # All-day event; Google's end date is the day after
        "start": {"date": due.isoformat()},
        "end": {"date": (due + timedelta(days=1)).isoformat()},
    }


def _fingerprint(event):
    text = f"{event['summary']}|{event['start']['date']}"
    return hashlib.sha256(text.encode()).hexdigest()


def plan(user_id):
    """Returns (events to save, task ids whose event must go)."""
    sent = {
        row["task_id"]: row
        for row in calendar_events_collection.find({"user_id": user_id})
    }
    tasks = {
        task["_id"]: task
        for task in tasks_collection.find(task_access.my_work_query(user_id))
        if task.get("due_date")
    }
    to_save = []

    for task_id, task in tasks.items():
        # Old finished tasks are not added to a newly connected calendar
        if task_id not in sent and task.get("status") == "Completed":
            continue

        event = build_event(task)

        if sent.get(task_id, {}).get("synced_hash") != _fingerprint(event):
            to_save.append((task_id, event))

    return to_save, [task_id for task_id in sent if task_id not in tasks]


def sync_user(account, calendar_class=None):
    calendar_class = calendar_class or Calendar
    user_id = account["user_id"]
    to_save, to_delete = plan(user_id)
    calendar_id = account.get("calendar_id")

    if calendar_id and not to_save and not to_delete:
        return

    calendar = calendar_class(google_oauth_service.access_token(account))

    try:
        if not calendar_id or not calendar.calendar_exists(calendar_id):
            calendar_id = calendar.create_calendar()
            calendar_events_collection.delete_many({"user_id": user_id})
            google_accounts_collection.update_one(
                {"user_id": user_id}, {"$set": {"calendar_id": calendar_id}}
            )
            to_save, to_delete = plan(user_id)

        for task_id, event in to_save:
            calendar.save_event(calendar_id, event)
            calendar_events_collection.update_one(
                {"user_id": user_id, "task_id": task_id},
                {"$set": {"event_id": event["id"], "synced_hash": _fingerprint(event)}},
                upsert=True,
            )

        for task_id in to_delete:
            calendar.delete_event(calendar_id, event_id(task_id))
            calendar_events_collection.delete_one({"user_id": user_id, "task_id": task_id})
    finally:
        calendar.close()


def _sync_safely(account):
    changes = {}

    try:
        sync_user(account)
    except google_oauth_service.ReconnectNeeded:
        changes = {"status": "reconnect"}
    except Exception as error:
        logger.warning("Calendar sync failed (%s)", type(error).__name__)
        changes = {"last_error": type(error).__name__}

    if changes:
        google_accounts_collection.update_one(
            {"user_id": account["user_id"]}, {"$set": changes}
        )
    else:
        google_accounts_collection.update_one(
            {"user_id": account["user_id"]}, {"$unset": {"last_error": ""}}
        )


def sync_all():
    if not google_oauth_service.is_configured():
        return

    with _lock:
        for account in list(google_accounts_collection.find({"status": "connected"})):
            _sync_safely(account)


def disconnect(user_id, remove_events):
    """Removing events deletes the TaskPro calendar that the app created."""
    with _lock:
        account = google_accounts_collection.find_one({"user_id": user_id})
        removed = False

        if remove_events and account and account.get("calendar_id"):
            try:
                calendar = Calendar(google_oauth_service.access_token(account))
                try:
                    calendar.delete_calendar(account["calendar_id"])
                    removed = True
                finally:
                    calendar.close()
            except Exception as error:
                logger.warning("Calendar could not be removed (%s)", type(error).__name__)

        google_oauth_service.forget_token(user_id, forget_calendar=removed)

    return removed
