"""Comments, history, teammate files and the notification bell."""

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel

from app.schemas.comment_schema import CommentCreate
from app.services import activity_service, comment_service, file_service, inbox_service
from app.utils.auth import get_current_user


router = APIRouter(tags=["Collaboration"])


class Read(BaseModel):
    id: str | None = None


@router.get("/tasks/{task_id}/comments")
def get_comments(task_id: str, current_user: dict = Depends(get_current_user)):
    return comment_service.list_comments(task_id, current_user)


@router.post("/tasks/{task_id}/comments")
def add_comment(
    task_id: str,
    comment: CommentCreate,
    current_user: dict = Depends(get_current_user)
):
    comment_service.add_comment(task_id, comment.text, current_user)

    return {"message": "Comment added"}


@router.delete("/tasks/{task_id}/comments/{comment_id}")
def delete_comment(
    task_id: str,
    comment_id: str,
    current_user: dict = Depends(get_current_user)
):
    comment_service.delete_comment(task_id, comment_id, current_user)

    return {"message": "Comment deleted"}


@router.get("/tasks/{task_id}/activity")
def get_activity(task_id: str, current_user: dict = Depends(get_current_user)):
    return activity_service.history(task_id, current_user)


@router.post("/tasks/{task_id}/files")
def add_files(
    task_id: str,
    files: list[UploadFile] = File(...),
    current_user: dict = Depends(get_current_user)
):
    file_service.add_files(task_id, files, current_user)

    return {"message": "File uploaded"}


@router.delete("/tasks/{task_id}/files/{stored_name}")
def delete_file(
    task_id: str,
    stored_name: str,
    current_user: dict = Depends(get_current_user)
):
    file_service.delete_own_file(task_id, stored_name, current_user)

    return {"message": "File removed"}


@router.get("/notifications")
def get_notifications(current_user: dict = Depends(get_current_user)):
    return inbox_service.listing(current_user)


@router.post("/notifications/read")
def read_notifications(read: Read, current_user: dict = Depends(get_current_user)):
    inbox_service.mark_read(current_user, read.id)

    return {"message": "Marked as read"}
