"""Save every database collection to JSON files.

Run from the backend folder:   python -m scripts.backup
The files hold password hashes and private data. Keep them safe and never
commit them. Uploaded files are not included (Cloudinary keeps those).
"""

from datetime import datetime, timezone
from pathlib import Path

from bson import json_util

from app.database import db


def backup(folder=None):
    folder = Path(folder or f"backups/{datetime.now():%Y-%m-%d_%H%M%S}")
    folder.mkdir(parents=True, exist_ok=True)

    for name in db.list_collection_names():
        documents = list(db[name].find())
        (folder / f"{name}.json").write_text(
            json_util.dumps(documents), encoding="utf-8"
        )
        print(f"{name}: {len(documents)}")

    # The admin panel shows this time
    db["app_settings"].update_one(
        {"_id": "backup"}, {"$set": {"at": datetime.now(timezone.utc)}}, upsert=True
    )

    print(f"Saved to {folder.resolve()}")
    return folder


if __name__ == "__main__":
    backup()
