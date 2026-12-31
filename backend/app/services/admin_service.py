"""Numbers and actions for the admin panel.

Admins see account details and counts. Nothing here returns the text of
anyone's tasks, comments or files.
"""

import csv
import io
import re
import threading
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import HTTPException

from app.database import (
    app_settings_collection,
    audit_events_collection,
    client,
    login_events_collection,
    notifications_collection,
    tasks_collection,
    team_members_collection,
    usage_events_collection,
    users_collection,
)
from app.services import audit_service, email_service
from app.services.inbox_service import utc
from app.utils import login_limit
from app.utils.admin_auth import ADMIN, ROLE_NAMES, SUPER, SUPPORT, USER, role_of
from app.utils.accounts import normalize_email

PAGE_SIZE = 20
FEATURES = {"ask": "Ask TaskPro", "capture": "Smart Capture"}


def now():
    return datetime.now(timezone.utc)


def _when(value):
    return utc(value) if value else None


def _id_since(moment):
    """MongoDB ids hold their creation time."""
    return {"$gte": ObjectId.from_datetime(moment)}


def _person(user):
    return {
        "id": str(user["_id"]),
        "name": user.get("name", ""),
        "email": user.get("email", ""),
        "role": role_of(user),
        "status": "blocked" if user.get("status") == "blocked" else "active",
        "last_login": _when(user.get("last_login_at")),
        "joined": user["_id"].generation_time.isoformat(),
    }


def find_user(user_id):
    try:
        user = users_collection.find_one({"_id": ObjectId(user_id)})
    except (InvalidId, TypeError):
        user = None

    if not user:
        raise HTTPException(404, "User not found")

    return user


def _user_filter(search, role, status):
    conditions = []

    if search:
        pattern = {"$regex": re.escape(search.strip()[:100]), "$options": "i"}
        conditions.append({"$or": [{"name": pattern}, {"email": pattern}]})

    if role == USER:
        conditions.append({"role": {"$nin": ["super_admin", "admin", "support"]}})
    elif role:
        conditions.append({"role": role})

    if status == "blocked":
        conditions.append({"status": "blocked"})
    elif status == "active":
        conditions.append({"status": {"$ne": "blocked"}})
    elif status == "never":
        conditions.append({"last_login_at": {"$exists": False}})

    return {"$and": conditions} if conditions else {}


def users(search="", role="", status="", page=1):
    query = _user_filter(search, role, status)
    found = users_collection.find(query).sort("_id", -1)
    found = found.skip((max(page, 1) - 1) * PAGE_SIZE).limit(PAGE_SIZE)

    return {
        "items": [_person(user) for user in found],
        "total": users_collection.count_documents(query),
        "page_size": PAGE_SIZE,
        "counts": {
            "all": users_collection.count_documents({}),
            "blocked": users_collection.count_documents({"status": "blocked"}),
            "never": users_collection.count_documents({"last_login_at": {"$exists": False}}),
        },
    }


def user_detail(user_id):
    user = find_user(user_id)
    return {
        **_person(user),
        "tasks": tasks_collection.count_documents({"user_id": user["_id"]}),
        "teams": team_members_collection.count_documents(
            {"user_id": user["_id"], "status": "active"}
        ),
    }


def guard_target(actor, target):
    """Stops people acting on themselves or on someone as powerful as they are."""
    if target["_id"] == actor["_id"]:
        raise HTTPException(400, "You cannot do this to your own account")

    if role_of(target) == SUPER:
        raise HTTPException(403, "A Super Admin cannot be changed here")

    rank = {SUPER: 3, ADMIN: 2, SUPPORT: 1, USER: 0}

    if role_of(actor) != SUPER and rank[role_of(target)] >= rank[role_of(actor)]:
        raise HTTPException(403, "You can only do this to someone below your role")


def set_blocked(actor, user_id, blocked):
    target = find_user(user_id)
    guard_target(actor, target)
    changes = {"$set": {"status": "blocked" if blocked else "active"}}

    if blocked:
        changes["$inc"] = {"token_version": 1}

    users_collection.update_one({"_id": target["_id"]}, changes)
    audit_service.record(actor, "Blocked user" if blocked else "Unblocked user", target["email"])


def end_logins(actor, user_id):
    target = find_user(user_id)
    guard_target(actor, target)
    users_collection.update_one({"_id": target["_id"]}, {"$inc": {"token_version": 1}})
    audit_service.record(actor, "Ended all logins", target["email"])


def give_role(actor, user_id, role):
    target = find_user(user_id)

    if target["_id"] == actor["_id"]:
        raise HTTPException(400, "You cannot change your own role")

    if (
        role_of(target) == SUPER
        and role != SUPER
        and users_collection.count_documents({"role": SUPER}) <= 1
    ):
        raise HTTPException(400, "The last Super Admin cannot be removed")

    # A new role starts with a fresh login
    users_collection.update_one(
        {"_id": target["_id"]}, {"$set": {"role": role}, "$inc": {"token_version": 1}}
    )
    audit_service.record(actor, f"Changed role to {ROLE_NAMES[role]}", target["email"])


def unlock(actor, email):
    email = normalize_email(email)
    login_limit.unlock(email)
    audit_service.record(actor, "Unlocked account", email)


def invite(actor, email):
    if not email_service.is_configured():
        raise HTTPException(503, "Email is not set up on this server")

    if users_collection.find_one({"email": normalize_email(email)}):
        raise HTTPException(400, "This email already has an account")

    from app.config import app_url

    try:
        email_service.send_email(
            email,
            "You are invited to TaskPro",
            f"{actor.get('name', 'An administrator')} invited you to TaskPro.\n\n"
            f"Create your account here:\n{app_url()}/signup",
        )
    except Exception:
        raise HTTPException(502, "The invitation email could not be sent")

    audit_service.record(actor, "Sent invitation", email)


def audit_entries(limit=200, days=30):
    found = audit_events_collection.find({"at": {"$gte": now() - timedelta(days=days)}})

    return [
        {
            "id": str(item["_id"]),
            "at": _when(item["at"]),
            "actor": item["actor"],
            "action": item["action"],
            "target": item["target"],
            "result": item["result"],
        }
        for item in found.sort("_id", -1).limit(limit)
    ]


def _per_day(collection, query, field, days=7):
    """Counts for each of the last days, oldest first."""
    result = []
    today = now().replace(hour=0, minute=0, second=0, microsecond=0)

    for back in range(days - 1, -1, -1):
        start = today - timedelta(days=back)
        end = start + timedelta(days=1)

        if field == "_id":
            span = {"$gte": ObjectId.from_datetime(start), "$lt": ObjectId.from_datetime(end)}
        else:
            span = {"$gte": start, "$lt": end}

        result.append(
            {"date": start.date().isoformat(), "count": collection.count_documents({**query, field: span})}
        )

    return result


def system_status():
    try:
        client.admin.command("ping")
        database = True
    except Exception:
        database = False

    backup = app_settings_collection.find_one({"_id": "backup"})

    return {
        "database": database,
        "worker": any(t.name == "taskpro-worker" and t.is_alive() for t in threading.enumerate()),
        "email_configured": email_service.is_configured(),
        "email_pending": notifications_collection.count_documents({"status": "pending"}),
        "email_failed": notifications_collection.count_documents({"status": "failed"}),
        "last_backup": _when(backup["at"]) if backup else None,
    }


def retry_failed_emails(actor):
    changed = notifications_collection.update_many(
        {"status": "failed"}, {"$set": {"status": "pending", "attempts": 0}}
    ).modified_count
    audit_service.record(actor, "Retried failed emails", f"{changed} emails")
    return changed


def staff():
    found = users_collection.find({"role": {"$in": [SUPER, ADMIN, SUPPORT]}})
    return [_person(user) for user in found]


def _attempts(query, limit=8):
    found = login_events_collection.find(query).sort("_id", -1).limit(limit)
    return [{"at": _when(i["at"]), "email": i["email"], "ok": i["ok"]} for i in found]


def dashboard(permissions):
    today = now().replace(hour=0, minute=0, second=0, microsecond=0)
    open_tasks = {
        "status": {"$ne": "Completed"},
        "cancelled_at": {"$exists": False},
        "parent_task_id": None,
    }

    return {
        "users": users_collection.count_documents({}),
        "new_users": users_collection.count_documents({"_id": _id_since(today - timedelta(days=6))}),
        "active_week": users_collection.count_documents(
            {"last_login_at": {"$gte": now() - timedelta(days=7)}}
        ),
        "open_tasks": tasks_collection.count_documents(open_tasks),
        "overdue_tasks": tasks_collection.count_documents(
            {**open_tasks, "due_date": {"$lt": today.date().isoformat(), "$ne": ""}}
        ),
        "failed_logins_today": login_events_collection.count_documents(
            {"ok": False, "at": {"$gte": today}}
        ),
        "locked": len(login_limit.locked_emails()),
        "signups": _per_day(users_collection, {}, "_id"),
        "status": system_status(),
        "by_priority": [
            {"label": level, "count": tasks_collection.count_documents({**open_tasks, "priority": level})}
            for level in ("High", "Medium", "Low")
        ],
        # Names and emails only for those who may see them
        "newest": [_person(u) for u in users_collection.find().sort("_id", -1).limit(8)]
        if "users.view" in permissions else [],
        "logged_in": [
            _person(u)
            for u in users_collection.find(
                {"last_login_at": {"$gte": now() - timedelta(days=7)}}
            ).sort("last_login_at", -1).limit(8)
        ] if "users.view" in permissions else [],
        "failed": _attempts({"ok": False, "at": {"$gte": today}}) if "logs.view" in permissions else [],
        "recent": audit_entries(limit=5) if "logs.view" in permissions else [],
    }


def security():
    admins = list(users_collection.find({"role": {"$in": ["super_admin", "admin", "support"]}}))
    blocked = users_collection.find({"status": "blocked"})

    return {
        "failed_24h": login_events_collection.count_documents(
            {"ok": False, "at": {"$gte": now() - timedelta(hours=24)}}
        ),
        "admins": len(admins),
        "admins_with_code": sum(1 for user in admins if user.get("admin_mfa_secret")),
        "role_changes_30d": audit_events_collection.count_documents(
            {"action": {"$regex": "^Changed role"}, "at": {"$gte": now() - timedelta(days=30)}}
        ),
        "failed_by_day": _per_day(login_events_collection, {"ok": False}, "at"),
        "locked": login_limit.locked_emails(),
        "blocked": [_person(user) for user in blocked],
        "attempts": _attempts({}, 50),
        "staff": [
            {**_person(user), "code_set_up": bool(user.get("admin_mfa_secret"))} for user in admins
        ],
        "role_changes": [
            e for e in audit_entries(limit=1000) if e["action"].startswith("Changed role")
        ],
    }


def report(days=30):
    since = now() - timedelta(days=days)
    completed = tasks_collection.count_documents({"completed_at": {"$gte": since}})

    def weekly(collection, field):
        weeks = []

        for back in range(4, -1, -1):
            end = now() - timedelta(weeks=back)
            start = end - timedelta(weeks=1)
            span = {"$gte": start, "$lt": end}

            if field == "_id":
                span = {"$gte": ObjectId.from_datetime(start), "$lt": ObjectId.from_datetime(end)}

            weeks.append({"week": f"{start:%d %b}", "count": collection.count_documents({field: span})})

        return weeks

    features = []
    for key, name in FEATURES.items():
        events = list(usage_events_collection.find({"feature": key, "at": {"$gte": since}}))
        features.append(
            {"name": name, "people": len({e["user_id"] for e in events}), "times": len(events)}
        )

    return {
        "days": days,
        "new_users": users_collection.count_documents({"_id": _id_since(since)}),
        "tasks_created": tasks_collection.count_documents({"_id": _id_since(since)}),
        "tasks_completed": completed,
        "emails_sent": notifications_collection.count_documents({"sent_at": {"$gte": since}}),
        "emails_failed": notifications_collection.count_documents({"status": "failed"}),
        "weeks": {
            "new_users": weekly(users_collection, "_id"),
            "tasks_created": weekly(tasks_collection, "_id"),
            "tasks_completed": weekly(tasks_collection, "completed_at"),
            "emails_sent": weekly(notifications_collection, "sent_at"),
        },
        "features": features,
    }


def _safe_cell(value):
    """A spreadsheet must not run a name such as =HYPERLINK(...) as a formula."""
    text = "" if value is None else str(value)
    return "'" + text if text.startswith(("=", "+", "-", "@", "\t", "\r")) else text


def to_csv(headings, rows):
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(headings)
    writer.writerows([_safe_cell(cell) for cell in row] for row in rows)
    return out.getvalue()


def export(actor, kind, days=30):
    if kind == "users":
        rows = [
            [p["name"], p["email"], ROLE_NAMES[p["role"]], p["status"], p["joined"], p["last_login"]]
            for p in map(_person, users_collection.find().sort("_id", 1))
        ]
        text = to_csv(["Name", "Email", "Role", "Status", "Joined", "Last login"], rows)
    elif kind == "audit":
        rows = [
            [e["at"], e["actor"], e["action"], e["target"], e["result"]]
            for e in audit_entries(limit=10000, days=365)
        ]
        text = to_csv(["When", "Who", "Action", "On what", "Result"], rows)
    elif kind == "report":
        data = report(days)
        rows = [
            [label, data[key]]
            for key, label in (
                ("new_users", "New users"),
                ("tasks_created", "Tasks created"),
                ("tasks_completed", "Tasks completed"),
                ("emails_sent", "Emails sent"),
            )
        ]
        text = to_csv([f"Last {days} days", "Count"], rows)
    else:
        raise HTTPException(404, "Unknown export")

    audit_service.record(actor, "Exported " + kind, f"{kind}.csv")
    return text
