"""Comments, history, files, subtask assignment, the bell and reminder choices."""

from datetime import datetime, timezone

import pytest

from app import database
from app.services import file_service, notification_service
from test_team_tasks import mailbox, my_ids, new_task, setup  # noqa: F401
from test_teams import join


@pytest.fixture
def work(client, alice, bob, setup):
    """alice manages, bob does the task, carol is a teammate."""
    team, carol = setup
    join(client, team, alice, carol, "carol")
    database.inbox_collection.delete_many({})
    return team, carol, new_task(client, team, alice, bob)


def bell(client, user):
    return client.get("/notifications", headers=user.headers).json()


def test_comments(client, alice, bob, work):
    _, carol, task = work
    url = f"/tasks/{task}/comments"

    assert client.post(url, json={"text": " Started "}, headers=bob.headers).status_code == 200
    assert client.post(url, json={"text": "  "}, headers=bob.headers).status_code == 422
    assert client.post(url, json={"text": "Hi"}, headers=carol.headers).status_code == 403

    seen = client.get(url, headers=carol.headers).json()
    assert [(c["name"], c["text"]) for c in seen["items"]] == [("bob", "Started")]
    assert seen["can_post"] is False
    assert "commented" in bell(client, alice)["items"][0]["text"]

    comment = seen["items"][0]["_id"]
    assert client.delete(f"{url}/{comment}", headers=alice.headers).status_code == 404
    assert client.delete(f"{url}/{comment}", headers=bob.headers).status_code == 200


def test_activity_history(client, alice, bob, work):
    _, carol, task = work
    client.put(f"/tasks/{task}", data={"status_value": "In Progress"}, headers=bob.headers)

    entries = client.get(f"/tasks/{task}/activity", headers=carol.headers).json()
    assert [(e["name"], e["text"]) for e in entries] == [
        ("bob", "changed status to In Progress"),
        ("alice", "assigned the task to bob"),
    ]


def test_bell_is_private_and_can_be_read(client, alice, bob, work):
    _, carol, task = work

    assert bell(client, bob)["unread"] == 1
    assert bell(client, alice)["unread"] == 0
    item = bell(client, bob)["items"][0]
    assert item["task_id"] == task and item["created_at"].endswith("+00:00")

    client.post("/notifications/read", json={"id": item["_id"]}, headers=carol.headers)
    assert bell(client, bob)["unread"] == 1
    client.post("/notifications/read", json={}, headers=bob.headers)
    assert bell(client, bob)["unread"] == 0


def test_subtask_given_to_a_teammate(client, alice, bob, work):
    team, carol, task = work
    url = f"/tasks/{task}/subtasks"
    members = client.get(url, headers=alice.headers).json()["members"]
    ids = {m["name"]: m["user_id"] for m in members}

    # only a manager gives subtasks to people
    assert client.post(url, json={"title": "No", "assignee_id": ids["carol"]}, headers=bob.headers).status_code == 403
    client.post(url, json={"title": "Mine", "assignee_id": ids["carol"]}, headers=alice.headers)
    client.post(url, json={"title": "Other"}, headers=alice.headers)
    mine, other = client.get(url, headers=carol.headers).json()["items"]
    assert (mine["assignee_name"], mine["can_change"], other["can_change"]) == ("carol", True, False)

    assert client.put(f"{url}/{mine['_id']}", json={"status": "In Progress"}, headers=carol.headers).status_code == 200
    assert client.put(f"{url}/{mine['_id']}", json={"title": "Renamed"}, headers=carol.headers).status_code == 403
    assert client.put(f"{url}/{other['_id']}", json={"done": True}, headers=carol.headers).status_code == 403
    assert client.post(url, json={"title": "More"}, headers=carol.headers).status_code == 403
    assert client.post(f"/tasks/{task}/comments", json={"text": "On it"}, headers=carol.headers).status_code == 200

    # she sees the task in My Tasks, but only to read it
    row = client.get("/tasks/", headers=carol.headers).json()[0]
    assert (row["_id"], row["can_change_status"]) == (task, False)
    assert client.put(f"/tasks/{task}", data={"status_value": "Completed"}, headers=carol.headers).status_code == 403
    assert client.get("/tasks/", headers=bob.headers).json()[0]["can_change_status"] is True
    assert any("subtask" in n["text"] for n in bell(client, carol)["items"])

    client.delete(f"/teams/{team}/members/{ids['carol']}", headers=alice.headers)
    assert client.get("/tasks/", headers=carol.headers).json() == []
    assert client.get(url, headers=alice.headers).json()["items"][0]["assignee_id"] is None


def test_teammate_files(client, alice, bob, work, monkeypatch):
    _, carol, task = work

    def fake_save(file, task_id):
        return {
            "original_name": file.filename,
            "stored_name": "abc.txt",
            "file_path": "x",
            "cloudinary_url": "https://secret",
            "public_id": "p",
        }

    monkeypatch.setattr(file_service, "save_task_file", fake_save)
    url = f"/tasks/{task}/files"
    upload = {"files": ("work.txt", b"done", "text/plain")}

    assert client.post(url, files=upload, headers=carol.headers).status_code == 403
    assert client.post(url, files=upload, headers=bob.headers).status_code == 200

    saved = client.get(f"/tasks/{task}", headers=bob.headers).json()["attachments"][0]
    assert saved["uploaded_by_name"] == "bob"
    assert "cloudinary_url" not in saved
    assert "added the file work.txt" in client.get(f"/tasks/{task}/activity", headers=alice.headers).json()[0]["text"]

    # the manager's own files are not the member's to remove
    database.tasks_collection.update_one(
        {"attachments.stored_name": "abc.txt"},
        {"$push": {"attachments": {"stored_name": "boss.txt", "original_name": "boss.txt"}}},
    )
    assert client.delete(url + "/boss.txt", headers=bob.headers).status_code == 403
    assert client.delete(url + "/abc.txt", headers=bob.headers).status_code == 200


def test_deleting_a_task_removes_its_history(client, alice, bob, work):
    _, _, task = work
    client.post(f"/tasks/{task}/comments", json={"text": "Hi"}, headers=bob.headers)
    client.delete(f"/tasks/{task}", headers=alice.headers)

    assert database.comments_collection.count_documents({}) == 0
    assert database.activity_collection.count_documents({}) == 0
    assert "deleted" in bell(client, bob)["items"][0]["text"]


def test_chosen_reminder_time(client, alice, bob, work, mailbox):
    _, _, task = work
    database.inbox_collection.delete_many({})
    prefs = {"reminder_days": [3], "reminder_hour": 14}
    assert client.put("/settings/notifications", json=prefs, headers=bob.headers).status_code == 200
    assert client.put("/settings/notifications", json={"reminder_days": [5]}, headers=bob.headers).status_code == 422

    def at(day, hour_utc):
        notification_service.queue_reminders(
            datetime(2027, 1, day, hour_utc, 0, tzinfo=timezone.utc)
        )
        return [n["text"] for n in bell(client, bob)["items"]]

    # due 10 January; India is UTC+5:30
    assert at(7, 7) == []
    assert at(7, 9) == ['Reminder: "Draw logo" is due in 3 days']
    assert len(at(7, 10)) == 1
    assert len(at(9, 9)) == 1
