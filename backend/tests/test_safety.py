"""Login, account, category and input safety."""

import pytest

from app import database
from app.utils import login_limit

PASSWORD = "Test@1234"


@pytest.fixture(autouse=True)
def fresh_limit():
    login_limit.reset()


def register(client, email="asha@example.com", name="Asha"):
    return client.post(
        "/users/register", json={"name": name, "email": email, "password": PASSWORD}
    )


def login(client, email="asha@example.com", password=PASSWORD):
    return client.post("/auth/login", json={"email": email, "password": password})


def headers(client, email="asha@example.com", password=PASSWORD):
    token = login(client, email, password).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_capital_letters_are_the_same_email(client):
    assert register(client).status_code == 200
    assert register(client, "Asha@Example.com").status_code == 400
    assert login(client, "ASHA@example.com").status_code == 200


def test_older_double_accounts_can_both_still_log_in(client):
    register(client)
    register(client, "other@example.com")
    database.users_collection.update_one(
        {"email": "other@example.com"}, {"$set": {"email": "Asha@example.com"}}
    )

    for email in ("asha@example.com", "Asha@example.com"):
        assert login(client, email).json()["user"]["email"] == email


def test_blank_name_is_refused(client):
    assert register(client, name="     ").status_code == 422


def test_too_many_wrong_passwords(client):
    register(client)
    codes = [login(client, password="wrong").status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]
    assert login(client).status_code == 429


def test_password_change(client):
    register(client)
    old = headers(client)
    body = {"current_password": PASSWORD, "new_password": "aaaaaaaa", "confirm_password": "aaaaaaaa"}
    assert client.put("/settings/change-password", headers=old, json=body).status_code == 400

    body.update(new_password="Newer@123", confirm_password="Newer@123")
    changed = client.put("/settings/change-password", headers=old, json=body)
    assert changed.status_code == 200
    assert client.get("/settings/profile", headers=old).status_code == 401

    new = {"Authorization": "Bearer " + changed.json()["access_token"]}
    assert client.get("/settings/profile", headers=new).status_code == 200
    assert login(client, password="Newer@123").status_code == 200


def test_email_change_needs_password(client):
    register(client)
    mine = headers(client)
    change = {"name": "Asha K", "email": "new@example.com"}
    assert client.put("/settings/profile", headers=mine, json=change).status_code == 400

    change["current_password"] = PASSWORD
    assert client.put("/settings/profile", headers=mine, json=change).status_code == 200
    saved = database.users_collection.find_one({"email": "new@example.com"})
    assert saved["name"] == "Asha K" and "current_password" not in saved


def test_name_change_needs_no_password(client):
    register(client)
    reply = client.put(
        "/settings/profile",
        headers=headers(client),
        json={"name": "Asha K", "email": "Asha@Example.com"},
    )
    assert reply.status_code == 200
    assert reply.json()["user"] == {"name": "Asha K", "email": "asha@example.com"}


def test_category_in_use_cannot_be_deleted(client, alice):
    task = alice.task("Read")
    url = f"/categories/{alice.study}"
    assert client.delete(url, headers=alice.headers).status_code == 400

    client.delete(f"/tasks/{task}", headers=alice.headers)
    assert client.delete(url, headers=alice.headers).status_code == 200


def test_task_text_and_file_limits(client, alice):
    def create(title="Fine", description="", files=None):
        return client.post(
            "/tasks/",
            headers=alice.headers,
            data={
                "title": title,
                "description": description,
                "category_id": str(alice.study),
                "due_date": "2027-01-10",
            },
            files=files,
        )

    assert create("     ").status_code == 400
    assert create("x" * 201).status_code == 400
    assert create(description="x" * 5001).status_code == 400
    many = [("files", (f"{i}.txt", b"hi", "text/plain")) for i in range(21)]
    assert create(files=many).status_code == 400
    assert database.tasks_collection.count_documents({}) == 0
    assert create("  Trim me  ").json()["task"]["title"] == "Trim me"


def test_older_long_title_can_still_be_saved(client, alice):
    title = "x" * 300
    task = alice.task(title)
    reply = client.put(
        f"/tasks/{task}", headers=alice.headers, data={"title": title, "priority": "High"}
    )
    assert reply.status_code == 200
