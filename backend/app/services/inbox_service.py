"""Notifications shown inside the app, under the bell."""

from datetime import datetime, timezone

from bson import ObjectId

from app.database import inbox_collection

SHOWN = 30


def utc(value):
    """MongoDB returns UTC without saying so; the browser needs to be told."""
    return value.replace(tzinfo=timezone.utc).isoformat() if value else None


def add(user_id, text, task_id=None, team_id=None, key=None):
    if key and inbox_collection.find_one({"user_id": user_id, "key": key}):
        return

    inbox_collection.insert_one(
        {
            "user_id": user_id,
            "text": text,
            "task_id": task_id,
            "team_id": team_id,
            "key": key,
            "read": False,
            "created_at": datetime.now(timezone.utc),
        }
    )


def tell(people, actor, text, task_id=None, team_id=None):
    """Nobody is told about their own action."""
    for user_id in set(people):
        if user_id and not (actor and user_id == actor["_id"]):
            add(user_id, text, task_id, team_id)


def listing(user):
    items = inbox_collection.find({"user_id": user["_id"]}).sort("_id", -1).limit(SHOWN)

    return {
        "items": [
            {
                "_id": str(item["_id"]),
                "text": item["text"],
                "task_id": str(item["task_id"]) if item.get("task_id") else None,
                "team_id": str(item["team_id"]) if item.get("team_id") else None,
                "read": item["read"],
                "created_at": utc(item["created_at"]),
            }
            for item in items
        ],
        "unread": inbox_collection.count_documents({"user_id": user["_id"], "read": False}),
    }


def mark_read(user, item_id=None):
    """One notification, or all of them. Only the owner's are touched."""
    query = {"user_id": user["_id"]}

    if item_id:
        if not ObjectId.is_valid(item_id):
            return
        query["_id"] = ObjectId(item_id)

    inbox_collection.update_many(query, {"$set": {"read": True}})


def forget_task(task_id):
    inbox_collection.delete_many({"task_id": task_id})
