
from pydantic import BaseModel, Field


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=30)
    color: str = "#8B6FD6"


class CategoryUpdate(BaseModel):
    name: str = Field(..., min_length=2, max_length=30)
    color: str = "#8B6FD6"
