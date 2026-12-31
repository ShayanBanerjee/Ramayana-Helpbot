"""Remember me, provider sign-in, passwords, and leaving."""
import base64
import hashlib
import hmac
import json

import pytest

from src import accounts
from src.extensions import db, oauth
from src.models import Event, Feedback, Identity, LoginEvent, Message, Payment, User
from tests.conftest import signup

GOOGLE = {"sub": "g-1", "email": "user@example.com", "email_verified": True, "name": "Test User", "picture": "https://x/y.png"}


@pytest.fixture()
def providers(monkeypatch):
    """Google and Facebook as registered providers that say whatever the test wants."""
    said = {"google": dict(GOOGLE), "facebook": {"id": "f-1", "name": "F", "email": "user@example.com"}}

    class Google:
        def authorize_redirect(self, uri):
            from flask import redirect
            return redirect("https://accounts.example/?to=" + uri)

        def authorize_access_token(self):
            return {"userinfo": said["google"]}

    class Facebook(Google):
        def get(self, _path):
            return type("R", (), {"json": lambda self: said["facebook"], "raise_for_status": lambda self: None})()

    oauth._registry = {"google": (), "facebook": ()}
    monkeypatch.setattr(type(oauth), "google", Google(), raising=False)
    monkeypatch.setattr(type(oauth), "facebook", Facebook(), raising=False)
    return said


def _via(client, provider, query=""):
    client.get(f"/api/auth/{provider}{query}")
    return client.get(f"/api/auth/{provider}/callback").headers["Location"]


def _me(client):
    return client.get("/api/auth/me").get_json()["user"]


def _forget_session(client):
    """What closing the browser does."""
    client.delete_cookie("session")


def test_remember_me_survives_the_browser_and_plain_sign_in_does_not(client):
    signup(client)
    _forget_session(client)
    assert _me(client) is None
    login = {"email": "user@example.com", "password": "supersecret", "remember": True}
    resp = client.post("/api/auth/login", json=login)
    cookie = next(c for c in resp.headers.getlist("Set-Cookie") if c.startswith("grantha_remember"))
    assert "HttpOnly" in cookie and "SameSite=Lax" in cookie
    _forget_session(client)
    assert _me(client)["email"] == "user@example.com"


def test_signing_out_everywhere_ends_other_remembered_devices(app, client):
    signup(client)
    other = app.test_client()
    other.post("/api/auth/login", json={"email": "user@example.com", "password": "supersecret", "remember": True})
    assert client.post("/api/auth/logout-everywhere").status_code == 200
    assert _me(client) and _me(other) is None


def test_google_makes_an_account_and_finds_it_again_by_its_own_id(client, providers):
    assert "welcome=google" in _via(client, "google")
    client.post("/api/auth/logout")
    providers["google"]["email"] = "moved@example.com"  # they changed their address at Google
    _via(client, "google")
    assert User.query.count() == 1 and _me(client)["email"] == "user@example.com"


def test_whoever_registered_your_address_first_is_locked_out_when_you_arrive(app, client, providers):
    thief = app.test_client()
    signup(thief)
    assert "welcome=google" in _via(client, "google")
    assert _me(client)["has_password"] is False and _me(thief) is None
    again = thief.post("/api/auth/login", json={"email": "user@example.com", "password": "supersecret"})
    assert again.status_code == 401


@pytest.mark.parametrize("provider", ["facebook", "google"])
def test_an_unproven_address_never_opens_an_existing_account(app, client, providers, provider):
    signup(app.test_client())
    providers["google"]["email_verified"] = False
    assert "auth_error=sign_in_first" in _via(client, provider)
    assert _me(client) is None


def test_a_provider_never_opens_an_admin_account_by_email(app, client, providers):
    signup(app.test_client())
    app.config["ADMIN_EMAILS"] = ["user@example.com"]
    assert "auth_error=admin_must_link" in _via(client, "google")
    app.config["ADMIN_EMAILS"] = ["new@example.com"]
    providers["facebook"]["email"] = "new@example.com"
    assert "auth_error=reserved" in _via(client, "facebook")


def test_connecting_and_disconnecting_from_settings(client, providers):
    signup(client, email="someone@example.com")
    _via(client, "facebook", "?link=1")
    assert _me(client)["identities"] == ["facebook"] and _me(client)["has_password"]
    assert client.delete("/api/auth/identities/facebook").status_code == 200
    assert Identity.query.count() == 0


def test_the_only_way_in_cannot_be_disconnected(client, providers):
    _via(client, "google")
    assert client.delete("/api/auth/identities/google").status_code == 400
    assert client.post("/api/auth/password", json={"password": "a-new-password"}).status_code == 200
    assert client.delete("/api/auth/identities/google").status_code == 200


def test_one_provider_account_cannot_join_two_readers(app, client, providers):
    _via(app.test_client(), "google")
    signup(client, email="second@example.com")
    assert "already_linked" in _via(client, "google", "?link=1")


def test_cancelling_or_failing_at_the_provider_comes_back_politely(client, providers):
    assert "cancelled" in client.get("/api/auth/google/callback?error=access_denied").headers["Location"]
    del providers["google"]["sub"]
    assert "failed" in _via(client, "google")


def test_changing_a_password_needs_the_old_one_and_signs_out_the_rest(app, client):
    signup(client)
    other = app.test_client()
    other.post("/api/auth/login", json={"email": "user@example.com", "password": "supersecret"})
    assert client.post("/api/auth/password", json={"current": "wrong", "password": "another-one"}).status_code == 403
    assert client.post("/api/auth/password", json={"current": "supersecret", "password": "password"}).status_code == 400
    assert client.post("/api/auth/password", json={"current": "supersecret", "password": "another-one"}).status_code == 200
    assert _me(client) and _me(other) is None


def test_a_reset_link_works_once(client):
    signup(client)
    client.post("/api/auth/logout")
    link = accounts.make_reset_link(User.query.one())
    token = link.split("#reset=")[1]
    assert client.post("/api/auth/reset", json={"token": "nonsense", "password": "brand-new-one"}).status_code == 400
    assert client.post("/api/auth/reset", json={"token": token, "password": "brand-new-one"}).status_code == 200
    assert client.post("/api/auth/reset", json={"token": token, "password": "yet-another-1"}).status_code == 400


def test_preferences_keep_only_what_the_page_knows(client):
    signup(client)
    client.patch("/api/auth/me", json={"name": "  New   Name ", "prefs": {"theme": "dark", "is_admin": True, "text_size": "huge"}})
    assert (_me(client)["name"], _me(client)["prefs"]) == ("New Name", {"theme": "dark"})


def test_export_and_deletion_cover_everything(client, fake_hybrid_index, fake_llm):
    signup(client)
    reply = client.post("/api/chat", json={"question": "Who is Rama?"}).get_json()
    client.post("/api/chat/feedback", json={"message_id": reply["message_id"], "rating": "up"})
    db.session.add(Payment(id="pay_1", user_id=_me(client)["id"], amount=29900, currency="INR"))
    db.session.commit()
    data = client.get("/api/auth/export").get_json()
    assert [m["text"] for m in data["messages"]] == ["Who is Rama?", "Fake answer."] and data["payments"][0]["amount"] == 299
    assert "password" not in json.dumps(data["account"]).replace('["password"]', "")

    assert client.delete("/api/auth/me", json={"password": "wrong"}).status_code == 403
    assert client.delete("/api/auth/me", json={"password": "supersecret"}).status_code == 200
    assert _me(client) is None
    assert [m.query.count() for m in (User, Message, Feedback, LoginEvent)] == [0, 0, 0, 0]
    assert db.session.get(Payment, "pay_1").user_id is None  # the accounts still add up, without a name


def _signed(secret, payload):
    def enc(raw):
        return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()
    part = enc(json.dumps(payload).encode())
    return enc(hmac.new(secret.encode(), part.encode(), hashlib.sha256).digest()) + "." + part


def test_facebook_can_ask_for_deletion_but_only_with_its_signature(app, client, providers):
    app.config["FACEBOOK_CLIENT_SECRET"] = "fb-secret"
    _via(client, "facebook")
    url = "/api/auth/facebook/deletion"
    for bad in ("", "x.y", _signed("other", {"user_id": "f-1"}), _signed("fb-secret", ["f-1"])):
        assert client.post(url, data={"signed_request": bad}).status_code == 400
    assert User.query.count() == 1
    reply = client.post(url, data={"signed_request": _signed("fb-secret", {"user_id": "f-1"})}).get_json()
    assert User.query.count() == 0
    assert client.get("/api/auth/deletion/" + reply["confirmation_code"]).status_code == 200
    assert client.get("/api/auth/deletion/unknown").status_code == 404
    assert Event.query.filter_by(kind="facebook_deletion").count() == 1
