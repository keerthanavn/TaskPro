from datetime import date

from pydantic import BaseModel, Field, field_validator

from app.schemas.task_schema import TaskPriority


class TeamTaskCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str = Field(default="", max_length=5000)
    category_id: str
    due_date: date
    priority: TaskPriority = "Medium"
    assignee_id: str | None = None

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, value):
        return value.strip() if isinstance(value, str) else value


class TaskAssignment(BaseModel):
    team_id: str
    # None leaves the task in the team without a person
    assignee_id: str | None = None


class TaskCancel(BaseModel):
    cancelled: bool
