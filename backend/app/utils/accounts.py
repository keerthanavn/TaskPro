"""Email addresses are matched without caring about capital letters."""

import re

from app.database import users_collection


def normalize_email(email):
    return str(email).strip().lower()


def find_by_email(email, exclude_id=None):
    """Every account with this address, an exact match first.

    Older accounts may differ only in capital letters, so there can be two.
    """
    email = str(email).strip()
    query = {"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}}

    if exclude_id:
        query["_id"] = {"$ne": exclude_id}

    return sorted(users_collection.find(query), key=lambda u: u["email"] != email)
