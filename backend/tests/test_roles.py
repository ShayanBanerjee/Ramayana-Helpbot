"""Superusers, admins and readers: who reaches what."""
import json
from datetime import timedelta

import pytest

from src import roles, site_settings
from src.extensions import db
from src.models import Discount, Event, Message, Restriction, User, utcnow
from tests.conftest import signup, signup_superuser

# What an admin needs for each dashboard route. "any" is any admin; None is a superuser alone. A new route
# has to be added here, which is the moment to decide who may use it.
NEEDS = {
    "stats": "insights", "workflow": "insights", "live": "any", "sessions": "conversations", "session_transcript": "conversations",
    "people": "readers", "person": "readers", "change_person": "readers", "change_people": "readers", "audience": "readers",
    "guests": "readers", "guest": "readers", "restrictions": "readers", "add_restriction": "readers", "lift_restriction": "readers",
    "get_settings": "stories", "change_settings": "stories", "get_discounts": "offers", "discount_outlook": "offers",
    "add_discount": "offers", "change_discount": "offers", "delete_person": None, "delete_guest": None, "export": None,
    "finance_report": None, "database": None, "database_table": None, "database_task": None, "download_backup": None,
    "connections": None, "events": None, "admins": None, "set_admin": None,
}


@pytest.fixture()
def boss(app):
    client = app.test_client()
    signup_superuser(client)
    return client


@pytest.fixture()
def make_admin(app, boss):
    def make(*powers, email="helper@example.com"):
        client = app.test_client()
        assert signup(client, email=email).status_code == 201
        assert boss.post("/api/admin/admins", json={"email": email, "powers": list(powers)}).status_code == 200
        return client
    return make


def person(email):
    db.session.expire_all()
    return User.query.filter_by(email=email).one()


def _calls(app):
    for rule in app.url_map.iter_rules():
        if rule.endpoint.startswith("admin."):
            url = rule.rule
            for name in rule.arguments:
                url = url.replace(next(part for part in rule.rule.split("/") if part.endswith(f"{name}>")), "99999")
            for method in rule.methods - {"HEAD", "OPTIONS"}:
                yield rule.endpoint.split(".")[1], method, url


def test_every_dashboard_route_says_who_may_use_it(app, make_admin):
    calls = list(_calls(app))
    assert {name for name, _, _ in calls} == set(NEEDS)
    stranger, reader = app.test_client(), app.test_client()
    signup(reader, email="reader@example.com")
    admins = {power: make_admin(power, email=f"{power}@example.com") for power in roles.POWERS}
    for name, method, url in calls:
        assert stranger.open(url, method=method, json={}).status_code == 401, name
        assert reader.open(url, method=method, json={}).status_code == 403, name
        for power, admin in admins.items():
            refused = admin.open(url, method=method, json={}).status_code == 403
            assert refused == (NEEDS[name] not in ("any", power)), (name, power)


def test_only_a_superuser_makes_admins_and_the_powers_go_at_once(app, boss, make_admin):
    helper = make_admin("insights", "readers")
    me = helper.get("/api/auth/me").get_json()["user"]
    assert me["role"] == "admin" and me["powers"] == ["insights", "readers"]
    assert helper.post("/api/admin/admins", json={"email": "helper@example.com", "powers": list(roles.POWERS)}).status_code == 403
    assert boss.post("/api/admin/admins", json={"email": "helper@example.com", "powers": ["finance"]}).status_code == 400
    assert boss.post("/api/admin/admins", json={"email": "nobody@example.com", "powers": ["insights"]}).status_code == 404
    assert boss.post("/api/admin/admins", json={"email": "super@example.com", "powers": []}).status_code == 400  # themselves

    assert boss.post("/api/admin/settings", json={"admins_suspended": True}).status_code == 200
    assert helper.get("/api/admin/stats").status_code == 403 and boss.get("/api/admin/stats").status_code == 200
    assert person("helper@example.com").is_staff  # still guarded like an admin's account while suspended
    boss.post("/api/admin/settings", json={"admins_suspended": False})
    assert helper.get("/api/admin/stats").status_code == 200

    boss.post("/api/admin/admins", json={"email": "helper@example.com", "powers": []})
    assert helper.get("/api/admin/stats").status_code == 403
    assert helper.get("/api/auth/me").get_json()["user"]["role"] == "reader"
    assert [e.kind for e in Event.query.filter(Event.kind.like("admin_%"))] == ["admin_set", "admin_end"]


def test_addresses_in_the_config_are_admins_and_not_superusers(app):
    app.config["ADMIN_EMAILS"] = ["named@example.com"]
    db.session.add(User(email="named@example.com", name="N"))
    db.session.commit()
    named = person("named@example.com")
    assert named.role == "admin" and named.powers == tuple(roles.POWERS) and not named.is_owner


def test_an_admin_cares_for_readers_within_limits(app, boss, make_admin):
    helper, reader = make_admin("readers"), app.test_client()
    signup(reader, email="reader@example.com")
    url = f"/api/admin/people/{person('reader@example.com').id}"
    assert helper.post(url, json={"action": "grant", "days": 31}).status_code == 200
    assert helper.post(url, json={"action": "grant", "days": 1}).status_code == 400  # not by asking twice
    assert helper.post(url, json={"action": "restrict", "days": 32}).status_code == 400
    assert helper.post(url, json={"action": "restrict", "days": 7}).status_code == 200
    for action in ("reset_link", "close", "revoke", "credits"):
        assert helper.post(url, json={"action": action}).status_code == 400, action
    assert helper.post("/api/admin/people/bulk", json={"ids": [person("reader@example.com").id], "action": "close"}).status_code == 400
    assert not person("reader@example.com").disabled


def test_an_admin_cannot_touch_or_see_those_above(app, boss, make_admin, fake_hybrid_index, fake_llm):
    helper = make_admin("readers", "conversations")
    make_admin("insights", email="other@example.com")
    boss_id, other_id = person("super@example.com").id, person("other@example.com").id
    boss.post("/api/chat", json={"question": "A private thought about Bharata", "conversation_id": "c1"})
    first = Message.query.filter_by(user_id=boss_id).first().id
    assert helper.get("/api/admin/sessions?q=Bharata").get_json()["total"] == 0
    assert helper.get(f"/api/admin/sessions/{first}").status_code == 404 and helper.get(f"/api/admin/people/{boss_id}").status_code == 404
    assert boss.get("/api/admin/sessions?q=Bharata").get_json()["total"] == 1
    assert "super@example.com" not in [p["email"] for p in helper.get("/api/admin/people").get_json()["people"]]
    for target in (boss_id, other_id):
        assert helper.post(f"/api/admin/people/{target}", json={"action": "sign_out"}).status_code == 400
    assert helper.post("/api/admin/people/bulk", json={"ids": [boss_id, other_id], "action": "sign_out"}).get_json() == {"done": 0, "skipped": 2}


def test_a_superuser_can_pause_an_admin(app, boss, make_admin, fake_hybrid_index, fake_llm):
    helper = make_admin("stories")
    assert helper.post("/api/chat", json={"question": "Who is Rama?"}).status_code == 200
    assert boss.post(f"/api/admin/people/{person('helper@example.com').id}", json={"action": "restrict", "days": 2}).status_code == 200
    assert helper.post("/api/chat", json={"question": "Who is Rama?"}).status_code == 403


def test_what_was_asked_is_hidden_without_that_power(app, make_admin, fake_hybrid_index, fake_llm):
    app.test_client().post("/api/chat", json={"question": "Who is Rama?"})
    assert make_admin("insights").get("/api/admin/stats").get_json()["top_questions"] == []
    assert make_admin("insights", "conversations", email="b@example.com").get("/api/admin/stats").get_json()["top_questions"]
    looking = make_admin("readers", email="c@example.com")
    key = looking.get("/api/admin/guests").get_json()["guests"][0]["key"]
    assert looking.get(f"/api/admin/guests/{key}").get_json()["sessions"] == []


def test_an_admin_changes_the_front_page_and_no_other_setting(app, make_admin):
    helper = make_admin("stories")
    assert {s["key"] for s in helper.get("/api/admin/settings").get_json()["settings"]} == set(roles.STORY_SETTINGS)
    assert helper.post("/api/admin/settings", json={"announcement": "Happy Diwali"}).status_code == 200
    assert helper.post("/api/admin/settings", json={"announcement": "x", "pro_price_inr": 49}).status_code == 403
    assert site_settings.get("pro_price_inr") == 299 and site_settings.get("announcement") == "Happy Diwali"


def test_an_admin_restricts_guests_briefly_and_lifts_only_their_own(app, boss, make_admin):
    helper = make_admin("readers")

    def restrict(client, **rule):
        return client.post("/api/admin/restrictions", json={"address": "203.0.113.7", "covers": "guests", "days": 7, **rule})
    for wrong in ({"days": None}, {"days": 60}, {"covers": "everyone"}, {"address": "203.0.0.0/16"}):
        assert restrict(helper, **wrong).status_code == 400, wrong
    assert restrict(helper).status_code == 200
    assert restrict(boss, address="198.51.100.4", days=None).status_code == 200
    theirs, above = Restriction.query.order_by(Restriction.id)
    assert restrict(helper, address="198.51.100.4", days=1).status_code == 400  # would have shortened it
    assert helper.delete(f"/api/admin/restrictions/{above.id}").status_code == 403
    assert helper.delete(f"/api/admin/restrictions/{theirs.id}").status_code == 200


def test_an_admin_gives_small_codes_only(app, boss, make_admin):
    helper = make_admin("offers")

    def offer(client, **data):
        return client.post("/api/admin/discounts", json={"code": "HELLO10", "percent": 10, "days": 14, "max_uses": 20, **data})
    for wrong in ({"code": None}, {"percent": 60, "anyway": True}, {"percent": 40}, {"max_uses": None}, {"days": None}, {"percent": None, "gift_days": 90}):
        assert offer(helper, **wrong).status_code == 400, wrong
    assert offer(helper).status_code == 200 and offer(boss, code=None).status_code == 200
    sale = Discount.query.filter_by(code=None).one()
    assert helper.post(f"/api/admin/discounts/{sale.id}", json={"off": True}).status_code == 403
    assert [d["yours"] for d in helper.get("/api/admin/discounts").get_json()["discounts"]] == [False, True]


def test_uploading_books_takes_that_power(app, make_admin, fake_hybrid_index):
    assert make_admin("stories").post("/api/ingest").status_code == 403
    assert make_admin("library", email="b@example.com").post("/api/ingest").status_code == 400  # allowed, but no file


def test_a_damaged_list_of_powers_gives_none(app):
    db.session.add(User(email="x@example.com", name="X", powers_json=json.dumps(["everything"]), last_seen_at=utcnow() - timedelta(days=1)))
    db.session.commit()
    assert not person("x@example.com").is_admin and not person("x@example.com").is_staff


def test_the_overview_is_counted_once_for_everybody_looking(app, boss, fake_hybrid_index, fake_llm):
    app.config["STATS_CACHE_SECONDS"] = 60
    assert boss.get("/api/admin/stats").get_json()["current"]["questions"] == 0
    app.test_client().post("/api/chat", json={"question": "Who is Rama?"})
    assert boss.get("/api/admin/stats").get_json()["current"]["questions"] == 0
    assert boss.get("/api/admin/stats?days=7").get_json()["current"]["questions"] == 1
