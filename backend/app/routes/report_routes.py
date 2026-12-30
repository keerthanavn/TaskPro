from datetime import date

from fastapi import APIRouter, Depends, Query

from app.schemas.report_schema import InsightRequest, InsightResponse
from app.services import report_insights, report_service
from app.utils.auth import get_current_user
from app.utils import rate_limit

router = APIRouter(prefix="/reports", tags=["Productivity Reports"])

OFFSET = Query(default=0, ge=-840, le=840)


@router.get("/daily")
def daily(
    today: date,
    tz_offset_minutes: int = OFFSET,
    current_user: dict = Depends(get_current_user),
):
    return report_service.daily_report(current_user["_id"], today, tz_offset_minutes)


@router.get("/weekly")
def weekly(
    today: date,
    tz_offset_minutes: int = OFFSET,
    current_user: dict = Depends(get_current_user),
):
    return report_service.weekly_report(current_user["_id"], today, tz_offset_minutes)


@router.post("/insights", response_model=InsightResponse)
def insights(
    request: InsightRequest,
    current_user: dict = Depends(get_current_user),
):
    rate_limit.hit(("insights", current_user["_id"]), 10, 60)
    return report_insights.insights(
        current_user["_id"],
        request.period,
        request.today,
        request.tz_offset_minutes,
    )
