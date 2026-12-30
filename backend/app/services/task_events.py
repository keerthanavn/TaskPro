"""What happens after a team task changes: who gets an email.

Also writes the task history and the notifications under the bell.
Google Calendar needs nothing here; its sync compares tasks by itself.
"""

from app.database import users_collection
from app.services import activity_service, inbox_service, notification_service

WATCHED = ("title", "description", "due_date", "priority", "status", "attachments")


def _key(task):
    value = task.get("updated_at")
    return value.isoformat() if value else "0"


def _tell(people, actor, after, sentence):
    inbox_service.tell(
        people,
        actor,
        f"{actor['name']} {sentence} \"{after.get('title')}\"",
        after["_id"],
        after.get("team_id"),
    )


def _person(user_id):
    found = users_collection.find_one({"_id": user_id}, {"name": 1})
    return found["name"] if found else "someone"


def _changes(before, after):
    """One short line for each thing that changed."""
    lines = []

    if before.get("title") != after.get("title"):
        lines.append(f"renamed the task to \"{after.get('title')}\"")

    for field, label in (("status", "status"), ("priority", "priority"), ("due_date", "due date")):
        if before.get(field) != after.get(field):
            lines.append(f"changed {label} to {after.get(field)}")

    if before.get("description") != after.get("description"):
        lines.append("changed the description")

    old = {f.get("stored_name"): f.get("original_name") for f in before.get("attachments", [])}
    new = {f.get("stored_name"): f.get("original_name") for f in after.get("attachments", [])}
    lines += [f"added the file {new[key]}" for key in new if key not in old]
    lines += [f"removed the file {old[key]}" for key in old if key not in new]

    return lines


def assignment_changed(before, after, actor):
    old, new = before.get("assignee_id"), after.get("assignee_id")

    if old == new:
        return

    activity_service.log(
        after["_id"],
        actor,
        f"assigned the task to {_person(new)}" if new else "removed the assigned person",
    )

    if old:
        _tell([old], actor, after, "moved this task away from you:")

    if new:
        _tell([new], actor, after, "assigned you")

    if old:
        notification_service.queue_task_email("unassigned", after, old, actor, _key(after))

    if new:
        notification_service.queue_task_email("assigned", after, new, actor, _key(after))


def cancel_changed(task, cancelled, actor):
    kind = "cancelled" if cancelled else "changed"
    word = "cancelled" if cancelled else "restored"
    activity_service.log(task["_id"], actor, f"{word} the task")
    _tell([task.get("assignee_id")], actor, task, word)
    notification_service.queue_task_email(
        kind, task, task.get("assignee_id"), actor, _key(task)
    )


def task_updated(before, after, actor):
    changes = _changes(before, after)

    for line in changes:
        activity_service.log(after["_id"], actor, line)

    if not after.get("team_id"):
        return

    if all(before.get(name) == after.get(name) for name in WATCHED):
        return

    if changes:
        _tell(
            [after.get("assignee_id"), after.get("assigned_by")],
            actor,
            after,
            "updated",
        )

    # The person doing the work and the one who gave it, except whoever acted
    for recipient in {after.get("assignee_id"), after.get("assigned_by")}:
        notification_service.queue_task_email("changed", after, recipient, actor, _key(after))


def task_deleted(task, actor):
    inbox_service.forget_task(task["_id"])

    if task.get("team_id"):
        inbox_service.tell(
            [task.get("assignee_id")],
            actor,
            f"{actor['name']} deleted \"{task.get('title')}\"",
            team_id=task["team_id"],
        )

    if task.get("team_id") and task.get("status") != "Completed":
        notification_service.queue_task_email(
            "cancelled", task, task.get("assignee_id"), actor, "deleted"
        )
