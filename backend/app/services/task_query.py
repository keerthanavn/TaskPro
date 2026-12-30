"""Read-only task queries. Every query is limited to the signed-in user's work:
personal tasks and team tasks assigned to them."""

import re
from datetime import date, datetime, timedelta, timezone

from bson import ObjectId

from app.database import categories_collection, tasks_collection
from app.services.task_access import my_work_query

FIELDS = {
    "title": 1,
    "description": 1,
    "category_id": 1,
    "due_date": 1,
    "priority": 1,
    "status": 1,
    "completed_at": 1,
    "team_id": 1,
}


def week_bounds(today: date) -> tuple[date, date]:
    """Monday to Sunday of the week that contains today."""

    monday = today - timedelta(days=today.weekday())
    return monday, monday + timedelta(days=6)


def local_date(value: datetime | None, tz_offset_minutes: int) -> date | None:
    """Turn a stored UTC time into the user's calendar date.

    tz_offset_minutes follows JavaScript: UTC minus local time (India is -330).
    """

    if not isinstance(value, datetime):
        return None

    if value.tzinfo:
        value = value.astimezone(timezone.utc).replace(tzinfo=None)

    return (value - timedelta(minutes=tz_offset_minutes)).date()


def user_categories(user_id) -> list[dict]:
    return list(categories_collection.find({"user_id": user_id}))


def user_tasks(user_id, query: dict | None = None) -> list[dict]:
    # The user's scope is a separate condition, so no filter can replace it
    return list(
        tasks_collection.find(
            {"$and": [my_work_query(user_id), query or {}]}, FIELDS
        )
    )


def tasks_by_ids(user_id, ids: list[str]) -> list[dict]:
    """Keeps the order given and silently drops IDs the user does not own."""

    object_ids = [ObjectId(value) for value in ids if ObjectId.is_valid(value)]
    found = {
        str(task["_id"]): task
        for task in user_tasks(user_id, {"_id": {"$in": object_ids}})
    }
    return [found[value] for value in ids if value in found]


def _word_conditions(words: str) -> list[dict]:
    conditions = []

    for word in words.split()[:8]:
        pattern = {"$regex": re.escape(word), "$options": "i"}
        conditions.append({"$or": [{"title": pattern}, {"description": pattern}]})

    return conditions


def due_query(period: str, today: date) -> dict:
    """due_date is stored as YYYY-MM-DD text, which sorts in date order."""

    monday, sunday = week_bounds(today)
    day = today.isoformat()
    open_tasks = {"$ne": "Completed"}

    if period == "today":
        return {"due_date": day}

    if period == "tomorrow":
        return {"due_date": (today + timedelta(days=1)).isoformat()}

    if period == "today_and_overdue":
        return {"due_date": {"$lte": day, "$gt": ""}, "status": open_tasks}

    if period == "overdue":
        return {"due_date": {"$lt": day, "$gt": ""}, "status": open_tasks}

    if period == "next_week":
        monday, sunday = monday + timedelta(days=7), sunday + timedelta(days=7)

    return {"due_date": {"$gte": monday.isoformat(), "$lte": sunday.isoformat()}}


def build_query(
    today: date,
    statuses=None,
    priorities=None,
    category_id=None,
    words=None,
    due=None,
    due_date=None,
) -> dict:
    conditions = []

    if statuses:
        conditions.append({"status": {"$in": list(statuses)}})

    if priorities:
        conditions.append({"priority": {"$in": list(priorities)}})

    if category_id:
        conditions.append({"category_id": category_id})

    if words:
        conditions.extend(_word_conditions(words))

    if due:
        conditions.append(due_query(due, today))
    elif due_date:
        conditions.append({"due_date": due_date.isoformat()})

    return {"$and": conditions} if conditions else {}


def sort_by_due(tasks: list[dict]) -> list[dict]:
    return sorted(
        tasks,
        key=lambda task: (
            task.get("due_date") or "9999",
            (task.get("title") or "").casefold(),
        ),
    )


def to_item(task: dict, category_names: dict) -> dict:
    category_id = task.get("category_id")

    return {
        "id": str(task["_id"]),
        "title": task.get("title") or "(untitled)",
        "description": task.get("description") or "",
        "category_id": str(category_id) if category_id else None,
        "category_name": category_names.get(
            category_id, "Team task" if task.get("team_id") else "Unknown"
        ),
        "due_date": task.get("due_date"),
        "priority": task.get("priority"),
        "status": task.get("status"),
    }
