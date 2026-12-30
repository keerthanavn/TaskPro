from datetime import datetime

from app import database

TODAY = "2026-12-29"  # Tuesday; the week is Dec 28 to Jan 3
PARAMS = {"today": TODAY, "tz_offset_minutes": -330}


def report(client, user, period):
    response = client.get(f"/reports/{period}", headers=user.headers, params=PARAMS)
    assert response.status_code == 200, response.text
    return response.json()


def test_empty_data(client, ai, alice):
    day = report(client, alice, "daily")["summary"]
    assert day["total"] == 0 and day["completion_percentage"] is None
    response = client.post(
        "/reports/insights", headers=alice.headers,
        json={"period": "weekly", **PARAMS},
    )
    assert response.json()["message"] and ai.prompts == []


def test_daily_numbers(client, alice, bob):
    # 20:00 UTC on the 28th is already the 29th in India
    alice.task("done today", status="Completed", completed_at=datetime(2026, 12, 28, 20, 0))
    alice.task("done, no date", status="Completed")
    alice.task("pending")
    alice.task("working", status="In Progress")
    alice.task("late", due="2026-12-20")
    alice.task("soon", due="2027-01-05")
    alice.task("too far", due="2027-01-06")
    bob.task("not mine")

    result = report(client, alice, "daily")
    summary = result["summary"]
    assert summary["total"] == 4
    assert (summary["completed"], summary["pending"], summary["in_progress"]) == (2, 1, 1)
    assert summary["overdue"] == 1
    assert summary["completion_percentage"] == 50.0
    assert summary["completed_today"] == 1
    assert summary["upcoming_7_days"] == 1
    assert result["data_notes"]["completed_without_date"] == 1


def test_weekly_boundaries_and_parts_add_up(client, alice):
    alice.task("monday done", due="2026-12-28", status="Completed",
               completed_at=datetime(2026, 12, 28, 6, 0))
    alice.task("monday missed", due="2026-12-28")
    alice.task("sunday", due="2027-01-03")
    alice.task("last sunday", due="2026-12-27")
    alice.task("next monday", due="2027-01-04")

    result = report(client, alice, "weekly")
    summary = result["summary"]
    assert (result["start"], result["end"]) == ("2026-12-28", "2027-01-03")
    assert summary["total"] == 3
    assert summary["total"] == sum(
        summary[key] for key in ("completed", "pending", "in_progress", "overdue")
    )
    assert summary["older_overdue"] == 1 and summary["due_next_week"] == 1
    assert summary["completion_percentage"] == 33.3
    monday, *_, sunday = result["days"]
    assert (monday["due"], monday["due_completed"], monday["completed_on"]) == (2, 1, 1)
    assert sunday["completed_on"] is None


def test_task_lists_match_the_numbers(client, alice, bob):
    alice.task("done", status="Completed")
    alice.task("working", status="In Progress")
    alice.task("late", due="2026-12-20")
    alice.task("soon", due="2027-01-02")
    bob.task("not mine")

    for period in ("daily", "weekly"):
        result = report(client, alice, period)
        groups, summary = result["groups"], result["summary"]
        for key in ("completed", "pending", "in_progress", "overdue"):
            assert len(groups[key]) == summary[key], (period, key)
        titles = [t["title"] for items in groups.values() for t in items]
        titles += [t["title"] for day in result["days"] for t in day["tasks"]]
        assert "not mine" not in titles

    assert [t["title"] for t in report(client, alice, "daily")["groups"]["upcoming"]] == ["soon"]
    assert report(client, alice, "weekly")["groups"]["older_overdue"][0]["title"] == "late"


def test_insights_receive_python_numbers_only(client, ai, alice, bob):
    alice.task("mine")
    bob.task("not mine")
    ai.reply = {"observations": ["a"], "recommendations": ["b"]}
    response = client.post(
        "/reports/insights", headers=alice.headers, json={"period": "daily", **PARAMS}
    )
    assert response.json()["observations"] == ["a"]
    assert '"total": 1' in ai.prompts[0] and "not mine" not in ai.prompts[0]


def test_existing_task_api_records_completion(client, alice):
    created = client.post(
        "/tasks/", headers=alice.headers,
        data={"title": "New", "category_id": str(alice.study), "due_date": TODAY},
    )
    assert created.status_code == 201
    assert "completed_at" not in created.json()["task"]
    url = f"/tasks/{created.json()['task']['_id']}"

    def update(**data):
        response = client.put(url, headers=alice.headers, data=data)
        assert response.status_code == 200, response.text
        return database.tasks_collection.find_one()

    first = update(status_value="Completed")["completed_at"]
    assert update(status_value="Completed", title="Renamed")["completed_at"] == first
    assert update(priority="High")["completed_at"] == first
    assert "completed_at" not in update(status_value="Pending")
    assert client.get(url, headers=alice.headers).status_code == 200
    assert client.get("/tasks/", headers=alice.headers).status_code == 200
    assert client.delete(url, headers=alice.headers).status_code == 200


def test_cannot_update_other_users_task(client, alice, bob):
    task_id = bob.task("Bob secret")
    response = client.put(
        f"/tasks/{task_id}", headers=alice.headers, data={"priority": "Low"}
    )
    assert response.status_code == 404
