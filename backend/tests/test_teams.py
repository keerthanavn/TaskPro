from app import database


database.ensure_indexes()


def make_team(client, manager, name="Design"):
    response = client.post("/teams/", json={"name": name}, headers=manager.headers)
    assert response.status_code == 200
    return response.json()["team_id"]


def invite(client, team, manager, email, **extra):
    return client.post(
        f"/teams/{team}/members",
        json={"email": email, **extra},
        headers=manager.headers,
    )


def join(client, team, manager, user, name, **extra):
    assert invite(client, team, manager, f"{name}@example.com", **extra).status_code == 200
    response = client.post(
        f"/teams/{team}/invitation", json={"accept": True}, headers=user.headers
    )
    assert response.status_code == 200


def test_creator_becomes_manager(client, alice):
    team = make_team(client, alice)
    body = client.get(f"/teams/{team}", headers=alice.headers).json()

    assert body["my_role"] == "manager"
    assert body["member_count"] == 1
    assert body["members"][0]["email"] == "alice@example.com"


def test_login_is_required(client):
    assert client.get("/teams/").status_code == 401
    assert client.post("/teams/", json={"name": "Design"}).status_code == 401


def test_blank_name_is_rejected(client, alice):
    response = client.post("/teams/", json={"name": "   "}, headers=alice.headers)
    assert response.status_code == 422


def test_invited_user_must_accept(client, alice, bob):
    team = make_team(client, alice)
    assert invite(client, team, alice, "bob@example.com").status_code == 200

    mine = client.get("/teams/", headers=bob.headers).json()
    assert mine["teams"] == []
    assert mine["invitations"][0]["invited_by"] == "alice"
    assert client.get(f"/teams/{team}", headers=bob.headers).status_code == 404

    client.post(f"/teams/{team}/invitation", json={"accept": True}, headers=bob.headers)
    assert client.get(f"/teams/{team}", headers=bob.headers).json()["my_role"] == "member"


def test_decline_then_invite_again(client, alice, bob):
    team = make_team(client, alice)
    invite(client, team, alice, "bob@example.com")
    client.post(f"/teams/{team}/invitation", json={"accept": False}, headers=bob.headers)

    assert client.get("/teams/", headers=bob.headers).json()["invitations"] == []
    assert invite(client, team, alice, "bob@example.com").status_code == 200
    assert database.team_members_collection.count_documents({"user_id": bob.id}) == 1


def test_no_duplicate_or_unknown_invitations(client, alice, bob):
    team = make_team(client, alice)
    invite(client, team, alice, "bob@example.com")

    assert invite(client, team, alice, "bob@example.com").status_code == 400
    assert invite(client, team, alice, "alice@example.com").status_code == 400
    assert invite(client, team, alice, "nobody@example.com").status_code == 404


def test_email_capital_letters_are_ignored(client, alice, bob):
    team = make_team(client, alice)
    assert invite(client, team, alice, "Bob@example.com").status_code == 200


def test_invitations_are_limited(client, alice, bob, monkeypatch):
    from app.services import team_service

    monkeypatch.setattr(team_service, "MAX_INVITES_PER_HOUR", 0)
    team = make_team(client, alice)

    assert invite(client, team, alice, "bob@example.com").status_code == 429


def test_stranger_sees_nothing(client, alice, bob):
    team = make_team(client, alice)
    url = f"/teams/{team}"
    h = bob.headers

    assert client.get(url, headers=h).status_code == 404
    assert client.put(url, json={"name": "Hacked"}, headers=h).status_code == 404
    assert client.delete(url, headers=h).status_code == 404
    assert invite(client, team, bob, "bob@example.com").status_code == 404
    assert client.post(url + "/invitation", json={"accept": True}, headers=h).status_code == 404
    assert client.delete(f"{url}/members/{alice.id}", headers=h).status_code == 404
    assert client.put(f"{url}/members/{alice.id}", json={"role": "member"}, headers=h).status_code == 404


def test_member_cannot_manage(client, alice, bob):
    team = make_team(client, alice)
    join(client, team, alice, bob, "bob")
    url = f"/teams/{team}"
    h = bob.headers

    assert client.put(url, json={"name": "Mine"}, headers=h).status_code == 403
    assert client.delete(url, headers=h).status_code == 403
    assert invite(client, team, bob, "x@example.com").status_code == 403
    assert client.put(f"{url}/members/{bob.id}", json={"role": "manager"}, headers=h).status_code == 403
    assert client.delete(f"{url}/members/{alice.id}", headers=h).status_code == 403


def test_member_does_not_see_pending_invitations(client, alice, bob):
    from conftest import User

    carol = User("carol")
    team = make_team(client, alice)
    join(client, team, alice, bob, "bob")
    invite(client, team, alice, "carol@example.com")

    assert len(client.get(f"/teams/{team}", headers=alice.headers).json()["members"]) == 3
    assert len(client.get(f"/teams/{team}", headers=bob.headers).json()["members"]) == 2
    assert carol.id


def test_remove_and_leave(client, alice, bob):
    team = make_team(client, alice)
    join(client, team, alice, bob, "bob")

    assert client.delete(f"/teams/{team}/members/{bob.id}", headers=bob.headers).status_code == 200
    assert client.get(f"/teams/{team}", headers=bob.headers).status_code == 404

    join(client, team, alice, bob, "bob")
    assert client.delete(f"/teams/{team}/members/{bob.id}", headers=alice.headers).status_code == 200
    assert client.get("/teams/", headers=bob.headers).json()["teams"] == []


def test_last_manager_cannot_leave(client, alice, bob):
    team = make_team(client, alice)
    own = f"/teams/{team}/members/{alice.id}"

    assert client.delete(own, headers=alice.headers).status_code == 400
    assert client.put(own, json={"role": "member"}, headers=alice.headers).status_code == 400

    join(client, team, alice, bob, "bob", role="manager")
    assert client.delete(own, headers=alice.headers).status_code == 200


def test_deleted_team_is_hidden_but_kept(client, alice, bob):
    team = make_team(client, alice)
    invite(client, team, alice, "bob@example.com")

    assert client.delete(f"/teams/{team}", headers=alice.headers).status_code == 200
    assert client.get(f"/teams/{team}", headers=alice.headers).status_code == 404
    assert client.get("/teams/", headers=bob.headers).json() == {"teams": [], "invitations": []}
    assert client.post(f"/teams/{team}/invitation", json={"accept": True}, headers=bob.headers).status_code == 404
    assert database.teams_collection.count_documents({}) == 1


def test_bad_ids(client, alice):
    assert client.get("/teams/abc", headers=alice.headers).status_code == 400
