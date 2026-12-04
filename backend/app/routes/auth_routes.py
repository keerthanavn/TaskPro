
from fastapi import APIRouter, HTTPException, status

from app.schemas.user_schema import UserLogin
from app.database import users_collection
from app.utils.security import verify_password
from app.utils.jwt_handler import create_access_token


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


@router.post("/login")
def login_user(user: UserLogin):

    # Find user by email
    db_user = users_collection.find_one({"email": user.email})

    # Check email and password
    if not db_user or not verify_password(
        user.password,
        db_user["password"]
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    # Generate JWT token
    access_token = create_access_token({
        "sub": str(db_user["_id"])
    })

    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
         "name": db_user["name"],
         "email": db_user["email"]
    }
    }
