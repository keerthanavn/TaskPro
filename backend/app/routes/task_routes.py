import os
import shutil
from datetime import date, datetime, timezone
from typing import Literal
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import (
    APIRouter,
    HTTPException,
    status as http_status,
    Depends,
    UploadFile,
    File,
    Form
)
from fastapi.responses import FileResponse
from app.database import tasks_collection, categories_collection
from app.utils.auth import get_current_user
from app.utils.file_upload import save_task_file
router = APIRouter(prefix="/tasks", tags=["Tasks"])
UPLOAD_FOLDER = "uploads/task_files"
# Convert MongoDB values into JSON-friendly values
def serialize_task(task):
    task["_id"] = str(task["_id"])
    task["user_id"] = str(task["user_id"])

    if "category_id" in task:
        task["category_id"] = str(task["category_id"])

    return task
# Get a safe local attachment path.
# Supports both new task-wise folders and older common-folder uploads.
def get_attachment_path(attachment, task_id=None):
    root_folder = os.path.abspath(UPLOAD_FOLDER)

    stored_name = attachment.get("stored_name", "")

    if not stored_name or os.path.basename(stored_name) != stored_name:
        return None

    saved_path = attachment.get("file_path")

    if saved_path:
        file_path = os.path.abspath(saved_path)
    elif task_id:
        file_path = os.path.abspath(
            os.path.join(UPLOAD_FOLDER, str(task_id), stored_name)
        )
    else:
        file_path = os.path.abspath(
            os.path.join(UPLOAD_FOLDER, stored_name)
        )

    # Prevent paths outside the task_files directory
    try:
        if os.path.commonpath([root_folder, file_path]) != root_folder:
            return None
    except ValueError:
        return None

    return file_path
# Save multiple uploaded files for one task
def save_attachments(files, task_id):
    attachments = []

    try:
        for file in files:
            if not file.filename:
                continue

            attachment = save_task_file(file, str(task_id))
            attachments.append(attachment)

    except Exception:
        remove_attachment_files(attachments, task_id)
        raise

    return attachments
# Delete attachment files from local storage
def remove_attachment_files(attachments, task_id=None):
    for attachment in attachments:
        file_path = get_attachment_path(attachment, task_id)

        if file_path and os.path.isfile(file_path):
            os.remove(file_path)
# CREATE TASK
@router.post("/", status_code=http_status.HTTP_201_CREATED)
def create_task(
    title: str = Form(..., min_length=2),
    description: str = Form(""),
    category_id: str = Form(...),
    due_date: date = Form(...),
    priority: Literal["High", "Medium", "Low"] = Form("Medium"),
    status_value: Literal["Pending", "In Progress", "Completed"] = Form("Pending"),
    files: list[UploadFile] = File(default=[]),
    current_user: dict = Depends(get_current_user)
):
    if not ObjectId.is_valid(category_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid category ID"
        )

    category_object_id = ObjectId(category_id)

    category_exists = categories_collection.find_one({
        "_id": category_object_id,
        "user_id": current_user["_id"]
    })

    if not category_exists:
        raise HTTPException(
            status_code=404,
            detail="Category not found"
        )

   # First create the task to obtain its MongoDB ID
    task_data = {
        "title": title,
        "description": description,
        "category_id": category_object_id,
        "due_date": due_date.isoformat(),
        "priority": priority,
        "status": status_value,
        "user_id": current_user["_id"],
        "attachments": []
    }
    # Productivity Reports need to know when a task was completed
    if status_value == "Completed":
        task_data["completed_at"] = datetime.now(timezone.utc)
    result = tasks_collection.insert_one(task_data)
    task_id = str(result.inserted_id)
    try:
        # Save attachments inside this task's folder
        attachments = save_attachments(files, task_id)
        tasks_collection.update_one(
            {
                "_id": result.inserted_id,
                "user_id": current_user["_id"]
            },
            {
                "$set": {
                    "attachments": attachments
                }
            }
        )

    except Exception:
        tasks_collection.delete_one({
            "_id": result.inserted_id,
            "user_id": current_user["_id"]
        })

        task_folder = os.path.join(UPLOAD_FOLDER, task_id)

        if os.path.isdir(task_folder):
            shutil.rmtree(task_folder, ignore_errors=True)

        raise

    created_task = tasks_collection.find_one({
        "_id": result.inserted_id,
        "user_id": current_user["_id"]
    })

    return {
        "message": "Task created successfully",
        "task": serialize_task(created_task)
    }


# GET ALL TASKS

# GET ALL TASKS - Only list information
@router.get("/")
def get_all_tasks(
    current_user: dict = Depends(get_current_user)
):
    tasks = list(
        tasks_collection.find(
            {"user_id": current_user["_id"]},
            {
                "title": 1,
                "due_date": 1,
                "status": 1,
                "priority": 1,
                "category_id": 1
            }
        )
    )

    return [
        {
            "_id": str(task["_id"]),
            "title": task.get("title"),
            "due_date": task.get("due_date"),
            "status": task.get("status"),
            "priority": task.get("priority"),
            "category_id": str(task["category_id"])
            if task.get("category_id") else None
        }
        for task in tasks
    ]

# GET ONE TASK
@router.get("/{task_id}")
def get_task(
    task_id: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        object_id = ObjectId(task_id)
    except InvalidId:
        raise HTTPException(
            status_code=400,
            detail="Invalid task ID"
        )

    task = tasks_collection.find_one({
        "_id": object_id,
        "user_id": current_user["_id"]
    })

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    return serialize_task(task)

# GET TASK FOR EDITING
@router.get("/{task_id}/edit")
def get_task_for_edit(
    task_id: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        object_id = ObjectId(task_id)
    except InvalidId:
        raise HTTPException(
            status_code=400,
            detail="Invalid task ID"
        )

    task = tasks_collection.find_one({
        "_id": object_id,
        "user_id": current_user["_id"]
    })

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    return {
        "id": str(task["_id"]),
        "title": task.get("title"),
        "description": task.get("description", ""),
        "category_id": str(task["category_id"]),
        "due_date": task.get("due_date"),
        "priority": task.get("priority"),
        "status": task.get("status"),
        "attachments": task.get("attachments", [])
    }



# UPDATE TASK
@router.put("/{task_id}")
def update_task(
    task_id: str,
    title: str | None = Form(None),
    description: str | None = Form(None),
    category_id: str | None = Form(None),
    due_date: date | None = Form(None),
    priority: Literal["High", "Medium", "Low"] | None = Form(None),
    status_value: Literal["Pending", "In Progress", "Completed"] | None = Form(None),
    files: list[UploadFile] = File(default=[]),
    remove_attachments: list[str] = Form(default=[]),
    current_user: dict = Depends(get_current_user)
):
    try:
        object_id = ObjectId(task_id)
    except InvalidId:
        raise HTTPException(
            status_code=400,
            detail="Invalid task ID"
        )

    existing_task = tasks_collection.find_one({
        "_id": object_id,
        "user_id": current_user["_id"]
    })

    if not existing_task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    update_data = {}

    if title is not None:
        if len(title.strip()) < 2:
            raise HTTPException(
                status_code=400,
                detail="Title must contain at least 2 characters"
            )

        update_data["title"] = title

    if description is not None:
        update_data["description"] = description

    if category_id is not None:
        if not ObjectId.is_valid(category_id):
            raise HTTPException(
                status_code=400,
                detail="Invalid category ID"
            )

        category_object_id = ObjectId(category_id)

        category_exists = categories_collection.find_one({
            "_id": category_object_id,
            "user_id": current_user["_id"]
        })

        if not category_exists:
            raise HTTPException(
                status_code=404,
                detail="Category not found"
            )

        update_data["category_id"] = category_object_id

    if due_date is not None:
        update_data["due_date"] = due_date.isoformat()

    if priority is not None:
        update_data["priority"] = priority

    if status_value is not None:
        update_data["status"] = status_value

    # Record completed_at when a task becomes Completed; clear it if reopened.
    # Saving an already completed task keeps its original time.
    unset_data = {}

    if status_value == "Completed":
        if existing_task.get("status") != "Completed":
            update_data["completed_at"] = datetime.now(timezone.utc)
    elif status_value is not None and "completed_at" in existing_task:
        unset_data["completed_at"] = ""

    existing_attachments = existing_task.get("attachments", [])

    # Identify attachments selected for removal
    removed_attachments = [
        attachment for attachment in existing_attachments
        if attachment.get("stored_name") in remove_attachments
    ]

    remaining_attachments = [
        attachment for attachment in existing_attachments
        if attachment.get("stored_name") not in remove_attachments
    ]

    # Save new attachments inside the same task folder
    new_attachments = save_attachments(files, task_id)

    update_data["attachments"] = (
        remaining_attachments + new_attachments
    )

    try:
        result = tasks_collection.update_one(
            {
                "_id": object_id,
                "user_id": current_user["_id"]
            },
            {
                "$set": update_data,
                **({"$unset": unset_data} if unset_data else {})
            }
        )

        if result.matched_count == 0:
            raise HTTPException(
                status_code=404,
                detail="Task not found"
            )

    except Exception:
        remove_attachment_files(new_attachments, task_id)
        raise

    # Remove old files after the MongoDB update succeeds
    try:
        remove_attachment_files(removed_attachments, task_id)
    except OSError:
        pass

    updated_task = tasks_collection.find_one({
        "_id": object_id,
        "user_id": current_user["_id"]
    })

    return {
        "message": "Task updated successfully",
        "task": serialize_task(updated_task)
    }


# DOWNLOAD ATTACHMENT
@router.get("/{task_id}/attachments/{stored_name}")
def download_attachment(
    task_id: str,
    stored_name: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        object_id = ObjectId(task_id)
    except InvalidId:
        raise HTTPException(
            status_code=400,
            detail="Invalid task ID"
        )

    task = tasks_collection.find_one({
        "_id": object_id,
        "user_id": current_user["_id"]
    })

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    attachment = next(
        (
            item for item in task.get("attachments", [])
            if item.get("stored_name") == stored_name
        ),
        None
    )

    if not attachment:
        raise HTTPException(
            status_code=404,
            detail="Attachment not found"
        )

    file_path = get_attachment_path(attachment, task_id)

    if not file_path or not os.path.isfile(file_path):
        raise HTTPException(
            status_code=404,
            detail="File not found on server"
        )

    return FileResponse(
        file_path,
        filename=attachment.get("original_name", stored_name),
        media_type=attachment.get("file_type") or "application/octet-stream"
    )


# DELETE TASK
@router.delete("/{task_id}")
def delete_task(
    task_id: str,
    current_user: dict = Depends(get_current_user)
):
    try:
        object_id = ObjectId(task_id)
    except InvalidId:
        raise HTTPException(
            status_code=400,
            detail="Invalid task ID"
        )

    task = tasks_collection.find_one({
        "_id": object_id,
        "user_id": current_user["_id"]
    })

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Task not found"
        )

    tasks_collection.delete_one({
        "_id": object_id,
        "user_id": current_user["_id"]
    })

    # Delete attachment files
    remove_attachment_files(
        task.get("attachments", []),
        task_id
    )

    # Delete the complete task folder
    task_folder = os.path.join(
        UPLOAD_FOLDER,
        task_id
    )

    if os.path.isdir(task_folder):
        shutil.rmtree(task_folder, ignore_errors=True)

    return {
        "message": "Task deleted successfully"
    }
