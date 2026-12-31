import pytest

from src import corpus, legends, rag
from src.vocabulary import bridge


@pytest.mark.parametrize("question, expected", [
    ("Who is Behula?", "behula"),
    ("Why is Durga Puja held in autumn?", "akal-bodhan"),
    ("Did a squirrel really help Rama?", "squirrel"),
    ("Tell me about Tirupati", "loan"),
    ("Who is Hanuman?", None),
    ("Who is Durga?", None),
])
def test_a_legend_is_recognised_only_when_named(question, expected):
    found = legends.legend_for(question)
    assert (found and found["id"]) == expected


def test_the_note_keeps_folk_memory_apart_from_scripture():
    for legend in legends.LEGENDS:
        note = legends.guidance(legend)
        assert "not scripture" in note and legend["told"] in note and legend["scripture"]["text"] in note


def test_funny_questions_reach_the_comic_scenes():
    pages = bridge("What is the funniest moment in the Ramayana?")[2]
    assert (corpus.VALMIKI, 1519) in pages and (corpus.VALMIKI, 1683) in pages


def test_only_grantha_tells_the_legend_not_a_character(fake_llm, fake_hybrid_index):
    _, _, meta = rag.answer_question("Did a squirrel really help Rama?", fake_hybrid_index)
    assert meta["legend"] == "squirrel"
    _, _, meta = rag.answer_question("Did a squirrel really help Rama?", fake_hybrid_index, persona_id="ravana")
    assert "legend" not in meta
