
from fastapi import APIRouter, HTTPException, Depends, status
from bson import ObjectId

from app.database import categories_collection, tasks_collection
from app.schemas.category_schema import CategoryCreate, CategoryUpdate
from app.utils.auth import get_current_user


router = APIRouter(
    prefix="/categories",
    tags=["Categories"]
)


# CREATE CATEGORY
@router.post("/")
def create_category(
    category: CategoryCreate,
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["_id"]

    # Check whether this user already has this category
    existing_category = categories_collection.find_one({
        "name": category.name,
        "user_id": user_id
    })

    if existing_category:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Category already exists"
        )

    # Prepare category data
    category_data = category.model_dump()
    category_data["user_id"] = user_id

    # Save category in MongoDB
    result = categories_collection.insert_one(category_data)

    created_category = categories_collection.find_one({
    "_id": result.inserted_id
})

    created_category["_id"] = str(created_category["_id"])
    created_category["user_id"] = str(created_category["user_id"])

    return {
    "message": "Category created successfully",
    "category": created_category
}


# GET ALL CATEGORIES
@router.get("/")
def get_categories(
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["_id"]

    # Fetch only this user's categories
    categories = list(
        categories_collection.find({"user_id": user_id})
    )

    for category in categories:
        category["_id"] = str(category["_id"])
        category["user_id"] = str(category["user_id"])

    return categories


# UPDATE CATEGORY
@router.put("/{category_id}")
def update_category(
    category_id: str,
    category: CategoryUpdate,
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["_id"]

    if not ObjectId.is_valid(category_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid category ID"
        )

    category_object_id = ObjectId(category_id)

    # Check whether this category belongs to this user
    existing_category = categories_collection.find_one({
        "_id": category_object_id,
        "user_id": user_id
    })

    if not existing_category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found"
        )

    # Prevent duplicate category names for this user
    duplicate_category = categories_collection.find_one({
        "name": category.name,
        "user_id": user_id,
        "_id": {"$ne": category_object_id}
    })

    if duplicate_category:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Category name already exists"
        )

    categories_collection.update_one(
        {
            "_id": category_object_id,
            "user_id": user_id
        },
        {
            "$set": category.model_dump()
        }
    )

    return {"message": "Category updated successfully"}


# DELETE CATEGORY
@router.delete("/{category_id}")
def delete_category(
    category_id: str,
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["_id"]

    if not ObjectId.is_valid(category_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid category ID"
        )

    category = {"_id": ObjectId(category_id), "user_id": user_id}

    if categories_collection.find_one(category):
        used = tasks_collection.count_documents({"category_id": category["_id"]})

        if used:
            noun = "task uses" if used == 1 else "tasks use"
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{used} {noun} this category. Change their category first."
            )

    result = categories_collection.delete_one(category)

    if result.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found"
        )

    return {"message": "Category deleted successfully"}
