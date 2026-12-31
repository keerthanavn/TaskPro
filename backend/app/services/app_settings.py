"""Switches and limits that a Super Admin can change while the app runs."""

from datetime import datetime, timezone

from app.database import app_settings_collection, usage_events_collection

DEFAULTS = {
    "signups": True,
    "ai_enabled": True,
    "max_upload_mb": 10,
    "banner_on": False,
    "banner_text": "",
    "banner_id": 0,
}


def get():
    saved = app_settings_collection.find_one({"_id": "app"}) or {}
    return {key: saved.get(key, value) for key, value in DEFAULTS.items()}


def save(changes):
    app_settings_collection.update_one({"_id": "app"}, {"$set": changes}, upsert=True)


def use_ai(user, feature):
    """Refuse when AI is switched off, otherwise count the use (never the text)."""
    from fastapi import HTTPException

    if not get()["ai_enabled"]:
        raise HTTPException(403, "AI features are switched off by the administrator")

    usage_events_collection.insert_one(
        {"user_id": user["_id"], "feature": feature, "at": datetime.now(timezone.utc)}
    )
