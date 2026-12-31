import time
from datetime import datetime, timezone

import jwt
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials

from app.database import revoked_tokens_collection
from app.routes.auth_routes import start_reset
from app.schemas.admin_schema import (
    AppSettings,
    Block,
    Code,
    Email,
    PasswordCheck,
    Permissions,
    RoleChange,
)
from app.services import admin_service, app_settings, audit_service, email_service, mfa_service
from app.utils import admin_auth, rate_limit
from app.utils.admin_auth import require
from app.utils.auth import get_current_user, security
from app.utils.jwt_handler import ALGORITHM, SECRET_KEY, create_access_token
from app.utils.security import verify_password

router = APIRouter(prefix="/admin", tags=["Admin"])
public_router = APIRouter(prefix="/app", tags=["App"])

CODE_LASTS_SECONDS = 60 * 60


def _admin_only(current_user: dict = Depends(get_current_user)):
    """For setting up the code, before a code can have been entered."""
    if admin_auth.role_of(current_user) == admin_auth.USER:
        raise HTTPException(403, "You are not allowed to do this")
    return current_user


@router.get("/me")
def me(current_user: dict = Depends(get_current_user)):
    role = admin_auth.role_of(current_user)
    return {
        "name": current_user.get("name", ""),
        "role": role,
        "role_name": admin_auth.ROLE_NAMES[role],
        "permissions": admin_auth.permissions_of(current_user),
        "code_set_up": bool(current_user.get("admin_mfa_secret")),
        "code_entered": admin_auth.code_entered(current_user),
    }


@router.post("/code/setup")
def code_setup(data: PasswordCheck, user: dict = Depends(_admin_only)):
    rate_limit.hit(("admin-setup", user["_id"]), 8, 600)

    if not verify_password(data.password, user["password"]):
        raise HTTPException(400, "Wrong password")

    return mfa_service.start_setup(user, data.email_code)


@router.post("/code/verify")
def code_verify(
    data: Code,
    user: dict = Depends(_admin_only),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Swaps the login for one that can open the admin panel for an hour."""
    mfa_service.check_code(user, data.code)
    old = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])

    if old.get("jti"):
        revoked_tokens_collection.update_one(
            {"jti": old["jti"]},
            {"$set": {"expires_at": datetime.fromtimestamp(old["exp"], timezone.utc)}},
            upsert=True,
        )

    token = create_access_token(
        {
            "sub": str(user["_id"]),
            "ver": user.get("token_version", 0),
            "admin_until": int(time.time()) + CODE_LASTS_SECONDS,
        }
    )
    audit_service.record(user, "Admin login", "Admin panel")
    return {"access_token": token}


@router.get("/dashboard")
def dashboard(user: dict = Depends(require("dashboard.view"))):
    return admin_service.dashboard(admin_auth.permissions_of(user))


@router.get("/users")
def users(
    search: str = "",
    role: str = "",
    status: str = "",
    page: int = 1,
    user: dict = Depends(require("users.view")),
):
    return admin_service.users(search, role, status, page)


@router.get("/users/{user_id}")
def user_detail(user_id: str, user: dict = Depends(require("users.view"))):
    return admin_service.user_detail(user_id)


@router.put("/users/{user_id}/blocked")
def set_blocked(user_id: str, data: Block, user: dict = Depends(require("users.block"))):
    admin_service.set_blocked(user, user_id, data.blocked)
    return {"message": "User blocked" if data.blocked else "User unblocked"}


@router.post("/users/{user_id}/end-logins")
def end_logins(user_id: str, user: dict = Depends(require("users.block"))):
    admin_service.end_logins(user, user_id)
    return {"message": "All logins ended"}


@router.post("/users/{user_id}/password-reset")
def password_reset(
    user_id: str, later: BackgroundTasks, user: dict = Depends(require("users.reset"))
):
    if not email_service.is_configured():
        raise HTTPException(503, "Email is not set up on this server")

    target = admin_service.find_user(user_id)
    rate_limit.hit(("admin-reset", target["_id"]), 3, 3600)
    start_reset(target, later)
    audit_service.record(user, "Sent password reset", target["email"])
    return {"message": "Reset link sent"}


@router.put("/users/{user_id}/role")
def give_role(user_id: str, data: RoleChange, user: dict = Depends(require("roles.give"))):
    mfa_service.check_code(user, data.code)
    admin_service.give_role(user, user_id, data.role)
    return {"message": "Role changed"}


@router.get("/roles")
def roles(user: dict = Depends(require("users.view"))):
    from app.database import users_collection

    staff = sum(users_collection.count_documents({"role": r}) for r in admin_auth.ROLES[:3])
    return {
        "roles": [
            {
                "key": key,
                "name": admin_auth.ROLE_NAMES[key],
                "people": users_collection.count_documents({"role": key})
                if key != admin_auth.USER
                else users_collection.count_documents({}) - staff,
            }
            for key in admin_auth.ROLES
        ],
        "permissions": [
            {
                "key": key,
                "name": admin_auth.PERMISSION_NAMES[key],
                "roles": list(allowed),
                "editable": key in admin_auth.EDITABLE,
            }
            for key, allowed in admin_auth.permissions().items()
        ],
        "people": admin_service.staff(),
    }


@router.put("/roles")
def change_permissions(data: Permissions, user: dict = Depends(require("roles.give"))):
    mfa_service.check_code(user, data.code)
    admin_auth.save_permissions({"admin": data.admin, "support": data.support})
    audit_service.record(user, "Changed role permissions", "Admin and Support")
    return {"message": "Permissions saved"}


@router.get("/security")
def security_page(user: dict = Depends(require("logs.view"))):
    return admin_service.security()


@router.post("/unlock")
def unlock(data: Email, user: dict = Depends(require("users.block"))):
    admin_service.unlock(user, data.email)
    return {"message": "Account unlocked"}


@router.post("/invite")
def invite(data: Email, user: dict = Depends(require("users.block"))):
    rate_limit.hit(("admin-invite", user["_id"]), 20, 3600)

    if not app_settings.get()["signups"]:
        raise HTTPException(400, "New sign-ups are turned off")

    admin_service.invite(user, data.email)
    return {"message": "Invitation sent"}


@router.get("/audit")
def audit(days: int = 30, user: dict = Depends(require("logs.view"))):
    return admin_service.audit_entries(days=min(max(days, 1), 365))


@router.get("/settings")
def read_settings(user: dict = Depends(require("settings.change"))):
    return {**app_settings.get(), "status": admin_service.system_status()}


@router.put("/settings")
def save_settings(data: AppSettings, user: dict = Depends(require("settings.change"))):
    changes = data.model_dump(exclude_none=True)

    if changes:
        now_saved = app_settings.get()

        # A changed announcement is new, so people who closed the old one see it
        if any(k in changes and changes[k] != now_saved[k] for k in ("banner_on", "banner_text")):
            changes["banner_id"] = int(time.time() * 1000)

        app_settings.save(changes)
        audit_service.record(user, "Changed settings", ", ".join(sorted(k for k in changes if k != "banner_id")))

    return app_settings.get()


@router.post("/emails/retry")
def retry_emails(user: dict = Depends(require("settings.change"))):
    return {"retried": admin_service.retry_failed_emails(user)}


@router.get("/reports")
def reports(days: int = 30, user: dict = Depends(require("dashboard.view"))):
    return admin_service.report(min(max(days, 1), 365))


@router.get("/export/{kind}")
def export(kind: str, days: int = 30, user: dict = Depends(require("reports.export"))):
    # A file must not show more than the screens do
    needs = {"users": "users.view", "audit": "logs.view"}.get(kind)

    if needs and needs not in admin_auth.permissions_of(user):
        raise HTTPException(403, "You are not allowed to do this")

    return Response(
        admin_service.export(user, kind, min(max(days, 1), 365)),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{kind}.csv"'},
    )


@public_router.get("/banner")
def banner(current_user: dict = Depends(get_current_user)):
    settings = app_settings.get()
    return {
        "text": settings["banner_text"] if settings["banner_on"] else "",
        "id": settings["banner_id"],
    }
