"""Team tasks. They are ordinary documents in the tasks collection."""

from datetime import date, datetime, timezone

from bson import ObjectId
from fastapi import HTTPException

from app.database import (
    categories_collection,
    tasks_collection,
    team_members_collection,
    users_collection,
)
from app.services import subtask_service, task_access, task_events
from app.services.team_service import require_manager, require_member, to_object_id

TEAM_FIELDS = (
    "team_id",
    "assignee_id",
    "assigned_by",
    "assigned_at",
    "cancelled_at",
)


def now():
    return datetime.now(timezone.utc)


def _active_assignee(team_id, assignee_id):
    if assignee_id is None:
        return None

    object_id = to_object_id(assignee_id, "user")

    if not team_members_collection.find_one(
        {"team_id": team_id, "user_id": object_id, "status": "active"}
    ):
        raise HTTPException(
            status_code=400, detail="This person is not a member of the team"
        )

    return object_id


def _assignment(assignee_id, user):
    if not assignee_id:
        return {}

    return {"assignee_id": assignee_id, "assigned_by": user["_id"], "assigned_at": now()}


def create_task(team_id, data, user):
    team, _ = require_manager(team_id, user)
    category_id = to_object_id(data.category_id, "category")

    if not categories_collection.find_one({"_id": category_id, "user_id": user["_id"]}):
        raise HTTPException(status_code=404, detail="Category not found")

    assignee_id = _active_assignee(team["_id"], data.assignee_id)

    result = tasks_collection.insert_one(
        {
            "title": data.title,
            "description": data.description,
            "category_id": category_id,
            "due_date": data.due_date.isoformat(),
            "priority": data.priority,
            "status": "Pending",
            "user_id": user["_id"],
            "attachments": [],
            "team_id": team["_id"],
            "updated_at": now(),
            "updated_by": user["_id"],
            **_assignment(assignee_id, user),
        }
    )

    task_events.assignment_changed(
        {}, tasks_collection.find_one({"_id": result.inserted_id}), user
    )

    return str(result.inserted_id)


def assign_task(task_id, data, user):
    """Assign or reassign a task, including one of my own personal tasks."""
    task, _ = task_access.require_full_access(task_id, user)
    team, _ = require_manager(data.team_id, user)

    if task.get("team_id") and task["team_id"] != team["_id"]:
        raise HTTPException(status_code=400, detail="This task belongs to another team")

    if task.get("cancelled_at"):
        raise HTTPException(status_code=400, detail="Restore the task first")

    assignee_id = _active_assignee(team["_id"], data.assignee_id)

    if task.get("team_id") and task.get("assignee_id") == assignee_id:
        return

    update = {
        "$set": {
            "team_id": team["_id"],
            "updated_at": now(),
            "updated_by": user["_id"],
            **_assignment(assignee_id, user),
        }
    }

    if not assignee_id:
        update["$unset"] = {"assignee_id": "", "assigned_by": "", "assigned_at": ""}

    tasks_collection.update_one({"_id": task["_id"]}, update)
    task_events.assignment_changed(
        task, tasks_collection.find_one({"_id": task["_id"]}), user
    )


def set_cancelled(task_id, cancelled, user):
    task, _ = task_access.require_full_access(task_id, user)

    if not task.get("team_id"):
        raise HTTPException(status_code=400, detail="Only team tasks can be cancelled")

    if bool(task.get("cancelled_at")) == cancelled:
        return

    changes = {"updated_at": now(), "updated_by": user["_id"]}

    if cancelled:
        update = {"$set": {**changes, "cancelled_at": now()}}
    else:
        update = {"$set": changes, "$unset": {"cancelled_at": ""}}

    tasks_collection.update_one({"_id": task["_id"]}, update)
    task_events.cancel_changed(
        tasks_collection.find_one({"_id": task["_id"]}), cancelled, user
    )


def list_tasks(team_id, user):
    """Everyone in the team sees every team task. Editing is checked elsewhere."""
    team, membership = require_member(team_id, user)
    is_manager = membership["role"] == "manager"
    query = {"team_id": team["_id"], "parent_task_id": None}

    tasks = list(tasks_collection.find(
        query,
        {
            "title": 1,
            "due_date": 1,
            "priority": 1,
            "status": 1,
            "assignee_id": 1,
            "cancelled_at": 1,
        },
    ))
    subtasks = subtask_service.by_parent([task["_id"] for task in tasks])

    items = [
        {
            "_id": str(task["_id"]),
            "title": task.get("title"),
            "due_date": task.get("due_date"),
            "priority": task.get("priority"),
            "status": task.get("status"),
            "assignee_id": (
                str(task["assignee_id"]) if task.get("assignee_id") else None
            ),
            "cancelled": bool(task.get("cancelled_at")),
            "subtasks": subtask_service.for_user(
                subtasks.get(task["_id"], []),
                user,
                everything=is_manager or task.get("assignee_id") == user["_id"],
            ),
            # Viewers see the ticks but cannot change them
            "can_change": not task.get("cancelled_at")
            and (is_manager or task.get("assignee_id") == user["_id"]),
        }
        for task in tasks
    ]

    return sorted(items, key=lambda t: (t["cancelled"], t["due_date"] or "9999"))


def _counts(tasks, today):
    counts = {"total": len(tasks), "completed": 0, "in_progress": 0, "pending": 0, "overdue": 0}

    for task in tasks:
        if task.get("status") == "Completed":
            counts["completed"] += 1
        elif (task.get("due_date") or "9999") < today:
            counts["overdue"] += 1
        elif task.get("status") == "In Progress":
            counts["in_progress"] += 1
        else:
            counts["pending"] += 1

    return counts


def progress(team_id, today: date | None, user):
    """The four parts never overlap and add up to total."""
    team, _ = require_manager(team_id, user)
    day = (today or date.today()).isoformat()
    tasks = list(
        tasks_collection.find(
            {"team_id": team["_id"], "cancelled_at": None, "parent_task_id": None}
        )
    )
    member_ids = [
        item["user_id"]
        for item in team_members_collection.find(
            {"team_id": team["_id"], "status": "active"}
        )
    ]
    names = {
        item["_id"]: item["name"]
        for item in users_collection.find({"_id": {"$in": member_ids}}, {"name": 1})
    }

    members = [
        {
            "user_id": str(member_id),
            "name": names.get(member_id, "Unknown"),
            **_counts([t for t in tasks if t.get("assignee_id") == member_id], day),
        }
        for member_id in member_ids
    ]

    return {
        "team": _counts(tasks, day),
        "unassigned": sum(1 for t in tasks if not t.get("assignee_id")),
        "members": sorted(members, key=lambda m: m["name"].lower()),
    }


def release_member_tasks(team_id, member_id: ObjectId):
    """Open tasks of someone who left wait for a new person."""
    parents = [t["_id"] for t in tasks_collection.find({"team_id": team_id}, {"_id": 1})]
    tasks_collection.update_many(
        {
            "parent_task_id": {"$in": parents},
            "assignee_id": member_id,
            "status": {"$ne": "Completed"},
        },
        {"$unset": {"assignee_id": ""}},
    )
    tasks_collection.update_many(
        {"team_id": team_id, "assignee_id": member_id, "status": {"$ne": "Completed"}},
        {"$unset": {"assignee_id": "", "assigned_by": "", "assigned_at": ""}},
    )


def release_team_tasks(team_id):
    """A deleted team's tasks go back to their creators as personal tasks."""
    parents = [t["_id"] for t in tasks_collection.find({"team_id": team_id}, {"_id": 1})]
    tasks_collection.update_many(
        {"parent_task_id": {"$in": parents}}, {"$unset": {"assignee_id": ""}}
    )
    tasks_collection.update_many(
        {"team_id": team_id}, {"$unset": {field: "" for field in TEAM_FIELDS}}
    )
