import pytest

from app import database
from app.services import email_service
from test_teams import invite, join, make_team


@pytest.fixture
def setup(client, alice, bob):
    """alice manages a team, bob is a member, carol is a stranger."""
    from conftest import User

    carol = User("carol")
    team = make_team(client, alice)
    join(client, team, alice, bob, "bob")
    return team, carol


def new_task(client, team, manager, assignee=None, **extra):
    response = client.post(
        f"/teams/{team}/tasks",
        json={
            "title": "Draw logo",
            "category_id": str(manager.study),
            "due_date": "2027-01-10",
            "assignee_id": str(assignee.id) if assignee else None,
            **extra,
        },
        headers=manager.headers,
    )
    assert response.status_code == 200, response.text
    return response.json()["task_id"]


def my_ids(client, user):
    return [t["_id"] for t in client.get("/tasks/", headers=user.headers).json()]


def test_assigned_task_moves_to_the_member(client, alice, bob, setup):
    team, _ = setup
    task = new_task(client, team, alice, bob)

    assert my_ids(client, bob) == [task]
    assert my_ids(client, alice) == []
    details = client.get(f"/tasks/{task}", headers=bob.headers).json()
    assert details["access"] == "assignee"
    assert details["category_name"] == "Study"
    assert details["assigned_by_name"] == "alice"


def test_member_changes_status_only(client, alice, bob, setup):
    team, _ = setup
    task = new_task(client, team, alice, bob)
    url = f"/tasks/{task}"
    h = bob.headers

    assert client.put(url, data={"status_value": "In Progress"}, headers=h).status_code == 200
    assert client.put(url, data={"title": "Changed"}, headers=h).status_code == 403
    assert client.put(url, data={"status_value": "Completed", "due_date": "2027-02-01"}, headers=h).status_code == 403
    assert client.delete(url, headers=h).status_code == 403
    assert client.get(url + "/edit", headers=h).status_code == 403
    assert client.put(url + "/cancel", json={"cancelled": True}, headers=h).status_code == 403
    assert client.put(url + "/assignment", json={"team_id": team}, headers=h).status_code == 403
    assert client.get(url, headers=alice.headers).json()["status"] == "In Progress"


def test_stranger_sees_nothing_and_teammate_only_views(client, alice, bob, setup):
    team, carol = setup
    task = new_task(client, team, alice)
    url = f"/tasks/{task}"
    h = carol.headers

    assert client.get(url, headers=h).status_code == 404
    assert client.put(url, data={"status_value": "Completed"}, headers=h).status_code == 404
    assert client.delete(url, headers=h).status_code == 404
    assert client.get(url + "/subtasks", headers=h).status_code == 404
    assert client.get(f"/teams/{team}/tasks", headers=h).status_code == 404

    # bob is in the team but the task is not his
    h = bob.headers
    assert client.get(url, headers=h).json()["access"] == "viewer"
    assert client.put(url, data={"status_value": "Completed"}, headers=h).status_code == 403
    assert client.delete(url, headers=h).status_code == 403
    assert client.put(url + "/assignment", json={"team_id": team}, headers=h).status_code == 403
    assert client.post(url + "/subtasks", json={"title": "Sneaky"}, headers=h).status_code == 403
    assert len(client.get(f"/teams/{team}/tasks", headers=h).json()) == 1
    assert my_ids(client, bob) == []
    assert client.get(f"/teams/{team}/progress", headers=h).status_code == 403


def test_personal_tasks_stay_private(client, alice, bob, setup):
    task = alice.task("Private")
    assert client.get(f"/tasks/{task}", headers=bob.headers).status_code == 404
    assert my_ids(client, alice) == [task]


def test_assign_existing_task_and_reassign(client, alice, bob, setup):
    team, carol = setup
    task = alice.task("Old task")
    url = f"/tasks/{task}/assignment"

    def assign(who):
        return client.put(url, json={"team_id": team, "assignee_id": who}, headers=alice.headers)

    assert assign(str(carol.id)).status_code == 400
    assert assign(str(bob.id)).status_code == 200
    assert my_ids(client, bob) == [task]
    assert assign(None).status_code == 200
    assert my_ids(client, bob) == []
    assert database.tasks_collection.count_documents({}) == 1


def test_cannot_assign_into_a_team_you_do_not_manage(client, alice, bob, setup):
    team, _ = setup
    task = bob.task("Bob's own")
    response = client.put(f"/tasks/{task}/assignment", json={"team_id": team}, headers=bob.headers)
    assert response.status_code == 403


def test_attachment_links_are_hidden_from_members(client, alice, bob, setup):
    team, _ = setup
    task = alice.task(
        "With file",
        attachments=[{"stored_name": "a.txt", "original_name": "a.txt", "file_path": "x", "cloudinary_url": "https://secret", "public_id": "p"}],
    )
    client.put(f"/tasks/{task}/assignment", json={"team_id": team, "assignee_id": str(bob.id)}, headers=alice.headers)

    seen = client.get(f"/tasks/{task}", headers=bob.headers).json()["attachments"][0]
    assert seen == {"stored_name": "a.txt", "original_name": "a.txt"}

    client.put(f"/tasks/{task}", data={"status_value": "Completed"}, headers=bob.headers)
    saved = database.tasks_collection.find_one({})
    assert saved["attachments"][0]["cloudinary_url"] == "https://secret"
    assert saved["completed_at"]


def test_cancel_and_restore(client, alice, bob, setup):
    team, _ = setup
    task = new_task(client, team, alice, bob)
    url = f"/tasks/{task}/cancel"

    assert client.put(url, json={"cancelled": True}, headers=alice.headers).status_code == 200
    assert my_ids(client, bob) == []
    assert client.put(f"/tasks/{task}", data={"status_value": "Completed"}, headers=bob.headers).status_code == 400
    assert client.get(f"/teams/{team}/tasks", headers=alice.headers).json()[0]["cancelled"] is True
    client.put(url, json={"cancelled": False}, headers=alice.headers)
    assert my_ids(client, bob) == [task]


def test_progress_numbers_add_up(client, alice, bob, setup):
    team, _ = setup
    new_task(client, team, alice, bob, due_date="2026-12-01")
    done = new_task(client, team, alice, bob)
    new_task(client, team, alice)
    client.put(f"/tasks/{done}", data={"status_value": "Completed"}, headers=bob.headers)

    body = client.get(f"/teams/{team}/progress?today=2026-12-30", headers=alice.headers).json()
    assert body["team"] == {"total": 3, "completed": 1, "in_progress": 0, "pending": 1, "overdue": 1}
    assert body["unassigned"] == 1
    bob_row = next(m for m in body["members"] if m["name"] == "bob")
    assert (bob_row["total"], bob_row["completed"], bob_row["overdue"]) == (2, 1, 1)


def test_removed_member_loses_tasks(client, alice, bob, setup):
    team, _ = setup
    task = new_task(client, team, alice, bob)
    client.delete(f"/teams/{team}/members/{bob.id}", headers=alice.headers)

    assert my_ids(client, bob) == []
    assert client.get(f"/tasks/{task}", headers=bob.headers).status_code == 404
    assert client.get(f"/teams/{team}/tasks", headers=alice.headers).json()[0]["assignee_id"] is None


def test_deleted_team_returns_tasks_to_creator(client, alice, bob, setup):
    team, _ = setup
    task = new_task(client, team, alice, bob)
    client.delete(f"/teams/{team}", headers=alice.headers)

    assert my_ids(client, alice) == [task]
    assert my_ids(client, bob) == []


def test_second_manager_cannot_change_creators_category(client, alice, bob, setup):
    team, _ = setup
    task = new_task(client, team, alice)
    client.put(f"/teams/{team}/members/{bob.id}", json={"role": "manager"}, headers=alice.headers)
    url = f"/tasks/{task}"

    assert client.put(url, data={"category_id": str(alice.study), "title": "New name"}, headers=bob.headers).status_code == 200
    assert client.put(url, data={"category_id": str(bob.study)}, headers=bob.headers).status_code == 404


@pytest.fixture
def mailbox(monkeypatch):
    sent = []
    monkeypatch.setattr(email_service, "is_configured", lambda: True)
    monkeypatch.setattr(email_service, "send_email", lambda *a, **k: sent.append((a, k)))
    return sent


def test_invitation_email_is_sent_once(client, alice, bob, mailbox):
    from app.services import notification_service

    team = make_team(client, alice)
    response = invite(client, team, alice, "bob@example.com")
    assert response.json()["email_queued"] is True
    notification_service.deliver_pending()

    assert len(mailbox) == 1
    (to, subject, body), extra = mailbox[0]
    assert to == "bob@example.com"
    assert "alice invited you" in subject and "/teams" in body
    assert extra["reply_to"] == "alice@example.com"


def test_failed_email_keeps_the_invitation_and_retries(client, alice, bob, mailbox, monkeypatch):
    from app.services import notification_service

    def broken(*args, **kwargs):
        raise OSError("no network")

    monkeypatch.setattr(email_service, "send_email", broken)
    team = make_team(client, alice)

    assert invite(client, team, alice, "bob@example.com").status_code == 200
    assert database.notifications_collection.find_one({})["status"] == "pending"

    for _ in range(6):
        notification_service.deliver_pending()

    job = database.notifications_collection.find_one({})
    assert (job["status"], job["attempts"]) == ("failed", 5)


def test_invite_works_without_mail_settings(client, alice, bob):
    team = make_team(client, alice)
    response = invite(client, team, alice, "bob@example.com")

    assert response.json()["email_queued"] is False
    assert database.notifications_collection.find_one({})["status"] == "skipped"


def test_message_is_built_for_smtp(monkeypatch):
    sent = []

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            sent.append((host, port))

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self):
            sent.append("tls")

        def login(self, user, password):
            sent.append(user)

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setattr(email_service.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("SMTP_USER", "app@example.com")
    monkeypatch.setenv("SMTP_PASSWORD", "not-a-real-password")

    email_service.send_email("bob@example.com", "Hi\nBcc: x@example.com", "Body", from_name="A\nB")

    message = sent[-1]
    assert sent[:3] == [("smtp.example.com", 587), "tls", "app@example.com"]
    assert message["To"] == "bob@example.com" and message["Bcc"] is None
    assert message["Subject"] == "Hi Bcc: x@example.com"


def test_port_465_uses_ssl(monkeypatch):
    used = []

    class FakeSSL:
        def __init__(self, host, port, timeout):
            used.append(port)

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def login(self, user, password):
            used.append("login")

        def send_message(self, message):
            used.append("sent")

    monkeypatch.setattr(email_service.smtplib, "SMTP_SSL", FakeSSL)
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("SMTP_PORT", "465")
    monkeypatch.setenv("SMTP_USER", "app@example.com")
    monkeypatch.setenv("SMTP_PASSWORD", "x")
    email_service.send_email("bob@example.com", "Hi", "Body")

    assert used == [465, "login", "sent"]
