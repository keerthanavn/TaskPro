
import os
import uuid
import jwt

from datetime import datetime, timedelta, timezone
from dotenv import load_dotenv

load_dotenv()

SECRET_KEY = os.getenv("JWT_SECRET_KEY")
ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")


def create_access_token(data: dict):

    # Copy the user data
    to_encode = data.copy()

    # Set token expiration time
    expire = datetime.now(timezone.utc) + timedelta(hours=24)

    to_encode.update({"exp": expire, "jti": uuid.uuid4().hex})

    # Generate JWT token
    encoded_jwt = jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM
    )

    return encoded_jwt
