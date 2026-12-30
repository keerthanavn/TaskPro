"""Put a backup back. It only fills empty collections and never deletes data.

Run from the backend folder:   python -m scripts.restore backups/<folder>
"""

import sys
from pathlib import Path

from bson import json_util

from app.database import db, ensure_indexes


def restore(folder):
    files = sorted(Path(folder).glob("*.json"))

    if not files:
        raise SystemExit("No backup files in that folder")

    for file in files:
        documents = json_util.loads(file.read_text(encoding="utf-8"))

        if db[file.stem].estimated_document_count():
            print(f"{file.stem}: skipped, it already has data")
        elif documents:
            db[file.stem].insert_many(documents)
            print(f"{file.stem}: restored {len(documents)}")

    ensure_indexes()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python -m scripts.restore backups/<folder>")

    restore(sys.argv[1])
