from pydantic import BaseModel, Field, field_validator


class CommentCreate(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)

    @field_validator("text", mode="before")
    @classmethod
    def strip_text(cls, value):
        return value.strip() if isinstance(value, str) else value
