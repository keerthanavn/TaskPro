"""Tests run against an in-memory database and a stand-in for the AI.

No real MongoDB, AI key or network is used.
    pip install pytest mongomock httpx
    python -m pytest tests     (from the backend folder)
"""

import os
import sys

import mongomock
import pymongo
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Set before the app is imported so that a real .env cannot take over
os.environ["MONGO_URI"] = "mongodb://test.invalid"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-that-is-long-enough-123456"
os.environ["JWT_ALGORITHM"] = "HS256"
pymongo.MongoClient = mongomock.MongoClient
# Tests must never send real email, even if .env has mail settings
for name in (
    "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM",
    "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "TOKEN_ENCRYPTION_KEY",
):
    os.environ[name] = ""

from fastapi.testclient import TestClient  # noqa: E402

from app import database  # noqa: E402
from app.main import app  # noqa: E402
from app.services import ai_client  # noqa: E402
from app.utils import login_limit, rate_limit  # noqa: E402
from app.utils.jwt_handler import create_access_token  # noqa: E402


class FakeAI:
    """Returns whatever the test queued, checked against the requested schema."""

    def __init__(self):
        self.reply = None
        self.prompts = []

    def __call__(self, system, prompt, schema):
        self.prompts.append(prompt)

        if isinstance(self.reply, Exception):
            raise self.reply

        return schema.model_validate(self.reply)


@pytest.fixture(autouse=True)
def clean_database():
    for collection in (
        database.users_collection,
        database.tasks_collection,
        database.categories_collection,
        database.teams_collection,
        database.team_members_collection,
        database.notifications_collection,
        database.google_accounts_collection,
        database.oauth_states_collection,
        database.calendar_events_collection,
        database.comments_collection,
        database.activity_collection,
        database.inbox_collection,
    ):
        collection.delete_many({})


@pytest.fixture
def ai(monkeypatch):
    fake = FakeAI()
    monkeypatch.setattr(ai_client, "generate", fake)
    return fake


@pytest.fixture
def client():
    return TestClient(app)


class User:
    def __init__(self, name):
        self.id = database.users_collection.insert_one(
            {"name": name, "email": f"{name}@example.com"}
        ).inserted_id
        self.headers = {
            "Authorization": "Bearer " + create_access_token({"sub": str(self.id)})
        }
        self.study = database.categories_collection.insert_one(
            {"name": "Study", "user_id": self.id}
        ).inserted_id

    def task(self, title, due="2026-12-29", status="Pending", priority="Medium", **extra):
        document = {
            "title": title,
            "description": "",
            "category_id": self.study,
            "due_date": due,
            "status": status,
            "priority": priority,
            "user_id": self.id,
            "attachments": [],
            **extra,
        }
        return str(database.tasks_collection.insert_one(document).inserted_id)


@pytest.fixture
def alice():
    return User("alice")


@pytest.fixture
def bob():
    return User("bob")


@pytest.fixture(autouse=True)
def fresh_limits():
    login_limit.reset()
    rate_limit.reset()
    database.revoked_tokens_collection.delete_many({})


@pytest.fixture(autouse=True)
def no_cloud_deletes(monkeypatch):
    """Records what would be removed from Cloudinary."""
    removed = []
    monkeypatch.setattr(
        "cloudinary.uploader.destroy", lambda public_id, **options: removed.append(public_id)
    )
    return removed
