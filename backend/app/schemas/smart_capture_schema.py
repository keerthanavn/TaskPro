from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.task_schema import TaskPriority


MAX_TEXT_LENGTH = 100_000


# Shape Claude must return. Every optional detail is nullable so that
# nothing has to be made up when the source does not mention it.
class ExtractedTask(BaseModel):
    # The sentence or line this task came from, used to check the details
    source: str
    title: str
    description: str
    due_date: str | None
    priority: Literal["High", "Medium", "Low"] | None
    category: str | None


class ExtractionResult(BaseModel):
    tasks: list[ExtractedTask]


class TextCaptureRequest(BaseModel):
    text: str = Field(min_length=3, max_length=MAX_TEXT_LENGTH)
    # The user's local date, used to resolve words like "tomorrow"
    today: date


# A draft sent to the frontend. It is NOT saved in the database.
class TaskDraft(BaseModel):
    title: str
    description: str = ""
    due_date: date | None = None
    priority: TaskPriority | None = None
    category_id: str | None = None
    category_name: str | None = None


class CaptureResponse(BaseModel):
    drafts: list[TaskDraft]
