

from pydantic import BaseModel, EmailStr, Field, field_validator


def password_problem(value):
    """Why a new password is too weak, or None when it is fine."""
    if len(value) < 8:
        return "Password must have at least 8 characters"

    if not any(char.isupper() for char in value):
        return "Password must contain an uppercase letter"

    if not any(char.islower() for char in value):
        return "Password must contain a lowercase letter"

    if not any(char.isdigit() for char in value):
        return "Password must contain a number"

    if not any(not char.isalnum() for char in value):
        return "Password must contain a special character"

    return None


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=50)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value):
        problem = password_problem(value)

        if problem:
            raise ValueError(problem)

        return value


class UserLogin(BaseModel):
    email: EmailStr
    password: str
class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2)
    email: EmailStr | None = None
class UserPasswordUpdate(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


class ForgotPassword(BaseModel):
    email: EmailStr


class ResetPassword(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=8, max_length=128)
