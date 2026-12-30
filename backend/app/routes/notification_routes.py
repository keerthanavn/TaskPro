from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.database import users_collection
from app.services import email_service
from app.utils.auth import get_current_user


router = APIRouter(prefix="/settings", tags=["Notifications"])


class Preferences(BaseModel):
    assigned: bool = True
    changes: bool = True
    reminders: bool = True
    # How many days before the due date (0 = on the day), and from what hour
    reminder_days: list[Literal[0, 1, 2, 3, 7]] = [0, 1]
    reminder_hour: int = Field(9, ge=0, le=23)


class TimeZone(BaseModel):
    # Minutes as JavaScript gives them: UTC minus local time (India is -330)
    offset: int = Field(..., ge=-840, le=840)


@router.get("/notifications")
def get_preferences(current_user: dict = Depends(get_current_user)):
    return {
        **Preferences(**current_user.get("notification_prefs", {})).model_dump(),
        "email_configured": email_service.is_configured(),
    }


@router.put("/notifications")
def save_preferences(
    preferences: Preferences,
    current_user: dict = Depends(get_current_user)
):
    users_collection.update_one(
        {"_id": current_user["_id"]},
        {"$set": {"notification_prefs": preferences.model_dump()}},
    )

    return {"message": "Email choices saved"}


@router.put("/timezone")
def save_timezone(zone: TimeZone, current_user: dict = Depends(get_current_user)):
    users_collection.update_one(
        {"_id": current_user["_id"]}, {"$set": {"tz_offset": zone.offset}}
    )

    return {"message": "Time zone saved"}


# Sends only to the logged-in user's own address, and says why it failed
@router.post("/notifications/test")
def send_test(current_user: dict = Depends(get_current_user)):
    if not email_service.is_configured():
        raise HTTPException(
            status_code=400,
            detail="Email is not set up. Add the SMTP lines to backend/.env and restart the backend.",
        )

    try:
        email_service.send_email(
            current_user["email"],
            "TaskPro test email",
            "Email notifications from TaskPro are working.\n",
        )
    except Exception as error:
        raise HTTPException(status_code=502, detail=email_service.explain(error))

    return {"message": f"Test email sent to {current_user['email']}"}
