
from pydantic import BaseModel, EmailStr, Field
from typing import Optional


class ProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2)
    email: Optional[EmailStr] = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str


class NotificationUpdate(BaseModel):
    email_notifications: Optional[bool] = None
    task_reminders: Optional[bool] = None
    weekly_summary: Optional[bool] = None
