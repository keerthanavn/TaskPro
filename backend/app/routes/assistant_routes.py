"""Ask TaskPro. Read-only: confirmed changes go through the /tasks endpoints."""

from fastapi import APIRouter, Depends

from app.schemas.assistant_schema import AssistantRequest, AssistantResponse
from app.services import assistant_service
from app.utils.auth import get_current_user
from app.utils import rate_limit
from app.services import app_settings

router = APIRouter(prefix="/assistant", tags=["Ask TaskPro"])


# Plain "def" so the slow AI call runs in FastAPI's thread pool
@router.post("/message", response_model=AssistantResponse)
def send_message(
    request: AssistantRequest,
    current_user: dict = Depends(get_current_user),
):
    rate_limit.hit(("assistant", current_user["_id"]), 20, 60)
    app_settings.use_ai(current_user, "ask")
    return assistant_service.handle(request, current_user)
