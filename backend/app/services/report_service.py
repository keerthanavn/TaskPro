"""All report numbers are calculated here, from the user's own tasks.

The four parts completed, pending, in_progress and overdue never overlap and
always add up to total. A task is overdue when it is not completed and its due
date is before today.
"""

from datetime import date, timedelta

from app.services import task_query

MAX_LISTED = 5
# Longest list sent for one clickable part of a chart
MAX_GROUP = 100


def _breakdown(tasks: list[dict], today: date) -> dict:
    counts = {"completed": 0, "pending": 0, "in_progress": 0, "overdue": 0}

    for task in tasks:
        due = task.get("due_date")

        if task.get("status") == "Completed":
            counts["completed"] += 1
        elif due and due < today.isoformat():
            counts["overdue"] += 1
        elif task.get("status") == "In Progress":
            counts["in_progress"] += 1
        else:
            counts["pending"] += 1

    total = len(tasks)
    percentage = round(counts["completed"] * 100 / total, 1) if total else None

    return {"total": total, **counts, "completion_percentage": percentage}


def _brief(tasks: list[dict], limit: int = MAX_LISTED) -> list[dict]:
    return [
        {
            "title": task.get("title"),
            "due_date": task.get("due_date"),
            "priority": task.get("priority") or "Not set",
            "status": task.get("status") or "Pending",
        }
        for task in task_query.sort_by_due(tasks)[:limit]
    ]


def _groups(period_tasks, today, **extra):
    """The tasks behind each number, split the same way as _breakdown."""
    groups = {"completed": [], "pending": [], "in_progress": [], "overdue": []}

    for task in period_tasks:
        counts = _breakdown([task], today)
        groups[next(key for key in groups if counts[key])].append(task)

    groups.update(extra)
    return {key: _brief(value, MAX_GROUP) for key, value in groups.items()}


def _overdue(tasks, today):
    return [
        t
        for t in tasks
        if t.get("status") != "Completed"
        and t.get("due_date")
        and t["due_date"] < today.isoformat()
    ]


def _data_notes(tasks):
    return {
        "without_due_date": sum(1 for t in tasks if not t.get("due_date")),
        "completed_without_date": sum(
            1
            for t in tasks
            if t.get("status") == "Completed" and not t.get("completed_at")
        ),
    }


def _completed_dates(tasks, offset):
    return [
        task_query.local_date(t.get("completed_at"), offset)
        for t in tasks
        if t.get("status") == "Completed"
    ]


def daily_report(user_id, today: date, offset: int) -> dict:
    tasks = task_query.user_tasks(user_id)
    day = today.isoformat()
    horizon = (today + timedelta(days=7)).isoformat()
    due_today = [t for t in tasks if t.get("due_date") == day]
    overdue = _overdue(tasks, today)
    upcoming = [
        t
        for t in tasks
        if t.get("status") != "Completed" and day < (t.get("due_date") or "") <= horizon
    ]
    summary = _breakdown(due_today, today)
    # Every overdue task, not only those due today (which cannot be overdue yet)
    summary["overdue"] = len(overdue)
    summary["completed_today"] = _completed_dates(tasks, offset).count(today)
    summary["upcoming_7_days"] = len(upcoming)
    days = []

    for number in range(1, 8):
        current = today + timedelta(days=number)
        due = [t for t in upcoming if t["due_date"] == current.isoformat()]
        days.append(
            {
                "date": current.isoformat(),
                "day": current.strftime("%a"),
                "tasks": _brief(due, MAX_GROUP),
            }
        )

    return {
        "period": "daily",
        "date": day,
        "summary": summary,
        "overdue_tasks": _brief(overdue),
        "upcoming_tasks": _brief(upcoming),
        "groups": {
            **_groups(due_today, today, upcoming=upcoming),
            "overdue": _brief(overdue, MAX_GROUP),
        },
        "days": days,
        "data_notes": _data_notes(tasks),
    }


def weekly_report(user_id, today: date, offset: int) -> dict:
    tasks = task_query.user_tasks(user_id)
    monday, sunday = task_query.week_bounds(today)
    start, end = monday.isoformat(), sunday.isoformat()
    due_this_week = [t for t in tasks if start <= (t.get("due_date") or "") <= end]
    completed_dates = _completed_dates(tasks, offset)
    days = []

    for number in range(7):
        current = monday + timedelta(days=number)
        due = [t for t in tasks if t.get("due_date") == current.isoformat()]
        done = sum(1 for t in due if t.get("status") == "Completed")
        days.append(
            {
                "date": current.isoformat(),
                "day": current.strftime("%a"),
                "due": len(due),
                "due_completed": done,
                "completion_percentage": (
                    round(done * 100 / len(due), 1) if due else None
                ),
                # A day that has not happened yet has no result, not zero
                "completed_on": (
                    completed_dates.count(current) if current <= today else None
                ),
                "tasks": _brief(due, MAX_GROUP),
            }
        )

    summary = _breakdown(due_this_week, today)
    older = [t for t in _overdue(tasks, today) if t["due_date"] < start]
    summary["older_overdue"] = len(older)
    summary["completed_in_week"] = sum(
        1 for value in completed_dates if value and monday <= value <= sunday
    )
    next_week = [
        t
        for t in tasks
        if t.get("status") != "Completed"
        and end
        < (t.get("due_date") or "")
        <= (sunday + timedelta(days=7)).isoformat()
    ]
    summary["due_next_week"] = len(next_week)

    return {
        "period": "weekly",
        "start": start,
        "end": end,
        "today": today.isoformat(),
        "summary": summary,
        "days": days,
        "overdue_tasks": _brief(_overdue(tasks, today)),
        "upcoming_tasks": _brief(next_week),
        "groups": _groups(
            due_this_week, today, upcoming=next_week, older_overdue=older
        ),
        "data_notes": _data_notes(tasks),
    }
