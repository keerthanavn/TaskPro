"""Files added by the people doing a task (managers also edit them as before)."""

import os
from datetime import datetime, timezone

from fastapi import HTTPException

from app.database import tasks_collection
from app.services import task_access, task_events
from app.utils.file_upload import UPLOAD_FOLDER, delete_from_cloud, save_task_file

MAX_FILES = 20


def _task(task_id, user):
    task, access = task_access.require_task(task_id, user)

    if access == "viewer":
        raise HTTPException(
            status_code=403, detail="Only the manager or the assigned person can do this"
        )

    if task.get("cancelled_at"):
        raise HTTPException(status_code=400, detail="This task was cancelled")

    return task


def _stamp(user):
    return {"updated_at": datetime.now(timezone.utc), "updated_by": user["_id"]}


def _remove_copies(task_id, attachment):
    delete_from_cloud(attachment)
    path = os.path.join(
        UPLOAD_FOLDER, str(task_id), os.path.basename(attachment["stored_name"])
    )

    if os.path.isfile(path):
        os.remove(path)


def add_files(task_id, files, user):
    task = _task(task_id, user)

    if len(task.get("attachments", [])) + len(files) > MAX_FILES:
        raise HTTPException(status_code=400, detail="This task has too many files")

    saved = []

    try:
        for file in files:
            saved.append(
                {
                    **save_task_file(file, str(task["_id"])),
                    "uploaded_by": str(user["_id"]),
                    "uploaded_by_name": user["name"],
                }
            )
    except Exception:
        for item in saved:
            _remove_copies(task["_id"], item)
        raise

    tasks_collection.update_one(
        {"_id": task["_id"]},
        {"$push": {"attachments": {"$each": saved}}, "$set": _stamp(user)},
    )
    task_events.task_updated(
        task, tasks_collection.find_one({"_id": task["_id"]}), user
    )


def delete_own_file(task_id, stored_name, user):
    task = _task(task_id, user)
    found = next(
        (
            item for item in task.get("attachments", [])
            if item.get("stored_name") == stored_name
        ),
        None,
    )

    if not found:
        raise HTTPException(status_code=404, detail="Attachment not found")

    if found.get("uploaded_by") != str(user["_id"]):
        raise HTTPException(status_code=403, detail="You can remove only your own files")

    tasks_collection.update_one(
        {"_id": task["_id"]},
        {"$pull": {"attachments": {"stored_name": stored_name}}, "$set": _stamp(user)},
    )
    _remove_copies(task["_id"], found)
    task_events.task_updated(
        task, tasks_collection.find_one({"_id": task["_id"]}), user
    )
