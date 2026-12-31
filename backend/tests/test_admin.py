import time

import pyotp
import pytest
from cryptography.fernet import Fernet

from app import database
from app.services import app_settings, email_service
from app.utils.jwt_handler import create_access_token
from app.utils.security import hash_password

PASSWORD = "Secret@12345"


@pytest.fixture(autouse=True)
def admin_data(monkeypatch):
    monkeypatch.setenv("TOKEN_ENCRYPTION_KEY", Fernet.generate_key().decode())

    for collection in (
        database.audit_events_collection,
        database.login_events_collection,
        database.usage_events_collection,
        database.app_settings_collection,
    ):
        collection.delete_many({})


def account(name, role=None, code=True, **extra):
    """A user, and headers for a login that has passed the second step."""
    document = {
        "name": name,
        "email": f"{name}@example.com",
        "password": hash_password(PASSWORD),
        **extra,
    }

    if role:
        document["role"] = role

    user_id = database.users_collection.insert_one(document).inserted_id
    claims = {"sub": str(user_id)}

    if code:
        claims["admin_until"] = int(time.time()) + 600

    return str(user_id), {"Authorization": "Bearer " + create_access_token(claims)}


# What each route needs, and the roles that may use it
ROUTES = [
    ("get", "/admin/dashboard", None, "super_admin admin support"),
    ("get", "/admin/users", None, "super_admin admin support"),
    ("get", "/admin/roles", None, "super_admin admin support"),
    ("get", "/admin/reports", None, "super_admin admin support"),
    ("get", "/admin/security", None, "super_admin admin"),
    ("get", "/admin/audit", None, "super_admin admin"),
    ("get", "/admin/export/users", None, "super_admin admin"),
    ("get", "/admin/settings", None, "super_admin"),
    ("put", "/admin/settings", {"banner_on": False}, "super_admin"),
    ("post", "/admin/emails/retry", None, "super_admin"),
    ("post", "/admin/unlock", {"email": "x@example.com"}, "super_admin admin"),
]


@pytest.mark.parametrize("role", ["super_admin", "admin", "support", None])
def test_each_role_reaches_only_what_it_may(client, role):
    _, headers = account("person", role)

    for method, path, body, allowed in ROUTES:
        options = {"headers": headers, **({"json": body} if body else {})}
        response = getattr(client, method)(path, **options)
        expected = 200 if (role or "user") in allowed.split() else 403
        assert response.status_code == expected, (role, method, path, response.text)


def test_admin_pages_need_login_and_code(client):
    _, headers = account("boss", "super_admin", code=False)

    for method, path, body, _ in ROUTES:
        options = {"json": body} if body else {}
        assert getattr(client, method)(path, **options).status_code in (401, 403)
        response = getattr(client, method)(path, headers=headers, **options)
        assert response.status_code == 403
        assert response.json()["detail"] == "code_needed"


def test_setting_up_and_entering_the_code(client):
    _, headers = account("boss", "admin", code=False)

    wrong = client.post("/admin/code/setup", json={"password": "nope"}, headers=headers)
    assert wrong.status_code == 400

    setup = client.post("/admin/code/setup", json={"password": PASSWORD}, headers=headers)
    totp = pyotp.TOTP(setup.json()["secret"])
    stored = database.users_collection.find_one({"name": "boss"})
    assert setup.json()["secret"] not in str(stored)

    assert client.post("/admin/code/verify", json={"code": "000000"}, headers=headers).status_code in (400,)
    code = totp.now()
    token = client.post("/admin/code/verify", json={"code": code}, headers=headers).json()["access_token"]
    admin = {"Authorization": f"Bearer {token}"}

    assert client.get("/admin/users", headers=admin).status_code == 200
    assert client.get("/admin/me", headers=headers).status_code == 401  # old login ended
    assert client.post("/admin/code/verify", json={"code": code}, headers=admin).status_code == 400
    # Once set up, the secret cannot be fetched again
    again = client.post("/admin/code/setup", json={"password": PASSWORD}, headers=admin)
    assert again.status_code == 400


def test_normal_user_cannot_set_up_a_code(client):
    _, headers = account("sam")
    response = client.post("/admin/code/setup", json={"password": PASSWORD}, headers=headers)
    assert response.status_code == 403


def test_blocking_ends_access_at_once(client):
    _, boss = account("boss", "admin")
    user_id, user = account("sam")
    login = {"email": "sam@example.com", "password": PASSWORD}

    assert client.get("/admin/me", headers=user).status_code == 200
    assert client.put(f"/admin/users/{user_id}/blocked", json={"blocked": True}, headers=boss).status_code == 200
    assert client.get("/admin/me", headers=user).status_code == 401
    assert client.post("/auth/login", json=login).status_code == 403

    client.put(f"/admin/users/{user_id}/blocked", json={"blocked": False}, headers=boss)
    assert client.post("/auth/login", json=login).status_code == 200


def test_cannot_block_self_or_higher(client):
    boss_id, boss = account("boss", "super_admin")
    admin_id, admin = account("ann", "admin")
    other_id, _ = account("ben", "admin")
    body = {"blocked": True}

    assert client.put(f"/admin/users/{admin_id}/blocked", json=body, headers=admin).status_code == 400
    assert client.put(f"/admin/users/{boss_id}/blocked", json=body, headers=admin).status_code == 403
    assert client.put(f"/admin/users/{other_id}/blocked", json=body, headers=admin).status_code == 403
    assert client.put(f"/admin/users/{other_id}/blocked", json=body, headers=boss).status_code == 200


def test_changing_a_role_needs_a_fresh_code(client):
    boss_id, boss = account("boss", "super_admin", code=False)
    user_id, _ = account("sam")
    secret = client.post("/admin/code/setup", json={"password": PASSWORD}, headers=boss).json()["secret"]
    totp = pyotp.TOTP(secret)
    token = client.post(
        "/admin/code/verify", json={"code": totp.at(time.time() - 30)}, headers=boss
    ).json()["access_token"]
    boss = {"Authorization": f"Bearer {token}"}

    bad = client.put(f"/admin/users/{user_id}/role", json={"role": "admin", "code": "000000"}, headers=boss)
    assert bad.status_code == 400

    own = client.put(f"/admin/users/{boss_id}/role", json={"role": "user", "code": totp.now()}, headers=boss)
    assert own.status_code == 400

    good = client.put(
        f"/admin/users/{user_id}/role",
        json={"role": "support", "code": totp.at(time.time() + 30)},
        headers=boss,
    )
    assert good.status_code == 200, good.text
    assert database.users_collection.find_one({"name": "sam"})["role"] == "support"
    assert any(e["action"] == "Changed role to Support" for e in client.get("/admin/audit", headers=boss).json())


def test_wrong_passwords_lock_and_admin_unlocks(client):
    _, boss = account("boss", "admin")
    account("sam")
    wrong = {"email": "sam@example.com", "password": "wrong"}
    right = {"email": "sam@example.com", "password": PASSWORD}

    for _ in range(5):
        assert client.post("/auth/login", json=wrong).status_code == 401

    assert client.post("/auth/login", json=right).status_code == 429
    page = client.get("/admin/security", headers=boss).json()
    assert page["locked"] == ["sam@example.com"] and page["failed_24h"] == 5

    client.post("/admin/unlock", json={"email": "sam@example.com"}, headers=boss)
    assert client.post("/auth/login", json=right).status_code == 200
    assert client.get("/admin/users?search=sam", headers=boss).json()["items"][0]["last_login"]


def test_admin_never_sees_task_text_or_secrets(client):
    _, boss = account("boss", "super_admin")
    user_id, _ = account("sam", admin_mfa_secret="HIDDEN-SECRET", reset_token_hash="HIDDEN-HASH")
    database.tasks_collection.insert_one(
        {"title": "PRIVATE TITLE", "user_id": database.users_collection.find_one({"name": "sam"})["_id"]}
    )

    for path in ("/admin/dashboard", "/admin/users", f"/admin/users/{user_id}",
                 "/admin/security", "/admin/reports", "/admin/settings",
                 "/admin/export/users", "/admin/export/report", "/admin/export/audit"):
        text = client.get(path, headers=boss).text
        for hidden in ("PRIVATE TITLE", "HIDDEN-SECRET", "HIDDEN-HASH", "$argon", "$2b$"):
            assert hidden not in text, (path, hidden)

    assert client.get(f"/admin/users/{user_id}", headers=boss).json()["tasks"] == 1
    assert client.get("/admin/users/not-an-id", headers=boss).status_code == 404


def test_export_is_safe_for_spreadsheets(client):
    _, boss = account("boss", "admin")
    database.users_collection.insert_one({"name": "=HYPERLINK(1)", "email": "x@example.com"})
    text = client.get("/admin/export/users", headers=boss).text
    assert "'=HYPERLINK(1)" in text


def test_switches_work(client):
    _, boss = account("boss", "super_admin")
    _, user = account("sam")
    client.put(
        "/admin/settings",
        json={"signups": False, "ai_enabled": False, "banner_on": True, "banner_text": "Hello"},
        headers=boss,
    )

    new = {"name": "New", "email": "new@example.com", "password": PASSWORD}
    assert client.post("/users/register", json=new).status_code == 403
    assert client.post("/assistant/message", json={"message": "hi", "today": "2026-12-31"}, headers=user).status_code == 403
    first = client.get("/app/banner", headers=user).json()
    assert first["text"] == "Hello" and first["id"]
    client.put("/admin/settings", json={"banner_on": True, "banner_text": "Hello"}, headers=boss)
    assert client.get("/app/banner", headers=user).json() == first  # unchanged
    time.sleep(0.01)
    client.put("/admin/settings", json={"banner_text": "New"}, headers=boss)
    assert client.get("/app/banner", headers=user).json()["id"] != first["id"]
    assert app_settings.get()["max_upload_mb"] == 10
    assert client.put("/admin/settings", json={"max_upload_mb": 500}, headers=boss).status_code == 422


def test_reset_link_and_invitation(client, monkeypatch):
    sent = []
    monkeypatch.setattr(email_service, "is_configured", lambda: True)
    monkeypatch.setattr(email_service, "send_email", lambda to, *a, **k: sent.append(to))
    _, boss = account("boss", "admin")
    user_id, _ = account("sam")

    assert client.post(f"/admin/users/{user_id}/password-reset", headers=boss).status_code == 200
    assert client.post("/admin/invite", json={"email": "new@example.com"}, headers=boss).status_code == 200
    assert client.post("/admin/invite", json={"email": "sam@example.com"}, headers=boss).status_code == 400
    assert sent == ["sam@example.com", "new@example.com"]


def test_make_super_admin_script(capsys):
    from scripts import make_super_admin

    account("sam", admin_mfa_secret="x")
    assert make_super_admin.main(["nobody@example.com"]) == 1
    assert make_super_admin.main(["sam@example.com", "--reset-code"]) == 0
    saved = database.users_collection.find_one({"name": "sam"})
    assert saved["role"] == "super_admin" and "admin_mfa_secret" not in saved


def test_super_admin_edits_permissions(client):
    _, boss = account("boss", "super_admin", code=False)
    secret = client.post("/admin/code/setup", json={"password": PASSWORD}, headers=boss).json()["secret"]
    totp = pyotp.TOTP(secret)
    token = client.post("/admin/code/verify", json={"code": totp.at(time.time() - 30)}, headers=boss).json()
    boss = {"Authorization": "Bearer " + token["access_token"]}
    _, admin = account("ann", "admin")
    _, support = account("sue", "support")
    other_id, _ = account("tom", "support")

    assert client.get("/admin/audit", headers=support).status_code == 403
    change = {
        "admin": ["users.view", "reports.export", "settings.change", "roles.give"],
        "support": ["logs.view", "users.block"],
    }
    assert client.put("/admin/roles", json={**change, "code": totp.now()}, headers=admin).status_code == 403
    assert client.put("/admin/roles", json={**change, "code": "000000"}, headers=boss).status_code == 400
    saved = client.put("/admin/roles", json={**change, "code": totp.at(time.time() + 30)}, headers=boss)
    assert saved.status_code == 200, saved.text

    assert client.get("/admin/audit", headers=support).status_code == 200
    assert client.get("/admin/audit", headers=admin).status_code == 403
    assert client.get("/admin/export/audit", headers=admin).status_code == 403
    assert client.get("/admin/export/users", headers=admin).status_code == 200
    # Cannot be given away, and blocking needs the user list
    assert client.get("/admin/settings", headers=admin).status_code == 403
    body = {"blocked": True}
    assert client.put(f"/admin/users/{other_id}/blocked", json=body, headers=support).status_code == 403


def test_support_cannot_block_an_equal(client):
    database.app_settings_collection.insert_one({"_id": "roles", "support": ["users.view", "users.block"]})
    _, support = account("sue", "support")
    other_id, _ = account("tom", "support")
    user_id, _ = account("sam")
    body = {"blocked": True}
    assert client.put(f"/admin/users/{other_id}/blocked", json=body, headers=support).status_code == 403
    assert client.put(f"/admin/users/{user_id}/blocked", json=body, headers=support).status_code == 200


def test_cards_have_details(client):
    _, boss = account("boss", "super_admin")
    account("sam")
    assert len(client.get("/admin/users?status=never", headers=boss).json()["items"]) == 2
    page = client.get("/admin/dashboard", headers=boss).json()
    assert len(page["newest"]) == 2 and len(page["by_priority"]) == 3
    assert len(client.get("/admin/reports", headers=boss).json()["weeks"]["new_users"]) == 5
    assert client.get("/admin/security", headers=boss).json()["staff"][0]["name"] == "boss"


def test_first_setup_needs_the_emailed_code(client, monkeypatch):
    sent = []
    monkeypatch.setattr(email_service, "is_configured", lambda: True)
    monkeypatch.setattr(email_service, "send_email", lambda to, subject, body, **k: sent.append(body))
    _, headers = account("boss", "admin", code=False)

    def setup(**extra):
        return client.post("/admin/code/setup", json={"password": PASSWORD, **extra}, headers=headers)

    assert setup().json() == {"email_sent": True}
    code = sent[0].split("setup code is ")[1][:6]
    assert setup(email_code="abc").status_code == 400
    assert "secret" in setup(email_code=code).json()
    assert setup(email_code=code).status_code == 400  # works once


def test_lock_uses_the_visitor_address_behind_a_proxy(client, monkeypatch):
    monkeypatch.setenv("TRUSTED_PROXY_HOPS", "1")
    account("sam")
    wrong = {"email": "nobody@example.com", "password": "x"}
    right = {"email": "sam@example.com", "password": PASSWORD}

    def login(body, address):
        return client.post("/auth/login", json=body, headers={"X-Forwarded-For": address}).status_code

    for number in range(30):
        login({**wrong, "email": f"nobody{number}@example.com"}, "1.1.1.1")

    assert login(right, "1.1.1.1") == 429
    assert login(right, "2.2.2.2") == 200
    # A made-up first entry does not change who the visitor is
    assert login(right, "9.9.9.9, 1.1.1.1") == 429


def test_changing_address_does_not_give_endless_guesses(client, monkeypatch):
    monkeypatch.setenv("TRUSTED_PROXY_HOPS", "1")
    account("sam")
    wrong = {"email": "sam@example.com", "password": "x"}

    for number in range(20):
        client.post("/auth/login", json=wrong, headers={"X-Forwarded-For": f"3.3.3.{number}"})

    response = client.post("/auth/login", json=wrong, headers={"X-Forwarded-For": "4.4.4.4"})
    assert response.status_code == 429
