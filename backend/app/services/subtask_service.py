"""Subtasks: one level of checklist items under a task.

They live in the tasks collection with parent_task_id set, and are left out of
every task list. Who may use them is decided by the parent task. A subtask can
be given to one team member, who may then change its status.
"""

from datetime import datetime, timezone

from bson import ObjectId
from fastapi import HTTPException

from app.database import tasks_collection, team_members_collection
from app.services import (
    activity_service,
    inbox_service,
    notification_service,
    task_access,
)

MAX_SUBTASKS = 50
FORBIDDEN = "Only the manager or the assigned person can do this"


def _parent(task_id, user):
    return task_access.require_task(task_id, user)


def _check_open(task):
    if task.get("cancelled_at"):
        raise HTTPException(status_code=400, detail="This task was cancelled")


def _find(parent, subtask_id):
    found = ObjectId.is_valid(subtask_id) and tasks_collection.find_one(
        {"_id": ObjectId(subtask_id), "parent_task_id": parent["_id"]}
    )

    if not found:
        raise HTTPException(status_code=404, detail="Subtask not found")

    return found


def _present(item):
    return {
        "_id": str(item["_id"]),
        "title": item["title"],
        "done": item.get("status") == "Completed",
        "status": item.get("status") or "Pending",
        "priority": item.get("priority") or "Medium",
        "due_date": item.get("due_date"),
        "assignee_id": str(item["assignee_id"]) if item.get("assignee_id") else None,
    }


def for_user(items, user, everything):
    """Add the assignee's name and whether this user may tick each subtask."""
    ids = [ObjectId(i["assignee_id"]) for i in items if i["assignee_id"]]
    names = activity_service.names_of(ids)
    me = str(user["_id"])

    return [
        {
            **item,
            "assignee_name": names.get(ObjectId(item["assignee_id"]))
            if item["assignee_id"] else None,
            "can_change": everything or item["assignee_id"] == me,
        }
        for item in items
    ]


def by_parent(parent_ids):
    """Subtasks of many tasks with one query, for the task lists.

    The caller must already have checked that the user may see these parents.
    """
    found = {}

    for item in tasks_collection.find({"parent_task_id": {"$in": parent_ids}}).sort("_id", 1):
        found.setdefault(item["parent_task_id"], []).append(_present(item))

    return found


def _members(team_id):
    ids = [
        m["user_id"]
        for m in team_members_collection.find({"team_id": team_id, "status": "active"})
    ]
    names = activity_service.names_of(ids)

    return sorted(
        ({"user_id": str(i), "name": names.get(i, "Unknown")} for i in ids),
        key=lambda m: m["name"].lower(),
    )


def list_subtasks(task_id, user):
    parent, access = _parent(task_id, user)
    closed = bool(parent.get("cancelled_at"))
    items = by_parent([parent["_id"]]).get(parent["_id"], [])
    items = for_user(items, user, everything=access != "viewer")

    if closed:
        items = [{**item, "can_change": False} for item in items]

    can_assign = access == "manager" and not closed

    return {
        "items": items,
        "total": len(items),
        "done": sum(1 for item in items if item["done"]),
        "can_change": access != "viewer" and not closed,
        "can_delete": access in ("owner", "manager"),
        "can_assign": can_assign,
        "members": _members(parent["team_id"]) if can_assign else [],
    }


def _assignee(parent, access, assignee_id):
    """Only a manager gives subtasks to people, and only to team members."""
    if access != "manager":
        raise HTTPException(status_code=403, detail="Only a team manager can do this")

    if not assignee_id:
        return None

    if not ObjectId.is_valid(assignee_id) or not team_members_collection.find_one(
        {
            "team_id": parent["team_id"],
            "user_id": ObjectId(assignee_id),
            "status": "active",
        }
    ):
        raise HTTPException(status_code=400, detail="This person is not a member of the team")

    return ObjectId(assignee_id)


def add_subtask(task_id, data, user):
    parent, access = _parent(task_id, user)

    if access == "viewer":
        raise HTTPException(status_code=403, detail=FORBIDDEN)

    _check_open(parent)

    if tasks_collection.count_documents({"parent_task_id": parent["_id"]}) >= MAX_SUBTASKS:
        raise HTTPException(status_code=400, detail="This task has too many subtasks")

    assignee_id = (
        _assignee(parent, access, data.assignee_id) if data.assignee_id else None
    )
    subtask = {
        "parent_task_id": parent["_id"],
        "title": data.title,
        "status": "Pending",
        "priority": data.priority,
        "due_date": data.due_date.isoformat() if data.due_date else None,
        "user_id": parent["user_id"],
        "created_by": user["_id"],
        "created_at": datetime.now(timezone.utc),
    }

    if assignee_id:
        subtask["assignee_id"] = assignee_id

    tasks_collection.insert_one(subtask)
    activity_service.log(parent["_id"], user, f"added the subtask \"{data.title}\"")

    if assignee_id:
        _tell_assigned(parent, subtask, user)


def _tell_assigned(parent, subtask, user):
    person = subtask["assignee_id"]
    inbox_service.tell(
        [person],
        user,
        f"{user['name']} gave you the subtask \"{subtask['title']}\" in \"{parent['title']}\"",
        parent["_id"],
        parent.get("team_id"),
    )
    notification_service.queue_subtask_email(parent, subtask, person, user)


def update_subtask(task_id, subtask_id, data, user):
    parent, access = _parent(task_id, user)
    subtask = _find(parent, subtask_id)
    sent = data.model_fields_set

    if access == "viewer":
        # A teammate may only report progress on a subtask given to them
        if subtask.get("assignee_id") != user["_id"] or sent - {"done", "status"}:
            raise HTTPException(status_code=403, detail=FORBIDDEN)

    _check_open(parent)
    changes, unset = {}, {}

    if data.title:
        changes["title"] = data.title

    if data.done is not None:
        changes["status"] = "Completed" if data.done else "Pending"

    if data.status:
        changes["status"] = data.status

    if data.priority:
        changes["priority"] = data.priority

    if "due_date" in sent:
        changes["due_date"] = data.due_date.isoformat() if data.due_date else None

    if "assignee_id" in sent:
        assignee_id = _assignee(parent, access, data.assignee_id)

        if assignee_id:
            changes["assignee_id"] = assignee_id
        else:
            unset["assignee_id"] = ""

    changes = {k: v for k, v in changes.items() if subtask.get(k) != v}

    if not changes and not (unset and subtask.get("assignee_id")):
        return

    update = {}

    if changes:
        update["$set"] = changes

    if unset:
        update["$unset"] = unset

    tasks_collection.update_one({"_id": subtask["_id"]}, update)
    after = tasks_collection.find_one({"_id": subtask["_id"]})
    name = after["title"]

    for field, label in (
        ("title", "name"), ("status", "status"), ("priority", "priority"), ("due_date", "due date")
    ):
        if field in changes:
            activity_service.log(
                parent["_id"], user,
                f"changed {label} of subtask \"{name}\" to {changes[field] or 'none'}",
            )

    if "assignee_id" in changes:
        person = activity_service.names_of([changes["assignee_id"]])
        activity_service.log(
            parent["_id"], user,
            f"gave subtask \"{name}\" to {person.get(changes['assignee_id'], 'someone')}",
        )
        _tell_assigned(parent, after, user)
    elif unset:
        activity_service.log(parent["_id"], user, f"unassigned subtask \"{name}\"")

    if "status" in changes:
        inbox_service.tell(
            [parent.get("assignee_id"), parent.get("assigned_by")],
            user,
            f"{user['name']} marked subtask \"{name}\" as {changes['status']}",
            parent["_id"],
            parent.get("team_id"),
        )


def delete_subtask(task_id, subtask_id, user):
    parent, access = _parent(task_id, user)

    if access not in ("owner", "manager"):
        raise HTTPException(status_code=403, detail="Only a team manager can do this")

    _check_open(parent)
    subtask = _find(parent, subtask_id)
    tasks_collection.delete_one({"_id": subtask["_id"]})
    activity_service.log(parent["_id"], user, f"deleted the subtask \"{subtask['title']}\"")
