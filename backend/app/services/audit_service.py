"""Records what admins did. Records are only added, never edited."""

from datetime import datetime, timezone

from app.database import audit_events_collection


def record(actor, action, target="", result="Done"):
    """Never put passwords, codes or tokens in any of these texts."""
    audit_events_collection.insert_one(
        {
            "actor_id": actor["_id"] if actor else None,
            "actor": actor.get("name", "") if actor else "System",
            "action": action,
            "target": target,
            "result": result,
            "at": datetime.now(timezone.utc),
        }
    )
