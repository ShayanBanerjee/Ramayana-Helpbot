"""Credits, Pro, Razorpay's messages and the finance report."""
import hashlib
import hmac
import json
import time
from datetime import timedelta

import pytest

from src import billing, finance, ledger, plans, site_settings
from src.extensions import db
from src.models import ModelUsage, Payment, Subscription, UsageCounter, User, utcnow
from tests.conftest import signup

SECRET = "hook"


def _ask(client, **extra):
    return client.post("/api/chat", json={"question": "Who is Rama?", **extra})


def _make_pro():
    User.query.one().pro_until = utcnow() + timedelta(days=10)
    db.session.commit()


def test_members_have_daily_credits_and_heavier_modes_cost_more(client, fake_hybrid_index, fake_llm):
    site_settings.put({"member_daily": 5})
    signup(client)
    assert _ask(client).get_json()["usage"]["remaining"] == 4
    assert _ask(client, mode="council").get_json()["usage"]["remaining"] == 0
    refused = _ask(client)
    assert refused.status_code == 429 and refused.get_json()["error"] == "limit_reached"


def test_an_answer_that_fails_costs_nothing(client, fake_hybrid_index, monkeypatch):
    signup(client)

    def broken(*args, **kwargs):
        raise RuntimeError("provider down")
    monkeypatch.setattr("src.chat.answer_question", broken)
    assert _ask(client).status_code == 502
    assert plans.usage(User.query.one())["used"] == 0


def test_only_pro_chooses_the_model(client, fake_hybrid_index, monkeypatch):
    asked = []
    monkeypatch.setattr("src.chat.answer_question", lambda *a, model, **k: asked.append(model) or ("An answer.", [], {"intent": "ramayana"}))
    signup(client)
    assert _ask(client, model="deep").get_json()["usage"]["used"] == 1
    _make_pro()
    assert _ask(client, model="deep").get_json()["usage"] | {"resets": ""} == {
        "plan": "pro", "used": 10, "limit": 2000, "remaining": 1990, "resets": "", "period": "month", "unlimited": False}
    assert asked == ["", "gpt-6.1-terra"]


def test_clearing_cookies_does_not_give_a_network_endless_questions(app, fake_hybrid_index, fake_llm):
    site_settings.put({"guest_network_daily": 5})
    answers = [_ask(app.test_client()).status_code for _ in range(6)]
    assert answers == [200] * 5 + [403]
    assert "127.0.0.1" not in "".join(row.who for row in UsageCounter.query)


def test_credits_cannot_be_overspent(app):
    assert [plans.take("user:1", "2026-01-01", 2, 5) for _ in range(4)] == [True, True, False, False]
    assert plans.take("user:1", "2026-01-01", 1, 5) and not plans.take("user:1", "2026-01-01", 1, 5)


# ---------- Razorpay ----------


@pytest.fixture()
def razorpay(app, monkeypatch):
    app.config.update(RAZORPAY_KEY_ID="id", RAZORPAY_KEY_SECRET="key", RAZORPAY_PLAN_ID="plan_1", RAZORPAY_WEBHOOK_SECRET=SECRET)
    calls = []
    plan = {"item": {"amount": 29900, "currency": "INR"}}

    def answer(method, path, data=None):
        calls.append((method, path, data))
        return plan if path.startswith("/plans") else {"id": "sub_1", "short_url": "https://rzp.io/x"}
    monkeypatch.setattr(billing, "_razorpay", answer)
    return type("Razorpay", (), {"calls": calls, "plan": plan})


def _hook(client, event, secret=SECRET, **entities):
    raw = json.dumps({"event": event, "payload": {k: {"entity": v} for k, v in entities.items()}}).encode()
    signature = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return client.post("/api/billing/webhook", data=raw, headers={"X-Razorpay-Signature": signature}).status_code


def _charged(client, **extra):
    end = int(time.time()) + 30 * 86400
    return _hook(client, "subscription.charged", subscription={"id": "sub_1", "status": "active", "current_end": end},
                 payment={"id": "pay_1", "amount": 29900, "currency": "INR", "status": "captured", "created_at": int(time.time())}, **extra)


def test_pro_is_not_on_sale_without_keys(client):
    signup(client)
    assert client.get("/api/billing").get_json()["can_buy"] is False
    assert client.post("/api/billing/checkout", json={"price": 299}).status_code == 503
    assert _hook(client, "subscription.charged", secret="") == 400


def test_only_razorpays_signed_word_makes_a_reader_pro(client, razorpay):
    signup(client)
    assert client.post("/api/billing/checkout", json={"price": 299}).get_json() == {"url": "https://rzp.io/x"}
    assert not User.query.one().is_pro
    assert _charged(client, secret="forged") == 400 and not User.query.one().is_pro
    assert [_charged(client), _charged(client)] == [200, 200]  # a repeat changes nothing
    assert User.query.one().is_pro and Payment.query.count() == 1
    assert client.post("/api/billing/checkout", json={"price": 299}).status_code == 409

    assert client.post("/api/billing/cancel").status_code == 200
    assert razorpay.calls[-1] == ("POST", "/subscriptions/sub_1/cancel", {"cancel_at_cycle_end": True})
    assert User.query.one().is_pro and client.get("/api/billing").get_json()["mine"]["renews"] is False
    _hook(client, "refund.processed", refund={"payment_id": "pay_1", "amount": 10000})
    assert Payment.query.one().refunded == 10000


def test_nobody_is_charged_a_price_the_page_did_not_show(client, razorpay):
    signup(client)
    razorpay.plan["item"]["amount"] = 39900
    assert client.post("/api/billing/checkout", json={"price": 299}).status_code == 503
    assert Subscription.query.count() == 0


def test_deleting_an_account_ends_its_subscription_first(client, razorpay, monkeypatch):
    signup(client)
    client.post("/api/billing/checkout", json={"price": 299})
    _charged(client)

    def down(*args):
        raise billing.Unavailable
    working = billing._razorpay
    monkeypatch.setattr(billing, "_razorpay", down)
    assert client.delete("/api/auth/me", json={"password": "supersecret"}).status_code == 502 and User.query.count() == 1
    monkeypatch.setattr(billing, "_razorpay", working)
    assert client.delete("/api/auth/me", json={"password": "supersecret"}).status_code == 200
    assert Subscription.query.one().status == "cancelled"


# ---------- finance ----------


def test_the_default_plan_makes_its_target_even_when_every_credit_is_spent(app):
    plan = finance.report(30)["plan"]
    assert plan["worst_margin"] >= site_settings.get("margin_target") / 100
    assert plan["typical_margin"] > plan["worst_margin"]


def test_credits_cover_what_each_model_costs(app):
    base = ledger.PRICES["gpt-6-luna"]
    for choice in plans.CHOICES.values():
        price = ledger.PRICES[choice.model or "gpt-6-luna"]
        assert choice.credits >= price[0] / base[0] and choice.credits >= price[2] / base[2]


def test_the_ledger_adds_up(app):
    usage = {"input_tokens": 1_000_000, "output_tokens": 100_000, "input_token_details": {"cache_read": 500_000}}
    ledger.record("gpt-6-luna", usage)
    ledger.record("gpt-6-luna", usage)
    ledger.flush()
    ledger.record("a-local-model", None)
    ledger.flush()
    assert ModelUsage.query.filter_by(model="gpt-6-luna").one().calls == 2
    assert ledger.cost_usd("gpt-6-luna", 1_000_000, 500_000, 100_000) == pytest.approx(0.105)
    db.session.add(Payment(id="p", amount=29900, refunded=29900, currency="INR"))
    db.session.add(Payment(id="q", amount=29900, currency="INR"))
    db.session.commit()
    report = finance.report(30)
    assert report["gross"] == 299 and report["model_cost"] == pytest.approx(0.21 * 92.4, abs=0.01)
    assert report["unpriced"] == ["a-local-model"]
    assert report["profit"] == pytest.approx(299 / 1.18 - 299 * 0.036 - 0.21 * 92.4 - 900, abs=0.05)
