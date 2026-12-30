"""Who changed what on a task, and when."""

from datetime import datetime, timezone

from app.database import activity_collection, users_collection
from app.services import task_access
from app.services.inbox_service import utc

SHOWN = 100


def log(task_id, user, text):
    activity_collection.insert_one(
        {
            "task_id": task_id,
            "user_id": user["_id"],
            "text": text,
            "created_at": datetime.now(timezone.utc),
        }
    )


def names_of(user_ids):
    return {
        item["_id"]: item.get("name", "")
        for item in users_collection.find({"_id": {"$in": list(user_ids)}}, {"name": 1})
    }


def history(task_id, user):
    task, _ = task_access.require_task(task_id, user)
    entries = list(
        activity_collection.find({"task_id": task["_id"]}).sort("_id", -1).limit(SHOWN)
    )
    names = names_of({entry["user_id"] for entry in entries})

    return [
        {
            "_id": str(entry["_id"]),
            "name": names.get(entry["user_id"], "Unknown"),
            "text": entry["text"],
            "created_at": utc(entry["created_at"]),
        }
        for entry in entries
    ]
