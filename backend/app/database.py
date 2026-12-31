
import logging
import os
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI")

client = MongoClient(MONGO_URI)

db = client["TaskProDB"]

users_collection = db["users"]
tasks_collection = db["tasks"]
categories_collection = db["categories"]
teams_collection = db["teams"]
team_members_collection = db["team_members"]
notifications_collection = db["notifications"]
google_accounts_collection = db["google_accounts"]
oauth_states_collection = db["oauth_states"]
calendar_events_collection = db["calendar_events"]
comments_collection = db["task_comments"]
activity_collection = db["task_activity"]
# Notifications shown under the bell (notifications_collection is the email queue)
inbox_collection = db["inbox"]
# Logins ended by Logout, kept until they would have expired anyway
revoked_tokens_collection = db["revoked_tokens"]


# Admin panel
audit_events_collection = db["audit_events"]
login_events_collection = db["login_events"]
login_failures_collection = db["login_failures"]
usage_events_collection = db["usage_events"]
app_settings_collection = db["app_settings"]


def ensure_indexes():
    """Create indexes. This never changes or removes saved documents."""
    wanted = [
        (team_members_collection, [("team_id", 1), ("user_id", 1)], {"unique": True}),
        (team_members_collection, [("user_id", 1), ("status", 1)], {}),
        (users_collection, [("email", 1)], {"unique": True}),
        (tasks_collection, [("assignee_id", 1), ("status", 1)], {}),
        (tasks_collection, [("team_id", 1), ("assignee_id", 1)], {}),
        (notifications_collection, [("dedupe_key", 1)], {"unique": True}),
        (notifications_collection, [("status", 1)], {}),
        (tasks_collection, [("parent_task_id", 1)], {}),
        (tasks_collection, [("due_date", 1)], {}),
        (google_accounts_collection, [("user_id", 1)], {"unique": True}),
        (oauth_states_collection, [("state_hash", 1)], {"unique": True}),
        (oauth_states_collection, [("expires_at", 1)], {"expireAfterSeconds": 0}),
        (calendar_events_collection, [("user_id", 1), ("task_id", 1)], {"unique": True}),
        (comments_collection, [("task_id", 1)], {}),
        (activity_collection, [("task_id", 1)], {}),
        (inbox_collection, [("user_id", 1), ("read", 1)], {}),
        (tasks_collection, [("assignee_id", 1), ("parent_task_id", 1)], {}),
        (tasks_collection, [("user_id", 1)], {}),
        (categories_collection, [("user_id", 1)], {}),
        (users_collection, [("reset_token_hash", 1)], {"sparse": True}),
        (revoked_tokens_collection, [("jti", 1)], {"unique": True}),
        (revoked_tokens_collection, [("expires_at", 1)], {"expireAfterSeconds": 0}),
        # These records remove themselves when they are old
        (audit_events_collection, [("at", 1)], {"expireAfterSeconds": 365 * 86400}),
        (login_events_collection, [("at", 1)], {"expireAfterSeconds": 90 * 86400}),
        (usage_events_collection, [("at", 1)], {"expireAfterSeconds": 90 * 86400}),
        (login_failures_collection, [("at", 1)], {"expireAfterSeconds": 900}),
        (login_failures_collection, [("email", 1)], {}),
    ]

    for collection, keys, options in wanted:
        try:
            collection.create_index(keys, **options)
        except Exception as error:
            logging.getLogger(__name__).warning(
                "Could not create an index on %s (%s)",
                collection.name,
                type(error).__name__,
            )
