"""Forgot password, logout, file checks, request limits and backups."""

import re
from datetime import datetime, timedelta, timezone

import pytest

from app import database
from app.services import email_service

PASSWORD = "Test@1234"


@pytest.fixture
def mail(monkeypatch):
    sent = []
    monkeypatch.setattr(email_service, "is_configured", lambda: True)
    monkeypatch.setattr(email_service, "send_email", lambda *args, **kw: sent.append(args))
    return sent


def register(client, email="asha@example.com"):
    return client.post(
        "/users/register", json={"name": "Asha", "email": email, "password": PASSWORD}
    )


def login(client, password=PASSWORD):
    return client.post(
        "/auth/login", json={"email": "asha@example.com", "password": password}
    )


def forgot(client, email="asha@example.com"):
    return client.post("/auth/forgot-password", json={"email": email})


def reset(client, token, password="Newer@123"):
    return client.post(
        "/auth/reset-password", json={"token": token, "new_password": password}
    )


def token_from(mail):
    return re.search(r"token=([\w-]+)", mail[-1][2]).group(1)


def test_reset_password(client, mail):
    register(client)
    old = {"Authorization": "Bearer " + login(client).json()["access_token"]}
    assert forgot(client).status_code == 200
    token = token_from(mail)

    assert reset(client, token, "aaaaaaaa").status_code == 400
    assert reset(client, token).status_code == 200
    assert reset(client, token).status_code == 400  # works once
    assert login(client).status_code == 401
    assert login(client, "Newer@123").status_code == 200
    assert client.get("/settings/profile", headers=old).status_code == 401


def test_expired_link(client, mail):
    register(client)
    forgot(client)
    database.users_collection.update_one(
        {}, {"$set": {"reset_expires": datetime.now(timezone.utc) - timedelta(minutes=1)}}
    )
    assert reset(client, token_from(mail)).status_code == 400


def test_unknown_email_gets_the_same_answer(client, mail):
    register(client)
    assert forgot(client).json() == forgot(client, "nobody@example.com").json()
    assert len(mail) == 1


def test_forgot_password_is_limited(client, mail):
    codes = [forgot(client).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]


def test_logout_ends_only_that_login(client):
    register(client)
    first = {"Authorization": "Bearer " + login(client).json()["access_token"]}
    second = {"Authorization": "Bearer " + login(client).json()["access_token"]}
    assert client.post("/auth/logout", headers=first).status_code == 200
    assert client.get("/settings/profile", headers=first).status_code == 401
    assert client.get("/settings/profile", headers=second).status_code == 200


def test_sign_up_is_limited(client):
    codes = [register(client, f"u{i}@example.com").status_code for i in range(11)]
    assert codes == [200] * 10 + [429]


def test_fake_files_and_pictures(client, alice):
    url = f"/tasks/{alice.task('Read')}/files"
    fake = {"files": ("a.pdf", b"<html></html>", "application/pdf")}
    assert client.post(url, files=fake, headers=alice.headers).status_code == 400

    for data in (b"<svg onload='x'/>", b"not an image"):
        reply = client.post(
            "/users/profile-picture",
            files={"file": ("a.png", data, "image/png")},
            headers=alice.headers,
        )
        assert reply.status_code == 400

    png = {"file": ("a.png", b"\x89PNG\r\n\x1a\nrest", "image/svg+xml")}
    assert client.post("/users/profile-picture", files=png, headers=alice.headers).status_code == 200
    shown = client.get("/users/profile-picture", headers=alice.headers)
    assert shown.headers["content-type"] == "image/png"


def test_deleting_a_task_removes_cloud_copies(client, alice, no_cloud_deletes):
    task = alice.task("Read", attachments=[{"stored_name": "a.txt", "public_id": "cloud-1"}])
    assert client.delete(f"/tasks/{task}", headers=alice.headers).status_code == 200
    assert no_cloud_deletes == ["cloud-1"]


def test_security_headers(client):
    headers = client.get("/").headers
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["x-frame-options"] == "DENY"


def test_backup_and_restore(alice, tmp_path):
    from scripts.backup import backup
    from scripts.restore import restore

    alice.task("Keep me")
    folder = backup(tmp_path / "b")
    database.tasks_collection.delete_many({})
    restore(folder)
    assert database.tasks_collection.find_one({"title": "Keep me"})

    restore(folder)  # a second run changes nothing
    assert database.tasks_collection.count_documents({}) == 1


def test_email_design_escapes_text_and_links_only_to_taskpro(monkeypatch):
    from app.services import email_template

    monkeypatch.setenv("APP_URL", "https://tasks.example.com")
    html = email_template.render(
        "New task <b>",
        "Hello <script>,\n\nTask: <img src=x>\nDue date: 2027-01-05\n\n"
        "https://evil.example.com\nhttps://tasks.example.com.evil.com/x\n\n"
        "Open TaskPro: https://tasks.example.com/tasks\n",
    )

    assert "<script>" not in html and "<img src=x>" not in html and "<b>" not in html
    assert 'href="https://tasks.example.com/tasks"' in html
    assert html.count("href=") == 2  # the button and its copy link
    assert ">5</td>" in html and "January 2027" in html


def test_email_carries_plain_text_design_and_logo(monkeypatch):
    sent = []

    class FakeSMTP:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self):
            pass

        def login(self, *args):
            pass

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setattr(email_service.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_USER", "app@example.com")
    monkeypatch.setenv("SMTP_PASSWORD", "x")
    email_service.send_email("bob@example.com", "Hi", "Hello Bob,\n")

    kinds = [part.get_content_type() for part in sent[0].walk()]
    assert kinds == [
        "multipart/alternative", "text/plain", "multipart/related", "text/html", "image/png"
    ]


def test_email_goes_over_https_when_a_brevo_key_is_set(monkeypatch):
    calls = []

    class Reply:
        def raise_for_status(self):
            pass

    monkeypatch.setenv("BREVO_API_KEY", "test-key")
    monkeypatch.setenv("SMTP_FROM", "team@example.com")
    monkeypatch.setenv("APP_URL", "https://tasks.example.com")
    monkeypatch.setattr(email_service.httpx, "post", lambda url, **kw: calls.append((url, kw)) or Reply())

    assert email_service.is_configured()
    email_service.send_email("bob@example.com", "Hi\nthere", "Hello Bob,\n", reply_to="a@example.com")

    url, sent = calls[0]
    assert url == email_service.BREVO_URL
    assert sent["headers"]["api-key"] == "test-key"
    assert sent["json"]["subject"] == "Hi there"
    assert sent["json"]["replyTo"] == {"email": "a@example.com"}
    assert "https://tasks.example.com/apple-touch-icon.png" in sent["json"]["htmlContent"]
    assert "cid:" not in sent["json"]["htmlContent"]


def test_host_header_gives_the_visitor_address(monkeypatch):
    from types import SimpleNamespace

    from app.utils.client_address import client_address

    request = SimpleNamespace(headers={"CF-Connecting-IP": "5.5.5.5"}, client=SimpleNamespace(host="10.0.0.1"))
    assert client_address(request) == "10.0.0.1"
    monkeypatch.setenv("CLIENT_IP_HEADER", "CF-Connecting-IP")
    assert client_address(request) == "5.5.5.5"
