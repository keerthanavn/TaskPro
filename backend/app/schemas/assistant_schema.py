from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.task_schema import TaskPriority, TaskStatus


DuePeriod = Literal[
    "today", "tomorrow", "today_and_overdue", "this_week", "next_week", "overdue"
]


# Shapes the model must return. Everything optional is nullable so that
# nothing has to be made up.
class IntentFilters(BaseModel):
    statuses: list[TaskStatus]
    priorities: list[TaskPriority]
    category: str | None
    words: str | None
    due: DuePeriod | None
    due_date: str | None


class IntentTarget(BaseModel):
    # Position in the "tasks last shown" list, starting at 1
    position: int | None
    words: str | None


class IntentFields(BaseModel):
    title: str | None
    description: str | None
    category: str | None
    due_date: str | None
    priority: TaskPriority | None
    status: TaskStatus | None


class AssistantIntent(BaseModel):
    intent: Literal[
        "search", "count", "create", "update", "delete",
        "productivity", "clarify", "other"
    ]
    reply: str
    filters: IntentFilters | None
    target: IntentTarget | None
    fields: IntentFields | None


class HistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=2000)


class AssistantRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    history: list[HistoryItem] = Field(default=[], max_length=10)
    # Tasks last shown, in order. Each ID is checked against the signed-in user.
    last_task_ids: list[str] = Field(default=[], max_length=50)
    # The user's local date and timezone, as JavaScript reports them
    today: date
    tz_offset_minutes: int = Field(default=0, ge=-840, le=840)


class TaskItem(BaseModel):
    id: str
    title: str
    description: str = ""
    category_id: str | None = None
    category_name: str = "Unknown"
    due_date: str | None = None
    priority: str | None = None
    status: str | None = None


class CreateDraft(BaseModel):
    title: str
    description: str = ""
    category_id: str | None = None
    category_name: str | None = None
    due_date: date | None = None
    priority: TaskPriority = "Medium"
    status: TaskStatus = "Pending"


class TaskChanges(BaseModel):
    title: str | None = None
    description: str | None = None
    category_id: str | None = None
    category_name: str | None = None
    due_date: date | None = None
    priority: TaskPriority | None = None
    status: TaskStatus | None = None


class AssistantResponse(BaseModel):
    type: Literal["message", "tasks", "draft", "update", "delete", "choose"]
    reply: str
    tasks: list[TaskItem] = []
    draft: CreateDraft | None = None
    changes: TaskChanges | None = None
    # What picking a task will do when type is "choose"
    action: Literal["update", "delete"] = "update"
