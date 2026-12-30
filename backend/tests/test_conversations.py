import json
import sqlite3
import threading

from app import create_app
from src.config import TestConfig
from src.models import GUEST_MESSAGE_LIMIT, GuestSession, Message
from tests.conftest import FakeHybridIndex, signup

A, B = "aaaaaaaa-1111", "bbbbbbbb-2222"


def _ask(client, question, conversation=None, **extra):
    return client.post("/api/chat", json={"question": question, "conversation_id": conversation, **extra})


def test_each_visit_is_its_own_conversation_with_its_own_memory(client, fake_hybrid_index, fake_llm):
    signup(client)
    _ask(client, "Who is Hanuman?", A)
    fake_llm.calls.clear()
    _ask(client, "Who is Sita?", B)
    assert not any("Who is Hanuman?" in call for call in fake_llm.calls)

    listed = client.get("/api/chat/conversations").get_json()["conversations"]
    assert [(c["id"], c["title"]) for c in listed] == [(B, "Who is Sita?"), (A, "Who is Hanuman?")]
    messages = client.get(f"/api/chat/history?conversation={A}").get_json()["messages"]
    assert [m["role"] for m in messages] == ["user", "assistant"]


def test_messages_from_before_conversations_are_still_reachable(client, fake_hybrid_index, fake_llm):
    signup(client)
    _ask(client, "An old question")
    listed = client.get("/api/chat/conversations").get_json()["conversations"]
    assert listed[0]["id"] == "earlier"
    assert len(client.get("/api/chat/history?conversation=earlier").get_json()["messages"]) == 2


def test_clearing_one_conversation_keeps_the_others(client, fake_hybrid_index, fake_llm):
    signup(client)
    _ask(client, "one", A)
    _ask(client, "two", B)
    client.post("/api/chat/clear", json={"conversation_id": A})
    assert [c["id"] for c in client.get("/api/chat/conversations").get_json()["conversations"]] == [B]


def test_a_conversation_id_opens_nothing_for_someone_else(app, fake_hybrid_index, fake_llm):
    mine, theirs = app.test_client(), app.test_client()
    _ask(mine, "private", A)
    _ask(theirs, "hello", B)
    assert theirs.get(f"/api/chat/history?conversation={A}").get_json()["messages"] == []
    theirs.post("/api/chat/clear", json={"conversation_id": A})
    assert len(mine.get(f"/api/chat/history?conversation={A}").get_json()["messages"]) == 2


def test_streaming_reports_progress_then_the_same_answer_and_saves_it(client, fake_hybrid_index, fake_llm):
    fake_llm.script = {"Classify the user's message": "RAMAYANA"}
    res = _ask(client, "Who is Hanuman?", A, stream=True)
    events = [json.loads(line) for line in res.get_data(as_text=True).splitlines() if line.strip()]
    assert events[0] == {"type": "stage", "stage": "listening"}
    assert events[-1]["type"] == "done" and events[-1]["answer"] == "Fake answer."
    assert events[-1]["guest"]["remaining"] == GUEST_MESSAGE_LIMIT - 1
    assert len(client.get(f"/api/chat/history?conversation={A}").get_json()["messages"]) == 2


def test_failed_answers_do_not_cost_a_guest_a_question(client, fake_hybrid_index, monkeypatch):
    monkeypatch.setattr("src.chat.answer_question", lambda *a, **k: 1 / 0)
    assert _ask(client, "q", A).status_code == 502
    last = _ask(client, "q", A, stream=True).get_data(as_text=True).strip().splitlines()[-1]
    assert json.loads(last)["type"] == "error"
    assert client.get("/api/chat/conversations").get_json()["guest"]["remaining"] == GUEST_MESSAGE_LIMIT


def test_a_full_house_is_told_so_and_the_slot_comes_back(app, client, fake_hybrid_index, fake_llm):
    app.extensions["chat_slots"] = threading.BoundedSemaphore(1)
    app.extensions["chat_slots"].acquire()
    res = _ask(client, "q", A)
    assert res.status_code == 503 and res.get_json()["error"] == "busy" and res.headers["Retry-After"]
    app.extensions["chat_slots"].release()
    for _ in range(3):  # each answer must give its slot back, streamed or not
        assert _ask(client, "q", A).status_code == 200
    _ask(client, "q", A, stream=True).get_data()
    assert app.extensions["chat_slots"].acquire(timeout=2)


def test_overlong_questions_are_refused(client, fake_hybrid_index):
    assert _ask(client, "x" * 4001).status_code == 400


def _file_app(path):
    class FileConfig(TestConfig):
        SQLALCHEMY_DATABASE_URI = f"sqlite:///{path}"

    return create_app(FileConfig)


def test_old_databases_gain_the_conversation_column_and_keep_their_data(tmp_path):
    path = tmp_path / "old.db"
    with sqlite3.connect(path) as db:
        db.execute("CREATE TABLE messages (id INTEGER PRIMARY KEY, user_id INTEGER, guest_session_id VARCHAR(36), "
                   "role VARCHAR(16) NOT NULL, content TEXT NOT NULL, sources_json TEXT, meta_json TEXT, created_at DATETIME)")
        db.execute("INSERT INTO messages (user_id, role, content) VALUES (1, 'user', 'kept')")
    for _ in range(2):  # a second start must be harmless
        with _file_app(path).app_context():
            message = Message.query.one()
            assert message.content == "kept" and message.conversation_id is None


def test_a_guest_cannot_overspend_by_asking_from_many_tabs_at_once(tmp_path, monkeypatch):
    app = _file_app(tmp_path / "busy.db")
    app.extensions["hybrid_index"] = FakeHybridIndex()
    monkeypatch.setattr("src.chat.answer_question", lambda *a, **k: ("ok", [], {}))
    first = app.test_client()
    _ask(first, "q", A)
    cookie = first.get_cookie("guest_id").value
    codes = []

    def tab():
        client = app.test_client()
        client.set_cookie("guest_id", cookie)
        codes.append(_ask(client, "q", A).status_code)

    threads = [threading.Thread(target=tab) for _ in range(10)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert codes.count(200) == GUEST_MESSAGE_LIMIT - 1 and codes.count(403) == 10 - (GUEST_MESSAGE_LIMIT - 1)
    with app.app_context():
        assert GuestSession.query.one().message_count == GUEST_MESSAGE_LIMIT
