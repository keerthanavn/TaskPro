"""Who may do what in the admin panel. Anything not listed here is refused."""

import time

from fastapi import Depends, HTTPException

from app.database import app_settings_collection
from app.services import audit_service
from app.utils.auth import get_current_user

SUPER = "super_admin"
ADMIN = "admin"
SUPPORT = "support"
USER = "user"
ROLES = (SUPER, ADMIN, SUPPORT, USER)
ROLE_NAMES = {SUPER: "Super Admin", ADMIN: "Admin", SUPPORT: "Support", USER: "User"}

# Who has what until a Super Admin changes it
PERMISSIONS = {
    "dashboard.view": (SUPER, ADMIN, SUPPORT),
    "users.view": (SUPER, ADMIN, SUPPORT),
    "users.reset": (SUPER, ADMIN, SUPPORT),
    "users.block": (SUPER, ADMIN),
    "logs.view": (SUPER, ADMIN),
    "reports.export": (SUPER, ADMIN),
    "settings.change": (SUPER,),
    "roles.give": (SUPER,),
}

PERMISSION_NAMES = {
    "dashboard.view": "See dashboard and status",
    "users.view": "See user list",
    "users.reset": "Send password reset",
    "users.block": "Block or unblock users",
    "logs.view": "See audit and security logs",
    "reports.export": "Export reports",
    "settings.change": "Change app settings",
    "roles.give": "Give admin roles",
}


# Only these can be changed, and only for these roles. Giving roles and changing
# settings stay with the Super Admin, so nobody can raise their own power.
EDITABLE = ("users.view", "users.reset", "users.block", "logs.view", "reports.export")
EDITABLE_ROLES = (ADMIN, SUPPORT)
NEEDS_USER_LIST = ("users.reset", "users.block")


def permissions():
    """The permissions in force now."""
    saved = app_settings_collection.find_one({"_id": "roles"}) or {}
    result = dict(PERMISSIONS)

    for name in EDITABLE:
        roles = [SUPER]

        for role in EDITABLE_ROLES:
            if role in saved:
                if name in saved[role]:
                    roles.append(role)
            elif role in PERMISSIONS[name]:
                roles.append(role)

        result[name] = tuple(roles)

    return result


def save_permissions(chosen):
    """chosen is {role: [permission, ...]} for the roles that can be changed."""
    clean = {}

    for role in EDITABLE_ROLES:
        names = {name for name in chosen.get(role, []) if name in EDITABLE}

        if "users.view" not in names:
            names -= set(NEEDS_USER_LIST)

        clean[role] = sorted(names)

    app_settings_collection.update_one({"_id": "roles"}, {"$set": clean}, upsert=True)


def role_of(user):
    role = user.get("role")
    return role if role in ROLES else USER


def permissions_of(user):
    return [name for name, roles in permissions().items() if role_of(user) in roles]


def code_entered(user):
    return user.get("_admin_until", 0) > time.time()


def require(permission):
    """Dependency for every admin route: right role and a recent login code."""
    title = PERMISSION_NAMES[permission]  # a wrong name fails when the app starts

    def check(current_user: dict = Depends(get_current_user)):
        if role_of(current_user) not in permissions()[permission]:
            audit_service.record(
                current_user, "Tried: " + title, "Admin panel", "Refused"
            )
            raise HTTPException(403, "You are not allowed to do this")

        if not code_entered(current_user):
            raise HTTPException(403, "code_needed")

        return current_user

    return check
