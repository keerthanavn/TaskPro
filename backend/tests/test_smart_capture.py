from datetime import date

from app.schemas.smart_capture_schema import ExtractedTask, ExtractionResult
from app.utils import task_extractor as te

CATEGORIES = [{"_id": "s", "name": "Study"}, {"_id": "w", "name": "Work"}]


def fake(*titles_and_sources):
    return ExtractionResult(tasks=[
        ExtractedTask(source=s, title=t, description="", due_date=d, priority=p, category=c)
        for t, s, d, p, c in titles_and_sources
    ])


BLOCKS = (
    "1. Task: Complete Java inheritance practice\r\n   Due Date: 2026-12-29\r\n"
    "   Priority: High\r\n   Category: Study\r\n\r\n"
    "2. Task: Review TaskPro backend API\r\n   Due Date: 2026-12-31\r\n"
    "   Priority: Low\r\n   Category: Work\r\n"
)


def test_details_on_following_lines_are_kept(monkeypatch):
    monkeypatch.setattr(te, "PROVIDER", "ollama")
    monkeypatch.setattr(te, "_call_ollama", lambda prompt: fake(
        ("Java", "1. Task: Complete Java inheritance practice", "2026-12-29", "High", "Study"),
        ("API", "2. Task: Review TaskPro backend API", "2026-12-31", "Low", "Work"),
    ))
    first, second = te.extract_tasks(BLOCKS, date(2026, 12, 29), CATEGORIES)
    assert (str(first.due_date), first.priority, first.category_id) == ("2026-12-29", "High", "s")
    assert (str(second.due_date), second.priority, second.category_id) == ("2026-12-31", "Low", "w")


def test_next_tasks_details_are_not_borrowed(monkeypatch):
    monkeypatch.setattr(te, "PROVIDER", "ollama")
    monkeypatch.setattr(te, "_call_ollama", lambda prompt: fake(
        ("Call Bob", "Call Bob.", "2026-12-30", "High", None),
    ))
    text = "Call Bob.\nSend the report tomorrow, urgent.\nPriority: High"
    (draft,) = te.extract_tasks(text, date(2026, 12, 29), CATEGORIES)
    assert draft.due_date is None and draft.priority is None


def test_gemini_is_used_when_selected(monkeypatch):
    seen = {}

    def generate(system, prompt, schema, using=None):
        seen["using"] = using
        return fake(("Java", "x", "2026-12-29", "High", "Study"))

    monkeypatch.setattr(te, "PROVIDER", "gemini")
    monkeypatch.setattr(te.ai_client, "generate", generate)
    (draft,) = te.extract_tasks(BLOCKS, date(2026, 12, 29), CATEGORIES)
    assert seen["using"] == "gemini" and draft.priority == "High"
