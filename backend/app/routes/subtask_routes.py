from fastapi import APIRouter, Depends

from app.schemas.subtask_schema import SubtaskCreate, SubtaskUpdate
from app.services import subtask_service
from app.utils.auth import get_current_user


router = APIRouter(prefix="/tasks/{task_id}/subtasks", tags=["Subtasks"])


@router.get("")
def get_subtasks(task_id: str, current_user: dict = Depends(get_current_user)):
    return subtask_service.list_subtasks(task_id, current_user)


@router.post("")
def add_subtask(
    task_id: str,
    subtask: SubtaskCreate,
    current_user: dict = Depends(get_current_user)
):
    subtask_service.add_subtask(task_id, subtask, current_user)

    return {"message": "Subtask added"}


@router.put("/{subtask_id}")
def update_subtask(
    task_id: str,
    subtask_id: str,
    update: SubtaskUpdate,
    current_user: dict = Depends(get_current_user)
):
    subtask_service.update_subtask(task_id, subtask_id, update, current_user)

    return {"message": "Subtask updated"}


@router.delete("/{subtask_id}")
def delete_subtask(
    task_id: str,
    subtask_id: str,
    current_user: dict = Depends(get_current_user)
):
    subtask_service.delete_subtask(task_id, subtask_id, current_user)

    return {"message": "Subtask deleted"}
