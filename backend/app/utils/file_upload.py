
import os
import uuid


from fastapi import UploadFile, HTTPException


# Folder where task attachments will be stored
UPLOAD_FOLDER = "uploads/task_files"

# Allowed file extensions
ALLOWED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png",
    ".pdf", ".doc", ".docx",
    ".xls", ".xlsx", ".csv",
    ".ppt", ".pptx", ".txt"
}

# Maximum file size: 10 MB
MAX_FILE_SIZE = 10 * 1024 * 1024


def save_task_file(file: UploadFile):

    # Get the original filename
    original_name = file.filename

    # Extract the file extension
    extension = os.path.splitext(original_name)[1].lower()

    # Validate file extension
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="File type not allowed"
        )

    # Generate a unique filename
    unique_name = f"{uuid.uuid4().hex}{extension}"

    # Create the upload folder if it does not exist
    os.makedirs(UPLOAD_FOLDER, exist_ok=True)

    # Create the complete file path
    file_path = os.path.join(UPLOAD_FOLDER, unique_name)

    # Save the uploaded file
    file_size = 0

    try:
        with open(file_path, "wb") as buffer:
            while True:
                chunk = file.file.read(1024 * 1024)

                if not chunk:
                    break

                file_size += len(chunk)

                if file_size > MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=400,
                        detail="File size cannot exceed 10 MB"
                    )

                buffer.write(chunk)

    except Exception:
        if os.path.exists(file_path):
            os.remove(file_path)
        raise

    return {
        "original_name": original_name,
        "stored_name": unique_name,
        "file_path": file_path.replace("\\", "/"),
        "file_type": file.content_type,
        "file_size": file_size
    }
