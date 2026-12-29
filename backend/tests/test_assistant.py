from fastapi import HTTPException

from app import database
from app.services import ai_client

TODAY = "2026-12-29"  # a Tuesday


def intent(name, filters=None, target=None, fields=None, reply=""):
    empty_filters = {
        "statuses": [], "priorities": [], "category": None,
        "words": None, "due": None, "due_date": None,
    }
    empty_fields = {
        "title": None, "description": None, "category": None,
        "due_date": None, "priority": None, "status": None,
    }
    return {
        "intent": name,
        "reply": reply,
        "filters": None if filters is None else {**empty_filters, **filters},
        "target": None if target is None else {"position": None, "words": None, **target},
        "fields": None if fields is None else {**empty_fields, **fields},
    }


def ask(client, user, ai, reply, **body):
    ai.reply = reply
    response = client.post(
        "/assistant/message",
        headers=user.headers,
        json={"message": "test", "today": TODAY, "tz_offset_minutes": -330, **body},
    )
    assert response.status_code == 200, response.text
    return response.json()


def titles(result):
    return [task["title"] for task in result["tasks"]]


def test_requires_login(client):
    response = client.post("/assistant/message", json={"message": "x", "today": TODAY})
    assert response.status_code == 401


def test_search_filters_and_hides_other_users(client, ai, alice, bob):
    alice.task("Java assignment", priority="High")
    alice.task("Old report", due="2026-12-01")
    alice.task("Done thing", due="2026-12-01", status="Completed")
    alice.task("Next week", due="2027-01-05")
    bob.task("Bob secret", priority="High")

    high = ask(client, alice, ai, intent("search", {"priorities": ["High"]}))
    assert titles(high) == ["Java assignment"]
    overdue = ask(client, alice, ai, intent("search", {"due": "overdue"}))
    assert titles(overdue) == ["Old report"]
    today = ask(client, alice, ai, intent("search", {"due": "today_and_overdue"}))
    assert titles(today) == ["Old report", "Java assignment"]
    week = ask(client, alice, ai, intent("search", {"due": "this_week"}))
    assert titles(week) == ["Java assignment"]
    following = ask(client, alice, ai, intent("search", {"due": "next_week"}))
    assert titles(following) == ["Next week"]
    study = ask(client, alice, ai, intent("search", {"category": "study", "words": "java"}))
    assert titles(study) == ["Java assignment"]
    count = ask(client, alice, ai, intent("count", {"statuses": ["Completed"]}))
    assert "1 task " in count["reply"]
    unknown = ask(client, alice, ai, intent("search", {"category": "Travel"}))
    assert unknown["type"] == "message" and "Travel" in unknown["reply"]


def test_search_words_are_not_regex(client, ai, alice):
    alice.task("Plain title")
    assert ask(client, alice, ai, intent("search", {"words": ".*"}))["tasks"] == []


def test_create_returns_draft_and_saves_nothing(client, ai, alice):
    result = ask(client, alice, ai, intent("create", fields={
        "title": "Learn Spring Boot", "priority": "High", "due_date": "2027-01-02",
    }))
    assert result["type"] == "draft"
    assert result["draft"]["priority"] == "High"
    assert result["draft"]["status"] == "Pending"
    assert result["draft"]["category_id"] is None
    assert "choose the category" in result["reply"]
    assert database.tasks_collection.count_documents({}) == 0


def test_create_drops_invalid_date(client, ai, alice):
    result = ask(client, alice, ai, intent("create", fields={
        "title": "Pay bill", "due_date": "Saturday", "category": "Study",
    }))
    assert result["draft"]["due_date"] is None
    assert result["draft"]["category_id"] == str(alice.study)


def test_update_preview_does_not_write(client, ai, alice):
    task_id = alice.task("Java assignment")
    result = ask(client, alice, ai, intent(
        "update", target={"words": "java assignment"}, fields={"priority": "High"}
    ))
    assert result["type"] == "update"
    assert result["tasks"][0]["id"] == task_id
    assert result["changes"]["priority"] == "High"
    assert database.tasks_collection.find_one()["priority"] == "Medium"


def test_ambiguous_update_asks_which(client, ai, alice):
    alice.task("Java assignment 1")
    alice.task("Java assignment 2")
    result = ask(client, alice, ai, intent(
        "update", target={"words": "java"}, fields={"status": "Completed"}
    ))
    assert result["type"] == "choose" and len(result["tasks"]) == 2


def test_follow_up_uses_only_own_tasks(client, ai, alice, bob):
    first = alice.task("Java one")
    second = alice.task("Java two")
    other = bob.task("Bob secret")

    result = ask(client, alice, ai, intent(
        "update", target={"position": 1}, fields={"priority": "High"}
    ), last_task_ids=[other, second, first])
    assert result["tasks"][0]["id"] == second
    assert "Bob secret" not in ai.prompts[-1]


def test_cannot_target_other_users_task(client, ai, alice, bob):
    bob.task("Bob secret")
    result = ask(client, alice, ai, intent(
        "update", target={"words": "secret"}, fields={"priority": "High"}
    ))
    assert result["type"] == "message" and result["tasks"] == []


def test_productivity_question_uses_calculated_numbers(client, ai, alice):
    alice.task("A", status="Completed")
    alice.task("B")
    result = ask(client, alice, ai, intent("productivity", reply="100% done!"))
    assert "1 of 2 tasks" in result["reply"] and "100%" not in result["reply"]


def test_ai_errors_reach_the_user(client, ai, alice):
    ai.reply = HTTPException(429, "AI service is busy. Please try again shortly")
    response = client.post(
        "/assistant/message", headers=alice.headers,
        json={"message": "hi", "today": TODAY},
    )
    assert response.status_code == 429


def test_invalid_requests(client, ai, alice):
    for body in (
        {"message": "", "today": TODAY},
        {"message": "x" * 1001, "today": TODAY},
        {"message": "x", "today": "soon"},
    ):
        response = client.post("/assistant/message", headers=alice.headers, json=body)
        assert response.status_code == 422


def test_missing_key_is_reported(monkeypatch, client, alice):
    monkeypatch.setenv("ASSISTANT_PROVIDER", "gemini")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    response = client.post(
        "/assistant/message", headers=alice.headers,
        json={"message": "hi", "today": TODAY},
    )
    assert response.status_code == 503 and "GEMINI_API_KEY" in response.json()["detail"]


def test_provider_selection(monkeypatch):
    for name in ("ASSISTANT_PROVIDER", "ANTHROPIC_API_KEY", "GEMINI_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    assert ai_client.provider() == "ollama"
    monkeypatch.setenv("GEMINI_API_KEY", "x")
    assert ai_client.provider() == "gemini"
    monkeypatch.setenv("ANTHROPIC_API_KEY", "x")
    assert ai_client.provider() == "anthropic"


def test_delete_only_asks_for_confirmation(client, ai, alice, bob):
    task_id = alice.task("Test chat task")
    bob.task("Bob secret")
    result = ask(client, alice, ai, intent("delete", target={"words": "test chat"}))
    assert result["type"] == "delete" and result["tasks"][0]["id"] == task_id
    assert database.tasks_collection.count_documents({}) == 2

    other = ask(client, alice, ai, intent("delete", target={"words": "secret"}))
    assert other["type"] == "message" and other["tasks"] == []


def test_ambiguous_delete_asks_which(client, ai, alice):
    alice.task("Java one")
    alice.task("Java two")
    result = ask(client, alice, ai, intent("delete", target={"words": "java"}))
    assert result["type"] == "choose" and result["action"] == "delete"
    assert database.tasks_collection.count_documents({}) == 2

    vague = ask(client, alice, ai, intent("delete"))
    assert vague["type"] == "message"
