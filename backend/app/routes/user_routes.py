
from fastapi import APIRouter, HTTPException, status, Depends

from app.database import users_collection

from app.schemas.user_schema import (
    UserCreate,
    UserUpdate,
    UserPasswordUpdate
)

from app.utils.security import hash_password, verify_password
from app.utils.auth import get_current_user


router = APIRouter(
    prefix="/users",
    tags=["Users"]
)


# REGISTER USER
@router.post("/register")
def register_user(user: UserCreate):

    # Check whether email already exists
    existing_user = users_collection.find_one(
        {"email": user.email}
    )

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    # Hash the password
    hashed_password = hash_password(user.password)

    # Prepare user data
    user_data = {
        "name": user.name,
        "email": user.email,
        "password": hashed_password
    }

    # Save user in MongoDB
    users_collection.insert_one(user_data)

    return {
        "message": "User registered successfully"
    }


# UPDATE USER PROFILE
@router.put("/profile")
def update_profile(
    user: UserUpdate,
    current_user: dict = Depends(get_current_user)
):

    # Get only the fields provided by the user
    update_data = user.model_dump(
        exclude_unset=True,
        exclude_none=True
    )

    if not update_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No fields provided for update"
        )

    # Check whether email already belongs to another user
    if "email" in update_data:

        existing_user = users_collection.find_one({
            "email": update_data["email"],
            "_id": {"$ne": current_user["_id"]}
        })

        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered"
            )

    # Update user details in MongoDB
    users_collection.update_one(
        {"_id": current_user["_id"]},
        {"$set": update_data}
    )

    return {
        "message": "Profile updated successfully"
    }


# CHANGE PASSWORD
@router.put("/change-password")
def change_password(
    user: UserPasswordUpdate,
    current_user: dict = Depends(get_current_user)
):

    # Verify current password
    if not verify_password(
        user.current_password,
        current_user["password"]
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect"
        )

    # Hash the new password
    hashed_password = hash_password(user.new_password)

    # Update password in MongoDB
    users_collection.update_one(
        {"_id": current_user["_id"]},
        {"$set": {"password": hashed_password}}
    )

    return {
        "message": "Password updated successfully"
    }
