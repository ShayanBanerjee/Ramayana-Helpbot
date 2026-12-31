import pytest

from src.models import CachedAnswer

Q = "Who is Hanuman, and what does his devotion teach us?"


@pytest.fixture()
def ask(client, fake_hybrid_index, fake_llm):
    def _ask(question=Q, conversation="first-visit-1", **more):
        fake_llm.calls.clear()
        res = client.post("/api/chat", json={"question": question, "conversation_id": conversation, **more})
        assert res.status_code == 200
        return res.get_json(), len(fake_llm.calls)
    return _ask


def test_a_suggested_question_is_paid_for_once(ask):
    first, calls = ask(suggested=True)
    assert calls
    # The same words typed by hand, in another conversation, with sloppier punctuation.
    again, calls = ask(Q.rstrip("?").upper() + " ", "second-visit-2")
    assert calls == 0
    assert again["answer"] == first["answer"] and again["sources"] == first["sources"]


def test_what_a_reader_types_is_never_kept(ask):
    ask("Is my friend Meera right to leave?")
    ask("Is my friend Meera right to leave?", suggested="yes")
    assert CachedAnswer.query.count() == 0


def test_another_guide_or_a_follow_up_gets_its_own_answer(ask):
    ask(suggested=True)
    assert ask(conversation="second-visit-2", agent="nyaya")[1]
    assert ask(conversation="first-visit-1")[1]  # asked with history behind it


def test_can_be_turned_off_and_expires(app, ask):
    ask(suggested=True)
    app.config["ANSWER_CACHE_HOURS"] = 0
    assert ask(conversation="second-visit-2")[1]
