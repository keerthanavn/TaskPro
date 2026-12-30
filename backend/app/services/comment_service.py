"""Comments on a task. Who may read and write follows the task's permissions."""

from datetime import datetime, timezone

from bson import ObjectId
from fastapi import HTTPException

from app.database import comments_collection, tasks_collection
from app.services import inbox_service, task_access
from app.services.activity_service import names_of


def _can_post(task, access, user):
    """Teammates only watching a task cannot write on it."""
    if access != "viewer":
        return True

    return bool(
        tasks_collection.find_one(
            {"parent_task_id": task["_id"], "assignee_id": user["_id"]}
        )
    )


def people_on(task):
    """Everyone taking part in a task."""
    people = {task.get("assignee_id"), task.get("assigned_by")}
    people.update(
        item.get("assignee_id")
        for item in tasks_collection.find({"parent_task_id": task["_id"]})
    )
    people.update(
        item["user_id"] for item in comments_collection.find({"task_id": task["_id"]})
    )

    # Only people who may still see the task
    return {p for p in people if p and task_access.access_level(task, p)}


def list_comments(task_id, user):
    task, access = task_access.require_task(task_id, user)
    comments = list(comments_collection.find({"task_id": task["_id"]}).sort("_id", 1))
    names = names_of({comment["user_id"] for comment in comments})

    return {
        "items": [
            {
                "_id": str(comment["_id"]),
                "name": names.get(comment["user_id"], "Unknown"),
                "text": comment["text"],
                "mine": comment["user_id"] == user["_id"],
                "created_at": inbox_service.utc(comment["created_at"]),
            }
            for comment in comments
        ],
        "can_post": _can_post(task, access, user),
    }


def add_comment(task_id, text, user):
    task, access = task_access.require_task(task_id, user)

    if not _can_post(task, access, user):
        raise HTTPException(
            status_code=403, detail="Only people working on this task can comment"
        )

    comments_collection.insert_one(
        {
            "task_id": task["_id"],
            "user_id": user["_id"],
            "text": text,
            "created_at": datetime.now(timezone.utc),
        }
    )
    inbox_service.tell(
        people_on(task),
        user,
        f"{user['name']} commented on \"{task.get('title')}\"",
        task["_id"],
        task.get("team_id"),
    )


def delete_comment(task_id, comment_id, user):
    task, _ = task_access.require_task(task_id, user)
    query = ObjectId.is_valid(comment_id) and {
        "_id": ObjectId(comment_id),
        "task_id": task["_id"],
        "user_id": user["_id"],
    }

    if not query or not comments_collection.delete_one(query).deleted_count:
        raise HTTPException(status_code=404, detail="Comment not found")
