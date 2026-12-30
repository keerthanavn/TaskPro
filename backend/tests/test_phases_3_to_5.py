from datetime import datetime, timedelta, timezone

import pytest
from cryptography.fernet import Fernet

from app import database
from app.services import (
    calendar_sync_service,
    email_service,
    google_oauth_service,
    notification_service,
)
from app.utils import token_crypto
from test_team_tasks import mailbox, my_ids, new_task, setup  # noqa: F401
from test_teams import join


# ----- subtasks -----

def test_subtasks_and_permissions(client, alice, bob, setup):
    team, _ = setup
    task = new_task(client, team, alice, bob)
    url = f"/tasks/{task}/subtasks"

    assert client.post(url, json={"title": "Sketch"}, headers=bob.headers).status_code == 200
    body = client.get(url, headers=bob.headers).json()
    sub = body["items"][0]["_id"]
    assert (body["total"], body["done"], body["can_delete"]) == (1, 0, False)

    assert client.put(f"{url}/{sub}", json={"done": True}, headers=bob.headers).status_code == 200
    assert client.get(url, headers=alice.headers).json()["done"] == 1
    assert client.delete(f"{url}/{sub}", headers=bob.headers).status_code == 403

    # never a task of its own
    assert my_ids(client, bob) == [task]
    assert len(client.get(f"/teams/{team}/tasks", headers=alice.headers).json()) == 1
    assert client.get(f"/tasks/{sub}", headers=alice.headers).status_code == 404
    assert client.post(f"/tasks/{sub}/subtasks", json={"title": "Deeper"}, headers=alice.headers).status_code == 404

    client.delete(f"/tasks/{task}", headers=alice.headers)
    assert database.tasks_collection.count_documents({}) == 0


def test_subtask_date_priority_and_status(client, alice):
    url = f"/tasks/{alice.task('One')}/subtasks"
    client.post(url, json={"title": "Plain"}, headers=alice.headers)
    client.post(
        url,
        json={"title": "Dated", "due_date": "2027-03-05", "priority": "High"},
        headers=alice.headers,
    )
    plain, dated = client.get(url, headers=alice.headers).json()["items"]
    assert (plain["due_date"], plain["priority"], plain["status"]) == (None, "Medium", "Pending")
    assert (dated["due_date"], dated["priority"]) == ("2027-03-05", "High")

    def change(**data):
        response = client.put(f"{url}/{dated['_id']}", json=data, headers=alice.headers)
        assert response.status_code == 200, response.text
        return client.get(url, headers=alice.headers).json()["items"][1]

    item = change(status="In Progress")
    assert (item["status"], item["done"], item["due_date"]) == ("In Progress", False, "2027-03-05")
    assert change(priority="Low")["priority"] == "Low"
    assert change(title="  Renamed ")["title"] == "Renamed"
    assert client.put(f"{url}/{dated['_id']}", json={"title": " "}, headers=alice.headers).status_code == 422
    assert change(due_date=None)["due_date"] is None
    assert change(done=True)["status"] == "Completed"
    assert client.put(f"{url}/{dated['_id']}", json={"priority": "Urgent"}, headers=alice.headers).status_code == 422


def test_subtask_of_another_task_is_refused(client, alice):
    one, two = alice.task("One"), alice.task("Two")
    client.post(f"/tasks/{one}/subtasks", json={"title": "Step"}, headers=alice.headers)
    sub = client.get(f"/tasks/{one}/subtasks", headers=alice.headers).json()["items"][0]["_id"]

    assert client.put(f"/tasks/{two}/subtasks/{sub}", json={"done": True}, headers=alice.headers).status_code == 404


# ----- emails -----

@pytest.fixture
def emails(setup, mailbox, monkeypatch):
    monkeypatch.setattr(notification_service, "change_delay_seconds", lambda: 0)
    mailbox.clear()

    def sent():
        notification_service.deliver_pending()
        result = [(args[0], args[1]) for args, _ in mailbox]
        mailbox.clear()
        return result

    sent()
    return sent


def test_assignment_and_status_emails(client, alice, bob, setup, emails):
    team, _ = setup
    task = new_task(client, team, alice, bob)
    assert emails() == [("bob@example.com", "New task for you: Draw logo")]
    assert emails() == []

    client.put(f"/tasks/{task}", data={"status_value": "In Progress"}, headers=bob.headers)
    assert emails() == [("alice@example.com", "Task updated: Draw logo")]

    # saving without a real change says nothing
    client.put(f"/tasks/{task}", data={"status_value": "In Progress"}, headers=bob.headers)
    assert emails() == []

    client.put(f"/tasks/{task}/cancel", json={"cancelled": True}, headers=alice.headers)
    assert emails() == [("bob@example.com", "Task cancelled: Draw logo")]


def test_quick_edits_make_one_email(client, alice, bob, setup, emails, monkeypatch):
    team, _ = setup
    task = new_task(client, team, alice, bob)
    emails()
    monkeypatch.setattr(notification_service, "change_delay_seconds", lambda: 3600)

    for title in ("Logo one", "Logo two", "Logo three"):
        client.put(f"/tasks/{task}", data={"title": title}, headers=alice.headers)

    assert database.notifications_collection.count_documents({"type": "changed"}) == 1
    assert emails() == []


def test_email_switch_off(client, alice, bob, setup, emails):
    team, _ = setup
    client.put("/settings/notifications", json={"assigned": False}, headers=bob.headers)
    new_task(client, team, alice, bob)

    assert emails() == []


def test_reminders_once_after_nine(client, alice, bob, setup, emails):
    team, _ = setup
    new_task(client, team, alice, bob, due_date="2027-01-10")
    emails()

    early = datetime(2027, 1, 9, 2, 0, tzinfo=timezone.utc)  # 7:30 in India
    notification_service.queue_reminders(early)
    assert emails() == []

    later = early + timedelta(hours=3)
    notification_service.queue_reminders(later)
    notification_service.queue_reminders(later)
    assert emails() == [("bob@example.com", "Reminder: Draw logo is due tomorrow")]

    notification_service.queue_reminders(later + timedelta(days=1))
    assert emails() == [("bob@example.com", "Reminder: Draw logo is due today")]


def test_test_email_button(client, alice, mailbox, monkeypatch):
    database.users_collection.update_one({"_id": alice.id}, {"$set": {"email": "alice@example.com"}})
    assert client.post("/settings/notifications/test", headers=alice.headers).status_code == 200

    def refused(*args, **kwargs):
        raise email_service.smtplib.SMTPAuthenticationError(535, b"secret detail")

    monkeypatch.setattr(email_service, "send_email", refused)
    response = client.post("/settings/notifications/test", headers=alice.headers)
    assert response.status_code == 502 and "App password" in response.json()["detail"]
    assert "secret detail" not in response.text


# ----- Google Calendar -----

class FakeCalendar:
    calendars = {}

    def __init__(self, token):
        pass

    def close(self):
        pass

    def calendar_exists(self, calendar_id):
        return calendar_id in self.calendars

    def create_calendar(self):
        self.calendars["cal1"] = {}
        return "cal1"

    def delete_calendar(self, calendar_id):
        self.calendars.pop(calendar_id, None)

    def save_event(self, calendar_id, event):
        self.calendars[calendar_id][event["id"]] = event

    def delete_event(self, calendar_id, event_id):
        self.calendars[calendar_id].pop(event_id, None)


@pytest.fixture
def google(monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "id")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "secret")
    monkeypatch.setenv("TOKEN_ENCRYPTION_KEY", Fernet.generate_key().decode())
    monkeypatch.setattr(calendar_sync_service, "Calendar", FakeCalendar)
    monkeypatch.setattr(google_oauth_service, "access_token", lambda account: "token")
    FakeCalendar.calendars = {}


def connect(user):
    database.google_accounts_collection.insert_one(
        {"user_id": user.id, "status": "connected", "refresh_token_encrypted": token_crypto.encrypt("r")}
    )


def events():
    return sorted(
        (e["summary"], e["start"]["date"]) for e in FakeCalendar.calendars["cal1"].values()
    )


def test_calendar_follows_the_task(client, alice, bob, setup, google):
    team, _ = setup
    task = new_task(client, team, alice, bob)
    connect(bob)
    calendar_sync_service.sync_all()
    calendar_sync_service.sync_all()
    assert events() == [("Draw logo", "2027-01-10")]

    client.put(f"/tasks/{task}", data={"due_date": "2027-01-12"}, headers=alice.headers)
    calendar_sync_service.sync_all()
    assert events() == [("Draw logo", "2027-01-12")]

    client.put(f"/tasks/{task}", data={"status_value": "Completed"}, headers=bob.headers)
    calendar_sync_service.sync_all()
    assert events() == [("\u2713 Draw logo", "2027-01-12")]

    client.put(f"/tasks/{task}/cancel", json={"cancelled": True}, headers=alice.headers)
    calendar_sync_service.sync_all()
    assert events() == []

    client.put(f"/tasks/{task}/cancel", json={"cancelled": False}, headers=alice.headers)
    calendar_sync_service.sync_all()
    assert len(events()) == 0  # completed tasks are not added back

    client.delete(f"/tasks/{task}", headers=alice.headers)
    calendar_sync_service.sync_all()
    assert events() == []


def test_connect_uses_state_once(client, alice, google, monkeypatch):
    url = client.get("/integrations/google/connect", headers=alice.headers).json()["url"]
    assert "code_challenge_method=S256" in url and "secret" not in url
    state = url.split("state=")[1].split("&")[0]

    class Reply:
        status_code = 200

        def json(self):
            return {"refresh_token": "very-private", "scope": google_oauth_service.SCOPE}

    monkeypatch.setattr(google_oauth_service.httpx, "post", lambda *a, **k: Reply())
    back = f"/integrations/google/callback?state={state}&code=abc"
    first = client.get(back, follow_redirects=False)
    second = client.get(back, follow_redirects=False)

    assert first.headers["location"].endswith("calendar=connected")
    assert second.headers["location"].endswith("calendar=error")
    saved = database.google_accounts_collection.find_one({})
    assert "very-private" not in str(saved)

    response = client.delete("/integrations/google", headers=alice.headers)
    assert response.status_code == 200
    assert client.get("/integrations/google/status", headers=alice.headers).json()["status"] == "disconnected"


def test_revoked_access_asks_to_reconnect(client, alice, google, monkeypatch):
    def revoked(account):
        raise google_oauth_service.ReconnectNeeded()

    monkeypatch.setattr(google_oauth_service, "access_token", revoked)
    alice.task("Due soon")
    connect(alice)
    calendar_sync_service.sync_all()

    assert client.get("/integrations/google/status", headers=alice.headers).json()["status"] == "reconnect"


def test_not_set_up(client, alice):
    assert client.get("/integrations/google/connect", headers=alice.headers).status_code == 503


def test_reassigned_before_sending_says_nothing_old(client, alice, bob, setup, emails):
    team, _ = setup
    task = new_task(client, team, alice, bob)
    client.put(f"/tasks/{task}/assignment", json={"team_id": team}, headers=alice.headers)

    assert emails() == [("bob@example.com", "Task no longer assigned to you: Draw logo")]


def test_lists_carry_subtasks_and_who_may_tick(client, alice, bob, setup):
    team, carol = setup
    join(client, team, alice, carol, "carol")
    task = new_task(client, team, alice, bob)
    client.post(f"/tasks/{task}/subtasks", json={"title": "Sketch"}, headers=bob.headers)

    mine = client.get("/tasks/", headers=bob.headers).json()
    assert [s["title"] for s in mine[0]["subtasks"]] == ["Sketch"]

    for user, can_change in ((alice, True), (bob, True), (carol, False)):
        row = client.get(f"/teams/{team}/tasks", headers=user.headers).json()[0]
        assert row["subtasks"][0]["done"] is False
        assert row["can_change"] is can_change
