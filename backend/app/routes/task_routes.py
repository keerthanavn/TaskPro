

import os
from datetime import date
from typing import Literal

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

from bson import ObjectId
from bson.errors import InvalidId

from app.database import tasks_collection
from app.utils.auth import get_current_user
from app.utils.file_upload import save_task_file


router = APIRouter(prefix="/tasks", tags=["Tasks"])

UPLOAD_FOLDER = "uploads/task_files"


# Convert MongoDB values into JSON-friendly values
def serialize_task(task):
    task["_id"] = str(task["_id"])
    task["user_id"] = str(task["user_id"])
    return task


# Save multiple uploaded files
def save_attachments(files):
    attachments = []

    try:
        for file in files:
            if not file.filename:
                continue

            attachment = save_task_file(file)
            attachments.append(attachment)

    except Exception:
        remove_attachment_files(attachments)
        raise

    return attachments


# Delete attachment files from local storage
def remove_attachment_files(attachments):
    for attachment in attachments:
        stored_name = attachment.get("stored_name", "")

        # Only allow a filename, not a directory path
        if os.path.basename(stored_name) != stored_name:
            continue

        file_path = os.path.join(UPLOAD_FOLDER, stored_name)

        if os.path.isfile(file_path):
            os.remove(file_path)


# CREATE TASK
@router.post("/", status_code=http_status.HTTP_201_CREATED)
def create_task(
    title: str = Form(..., min_length=2),
    description: str = Form(""),
    category: str = Form(...),
    due_date: date = Form(...),
    priority: Literal["High", "Medium", "Low"] = Form("Medium"),
    status_value: Literal["Pending", "In Progress", "Completed"] = Form("Pending"),
    files: list[UploadFile] = File(default=[]),
    current_user: dict = Depends(get_current_user)
):
    task_data = {
        "title": title,
        "description": description,
        "category": category,
        "due_date": due_date.isoformat(),
        "priority": priority,
        "status": status_value,
        "user_id": current_user["_id"],
        "attachments": []
    }

    attachments = save_attachments(files)
    task_data["attachments"] = attachments

    try:
        result = tasks_collection.insert_one(task_data)
    except Exception:
        remove_attachment_files(attachments)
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
@router.get("/")
def get_all_tasks(
    current_user: dict = Depends(get_current_user)
):
    tasks = list(
        tasks_collection.find({
            "user_id": current_user["_id"]
        })
    )

    return [serialize_task(task) for task in tasks]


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


# UPDATE TASK
@router.put("/{task_id}")
def update_task(
    task_id: str,
    title: str | None = Form(None),
    description: str | None = Form(None),
    category: str | None = Form(None),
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

    if category is not None:
        update_data["category"] = category

    if due_date is not None:
        update_data["due_date"] = due_date.isoformat()

    if priority is not None:
        update_data["priority"] = priority

    if status_value is not None:
        update_data["status"] = status_value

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

    # Save newly uploaded attachments
    new_attachments = save_attachments(files)

    update_data["attachments"] = (
        remaining_attachments + new_attachments
    )

    tasks_collection.update_one(
        {
            "_id": object_id,
            "user_id": current_user["_id"]
        },
        {"$set": update_data}
    )

    # Remove local files only after MongoDB update succeeds
    try:
        remove_attachment_files(removed_attachments)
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

    if not attachment or os.path.basename(stored_name) != stored_name:
        raise HTTPException(
            status_code=404,
            detail="Attachment not found"
        )

    file_path = os.path.join(UPLOAD_FOLDER, stored_name)

    if not os.path.isfile(file_path):
        raise HTTPException(
            status_code=404,
            detail="File not found on server"
        )

    return FileResponse(
        file_path,
        filename=attachment["original_name"],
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

    remove_attachment_files(task.get("attachments", []))

    return {"message": "Task deleted successfully"}
