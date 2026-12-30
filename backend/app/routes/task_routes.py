import os
import shutil
from urllib.parse import quote

import httpx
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
from fastapi.responses import FileResponse, Response
from app.database import (
    activity_collection,
    categories_collection,
    comments_collection,
    tasks_collection,
)
from app.utils.auth import get_current_user
from app.services import subtask_service, task_access, task_events, team_task_service
from app.schemas.team_task_schema import TaskAssignment, TaskCancel
from app.utils.file_upload import delete_from_cloud, save_task_file
from app.services.file_service import MAX_FILES

router = APIRouter(prefix="/tasks", tags=["Tasks"])
UPLOAD_FOLDER = "uploads/task_files"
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
        delete_from_cloud(attachment)
        file_path = get_attachment_path(attachment, task_id)

        if file_path and os.path.isfile(file_path):
            os.remove(file_path)
# CREATE TASK
MAX_TITLE = 200
MAX_DESCRIPTION = 5000


def check_text(title, description, old_title=None, old_description=None):
    """Older, longer text may stay; anything new must fit."""
    if title is not None and title != old_title:
        if len(title) < 2:
            raise HTTPException(400, "Title must contain at least 2 characters")

        if len(title) > MAX_TITLE:
            raise HTTPException(400, f"Title cannot be longer than {MAX_TITLE} characters")

    if (
        description is not None
        and description != old_description
        and len(description) > MAX_DESCRIPTION
    ):
        raise HTTPException(
            400, f"Description cannot be longer than {MAX_DESCRIPTION} characters"
        )


def check_file_count(count):
    if count > MAX_FILES:
        raise HTTPException(400, f"A task can have at most {MAX_FILES} files")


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

    title = title.strip()
    check_text(title, description)
    check_file_count(len(files))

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
        "task": task_access.present(created_task, "owner")
    }


# GET ALL TASKS

# GET ALL TASKS - Only list information
@router.get("/")
def get_all_tasks(
    current_user: dict = Depends(get_current_user)
):
    # My personal tasks and the team tasks assigned to me
    fields = {
        "title": 1,
        "due_date": 1,
        "status": 1,
        "priority": 1,
        "category_id": 1,
        "team_id": 1,
        "assignee_id": 1,
        "assigned_by": 1
    }
    mine = task_access.my_work_query(current_user["_id"])
    tasks = list(tasks_collection.find(mine, fields))
    # And, to read, the team tasks where only a subtask is mine
    helping = list(
        tasks_collection.find(
            task_access.helping_query(current_user["_id"], [t["_id"] for t in tasks]),
            fields
        )
    )
    helping_ids = {task["_id"] for task in helping}
    tasks += helping
    subtasks = subtask_service.by_parent([task["_id"] for task in tasks])

    return [
        {
            "_id": str(task["_id"]),
            "subtasks": subtask_service.for_user(
                subtasks.get(task["_id"], []),
                current_user,
                everything=task["_id"] not in helping_ids
            ),
            "can_change_status": task["_id"] not in helping_ids,
            "title": task.get("title"),
            "due_date": task.get("due_date"),
            "status": task.get("status"),
            "priority": task.get("priority"),
            "category_id": str(task["category_id"])
            if task.get("category_id") else None,
            **task_access.team_fields(task)
        }
        for task in tasks
    ]

# GET ONE TASK
@router.get("/{task_id}")
def get_task(
    task_id: str,
    current_user: dict = Depends(get_current_user)
):
    task, access = task_access.require_task(task_id, current_user)

    return task_access.present(task, access)

# GET TASK FOR EDITING
@router.get("/{task_id}/edit")
def get_task_for_edit(
    task_id: str,
    current_user: dict = Depends(get_current_user)
):
    task, access = task_access.require_full_access(task_id, current_user)
    details = task_access.present(task, access)

    return {
        **task_access.team_fields(task),
        "access": access,
        "id": details["_id"],
        "title": task.get("title"),
        "description": task.get("description", ""),
        "category_id": details.get("category_id"),
        "due_date": task.get("due_date"),
        "priority": task.get("priority"),
        "status": task.get("status"),
        "attachments": details.get("attachments", [])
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
    existing_task, access = task_access.require_task(task_id, current_user)
    object_id = existing_task["_id"]

    if access == "viewer":
        raise HTTPException(
            status_code=403,
            detail="This task is assigned to someone else. You can only view it."
        )

    # Someone a task is assigned to may change only its status
    if access == "assignee":
        other_changes = [title, description, category_id, due_date, priority]

        if any(v is not None for v in other_changes) or files or remove_attachments:
            raise HTTPException(
                status_code=403,
                detail="Only a team manager can edit this task. You can change the status."
            )

        if existing_task.get("cancelled_at"):
            raise HTTPException(status_code=400, detail="This task was cancelled")

    update_data = {}

    title = title.strip() if title is not None else None
    check_text(
        title,
        description,
        existing_task.get("title"),
        existing_task.get("description"),
    )

    if title is not None:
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
            "user_id": existing_task["user_id"]
        })

        # Categories belong to the task's creator. Another manager may send
        # the current one back unchanged, but cannot pick a different one.
        unchanged = category_object_id == existing_task.get("category_id")
        own_task = existing_task["user_id"] == current_user["_id"]

        if not unchanged and (not own_task or not category_exists):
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

    if files:
        check_file_count(len(remaining_attachments) + len(files))

    # Save new attachments inside the same task folder
    new_attachments = save_attachments(files, task_id)

    # Rewrite the list only when files changed, so two people do not undo
    # each other's work
    if new_attachments or removed_attachments:
        update_data["attachments"] = remaining_attachments + new_attachments

    if existing_task.get("team_id"):
        update_data["updated_at"] = datetime.now(timezone.utc)
        update_data["updated_by"] = current_user["_id"]

    changes = {
        **({"$set": update_data} if update_data else {}),
        **({"$unset": unset_data} if unset_data else {})
    }

    try:
        result = changes and tasks_collection.update_one(
            {"_id": object_id},
            changes
        )

        if changes and result.matched_count == 0:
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

    updated_task = tasks_collection.find_one({"_id": object_id})
    task_events.task_updated(existing_task, updated_task, current_user)

    return {
        "message": "Task updated successfully",
        "task": task_access.present(updated_task, access)
    }


def cloud_download(attachment, stored_name):
    url = attachment.get("cloudinary_url") or ""
    reply = None

    if url.startswith("https://res.cloudinary.com/"):
        try:
            reply = httpx.get(url, timeout=30)
        except httpx.HTTPError:
            reply = None

    if reply is None or reply.status_code != 200:
        raise HTTPException(status_code=404, detail="File not found on server")

    name = quote(attachment.get("original_name") or stored_name)

    return Response(
        content=reply.content,
        media_type=attachment.get("file_type") or "application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{name}"},
    )


# DOWNLOAD ATTACHMENT
@router.get("/{task_id}/attachments/{stored_name}")
def download_attachment(
    task_id: str,
    stored_name: str,
    current_user: dict = Depends(get_current_user)
):
    task, _ = task_access.require_task(task_id, current_user)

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
        # A hosted server may lose its own disk, so use the cloud copy
        return cloud_download(attachment, stored_name)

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
    task, _ = task_access.require_full_access(task_id, current_user)

    tasks_collection.delete_one({"_id": task["_id"]})
    tasks_collection.delete_many({"parent_task_id": task["_id"]})
    comments_collection.delete_many({"task_id": task["_id"]})
    activity_collection.delete_many({"task_id": task["_id"]})
    task_events.task_deleted(task, current_user)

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


# ASSIGN OR REASSIGN
@router.put("/{task_id}/assignment")
def assign_task(
    task_id: str,
    assignment: TaskAssignment,
    current_user: dict = Depends(get_current_user)
):
    team_task_service.assign_task(task_id, assignment, current_user)

    return {"message": "Task assigned"}


# CANCEL OR RESTORE
@router.put("/{task_id}/cancel")
def cancel_task(
    task_id: str,
    body: TaskCancel,
    current_user: dict = Depends(get_current_user)
):
    team_task_service.set_cancelled(task_id, body.cancelled, current_user)

    return {"message": "Task cancelled" if body.cancelled else "Task restored"}
