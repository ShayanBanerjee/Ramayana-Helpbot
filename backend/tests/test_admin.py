import csv
import io
import os
import sqlite3

import pytest

from app import create_app
from src.config import TestConfig
from src.extensions import db
from src.models import Feedback, Message, User
from tests.conftest import signup, signup_superuser

A, B = "aaaaaaaa-1111", "bbbbbbbb-2222"


def _ask(client, question, conversation=A):
    return client.post("/api/chat", json={"question": question, "conversation_id": conversation}).get_json()


def _rate(client, message_id, rating, comment=None):
    return client.post("/api/chat/feedback", json={"message_id": message_id, "rating": rating, "comment": comment})


# ---------- who gets in ----------


def test_every_dashboard_route_is_closed_to_everyone_else(client):
    routes = ("stats", "sessions", "sessions/1", "export.csv")
    assert [client.get(f"/api/admin/{r}").status_code for r in routes] == [401] * 4
    signup(client)
    assert [client.get(f"/api/admin/{r}").status_code for r in routes] == [403] * 4
    assert client.post("/api/admin/ad-level", json={"level": 1}).status_code == 403


def test_signup_can_neither_ask_for_superuser_nor_take_an_admin_address(app, client):
    app.config["ADMIN_EMAILS"] = ["admin@example.com"]
    assert signup(client, email="Admin@Example.com").status_code == 403
    client.post("/api/auth/signup", json={
        "name": "x", "email": "x@example.com", "password": "supersecret", "is_superuser": True, "is_admin": True,
    })
    assert client.get("/api/auth/me").get_json()["user"]["is_admin"] is False


def test_an_existing_account_in_admin_emails_is_admin(app, client):
    signup(client, email="admin@example.com")
    app.config["ADMIN_EMAILS"] = ["admin@example.com"]
    assert client.get("/api/admin/stats").status_code == 200


def test_create_superuser_makes_promotes_resets_and_revokes(app, client):
    from scripts.create_superuser import set_superuser

    set_superuser("New@Example.com", "Super", "a-long-password")
    user = User.query.filter_by(email="new@example.com").one()
    assert user.is_admin and user.check_password("a-long-password")
    login = {"email": "new@example.com", "password": "a-long-password"}
    assert client.post("/api/auth/login", json=login).get_json()["user"]["is_admin"] is True

    set_superuser("new@example.com", "ignored", None)  # Enter at the prompt keeps the password
    assert user.check_password("a-long-password") and user.name == "Super"
    set_superuser("new@example.com", "", None, revoke=True)
    assert not user.is_admin


def test_a_database_from_before_superusers_gets_the_column(tmp_path):
    path = tmp_path / "old.db"
    with sqlite3.connect(path) as old:
        old.execute(
            "CREATE TABLE users (id INTEGER PRIMARY KEY, email VARCHAR(255) NOT NULL, name VARCHAR(255) NOT NULL, "
            "password_hash VARCHAR(255), provider VARCHAR(20) NOT NULL, avatar_url VARCHAR(500), created_at DATETIME)"
        )
        old.execute("INSERT INTO users (email, name, provider) VALUES ('a@example.com', 'A', 'local')")

    class Config(TestConfig):
        SQLALCHEMY_DATABASE_URI = f"sqlite:///{path}"
        SQLALCHEMY_ENGINE_OPTIONS = {}

    for _ in range(2):  # and a second start changes nothing
        with create_app(Config).app_context():
            assert User.query.one().is_admin is False


# ---------- feedback ----------


def test_feedback_is_saved_changed_taken_back_and_shown_again(client, fake_hybrid_index, fake_llm):
    answer = _ask(client, "Who is Hanuman?")["message_id"]
    assert _rate(client, answer, "down", "  Too short  ").status_code == 200
    shown = client.get(f"/api/chat/history?conversation={A}").get_json()["messages"][1]
    assert shown["id"] == answer and shown["feedback"] == {"rating": "down", "comment": "Too short"}

    _rate(client, answer, "up")
    assert Feedback.query.one().to_public_dict() == {"rating": "up", "comment": None}
    _rate(client, answer, None)
    assert Feedback.query.count() == 0


def test_feedback_only_on_your_own_answers(app, fake_hybrid_index, fake_llm):
    mine, theirs, stranger = app.test_client(), app.test_client(), app.test_client()
    answer = _ask(mine, "Who is Hanuman?")["message_id"]
    _ask(theirs, "hello", B)
    assert _rate(theirs, answer, "down").status_code == 404
    assert _rate(stranger, answer, "down").status_code == 404
    assert _rate(mine, answer - 1, "down").status_code == 404  # the question, not an answer
    assert _rate(mine, answer, "sideways").status_code == 400
    assert Feedback.query.count() == 0


def test_deleting_a_conversation_deletes_its_feedback(client, fake_hybrid_index, fake_llm):
    _rate(client, _ask(client, "one", A)["message_id"], "up")
    _rate(client, _ask(client, "two", B)["message_id"], "down")
    client.post("/api/chat/clear", json={"conversation_id": A})
    assert [f.rating for f in Feedback.query] == ["down"]


# ---------- the dashboard ----------


def test_stats_count_questions_sessions_and_feedback(app, fake_hybrid_index, fake_llm):
    guest, admin = app.test_client(), app.test_client()
    _rate(guest, _ask(guest, "Who is Hanuman?")["message_id"], "up")
    _ask(guest, "who is hanuman")
    _ask(guest, "Who is Sita?", B)
    old = Message(role="user", content="long ago", guest_session_id=Message.query.first().guest_session_id)
    old.created_at = db.func.datetime("now", "-10 days")
    db.session.add(old)
    db.session.commit()
    signup_superuser(admin)

    s = admin.get("/api/admin/stats?days=7").get_json()
    assert (s["current"]["questions"], s["current"]["sessions"], s["current"]["readers"]) == (3, 2, 1)
    assert s["current"]["satisfaction"] == 1 and s["previous"]["questions"] == 1
    assert len(s["questions_by_day"]) == 7 and sum(s["questions_by_day"].values()) == sum(s["questions_by_hour"]) == 3
    assert s["top_questions"][0] == {"question": "Who is Hanuman?", "count": 2}
    assert s["books"] == [{"name": "ramayana.pdf", "count": 3}]
    assert s["seconds"]["median"] is not None and s["unanswered"] == 0
    assert s["guests"] == {"total": 1, "reached_limit": 0, "signed_up": 0}


def test_stats_on_an_empty_site(client):
    signup_superuser(client)
    s = client.get("/api/admin/stats").get_json()
    assert s["current"]["satisfaction"] is None and s["seconds"] == {"median": None, "p95": None} and s["days"] == 30


def test_sessions_can_be_found_and_read_from_first_question_to_last(app, fake_hybrid_index, fake_llm):
    guest, admin = app.test_client(), app.test_client()
    _ask(guest, "Who is Hanuman?")
    _rate(guest, _ask(guest, "And 100% of his strength?")["message_id"], "down", "Wrong")
    _ask(guest, "Who is Sita?", B)
    signup_superuser(admin)

    def found(**query):
        return [s["first_question"] for s in admin.get("/api/admin/sessions", query_string=query).get_json()["sessions"]]

    assert found() == ["Who is Sita?", "Who is Hanuman?"]
    assert found(show="down") == found(show="comments") == found(q="100%") == ["Who is Hanuman?"]
    assert found(show="up") == found(show="distress") == found(q="100_") == []

    session = admin.get("/api/admin/sessions?show=down").get_json()["sessions"][0]
    assert (session["questions"], session["down"], session["comments"]) == (2, 1, 1)
    transcript = admin.get(f"/api/admin/sessions/{session['id']}").get_json()
    assert [m["role"] for m in transcript["messages"]] == ["user", "assistant"] * 2
    assert transcript["messages"][3]["feedback"]["comment"] == "Wrong"
    assert admin.get("/api/admin/sessions/999").status_code == 404


def test_export_pairs_answers_and_disarms_formulas(app, fake_hybrid_index, fake_llm):
    guest, admin = app.test_client(), app.test_client()
    _rate(guest, _ask(guest, '=HYPERLINK("http://x")')["message_id"], "up", "+1")
    signup_superuser(admin)
    rows = list(csv.DictReader(io.StringIO(admin.get("/api/admin/export.csv").get_data(as_text=True).lstrip("\ufeff"))))
    assert rows[0]["question"] == '\'=HYPERLINK("http://x")' and rows[0]["comment"] == "'+1"
    assert rows[0]["answer"] == "Fake answer." and rows[0]["rating"] == "up"


# ---------- ad level ----------


def test_ad_level(client):
    assert client.get("/api/admin/ad-level").get_json() == {"level": 0}
    signup_superuser(client)
    assert client.post("/api/admin/ad-level", json={"level": 2}).get_json() == {"level": 2}
    assert client.get("/api/admin/ad-level").get_json() == {"level": 2}
    assert client.post("/api/admin/ad-level", json={"level": 5}).status_code == 400


# ---------- the superuser in .env ----------


@pytest.fixture()
def env_app(tmp_path):
    """An app whose superuser comes from a .env that the test can rewrite."""
    env = tmp_path / ".env"

    def write(email, password):
        env.write_text(f"SUPERUSER_EMAIL={email}\nSUPERUSER_PASSWORD='{password}'\n")
        os.utime(env, ns=(write.clock, write.clock))
        write.clock += 1_000_000_000

    write.clock = 1_700_000_000_000_000_000
    write("Boss@Example.com", "first-long-password")

    class Config(TestConfig):
        ENV_FILE = str(env)

    # No open app context here: Flask-Login would remember the first user in it for every client.
    return create_app(Config), write


def _login(app, email, password):
    c = app.test_client()
    return c, c.post("/api/auth/login", json={"email": email, "password": password})


def test_the_env_superuser_exists_from_startup_and_sees_the_dashboard(env_app):
    app, _ = env_app
    c, r = _login(app, "boss@example.com", "first-long-password")
    assert r.status_code == 200 and r.get_json()["user"]["is_admin"] is True
    assert c.get("/api/admin/stats").status_code == 200
    with app.app_context():
        assert "first-long-password" not in User.query.one().password_hash


def test_a_password_changed_in_env_works_without_a_restart_and_signs_out_old_sessions(env_app):
    app, write = env_app
    old, _ = _login(app, "boss@example.com", "first-long-password")
    write("boss@example.com", "second # long $password")
    assert _login(app, "boss@example.com", "first-long-password")[1].status_code == 401
    new, r = _login(app, "boss@example.com", "second # long $password")
    assert r.status_code == 200
    assert new.get("/api/admin/stats").status_code == 200
    assert old.get("/api/admin/stats").status_code == 401


def test_changing_the_env_address_moves_the_power(env_app):
    app, write = env_app
    old, _ = _login(app, "boss@example.com", "first-long-password")
    write("next@example.com", "another-long-password")
    assert _login(app, "next@example.com", "another-long-password")[1].get_json()["user"]["is_admin"] is True
    assert old.get("/api/admin/stats").status_code == 403


def test_someone_who_took_the_address_first_is_signed_out(env_app):
    app, write = env_app
    squatter = app.test_client()
    signup(squatter, email="later@example.com")
    write("later@example.com", "another-long-password")
    assert squatter.get("/api/admin/stats").status_code == 401


def test_the_env_address_is_reserved_and_a_short_password_gives_no_superuser(env_app):
    app, write = env_app
    write("reserved@example.com", "another-long-password")
    assert signup(app.test_client(), email="reserved@example.com").status_code == 403
    write("tiny@example.com", "short")
    assert _login(app, "tiny@example.com", "short")[1].status_code == 401
