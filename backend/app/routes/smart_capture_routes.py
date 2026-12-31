"""Smart Capture only returns drafts.

Nothing here writes to the database: confirmed drafts are saved by the
frontend through the existing POST /tasks/ endpoint.
"""

from datetime import date

from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.database import categories_collection
from app.schemas.smart_capture_schema import CaptureResponse, TextCaptureRequest
from app.utils.auth import get_current_user
from app.utils import rate_limit
from app.utils.document_text import extract_text
from app.utils.task_extractor import extract_tasks
from app.services import app_settings

router = APIRouter(prefix="/smart-capture", tags=["Smart Capture"])


def _user_categories(current_user: dict) -> list[dict]:
    return list(categories_collection.find({"user_id": current_user["_id"]}))


# Plain "def" so the slow AI and OCR work runs in FastAPI's thread pool
@router.post("/text", response_model=CaptureResponse)
def capture_from_text(
    request: TextCaptureRequest,
    current_user: dict = Depends(get_current_user),
):
    rate_limit.hit(("capture", current_user["_id"]), 10, 60)
    app_settings.use_ai(current_user, "capture")
    drafts = extract_tasks(
        request.text, request.today, _user_categories(current_user)
    )

    return CaptureResponse(drafts=drafts)


@router.post("/file", response_model=CaptureResponse)
def capture_from_file(
    file: UploadFile = File(...),
    today: date = Form(...),
    current_user: dict = Depends(get_current_user),
):
    rate_limit.hit(("capture", current_user["_id"]), 10, 60)
    app_settings.use_ai(current_user, "capture")
    text = extract_text(file)
    drafts = extract_tasks(text, today, _user_categories(current_user))

    return CaptureResponse(drafts=drafts)
