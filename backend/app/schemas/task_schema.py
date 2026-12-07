
from pydantic import BaseModel, Field
from datetime import date
from typing import Literal


# Allowed values,Actual value directly written in the code.
TaskPriority = Literal["High", "Medium", "Low"]
TaskStatus = Literal["Pending", "In Progress", "Completed"]


# Schema for creating a task
class TaskCreate(BaseModel):
    title: str = Field(min_length=2)
    description: str = ""
    category: str
    due_date: date
    priority: TaskPriority = "Medium"
    status: TaskStatus = "Pending"


# Schema for updating a task
class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2)
    description: str | None = None
    category: str | None = None
    due_date: date | None = None
    priority: TaskPriority | None = None
    status: TaskStatus | None = None
