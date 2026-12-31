from fastapi import (
    APIRouter,
    HTTPException,
    status,
    Depends,
    UploadFile,
    File
)

from bson import Binary
from pymongo.errors import DuplicateKeyError

from app.database import users_collection,categories_collection

from app.schemas.user_schema import UserCreate

from app.utils.security import hash_password
from app.utils.auth import get_current_user
from app.utils.file_check import image_type
from app.utils import rate_limit
from app.utils.client_address import client_address
from app.services import app_settings
from app.utils.accounts import find_by_email, normalize_email

from fastapi import APIRouter, HTTPException, Request, status

from fastapi import Response



router = APIRouter(
    prefix="/users",
    tags=["Users"]
)


# REGISTER USER
# REGISTER USER
@router.post("/register")
def register_user(user: UserCreate, request: Request):

    address = client_address(request)
    rate_limit.hit(("register", address), 10, 3600)

    if not app_settings.get()["signups"]:
        raise HTTPException(status_code=403, detail="New sign-ups are turned off")

    # Check whether email already exists
    if find_by_email(user.email):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    # Hash the password
    hashed_password = hash_password(user.password)

    # Prepare user data
    user_data = {
        "name": user.name,
        "email": normalize_email(user.email),
        "password": hashed_password
    }

    # Save user in MongoDB
    try:
        result = users_collection.insert_one(user_data)
    except DuplicateKeyError:
        # Two sign-ups with the same address at the same moment
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    # Get the newly created user's MongoDB ID
    user_id = result.inserted_id

    # Default categories for the new user
    default_categories = [
        {
            "name": "Work",
            "color": "#8B6FD6",
            "user_id": user_id
        },
        {
            "name": "Personal",
            "color": "#1890FF",
            "user_id": user_id
        },
        {
            "name": "Study",
            "color": "#13A8A8",
            "user_id": user_id
        },
        {
            "name": "Health",
            "color": "#52A675",
            "user_id": user_id
        },
        {
            "name": "Others",
            "color": "#FAAD14",
            "user_id": user_id
        }
    ]

    # Save default categories in MongoDB
    categories_collection.insert_many(default_categories)

    return {
        "message": "User registered successfully"
    }
# UPLOAD PROFILE PICTURE
@router.post("/profile-picture")
def upload_profile_picture(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):

    # Check whether the uploaded file is an image
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload an image file"
        )

    # Read image data
    image_data = file.file.read(5 * 1024 * 1024 + 1)

    # Check image size (maximum 5 MB)
    if len(image_data) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be smaller than 5 MB"
        )

    # Trust the content, not what the browser says it is
    real_type = image_type(image_data)

    if not real_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a JPG, PNG, GIF or WEBP picture"
        )

    # Update the logged-in user's profile picture
    users_collection.update_one(
        {"_id": current_user["_id"]},
        {
            "$set": {
                "profile_picture": Binary(image_data),
                "profile_picture_type": real_type
            }
        }
    )

    return {
        "message": "Profile picture uploaded successfully"
    }
# GET PROFILE PICTURE
@router.get("/profile-picture")
def get_profile_picture(
    current_user: dict = Depends(get_current_user)
):

    # Get profile picture from the logged-in user's document
    image_data = current_user.get("profile_picture")

    if not image_data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile picture not found"
        )

    # Get image content type
    image_type = current_user.get(
        "profile_picture_type",
        "image/jpeg"
    )

    # Return image to frontend
    return Response(
        content=bytes(image_data),
        media_type=image_type
    )
# DELETE PROFILE PICTURE
@router.delete("/profile-picture")
def delete_profile_picture(
    current_user: dict = Depends(get_current_user)
):

    # Remove profile picture from the logged-in user's document
    result = users_collection.update_one(
        {"_id": current_user["_id"]},
        {
            "$unset": {
                "profile_picture": "",
                "profile_picture_type": ""
            }
        }
    )

    return {
        "message": "Profile picture removed successfully"
    }