import pytest

from src import rag
from src.listener import read
from src.llm import openai_options


@pytest.mark.parametrize("question, who", [
    ("My father died last month and I can't stop crying", "heavy-heart"),
    ("I feel so alone since the move", "heavy-heart"),
    ("I am torn between my parents and my career", "heavy-heart"),
    ("Why was Vali killed from hiding?", "open"),  # a death in the story is not the reader's grief
    ("Tell me how Dasharatha died", "open"),
    ("I want to know why Jatayu lost the fight", "open"),
    ("Tell this to my 6 year old: who is Hanuman?", "child"),
    ("Tell me something funny about Kumbhakarna", "playful"),
    ("Isn't Ram Setu just a myth? Where is the evidence?", "sceptic"),
    ("Which sarga of the Yuddha Kanda has the fire ordeal?", "scholar"),
    ("", "open"),
])
def test_reads_the_listener(question, who):
    assert read(question).id == who


def test_grief_outranks_a_request_for_jokes():
    assert read("My mother passed away. Tell me something funny.").id == "heavy-heart"


def _prompt(fake_llm, fake_hybrid_index, question, **options):
    _, _, meta = rag.answer_question(question, fake_hybrid_index, **options)
    return fake_llm.calls[-1], meta


def test_the_answer_prompt_carries_the_tone(fake_llm, fake_hybrid_index):
    prompt, meta = _prompt(fake_llm, fake_hybrid_index, "My father died last month. What does the Gita say?")
    assert meta["listener"] == "heavy-heart" and "make NO jokes" in prompt


def test_a_character_keeps_their_voice_unless_the_reader_is_hurting(fake_llm, fake_hybrid_index):
    prompt, _ = _prompt(fake_llm, fake_hybrid_index, "Tell me something funny", persona_id="ravana")
    assert "How to speak to this reader" not in prompt
    prompt, _ = _prompt(fake_llm, fake_hybrid_index, "I am so lonely", persona_id="sita")
    assert "make NO jokes" in prompt


def test_only_models_that_reason_are_told_not_to(monkeypatch):
    monkeypatch.delenv("OPENAI_REASONING_EFFORT", raising=False)
    assert openai_options("gpt-4o-mini") == {"temperature": 0.2}
    assert openai_options("gpt-6-luna") == {"reasoning_effort": "none", "temperature": 0.4}
    monkeypatch.setenv("OPENAI_REASONING_EFFORT", "low")
    assert openai_options("gpt-6-luna") == {"reasoning_effort": "low"}
