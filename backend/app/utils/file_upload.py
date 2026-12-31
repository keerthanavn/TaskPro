

import logging
import mimetypes
import os
import uuid

from fastapi import UploadFile, HTTPException
import cloudinary.uploader

from app import cloudinary_config
from app.services import app_settings
from app.utils.file_check import content_matches


# Main folder for all task attachments
UPLOAD_FOLDER = "uploads/task_files"

# Allowed file extensions
ALLOWED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".pdf",
    ".doc", ".docx", ".xls", ".xlsx",
    ".csv", ".ppt", ".pptx", ".txt"
}

# Maximum file size: 10 MB
MAX_FILE_SIZE = 10 * 1024 * 1024


def save_task_file(file: UploadFile, task_id: str):
    limit_mb = app_settings.get()["max_upload_mb"]
    original_name = os.path.basename(file.filename or "")

    if not original_name:
        raise HTTPException(
            status_code=400,
            detail="Invalid file name"
        )

    extension = os.path.splitext(original_name)[1].lower()

    # Validate file extension
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="File type not allowed"
        )

    # Generate a unique file name
    unique_name = f"{uuid.uuid4().hex}{extension}"

    # Create a separate folder for this task
    task_folder = os.path.join(
        UPLOAD_FOLDER,
        str(task_id)
    )

    os.makedirs(task_folder, exist_ok=True)

    # Complete local file path
    file_path = os.path.join(
        task_folder,
        unique_name
    )

    file_size = 0

    # Step 1: Save file locally
    try:
        with open(file_path, "wb") as buffer:

            while True:
                chunk = file.file.read(1024 * 1024)

                if not chunk:
                    break

                if not file_size and not content_matches(extension, chunk):
                    raise HTTPException(
                        status_code=400,
                        detail="The file content does not match its type"
                    )

                file_size += len(chunk)

                if file_size > min(limit_mb * 1024 * 1024, MAX_FILE_SIZE):
                    raise HTTPException(
                        status_code=400,
                        detail=f"File size cannot exceed {limit_mb} MB"
                    )

                buffer.write(chunk)

    except Exception:
        if os.path.exists(file_path):
            os.remove(file_path)

        raise

    # Step 2: Upload the same file to Cloudinary
    try:
        cloudinary_result = cloudinary.uploader.upload(
            file_path,
            resource_type="raw",
            folder=f"task_files/{task_id}"
        )

    except Exception:
        if os.path.exists(file_path):
            os.remove(file_path)

        raise HTTPException(
            status_code=500,
            detail="Cloudinary upload failed"
        )

    # Step 3: Return file details
    return {
        "original_name": original_name,
        "stored_name": unique_name,
        "file_path": file_path.replace("\\", "/"),
        "file_type": mimetypes.guess_type(unique_name)[0]
        or "application/octet-stream",
        "file_size": file_size,
        "cloudinary_url": cloudinary_result["secure_url"],
        "public_id": cloudinary_result["public_id"]
    }


def delete_from_cloud(attachment):
    """Remove the Cloudinary copy. A failure is logged and does not stop the user."""
    public_id = attachment.get("public_id")

    if not public_id:
        return

    try:
        cloudinary.uploader.destroy(public_id, resource_type="raw", invalidate=True)
    except Exception as error:
        logging.getLogger(__name__).warning(
            "Could not delete a cloud file (%s)", type(error).__name__
        )
