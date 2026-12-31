"""What a superuser can do about people, places and prices: restrictions, guests, tiers and discounts."""
from datetime import timedelta

import pytest

from src import discounts, finance, gate, plans, site_settings
from src.extensions import db
from src.models import AppSetting, Discount, Event, Message, Payment, Restriction, Subscription, User, Visit, utcnow
from src.rag import answer_question
from tests.conftest import FakeHybridIndex, FakeLLM, signup, signup_superuser
from tests.test_plans import _charged, razorpay  # noqa: F401

FAR = {"REMOTE_ADDR": "203.0.113.7"}
NEAR = {"REMOTE_ADDR": "203.0.113.8"}


def ask(client, where=None, **extra):
    return client.post("/api/chat", json={"question": "Who is Rama?", **extra}, environ_base=where or {})


@pytest.fixture()
def boss(app):
    client = app.test_client()
    signup_superuser(client)
    return client


def person(email="reader@example.com"):
    return User.query.filter_by(email=email).one()


# ---------- restrictions ----------


def test_a_restricted_address_may_read_but_not_ask(app, boss, fake_hybrid_index, fake_llm):
    guest, member = app.test_client(), app.test_client()
    assert signup(member, email="reader@example.com").status_code == 201
    assert boss.post("/api/admin/restrictions", json={"address": "203.0.113.7", "covers": "guests", "days": 7}).status_code == 200
    refused = ask(guest, FAR)
    assert refused.status_code == 403 and refused.get_json()["error"] == "restricted" and "Set-Cookie" not in refused.headers
    assert ask(guest, NEAR).status_code == 200 and guest.get("/api/site", environ_base=FAR).status_code == 200
    assert ask(member, FAR).status_code == 200  # guests only
    late = guest.post("/api/auth/signup", json={"name": "N", "email": "n@example.com", "password": "supersecret"}, environ_base=FAR)
    assert late.status_code == 403

    boss.post("/api/admin/restrictions", json={"address": "203.0.113.x", "covers": "everyone"})
    assert ask(member, NEAR).status_code == 403
    assert ask(boss, NEAR).status_code == 200  # a superuser can't lock themselves out
    for row in boss.get("/api/admin/restrictions").get_json()["restrictions"]:
        assert boss.delete(f"/api/admin/restrictions/{row['id']}").status_code == 200
    assert ask(member, NEAR).status_code == 200
    assert Event.query.filter(Event.kind.in_(("restrict", "lift"))).count() == 4


def test_a_restriction_ends_and_odd_ones_are_refused(app, boss):
    for wrong in ("", "nonsense", "10.0.0.0/8", "::/0", "127.0.0.1", "127.0.0.0/24"):
        assert boss.post("/api/admin/restrictions", json={"address": wrong, "covers": "guests"}).status_code == 400, wrong
    for wrong in ({"covers": "nobody"}, {"covers": "guests", "days": 0}, {"covers": "guests", "days": True}):
        assert boss.post("/api/admin/restrictions", json={"address": "203.0.113.7", **wrong}).status_code == 400
    rule = gate_rule("203.0.113.0/24", utcnow() - timedelta(minutes=1))
    assert gate.covering("203.0.113.7") is None
    rule.until = None
    assert gate.covering("203.0.113.7") is rule and gate.covering("not an address") is None
    assert str(gate.parse("2001:db8:1:2:3::9")) == "2001:db8:1:2::/64" == str(gate.parse("2001:db8:1:2::"))


def gate_rule(cidr, until):
    rule = Restriction(cidr=cidr, covers="guests", until=until)
    db.session.add(rule)
    db.session.commit()
    return rule


def test_one_reader_can_be_paused_and_given_their_own_credits(app, boss, fake_hybrid_index, fake_llm):
    reader = app.test_client()
    signup(reader, email="reader@example.com")
    path = f"/api/admin/people/{person().id}"
    assert boss.post(path, json={"action": "restrict", "days": 3}).status_code == 200
    assert ask(reader).get_json()["error"] == "restricted" and reader.get("/api/chat/conversations").status_code == 200
    assert [p["email"] for p in boss.get("/api/admin/people?show=restricted").get_json()["people"]] == ["reader@example.com"]
    boss.post(path, json={"action": "unrestrict"})
    assert boss.post(path, json={"action": "credits", "limit": 1}).status_code == 200
    assert [ask(reader).status_code for _ in range(2)] == [200, 429]
    assert boss.post(path, json={"action": "credits", "limit": 0}).status_code == 400
    boss.post(path, json={"action": "credits", "limit": None})
    assert ask(reader).status_code == 200


def test_many_at_once_but_never_yourself(app, boss):
    for n in range(3):
        signup(app.test_client(), email=f"r{n}@example.com")
    ids = [u.id for u in User.query]
    assert boss.post("/api/admin/people/bulk", json={"ids": ids, "action": "grant", "days": 5}).get_json() == {"done": 3, "skipped": 1}
    assert sum(u.is_pro for u in User.query) == 3
    for wrong in ({"ids": [], "action": "close"}, {"ids": ids, "action": "reset_link"}, {"ids": ["1"], "action": "close"}, {"ids": ids, "action": "grant"}):
        assert boss.post("/api/admin/people/bulk", json=wrong).status_code == 400


# ---------- guests ----------


def test_guests_are_one_row_that_opens_by_address(app, boss, fake_hybrid_index, fake_llm):
    one, two = app.test_client(), app.test_client()
    one.get("/api/site", environ_base=FAR)
    for _ in range(2):
        ask(one, FAR)
    ask(two, NEAR)
    app.test_client().get("/api/site", environ_base={"REMOTE_ADDR": "198.51.100.4"})  # looked, asked nothing
    tiers = {t["tier"]: t for t in boss.get("/api/admin/audience").get_json()["tiers"]}
    assert (tiers["guest"]["questions"], tiers["guest"]["readers"]) == (3, 2) and tiers["member"]["accounts"] == 1

    listed = boss.get("/api/admin/guests?sort=questions").get_json()
    by_address = {g["address"]: g for g in listed["guests"]}
    assert by_address["203.0.113.7"]["questions"] == 2 and by_address["198.51.100.4"]["questions"] == 0
    key = by_address["203.0.113.7"]["key"]
    seen = boss.get(f"/api/admin/guests/{key}").get_json()
    assert sum(seen["by_day"].values()) == 2 and seen["sessions"][0]["first_question"] == "Who is Rama?"
    assert boss.get("/api/admin/guests?q=198.51").get_json()["total"] == 1

    assert boss.delete(f"/api/admin/guests/{key}", json={}).status_code == 400
    assert boss.delete(f"/api/admin/guests/{key}", json={"confirm": True}).get_json() == {"deleted": 4}
    assert Message.query.count() == 2
    assert ask(one, FAR).get_json()["guest"]["remaining"] == 2  # deleting is no way to more free questions


def test_full_addresses_are_forgotten_on_time(app, client):
    client.get("/api/site", environ_base=FAR)
    visit = Visit.query.one()
    assert visit.address == "203.0.113.7" and visit.network == "203.0.113.x"
    visit.last_seen = utcnow() - timedelta(days=31)
    db.session.commit()
    gate.forget()
    assert Visit.query.one().address is None
    site_settings.put({"address_days": 0})
    client.get("/api/site", environ_base=NEAR)
    assert not Visit.query.filter(Visit.address.isnot(None)).count()
    Visit.query.update({Visit.last_seen: utcnow() - timedelta(days=91)})
    gate.forget()
    assert Visit.query.count() == 0


def test_a_reader_up_close_and_their_visits_leave_with_them(app, boss, fake_hybrid_index, fake_llm):
    reader = app.test_client()
    signup(reader, email="reader@example.com")
    reader.get("/api/site", environ_base=FAR)
    ask(reader)
    path = f"/api/admin/people/{person().id}"
    close = boss.get(path).get_json()
    assert sum(close["by_day"].values()) == 1 and close["visits"][0]["address"] == "203.0.113.7" and close["paid"] == 0
    assert reader.get("/api/auth/export").get_json()["visits"][0]["address"] == "203.0.113.7"
    boss.delete(path, json={"email": "reader@example.com"})
    assert Visit.query.filter(Visit.user_id != 0).count() == 0


# ---------- tiers ----------


def test_each_tier_has_its_own_advertisements_model_and_councils(app, boss, fake_hybrid_index, monkeypatch):
    asked = []
    monkeypatch.setattr("src.chat.answer_question", lambda *a, model, **k: asked.append(model) or ("An answer.", [], {"intent": "ramayana"}))
    changes = {"ads_guest": 2, "ads_member": 1, "model_member": "thoughtful", "council_guest": False, "sponsor_text": "Bhandarkar Institute"}
    assert boss.post("/api/admin/settings", json=changes).status_code == 200
    guest, member = app.test_client(), app.test_client()
    signup(member, email="reader@example.com")
    assert guest.get("/api/site").get_json()["ad_level"] == 2 and member.get("/api/site").get_json()["ad_level"] == 1
    assert guest.get("/api/site").get_json()["sponsor"]["text"] == "Bhandarkar Institute"
    assert ask(guest, mode="council").get_json()["error"] == "plan_needed"
    assert ask(member, mode="council").status_code == 200 and ask(guest).status_code == 200
    assert asked == ["gpt-5.6-luna", ""]
    person().pro_until = utcnow() + timedelta(days=1)
    db.session.commit()
    assert member.get("/api/site").get_json()["ad_level"] == 0


def test_choices_made_before_there_were_tiers_still_hold(app):
    db.session.add_all([AppSetting(key="ad_level", value="1"), AppSetting(key="answer_model", value="deep")])
    db.session.commit()
    assert [site_settings.get(f"ads_{t}") for t in site_settings.TIERS] == [1, 1, 0]
    assert site_settings.get("model_pro") == "deep"
    site_settings.put({"model_pro": "quick"})
    assert site_settings.get("model_pro") == "quick" and site_settings.get("model_guest") == "deep"


def test_giving_pro_a_stronger_model_shows_in_the_margin(app):
    before = finance.report(30)["plan"]["worst_margin"]
    site_settings.put({"model_pro": "deep"})
    assert finance.report(30)["plan"]["worst_margin"] < before


# ---------- discounts ----------


def test_a_gift_code_gives_pro_once(app, boss):
    made = boss.post("/api/admin/discounts", json={"code": "diwali26", "gift_days": 30, "max_uses": 1})
    assert made.status_code == 200 and made.get_json()["discounts"][0]["code"] == "DIWALI26"
    first, second = app.test_client(), app.test_client()
    signup(first, email="a@example.com")
    signup(second, email="b@example.com")
    assert first.post("/api/billing/code", json={"code": " Diwali26 "}).get_json()["user"]["plan"] == "pro"
    assert first.post("/api/billing/code", json={"code": "DIWALI26"}).status_code == 404  # all used
    assert second.post("/api/billing/code", json={"code": "DIWALI26"}).status_code == 404 and not person("b@example.com").is_pro
    gift = Discount.query.one()
    gift.max_uses = 5
    db.session.commit()
    assert discounts.redeem(person("a@example.com"), gift) == "You have already used this code."
    assert Discount.query.one().used == 1


def test_a_sale_lowers_the_price_and_the_page_must_have_shown_it(app, client, razorpay):  # noqa: F811
    boss = User.query.filter_by(email="admin@example.com").first() or User(email="boss@example.com", name="B", is_superuser=True)
    discounts.create({"percent": 20, "days": 7}, boss)
    discounts.create({"percent": 30, "code": "STUDENT"}, boss)
    assert client.get("/api/billing").get_json()["sale"]["price"] == 239
    signup(client)
    razorpay.plan["id"] = "plan_sale"

    def checkout(**sent):
        return client.post("/api/billing/checkout", json=sent)
    assert checkout(price=299).get_json()["changed"] is True and not razorpay.calls  # nothing was even asked of them
    assert checkout(price=239).status_code == 503  # the stand-in still says its plan charges 299
    razorpay.plan.update(item={"amount": 23900, "currency": "INR"})
    made = []
    from src import billing
    working = billing._razorpay
    billing._razorpay = lambda m, p, d=None: (made.append((m, p, d)), {"id": "plan_new"} if (m, p) == ("POST", "/plans") else working(m, p, d))[1]
    Discount.query.update({Discount.plan_id: None})
    db.session.commit()
    assert checkout(price=239).status_code == 200
    billing._razorpay = working
    assert made[0][2]["item"]["amount"] == 23900 and made[-1][2]["plan_id"] == "plan_new"
    _charged(client), _charged(client)
    assert Discount.query.filter_by(code=None).one().used == 1 and Payment.query.count() == 1
    assert Subscription.query.one().discount_id == Discount.query.filter_by(code=None).one().id


def test_discounts_that_make_no_sense_are_refused(boss):
    for wrong in ({}, {"percent": 10, "gift_days": 3, "code": "BOTH"}, {"gift_days": 30, "max_uses": 5}, {"gift_days": 30, "code": "FREE"},
                  {"percent": 95}, {"percent": 10, "code": "a b"}, {"percent": 80}):
        assert boss.post("/api/admin/discounts", json=wrong).status_code == 400, wrong
    assert boss.post("/api/admin/discounts", json={"percent": 80, "anyway": True}).status_code == 200
    assert boss.get("/api/admin/discounts/outlook?percent=80").get_json()["worst_profit"] < 0
    row = Discount.query.one().id
    assert boss.post(f"/api/admin/discounts/{row}", json={"off": True}).get_json()["discounts"][0]["on"] is False
    assert discounts.sale() is None


# ---------- how answers are written ----------


def _prompt(monkeypatch, question="Why did Rama kill Vali?", **options):
    llm = FakeLLM()
    monkeypatch.setattr("src.rag._make_llm", lambda: llm)
    answer_question(question, FakeHybridIndex(), **options)
    return llm.calls[-1]


def test_science_and_modern_life_sit_beside_the_answer(monkeypatch):
    whole = _prompt(monkeypatch)
    assert whole.index("## Answer") < whole.index("## As a scientist might think") < whole.index("## In today's life") < whole.index("## You might also ask")
    assert "all four" in whole and "{" not in whole.split("</context>")[1]
    assert "scientist might think" in _prompt(monkeypatch, council=True)
    for quiet in ({"style": {"lenses": False}}, {"persona_id": "ravana"}, {"question": "My father passed away and I feel lost"}):
        assert "scientist might think" not in _prompt(monkeypatch, **quiet)


def test_length_and_humour_follow_the_settings(monkeypatch):
    prompt = _prompt(monkeypatch, style={"length": "short", "humour": False})
    assert "120-200 words" in prompt and "no humour at all" in prompt
    assert "220-380 words" in _prompt(monkeypatch)
    assert plans.CHOICES[site_settings.SETTINGS["model_guest"].default].model == ""


def test_lapsed_restrictions_are_forgotten_and_open_ended_ones_stay(app):
    from datetime import timedelta

    from src import gate
    from src.models import Restriction, utcnow

    now = utcnow()
    for cidr, until in (("203.0.113.1/32", now - timedelta(days=91)), ("203.0.113.2/32", now - timedelta(days=5)), ("203.0.113.3/32", None)):
        db.session.add(Restriction(cidr=cidr, covers="guests", until=until))
    db.session.commit()
    gate.forget()
    assert {r.cidr for r in Restriction.query} == {"203.0.113.2/32", "203.0.113.3/32"}
