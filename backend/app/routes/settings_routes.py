
from fastapi import APIRouter, HTTPException, status, Depends
from app.database import users_collection
from app.utils.auth import get_current_user
from app.utils.accounts import find_by_email, normalize_email
from app.utils.jwt_handler import create_access_token
from app.schemas.user_schema import password_problem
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

    current_password = update_data.pop("current_password", None)

    if "email" in update_data:
        email = normalize_email(update_data["email"])

        if email == current_user["email"].lower():
            del update_data["email"]
        else:
            if not current_password or not verify_password(
                current_password, current_user["password"]
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Enter your current password to change the email"
                )

            if find_by_email(email, exclude_id=current_user["_id"]):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Email already registered"
                )

            update_data["email"] = email

    if not update_data:
        return {
            "message": "Profile updated successfully",
            "user": {
                "name": current_user["name"],
                "email": current_user["email"]
            }
        }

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

    problem = password_problem(password_data.new_password)

    if problem:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=problem
        )

    new_hashed_password = hash_password(
        password_data.new_password
    )

    users_collection.update_one(
        {"_id": current_user["_id"]},
        {
            "$set": {"password": new_hashed_password},
            "$inc": {"token_version": 1}
        }
    )

    return {
        "message": "Password changed successfully",
        # This browser stays logged in; other logins end
        "access_token": create_access_token({
            "sub": str(current_user["_id"]),
            "ver": user.get("token_version", 0) + 1
        })
    }


