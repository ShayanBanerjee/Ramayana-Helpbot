"""The model layer, against a tiny OpenAI-compatible server on localhost."""
import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from src.llm import LLM, Settings, explain_failure, settings, strip_thinking


@pytest.fixture()
def server():
    class Handler(BaseHTTPRequestHandler):
        active = peak = 0
        lock = threading.Lock()
        bodies = []
        pieces = ["<thi", "nk>hmm, let me", " see</think>", "Rama ", "kept ", "his word."]

        def log_message(self, *args):
            pass

        def do_POST(self):
            cls = type(self)
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            with cls.lock:
                cls.bodies.append(body)
                cls.active += 1
                cls.peak = max(cls.peak, cls.active)
            time.sleep(0.08)
            base = {"id": "x", "created": 0, "model": body["model"]}
            self.send_response(200)
            if body.get("stream"):
                self.send_header("Content-Type", "text/event-stream")
                self.end_headers()
                for piece in cls.pieces:
                    chunk = {**base, "object": "chat.completion.chunk", "choices": [{"index": 0, "delta": {"role": "assistant", "content": piece}}]}
                    self.wfile.write(f"data: {json.dumps(chunk)}\n\n".encode())
                self.wfile.write(b"data: [DONE]\n\n")
            else:
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                message = {"role": "assistant", "content": "".join(cls.pieces)}
                self.wfile.write(json.dumps({**base, "object": "chat.completion", "choices": [{"index": 0, "message": message, "finish_reason": "stop"}],
                                             "usage": {"prompt_tokens": 3, "completion_tokens": 4, "total_tokens": 7}}).encode())
            with cls.lock:
                cls.active -= 1

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield Handler, f"http://127.0.0.1:{httpd.server_port}/v1"
    httpd.shutdown()


def _local(url, concurrency=2):
    return LLM(Settings("ollama", "test-model", url, "local", concurrency, 10))


def test_reads_a_local_server_and_hides_its_thinking(server):
    handler, url = server
    reply = _local(url).invoke("Who is Rama?")
    assert reply.content == "Rama kept his word."
    assert reply.usage_metadata["total_tokens"] == 7
    assert handler.bodies[0]["model"] == "test-model"


def test_streams_pieces_without_leaking_thoughts(server):
    pieces = [r.content for r in _local(server[1]).stream("Who is Rama?")]
    assert "".join(pieces) == "Rama kept his word."
    assert len([p for p in pieces if p]) >= 3


def test_calls_overlap_but_never_exceed_the_gate(server):
    handler, url = server
    llm = _local(url, concurrency=3)
    with ThreadPoolExecutor(10) as pool:
        assert len(list(pool.map(llm.invoke, ["q"] * 10))) == 10
    assert handler.peak == 3


def test_openai_key_is_never_handed_to_a_local_server(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "secret")
    monkeypatch.setenv("LLM_PROVIDER", "llamacpp")
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    assert settings().api_key == "local" and settings().is_local


def test_existing_openai_settings_keep_working(monkeypatch):
    for name in ("LLM_PROVIDER", "LLM_MODEL", "LLM_BASE_URL"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("OPENAI_MODEL", "gpt-4o-mini")
    assert (settings().provider, settings().model, settings().base_url) == ("openai", "gpt-4o-mini", None)


def test_unknown_provider_is_a_clear_error(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "olama")
    with pytest.raises(ValueError, match="olama"):
        settings()


def test_failures_are_explained_without_leaking_details():
    error = Exception("secret detail")
    error.code, error.status_code = "credit_balance_exhausted", 429
    assert "credits" in explain_failure(error)
    assert "secret" not in explain_failure(Exception("secret detail"))


def test_strip_thinking_survives_an_unfinished_thought():
    assert strip_thinking("<think>still going") == "" and strip_thinking("plain") == "plain"
