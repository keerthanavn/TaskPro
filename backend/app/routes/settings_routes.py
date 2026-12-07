
from fastapi import APIRouter, HTTPException, status, Depends
from app.database import users_collection
from app.utils.auth import get_current_user
from app.utils.security import hash_password, verify_password
from app.schemas.settings_schema import (
    ProfileUpdate,
    PasswordChange
)

router = APIRouter(
    prefix="/settings",
    tags=["Settings"]
)
# Get Profile
@router.get("/profile")
def get_profile(
    current_user: dict = Depends(get_current_user)
):
    user = users_collection.find_one(
        {"_id": current_user["_id"]}
    )

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    return {
        "name": user["name"],
        "email": user["email"]
    }


# Update Profile
@router.put("/profile")
def update_profile(
    profile: ProfileUpdate,
    current_user: dict = Depends(get_current_user)
):
    update_data = profile.model_dump(
        exclude_unset=True
    )

    if not update_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No update data provided"
        )

    for key, value in update_data.items():
        if value is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{key} cannot be empty"
            )

    if "email" in update_data:
        existing_user = users_collection.find_one({
            "email": str(update_data["email"]),
            "_id": {"$ne": current_user["_id"]}
        })

        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered"
            )

        update_data["email"] = str(update_data["email"])

    result = users_collection.update_one(
        {"_id": current_user["_id"]},
        {"$set": update_data}
    )

    if result.matched_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    updated_user = users_collection.find_one(
        {"_id": current_user["_id"]}
    )

    return {
        "message": "Profile updated successfully",
        "user": {
            "name": updated_user["name"],
            "email": updated_user["email"]
        }
    }


# Change Password
@router.put("/change-password")
def change_password(
    password_data: PasswordChange,
    current_user: dict = Depends(get_current_user)
):
    user = users_collection.find_one(
        {"_id": current_user["_id"]}
    )

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    if not verify_password(
        password_data.current_password,
        user["password"]
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect"
        )

    if password_data.new_password != password_data.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New passwords do not match"
        )

    if password_data.current_password == password_data.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from current password"
        )

    new_hashed_password = hash_password(
        password_data.new_password
    )

    users_collection.update_one(
        {"_id": current_user["_id"]},
        {"$set": {"password": new_hashed_password}}
    )

    return {
        "message": "Password changed successfully"
    }


