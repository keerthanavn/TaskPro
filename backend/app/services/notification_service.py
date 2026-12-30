"""Email queue. Every email is saved first, so it is never sent twice and a
failed one can be tried again."""

import logging
from datetime import date, datetime, timedelta, timezone

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.database import (
    notifications_collection,
    tasks_collection,
    teams_collection,
    users_collection,
)
from app.services import email_service, inbox_service, task_access, worker_signal

MAX_ATTEMPTS = 5
# Which switch in Settings turns each kind of email off
PREFERENCE = {
    "assigned": "assigned",
    "unassigned": "assigned",
    "changed": "changes",
    "cancelled": "changes",
    "reminder": "reminders",
}
# Used until a person chooses their own reminder times
REMINDER_HOUR = 9
REMINDER_DAYS = [0, 1]
MOST_DAYS_EARLY = 7
DEFAULT_TZ_OFFSET = -330  # India, used until the browser reports its own


def now():
    return datetime.now(timezone.utc)


def change_delay_seconds():
    """Quick edits inside this time become one email."""
    return 60


def wants(user, kind):
    return user.get("notification_prefs", {}).get(PREFERENCE[kind], True)


def _insert(job):
    try:
        if notifications_collection.find_one({"dedupe_key": job["dedupe_key"]}):
            return False
        notifications_collection.insert_one(
            {
                "status": "pending" if email_service.is_configured() else "skipped",
                "attempts": 0,
                "created_at": now(),
                **job,
            }
        )
    except DuplicateKeyError:
        return False

    worker_signal.wake()
    return True


def queue_invitation(team, invited, inviter, role, invited_at):
    """Returns True when an email is going to be sent."""
    subject = f"{inviter['name']} invited you to {team['name']} on TaskPro"
    body = (
        f"Hello {invited.get('name', '')},\n\n"
        f"{inviter['name']} ({inviter['email']}) invited you to join the team "
        f"\"{team['name']}\" as a {role}.\n\n"
        f"To accept or decline, log in to TaskPro and open Teams:\n"
        f"{email_service.app_url()}/teams\n"
    )

    queued = _insert(
        {
            "type": "team_invitation",
            "recipient_id": invited["_id"],
            "team_id": team["_id"],
            "to": invited["email"],
            "from_name": f"{inviter['name']} via TaskPro",
            "reply_to": inviter["email"],
            "subject": subject,
            "body": body,
            "dedupe_key": (
                f"invite:{team['_id']}:{invited['_id']}:{invited_at.isoformat()}"
            ),
        }
    )

    return queued and email_service.is_configured()


def queue_task_email(kind, task, recipient_id, actor, key):
    """actor is the user who made the change. Nobody is told about their own."""
    if not recipient_id or (actor and recipient_id == actor["_id"]):
        return

    recipient = users_collection.find_one({"_id": recipient_id})

    if not recipient or not wants(recipient, kind):
        return

    job = {
        "type": kind,
        "recipient_id": recipient_id,
        "task_id": task["_id"],
        "task_title": task.get("title", ""),
        "actor_name": actor["name"] if actor else None,
        "actor_email": actor.get("email") if actor else None,
        "dedupe_key": f"{kind}:{task['_id']}:{recipient_id}:{key}",
    }

    if kind == "changed":
        # One waiting email is enough: it describes the task as it is when sent
        if notifications_collection.find_one(
            {
                "type": {"$in": ["changed", "assigned"]},
                "task_id": task["_id"],
                "recipient_id": recipient_id,
                "status": "pending",
            }
        ):
            return
        job["send_after"] = now() + timedelta(seconds=change_delay_seconds())

    _insert(job)


def queue_subtask_email(parent, subtask, recipient_id, actor):
    if recipient_id == actor["_id"]:
        return

    recipient = users_collection.find_one({"_id": recipient_id})

    if not recipient or not recipient.get("email") or not wants(recipient, "assigned"):
        return

    _insert(
        {
            "type": "subtask",
            "recipient_id": recipient_id,
            "task_id": parent["_id"],
            "to": recipient["email"],
            "from_name": f"{actor['name']} via TaskPro",
            "reply_to": actor.get("email"),
            "subject": email_service.one_line(f"New subtask for you: {subtask['title']}"),
            "body": (
                f"Hello {recipient.get('name', '')},\n\n"
                f"{actor['name']} gave you a subtask.\n\n"
                f"Subtask: {subtask['title']}\n"
                f"Task: {parent.get('title')}\n"
                f"Due date: {subtask.get('due_date') or '-'}\n"
                f"Priority: {subtask.get('priority')}\n\n"
                f"Open TaskPro: {email_service.app_url()}/tasks\n"
            ),
            "dedupe_key": f"subtask:{subtask['_id']}:{recipient_id}:{now().isoformat()}",
        }
    )


def _task_details(task):
    lines = [
        f"Task: {task.get('title')}",
        f"Due date: {task.get('due_date') or '-'}",
        f"Priority: {task.get('priority') or '-'}",
        f"Status: {task.get('status')}",
    ]
    team = task.get("team_id") and teams_collection.find_one({"_id": task["team_id"]})

    if team:
        lines.append(f"Team: {team['name']}")

    return "\n".join(lines)


def build_message(job):
    """Write a task email at sending time. None means it is no longer needed."""
    recipient = users_collection.find_one({"_id": job["recipient_id"]})

    if not recipient or not recipient.get("email"):
        return None

    kind = job["type"]
    task = tasks_collection.find_one({"_id": job["task_id"]})
    title = (task or {}).get("title") or job["task_title"]
    actor = job.get("actor_name") or "TaskPro"

    if kind in ("assigned", "changed", "reminder"):
        if (
            not task
            or task.get("cancelled_at")
            or not task_access.access_level(task, recipient["_id"])
        ):
            return None

        # "Assigned" and reminders are only for the person doing the work now
        doer = task.get("assignee_id") if task.get("team_id") else task["user_id"]

        if kind != "changed" and doer != recipient["_id"]:
            return None

        if kind == "reminder" and task.get("status") == "Completed":
            return None

    subject = {
        "assigned": f"New task for you: {title}",
        "unassigned": f"Task no longer assigned to you: {title}",
        "changed": f"Task updated: {title}",
        "cancelled": f"Task cancelled: {title}",
        "reminder": f"Reminder: {title} is due {job.get('when', 'soon')}",
    }[kind]

    first = {
        "assigned": f"{actor} assigned you a task.",
        "unassigned": f"{actor} moved this task away from you.",
        "changed": f"{actor} updated this task.",
        "cancelled": f"{actor} cancelled this task.",
        "reminder": f"This task is due {job.get('when', 'soon')}.",
    }[kind]

    details = (
        _task_details(task)
        if kind in ("assigned", "changed", "reminder")
        else f"Task: {title}"
    )

    return {
        "to": recipient["email"],
        "subject": subject,
        "body": (
            f"Hello {recipient.get('name', '')},\n\n{first}\n\n{details}\n\n"
            f"Open TaskPro: {email_service.app_url()}/tasks\n"
        ),
        "from_name": f"{actor} via TaskPro" if job.get("actor_name") else "TaskPro",
        "reply_to": job.get("actor_email"),
    }


def queue_reminders(moment=None):
    """Remind on the days and from the hour each person chose, by their clock."""
    moment = moment or now()
    first = (moment.date() - timedelta(days=2)).isoformat()
    last = (moment.date() + timedelta(days=MOST_DAYS_EARLY + 2)).isoformat()
    tasks = tasks_collection.find(
        {
            "due_date": {"$gte": first, "$lte": last},
            "status": {"$ne": "Completed"},
            "cancelled_at": None,
            "parent_task_id": None,
        }
    )

    for task in tasks:
        person_id = task.get("assignee_id") if task.get("team_id") else task["user_id"]
        person = person_id and users_collection.find_one({"_id": person_id})

        if not person or not task_access.access_level(task, person_id):
            continue

        prefs = person.get("notification_prefs", {})
        offset = person.get("tz_offset", DEFAULT_TZ_OFFSET)
        local = moment - timedelta(minutes=offset)

        if local.hour < prefs.get("reminder_hour", REMINDER_HOUR):
            continue

        days_left = (date.fromisoformat(task["due_date"]) - local.date()).days

        if days_left in prefs.get("reminder_days", REMINDER_DAYS):
            when = {0: "today", 1: "tomorrow"}.get(days_left, f"in {days_left} days")
            queue_task_email_reminder(task, person, when)


def queue_task_email_reminder(task, person, when):
    if not wants(person, "reminder"):
        return

    key = f"reminder:{task['_id']}:{person['_id']}:{task['due_date']}:{when}"
    inbox_service.add(
        person["_id"],
        f"Reminder: \"{task.get('title')}\" is due {when}",
        task["_id"],
        task.get("team_id"),
        key=key,
    )

    if not email_service.is_configured():
        return

    _insert(
        {
            "type": "reminder",
            "when": when,
            "recipient_id": person["_id"],
            "task_id": task["_id"],
            "task_title": task.get("title", ""),
            "dedupe_key": key,
        }
    )


def release_stuck(minutes=10):
    """An email claimed by a server that stopped goes back to waiting."""
    notifications_collection.update_many(
        {"status": "sending", "claimed_at": {"$lt": now() - timedelta(minutes=minutes)}},
        {"$set": {"status": "pending"}},
    )


def deliver_pending(limit=20):
    """Send waiting emails. Each one is claimed first so only one sender has it."""
    if not email_service.is_configured():
        return

    tried = []

    for _ in range(limit):
        job = notifications_collection.find_one_and_update(
            {
                "status": "pending",
                "_id": {"$nin": tried},
                "$or": [{"send_after": None}, {"send_after": {"$lte": now()}}],
            },
            {
                "$set": {"status": "sending", "claimed_at": now()},
                "$inc": {"attempts": 1},
            },
            return_document=ReturnDocument.AFTER,
        )

        if not job:
            return

        tried.append(job["_id"])

        try:
            message = job if "body" in job else build_message(job)

            if message is None:
                changes = {"status": "skipped"}
            else:
                email_service.send_email(
                    message["to"],
                    message["subject"],
                    message["body"],
                    from_name=message["from_name"],
                    reply_to=message["reply_to"],
                )
                changes = {"status": "sent", "sent_at": now()}
        except Exception as error:
            # Only the error type is kept: messages can contain addresses
            logging.getLogger(__name__).warning(
                "Email was not sent (%s)", type(error).__name__
            )
            changes = {
                "status": "failed" if job["attempts"] >= MAX_ATTEMPTS else "pending",
                "last_error": type(error).__name__,
            }

        notifications_collection.update_one({"_id": job["_id"]}, {"$set": changes})
