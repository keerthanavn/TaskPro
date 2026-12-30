"""Team and membership rules.

The user id always comes from the logged-in user, never from the request.
Someone who is not an active member gets "Team not found", so team ids
reveal nothing.
"""

import re
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError

from app.database import (
    team_members_collection,
    teams_collection,
    users_collection,
)
from app.services import inbox_service, notification_service


MAX_INVITES_PER_HOUR = 20


def now():
    return datetime.now(timezone.utc)


def to_object_id(value, label):
    if not ObjectId.is_valid(value):
        raise HTTPException(status_code=400, detail=f"Invalid {label} ID")

    return ObjectId(value)


def require_member(team_id, user):
    """Return (team, membership) for an active member of a live team."""
    team_object_id = to_object_id(team_id, "team")

    team = teams_collection.find_one(
        {"_id": team_object_id, "archived_at": None}
    )
    membership = team_members_collection.find_one(
        {"team_id": team_object_id, "user_id": user["_id"], "status": "active"}
    )

    if not team or not membership:
        raise HTTPException(status_code=404, detail="Team not found")

    return team, membership


def require_manager(team_id, user):
    team, membership = require_member(team_id, user)

    if membership["role"] != "manager":
        raise HTTPException(
            status_code=403, detail="Only a team manager can do this"
        )

    return team, membership


def manager_count(team_id):
    return team_members_collection.count_documents(
        {"team_id": team_id, "role": "manager", "status": "active"}
    )


def team_summary(team, membership):
    return {
        "_id": str(team["_id"]),
        "name": team["name"],
        "description": team.get("description", ""),
        "my_role": membership["role"],
        "member_count": team_members_collection.count_documents(
            {"team_id": team["_id"], "status": "active"}
        ),
    }


def list_members(team, viewer):
    """Managers also see people who have not answered their invitation."""
    statuses = ["active"]

    if viewer["role"] == "manager":
        statuses.append("invited")

    memberships = list(
        team_members_collection.find(
            {"team_id": team["_id"], "status": {"$in": statuses}}
        )
    )

    users = {
        user["_id"]: user
        for user in users_collection.find(
            {"_id": {"$in": [m["user_id"] for m in memberships]}},
            {"name": 1, "email": 1},
        )
    }

    members = [
        {
            "user_id": str(m["user_id"]),
            "name": users.get(m["user_id"], {}).get("name", "Unknown"),
            "email": users.get(m["user_id"], {}).get("email", ""),
            "role": m["role"],
            "status": m["status"],
            "joined_at": m.get("joined_at"),
        }
        for m in memberships
    ]

    return sorted(members, key=lambda m: (m["status"], m["role"], m["name"].lower()))


def create_team(data, user):
    result = teams_collection.insert_one(
        {
            "name": data.name,
            "description": data.description,
            "created_by": user["_id"],
            "created_at": now(),
            "archived_at": None,
        }
    )

    team_members_collection.insert_one(
        {
            "team_id": result.inserted_id,
            "user_id": user["_id"],
            "role": "manager",
            "status": "active",
            "invited_by": user["_id"],
            "joined_at": now(),
        }
    )

    return str(result.inserted_id)


def my_teams(user):
    """Teams I belong to, and invitations waiting for my answer."""
    memberships = list(
        team_members_collection.find(
            {"user_id": user["_id"], "status": {"$in": ["active", "invited"]}}
        )
    )

    live = {
        team["_id"]: team
        for team in teams_collection.find(
            {
                "_id": {"$in": [m["team_id"] for m in memberships]},
                "archived_at": None,
            }
        )
    }

    teams = []
    invitations = []

    for membership in memberships:
        team = live.get(membership["team_id"])

        if not team:
            continue

        if membership["status"] == "active":
            teams.append(team_summary(team, membership))
        else:
            inviter = users_collection.find_one(
                {"_id": membership.get("invited_by")}, {"name": 1}
            )
            invitations.append(
                {
                    "team_id": str(team["_id"]),
                    "name": team["name"],
                    "role": membership["role"],
                    "invited_by": (inviter or {}).get("name", "Someone"),
                }
            )

    teams.sort(key=lambda t: t["name"].lower())

    return {"teams": teams, "invitations": invitations}


def update_team(team_id, data, user):
    team, _ = require_manager(team_id, user)

    teams_collection.update_one(
        {"_id": team["_id"]},
        {"$set": {"name": data.name, "description": data.description}},
    )


def archive_team(team_id, user):
    team, _ = require_manager(team_id, user)

    teams_collection.update_one(
        {"_id": team["_id"]}, {"$set": {"archived_at": now()}}
    )
    from app.services import team_task_service

    team_task_service.release_team_tasks(team["_id"])


def find_user_by_email(email):
    user = users_collection.find_one({"email": email}, {"name": 1, "email": 1})

    if user:
        return user

    # Accounts may have been saved with capital letters
    matches = list(
        users_collection.find(
            {"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}},
            {"name": 1, "email": 1},
        ).limit(2)
    )

    return matches[0] if len(matches) == 1 else None


def invite_member(team_id, data, user):
    team, _ = require_manager(team_id, user)

    recent = team_members_collection.count_documents(
        {
            "invited_by": user["_id"],
            "invited_at": {"$gte": now() - timedelta(hours=1)},
        }
    )

    if recent >= MAX_INVITES_PER_HOUR:
        raise HTTPException(
            status_code=429,
            detail="Too many invitations. Please try again later.",
        )

    invited = find_user_by_email(data.email)

    if not invited:
        raise HTTPException(
            status_code=404,
            detail="No TaskPro account found with this email",
        )

    key = {"team_id": team["_id"], "user_id": invited["_id"]}
    existing = team_members_collection.find_one(key)

    if existing and existing["status"] == "active":
        raise HTTPException(status_code=400, detail="Already a team member")

    if existing and existing["status"] == "invited":
        raise HTTPException(status_code=400, detail="Already invited")

    invited_at = now()

    try:
        team_members_collection.update_one(
            key,
            {
                "$set": {
                    "role": data.role,
                    "status": "invited",
                    "invited_by": user["_id"],
                    "invited_at": invited_at,
                    "joined_at": None,
                }
            },
            upsert=True,
        )
    except DuplicateKeyError:
        raise HTTPException(status_code=400, detail="Already invited")

    inbox_service.add(
        invited["_id"],
        f"{user['name']} invited you to the team \"{team['name']}\"",
        team_id=team["_id"],
    )

    return notification_service.queue_invitation(
        team, invited, user, data.role, invited_at
    )


def answer_invitation(team_id, accept, user):
    team_object_id = to_object_id(team_id, "team")

    team = teams_collection.find_one(
        {"_id": team_object_id, "archived_at": None}
    )
    changes = (
        {"status": "active", "joined_at": now()}
        if accept
        else {"status": "removed"}
    )

    result = team and team_members_collection.update_one(
        {"team_id": team_object_id, "user_id": user["_id"], "status": "invited"},
        {"$set": changes},
    )

    if not result or result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Invitation not found")


def find_membership(team, member_id):
    membership = team_members_collection.find_one(
        {
            "team_id": team["_id"],
            "user_id": to_object_id(member_id, "user"),
            "status": {"$in": ["active", "invited"]},
        }
    )

    if not membership:
        raise HTTPException(status_code=404, detail="Member not found")

    return membership


def change_membership(team, membership, changes):
    """Apply a change, but never leave the team without a manager."""
    was_manager = (
        membership["role"] == "manager" and membership["status"] == "active"
    )
    stays_manager = (
        changes.get("role", membership["role"]) == "manager"
        and changes.get("status", membership["status"]) == "active"
    )
    losing = was_manager and not stays_manager
    error = HTTPException(
        status_code=400,
        detail="The team needs at least one manager. Make someone else a manager first.",
    )

    if losing and manager_count(team["_id"]) <= 1:
        raise error

    team_members_collection.update_one(
        {"_id": membership["_id"]}, {"$set": changes}
    )

    # Two managers may have stepped down at the same moment
    if losing and manager_count(team["_id"]) == 0:
        team_members_collection.update_one(
            {"_id": membership["_id"]},
            {"$set": {"role": "manager", "status": "active"}},
        )
        raise error


def change_role(team_id, member_id, role, user):
    team, _ = require_manager(team_id, user)

    change_membership(team, find_membership(team, member_id), {"role": role})


def remove_member(team_id, member_id, user):
    """A manager removes someone, or a member leaves."""
    team, viewer = require_member(team_id, user)

    if member_id != str(user["_id"]) and viewer["role"] != "manager":
        raise HTTPException(
            status_code=403, detail="Only a team manager can do this"
        )

    membership = find_membership(team, member_id)
    change_membership(team, membership, {"status": "removed"})
    from app.services import team_task_service

    team_task_service.release_member_tasks(team["_id"], membership["user_id"])
