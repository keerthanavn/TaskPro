
from fastapi import APIRouter, HTTPException, status, Depends
from bson import ObjectId
from bson.errors import InvalidId

from app.database import tasks_collection
from app.schemas.task_schema import TaskCreate, TaskUpdate
from app.utils.auth import get_current_user

router = APIRouter(prefix="/tasks", tags=["Tasks"])


def serialize_task(task):
    task["_id"] = str(task["_id"])
    task["user_id"] = str(task["user_id"])
    return task


# Create Task
@router.post("/", status_code=status.HTTP_201_CREATED)
def create_task(
    task: TaskCreate,
    current_user: dict = Depends(get_current_user)
):
    task_data = task.model_dump(mode="json")

    # Attach the logged-in user's ID to this task
    task_data["user_id"] = current_user["_id"]

    result = tasks_collection.insert_one(task_data)

    created_task = tasks_collection.find_one(
        {
            "_id": result.inserted_id,
            "user_id": current_user["_id"]
        }
    )

    return {
        "message": "Task created successfully",
        "task": serialize_task(created_task)
    }


# Get All Tasks of Logged-in User
@router.get("/")
def get_all_tasks(
    current_user: dict = Depends(get_current_user)
):
    tasks = list(
        tasks_collection.find(
            {"user_id": current_user["_id"]}
        )
    )

    return [serialize_task(task) for task in tasks]


# Get One Task
@router.get("/{task_id}")
def get_task(
    task_id: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        object_id = ObjectId(task_id)
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid task ID"
        )

    task = tasks_collection.find_one({
        "_id": object_id,
        "user_id": current_user["_id"]
    })

    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found"
        )

    return serialize_task(task)


# Update Task
@router.put("/{task_id}")
def update_task(
    task_id: str,
    task: TaskUpdate,
    current_user: dict = Depends(get_current_user)
):
    try:
        object_id = ObjectId(task_id)
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid task ID"
        )

    update_data = task.model_dump(
        exclude_unset=True,
        exclude_none=True,
        mode="json"
    )

    if not update_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No update data provided"
        )

    result = tasks_collection.update_one(
        {
            "_id": object_id,
            "user_id": current_user["_id"]
        },
        {"$set": update_data}
    )

    if result.matched_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found"
        )

    updated_task = tasks_collection.find_one({
        "_id": object_id,
        "user_id": current_user["_id"]
    })

    return {
        "message": "Task updated successfully",
        "task": serialize_task(updated_task)
    }


# Delete Task
@router.delete("/{task_id}")
def delete_task(
    task_id: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        object_id = ObjectId(task_id)
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid task ID"
        )

    result = tasks_collection.delete_one({
        "_id": object_id,
        "user_id": current_user["_id"]
    })

    if result.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found"
        )

    return {"message": "Task deleted successfully"}
