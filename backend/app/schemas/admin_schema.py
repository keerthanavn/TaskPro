from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field


class PasswordCheck(BaseModel):
    password: str = Field(max_length=200)
    email_code: Optional[str] = Field(default=None, max_length=10)


class Code(BaseModel):
    code: str = Field(min_length=6, max_length=6)


class RoleChange(Code):
    role: Literal["super_admin", "admin", "support", "user"]


class Permissions(Code):
    admin: list[str] = Field(max_length=20)
    support: list[str] = Field(max_length=20)


class Block(BaseModel):
    blocked: bool


class Email(BaseModel):
    email: EmailStr


class AppSettings(BaseModel):
    signups: Optional[bool] = None
    ai_enabled: Optional[bool] = None
    max_upload_mb: Optional[int] = Field(default=None, ge=1, le=10)
    banner_on: Optional[bool] = None
    banner_text: Optional[str] = Field(default=None, max_length=200)
