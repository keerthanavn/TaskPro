from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

Priority = Literal["High", "Medium", "Low"]
Status = Literal["Pending", "In Progress", "Completed"]


class SubtaskCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    due_date: date | None = None
    priority: Priority = "Medium"
    assignee_id: str | None = None

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, value):
        return value.strip() if isinstance(value, str) else value


class SubtaskUpdate(BaseModel):
    """Only the fields that are sent are changed. A null due_date removes it."""

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, value):
        return value.strip() if isinstance(value, str) else value

    title: str | None = Field(None, min_length=2, max_length=200)
    done: bool | None = None
    status: Status | None = None
    priority: Priority | None = None
    due_date: date | None = None
    assignee_id: str | None = None
