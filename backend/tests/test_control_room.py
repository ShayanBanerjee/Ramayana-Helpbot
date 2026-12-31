"""What a superuser can do from the dashboard, and the guards around every request."""
import io
import sqlite3

import pytest

from app import create_app
from src import site_settings
from src.config import TestConfig
from src.extensions import db
from src.models import Event, User
from src.security import RateLimiter
from tests.conftest import signup, signup_superuser

ADMIN_GETS = ("settings", "people", "workflow", "live", "finance", "database", "database/users", "connections", "events", "backups/x",
              "people/1", "audience", "guests", "guests/x", "restrictions", "discounts", "discounts/outlook")
ADMIN_POSTS = ("settings", "people/1", "database", "people/bulk", "restrictions", "discounts", "discounts/1")


def test_every_control_is_closed_to_everyone_else(client):
    def codes():
        return {client.get(f"/api/admin/{r}").status_code for r in ADMIN_GETS} | {
            client.post(f"/api/admin/{r}", json={}).status_code for r in ADMIN_POSTS} | {
            client.delete(f"/api/admin/{r}", json={}).status_code for r in ("people/1", "guests/x", "restrictions/1")}
    assert codes() == {401}
    signup(client)
    assert codes() == {403}


def test_no_admin_route_was_forgotten(app):
    """A new /api/admin route has to be protected, or be added here on purpose."""
    open_ones = {str(r) for r in app.url_map.iter_rules() if str(r).startswith("/api/admin")
                 and not hasattr(app.view_functions[r.endpoint], "__wrapped__")}
    assert open_ones == set()


def test_settings_are_checked_saved_and_written_in_the_diary(client):
    signup_superuser(client)
    bad = client.post("/api/admin/settings", json={"member_daily": 30, "guest_limit": 9999})
    assert bad.status_code == 400 and site_settings.get("member_daily") == 20  # all or none
    for wrong in ({"nope": 1}, {"signups_open": "yes"}, {"guest_limit": 2.5}, {"ads_guest": True}, {"model_pro": "x"}, {"sponsor_link": "javascript:alert(1)"}, {"guest_limit": None}):
        assert client.post("/api/admin/settings", json=wrong).status_code == 400
    assert client.post("/api/admin/settings", json={"guest_limit": 3, "announcement": "Shubh Diwali"}).status_code == 200
    assert client.get("/api/site").get_json()["announcement"] == "Shubh Diwali"
    assert Event.query.filter_by(kind="setting").count() == 2


def test_pausing_and_closing_signups(app, client, fake_hybrid_index, fake_llm):
    signup_superuser(client)
    client.post("/api/admin/settings", json={"maintenance": True, "signups_open": False})
    guest = app.test_client()
    assert guest.post("/api/chat", json={"question": "Who is Rama?"}).status_code == 503
    assert signup(guest, email="late@example.com").status_code == 403
    assert client.post("/api/chat", json={"question": "Who is Rama?"}).status_code == 200


def test_looking_after_people(app, client):
    reader = app.test_client()
    signup(reader, email="reader@example.com")
    signup_superuser(client)
    who = User.query.filter_by(email="reader@example.com").one().id
    path = f"/api/admin/people/{who}"
    assert client.post(path, json={"action": "grant", "days": 30}).status_code == 200
    assert reader.get("/api/auth/me").get_json()["user"]["plan"] == "pro"
    assert [p["email"] for p in client.get("/api/admin/people?show=pro").get_json()["people"]] == ["reader@example.com"]
    assert "#reset=" in client.post(path, json={"action": "reset_link"}).get_json()["link"]
    client.post(path, json={"action": "close"})
    assert reader.get("/api/auth/me").get_json()["user"] is None
    assert reader.post("/api/auth/login", json={"email": "reader@example.com", "password": "supersecret"}).status_code == 403
    assert client.delete(path, json={"email": "wrong"}).status_code == 400
    assert client.delete(path, json={"email": "reader@example.com"}).status_code == 200
    me = client.get("/api/auth/me").get_json()["user"]["id"]
    assert client.post(f"/api/admin/people/{me}", json={"action": "close"}).status_code == 400
    kinds = [e.kind for e in Event.query.order_by(Event.id)]
    assert kinds == ["person_grant", "person_reset_link", "person_close", "person_delete"]


def test_the_workflow_shows_time_at_each_step(client, fake_hybrid_index, fake_llm):
    signup_superuser(client)
    client.post("/api/chat", json={"question": "Who is Rama?"})
    report = client.get("/api/admin/workflow").get_json()
    assert report["answers"] == 1 and report["live"]["writing"] == 0
    assert {s["stage"]: s["count"] for s in report["stages"]} == {"listen": 1, "read": 1, "write": 1, "first_word": 0}


def test_the_table_browser_hides_secrets(client):
    signup_superuser(client)
    page = client.get("/api/admin/database/users").get_json()
    assert "email" in page["columns"] and "password_hash" not in page["columns"]
    assert "token_hash" not in client.get("/api/admin/database/reset_tokens").get_json()["columns"]
    assert client.get("/api/admin/database/sqlite_master").status_code == 404


def test_backups_are_whole_and_names_cannot_wander(tmp_path):
    class OnDisk(TestConfig):
        SQLALCHEMY_DATABASE_URI = f"sqlite:///{tmp_path}/site.db"

    app = create_app(OnDisk)
    with app.app_context():
        client = app.test_client()
        signup_superuser(client)
        name = client.post("/api/admin/database", json={"task": "backup"}).get_json()["result"]
        assert client.post("/api/admin/database", json={"task": "check"}).get_json()["result"] == "ok"
        assert client.post("/api/admin/database", json={"task": "optimise"}).status_code == 200
        with sqlite3.connect(tmp_path / "backups" / name) as copy:
            assert copy.execute("SELECT count(*) FROM users").fetchone() == (1,)
        assert client.get(f"/api/admin/backups/{name}").data[:6] == b"SQLite"
        for wrong in ("site.db", "..%2Fsite.db", "grantha-20260101-000000.db"):
            assert client.get(f"/api/admin/backups/{wrong}").status_code == 404
        db.session.remove()


# ---------- guards ----------


def test_other_sites_cannot_act_for_a_reader(client):
    signup(client)
    evil = {"Origin": "https://evil.example"}
    assert client.post("/api/auth/logout", headers=evil).status_code == 403
    assert client.post("/api/auth/logout", headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
    assert client.post("/api/auth/logout", headers={"Origin": "http://localhost:5173"}).status_code == 200


@pytest.mark.parametrize("sent", ["[]", "7", "{broken", '{"question": ["a"]}', '{"question": {"a": 1}}'])
def test_odd_bodies_get_a_400_not_a_crash(client, sent):
    resp = client.post("/api/chat", data=sent, content_type="application/json")
    assert resp.status_code == 400 and resp.get_json()["error"]
    assert client.post("/api/auth/login", data='{"email": 5, "password": []}').status_code == 400


def test_replies_carry_safety_headers_and_big_bodies_are_refused(client):
    resp = client.get("/api/site")
    assert resp.headers["X-Content-Type-Options"] == "nosniff" and resp.headers["X-Frame-Options"] == "DENY"
    assert resp.headers["Cache-Control"] == "no-store"
    assert client.post("/api/chat", data=b'{"question": "' + b"x" * 70000 + b'"}').status_code in (400, 413)
    assert client.get("/api/nowhere").get_json() == {"error": "Not found"}


def test_guessing_a_password_is_slowed_down(app, client):
    app.config["RATE_LIMITS"] = True
    guess = {"email": "user@example.com", "password": "guess-guess"}
    codes = [client.post("/api/auth/login", json=guess).status_code for _ in range(11)]
    assert codes == [401] * 10 + [429]


def test_the_rate_limiter_forgets(monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr("src.security.time.monotonic", lambda: clock[0])
    limiter = RateLimiter()
    assert [limiter.allow("a", 2, 60) for _ in range(3)] == [0, 0, 61]
    clock[0] += 61
    assert limiter.allow("a", 2, 60) == 0


def test_an_upload_cannot_choose_where_it_is_written(client, fake_hybrid_index, monkeypatch):
    signup_superuser(client)
    seen = []
    monkeypatch.setattr("src.chat.ingest_pdfs_into_vectorstore", lambda paths, store: seen.extend(paths) or (1, 1))

    def send(name, data):
        return client.post("/api/ingest", data={"files": (io.BytesIO(data), name)}).status_code
    assert send("../../evil.pdf", b"%PDF-1.7 x") == 200
    assert ".." not in seen[0] and seen[0].endswith("evil.pdf")
    assert send("notes.pdf", b"MZ not a pdf") == 400


# ---------- saved answers and search ----------


def test_saving_and_searching_reach_only_your_own(app, client, fake_hybrid_index, fake_llm):
    signup(client)
    mine = client.post("/api/chat", json={"question": "Who is Hanuman?", "conversation_id": "aaaaaaaa-1"}).get_json()["message_id"]
    other = app.test_client()
    signup(other, email="other@example.com")
    assert other.post("/api/chat/save", json={"message_id": mine, "saved": True}).status_code == 404
    assert client.post("/api/chat/save", json={"message_id": mine, "saved": True}).get_json() == {"saved": True}
    assert len(client.get("/api/chat/saved").get_json()["saved"]) == 1 and other.get("/api/chat/saved").get_json()["saved"] == []
    assert client.get("/api/chat/search?q=hanuman").get_json()["found"][0]["conversation"] == "aaaaaaaa-1"
    assert other.get("/api/chat/search?q=hanuman").get_json()["found"] == []
