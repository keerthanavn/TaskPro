"""Who may see and change a task. All task permission rules live here.

owner    - my personal task: everything
manager  - a task of a team I manage: everything
assignee - a team task given to me: see it and change its status
viewer   - another task of a team I am in: see it only
"""

from bson import ObjectId
from fastapi import HTTPException

from app.database import (
    categories_collection,
    tasks_collection,
    team_members_collection,
    teams_collection,
    users_collection,
)

# Attachment details that only the owner or a manager receives.
# A Cloudinary link can be opened by anyone who has it.
PRIVATE_ATTACHMENT_FIELDS = ("file_path", "cloudinary_url", "public_id")


def membership_of(user_id, team_id):
    """Active membership of a team that still exists, or None."""
    if not teams_collection.find_one({"_id": team_id, "archived_at": None}):
        return None

    return team_members_collection.find_one(
        {"team_id": team_id, "user_id": user_id, "status": "active"}
    )


def active_team_ids(user_id):
    joined = [
        item["team_id"]
        for item in team_members_collection.find(
            {"user_id": user_id, "status": "active"}, {"team_id": 1}
        )
    ]
    return [
        team["_id"]
        for team in teams_collection.find(
            {"_id": {"$in": joined}, "archived_at": None}, {"_id": 1}
        )
    ]


def my_work_query(user_id):
    """The tasks I have to do: my personal ones and those assigned to me."""
    return {
        "$or": [
            {"user_id": user_id, "team_id": None},
            {"assignee_id": user_id, "team_id": {"$in": active_team_ids(user_id)}},
        ],
        "cancelled_at": None,
        "parent_task_id": None,
    }


def helping_query(user_id, already):
    """Team tasks where I was given a subtask, but not the task itself."""
    parents = [
        item["parent_task_id"]
        for item in tasks_collection.find(
            {"assignee_id": user_id, "parent_task_id": {"$ne": None}},
            {"parent_task_id": 1},
        )
    ]
    return {
        "_id": {"$in": parents, "$nin": already},
        "team_id": {"$in": active_team_ids(user_id)},
        "cancelled_at": None,
    }


def access_level(task, user_id):
    if not task.get("team_id"):
        return "owner" if task["user_id"] == user_id else None

    membership = membership_of(user_id, task["team_id"])

    if not membership:
        return None

    if membership["role"] == "manager":
        return "manager"

    return "assignee" if task.get("assignee_id") == user_id else "viewer"


def require_task(task_id, user):
    """Return (task, access). No access looks the same as no task."""
    if not ObjectId.is_valid(task_id):
        raise HTTPException(status_code=400, detail="Invalid task ID")

    # Subtasks are reached only through their parent
    task = tasks_collection.find_one(
        {"_id": ObjectId(task_id), "parent_task_id": None}
    )
    access = task and access_level(task, user["_id"])

    if not access:
        raise HTTPException(status_code=404, detail="Task not found")

    return task, access


def require_full_access(task_id, user):
    task, access = require_task(task_id, user)

    if access not in ("owner", "manager"):
        raise HTTPException(
            status_code=403,
            detail="Only a team manager can do this.",
        )

    return task, access


def safe_attachments(task, access):
    attachments = task.get("attachments", [])

    if access in ("owner", "manager"):
        return attachments

    return [
        {k: v for k, v in item.items() if k not in PRIVATE_ATTACHMENT_FIELDS}
        for item in attachments
    ]


def _name(collection, object_id):
    found = object_id and collection.find_one({"_id": object_id}, {"name": 1})
    return found["name"] if found else None


def team_fields(task):
    """Names shown next to a team task."""
    if not task.get("team_id"):
        return {}

    return {
        "team_id": str(task["team_id"]),
        "team_name": _name(teams_collection, task["team_id"]),
        "assignee_id": str(task["assignee_id"]) if task.get("assignee_id") else None,
        "assignee_name": _name(users_collection, task.get("assignee_id")),
        "assigned_by_name": _name(users_collection, task.get("assigned_by")),
        "category_name": _name(categories_collection, task.get("category_id")),
        "cancelled": bool(task.get("cancelled_at")),
    }


def present(task, access):
    """A task document made ready to send to the browser."""
    result = {
        key: str(value) if isinstance(value, ObjectId) else value
        for key, value in task.items()
    }
    result.update(team_fields(task))
    result["access"] = access

    if "attachments" in result:
        result["attachments"] = safe_attachments(task, access)

    return result
