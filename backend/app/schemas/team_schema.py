from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator


Role = Literal["manager", "member"]


class TeamCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=50)
    description: str = Field(default="", max_length=300)

    @field_validator("name", "description", mode="before")
    @classmethod
    def strip_text(cls, value):
        return value.strip() if isinstance(value, str) else value


class TeamUpdate(TeamCreate):
    pass


class MemberInvite(BaseModel):
    email: EmailStr
    role: Role = "member"


class MemberRoleUpdate(BaseModel):
    role: Role


class InvitationReply(BaseModel):
    accept: bool
