
from fastapi import APIRouter, HTTPException, Request, status

from app.schemas.user_schema import UserLogin
from app.utils import login_limit
from app.utils.accounts import find_by_email, normalize_email
from app.utils.security import verify_password
from app.utils.jwt_handler import create_access_token


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"]
)


@router.post("/login")
def login_user(user: UserLogin, request: Request):

    email = normalize_email(user.email)
    address = request.client.host if request.client else "unknown"
    login_limit.check(email, address)

    # Find the account whose password matches
    db_user = next(
        (
            account for account in find_by_email(user.email)
            if verify_password(user.password, account["password"])
        ),
        None
    )

    if not db_user:
        login_limit.failed(email, address)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    login_limit.succeeded(email, address)

    # Generate JWT token
    access_token = create_access_token({
        "sub": str(db_user["_id"]),
        "ver": db_user.get("token_version", 0)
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
