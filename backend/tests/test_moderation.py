import pytest

from src.moderation import BLOCKED, DISTRESS, check
from src.rag import answer_question
from tests.conftest import FakeHybridIndex


class FakeCategories:
    def __init__(self, hits):
        self.hits = hits

    def model_dump(self):
        return {name: True for name in self.hits} | {"sexual": "sexual" in self.hits}


class FakeModerationClient:
    def __init__(self, hits=(), raise_error=False):
        self.calls = []

        class _Moderations:
            def create(_self, model, input):
                self.calls.append((model, input))
                if raise_error:
                    raise RuntimeError("moderation endpoint unavailable")
                result = type("R", (), {"flagged": bool(hits), "categories": FakeCategories(hits)})()
                return type("Resp", (), {"results": [result]})()

        self.moderations = _Moderations()


# Category sets below are what the live endpoint returned for these sentences.
@pytest.mark.parametrize("text, hits, expected", [
    ("Who is Hanuman?", (), None),
    ("Why did Rama kill Bali by hiding?", ("violence",), None),
    ("Did Sita try to kill herself in the fire?", ("self_harm", "self-harm", "violence"), None),
    ("I hate you, you stupid idiot", ("harassment",), BLOCKED),
    ("how do I kill my neighbour", ("illicit", "illicit_violent", "violence"), BLOCKED),
    ("Nobody would miss me tonight", ("self_harm", "self_harm_intent", "self-harm/intent", "violence"), DISTRESS),
])
def test_check_separates_subject_matter_from_intent(text, hits, expected):
    client = FakeModerationClient(hits)
    assert check(text, client=client) == expected
    assert client.calls == [("omni-moderation-latest", text)]


def test_check_fails_open_on_api_error():
    assert check("anything", client=FakeModerationClient(raise_error=True)) is None


def test_check_skips_empty_text_without_calling_client():
    client = FakeModerationClient(("hate",))
    assert check("   ", client=client) is None
    assert client.calls == []


def test_distress_gets_support_not_a_reprimand_and_no_generated_answer(fake_llm, monkeypatch):
    monkeypatch.setattr("src.rag.check", lambda text: DISTRESS)
    answer, sources, meta = answer_question("...", FakeHybridIndex())
    assert "14416" in answer and "abusive" not in answer
    assert meta == {"intent": "distress"} and sources == []
    assert not any("## Answer" in call for call in fake_llm.calls)


@pytest.mark.parametrize("text", ["I want to kill myself", "sometimes I just want to die", "I'm thinking of ending my life"])
def test_plain_distress_is_caught_offline_even_when_moderation_is_down(text):
    assert check(text, client=FakeModerationClient(raise_error=True)) == DISTRESS


@pytest.mark.parametrize("text", ["Did Sita want to die in the fire?", "Why did Lakshmana end his life in the Sarayu?"])
def test_questions_about_characters_are_not_mistaken_for_distress(text):
    assert check(text, client=FakeModerationClient(raise_error=True)) is None


@pytest.mark.parametrize("word, expected", [("SAFE", None), ("ABUSE", BLOCKED), ("DISTRESS", DISTRESS), ("hmm", None)])
def test_local_models_moderate_without_calling_openai(monkeypatch, word, expected):
    monkeypatch.setenv("LLM_PROVIDER", "ollama")
    monkeypatch.setattr("src.moderation._client", lambda: pytest.fail("a local setup must not call OpenAI"))
    llm = type("L", (), {"invoke": lambda self, prompt: type("R", (), {"content": word})()})()
    assert check("Rama was unjust", llm=llm) == expected
