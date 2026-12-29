from datetime import date
from typing import Literal

from pydantic import BaseModel, Field


class InsightRequest(BaseModel):
    period: Literal["daily", "weekly"]
    today: date
    tz_offset_minutes: int = Field(default=0, ge=-840, le=840)


# Shape the model must return: words only, never the statistics themselves
class Insights(BaseModel):
    observations: list[str]
    recommendations: list[str]


class InsightResponse(BaseModel):
    observations: list[str] = []
    recommendations: list[str] = []
    message: str | None = None
