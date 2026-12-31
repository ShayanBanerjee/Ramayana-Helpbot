import re
from pathlib import Path

import pytest

from src import corpus, science
from src.agents import AGENTS, convene_all
from src.personas import PERSONAS, get_persona, voice_for
from src.rag import answer_question
from tests.conftest import FakeHybridIndex

FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "src"


def _ids(name):
    return sorted(re.findall(r'^    id: "([\w-]+)"', (FRONTEND / name).read_text(), re.M))


def test_frontend_lists_the_same_personas_and_science_notes():
    assert _ids("personasData.js") == sorted(p.id for p in PERSONAS)
    assert _ids("scienceData.js") == sorted(n.id for n in science.NOTES)


def test_personas_are_distinct_from_guides_and_rest_on_quotable_books():
    assert not {p.id for p in PERSONAS} & {a.id for a in AGENTS}
    for p in PERSONAS:
        assert p.landmarks, p.id
        assert all(corpus.may_show_passage(book) for book, _ in p.landmarks), p.id
    assert get_persona("zeus") is None and get_persona(["rama"]) is None


@pytest.mark.parametrize("question, expected", [
    ("Why did Rama kill Vali?", "vali"), ("Was the agni pariksha fair?", "sita"),
    ("Why does God allow suffering?", "ishvara"), ("What is duty?", "rama"),
])
def test_the_sabha_hears_the_person_most_affected(question, expected):
    assert voice_for(question).id == expected


def test_persona_answers_in_its_own_voice_even_if_the_topic_check_is_unsure(fake_llm):
    fake_llm.script = {"Classify the user's message": "OFF_TOPIC"}
    _, _, meta = answer_question("Were you afraid?", FakeHybridIndex(), persona_id="ravana")
    assert meta["persona"] == "ravana" and "agent" not in meta
    assert "giving voice to Ravana" in fake_llm.calls[-1]


def test_the_divine_voice_disclaims_revelation_and_gives_no_orders():
    guidance = get_persona("ishvara").guidance
    assert "not a revelation" in guidance and "No commands" in guidance and "If you don't" in guidance


def test_full_sabha_hears_five_voices_and_reports_progress(fake_llm):
    fake_llm.script = {"Classify the user's message": "RAMAYANA", "one of several voices": "A view.", "closing word": "Together."}
    events = []
    answer, _, meta = answer_question("Why did Rama kill Vali?", FakeHybridIndex(), full_sabha=True, emit=events.append)
    voices = [v["agent"] for v in meta["council"]]
    assert voices == ["nyaya", "bhakta", "tarka", "vijnana", "vali"] and answer == "Together."
    assert {e["id"] for e in events if e["type"] == "agent" and e["state"] == "done"} == set(voices)


def test_one_failing_voice_does_not_silence_the_council(fake_llm):
    fake_llm.script = {"Classify the user's message": "RAMAYANA", "one of several voices": "A view."}
    answer_whole = fake_llm.invoke

    def flaky(prompt):
        if "answering as TARKA" in prompt:
            raise RuntimeError("model hiccup")
        return answer_whole(prompt)

    fake_llm.invoke = flaky
    _, _, meta = answer_question("Why did Rama kill Vali?", FakeHybridIndex(), full_sabha=True)
    assert [v["agent"] for v in meta["council"]] == ["nyaya", "bhakta", "vijnana", "vali"]


def test_science_guide_gets_vetted_notes_and_cites_them(fake_llm):
    fake_llm.script = {"Classify the user's message": "RAMAYANA"}
    _, _, meta = answer_question("Is there scientific evidence about Ram Setu?", FakeHybridIndex())
    assert meta["agent"] == "vijnana"
    assert "does not show construction" in fake_llm.calls[-1]
    assert meta["science"][0]["id"] == "setu" and meta["science"][0]["url"].startswith("https://")


def test_scientist_gives_up_the_seat_when_there_is_no_research_to_cite():
    assert [a.id for a in convene_all("Who was Jatayu?")] == ["nyaya", "bhakta", "tarka", "tulana"]


def test_science_notes_say_so_when_there_are_none():
    assert "None on file" in science.as_context(science.notes_for("Who was Urmila?"))


def test_every_character_has_a_manner_and_speaks_without_the_guides_sections(fake_llm):
    assert all("speaks like this: " in p.guidance and "{" not in p.guidance for p in PERSONAS if p.id != "ishvara")
    answer_question("Were you afraid?", FakeHybridIndex(), persona_id="hanuman")
    prompt = fake_llm.calls[-1]
    assert "The reader says to Hanuman" in prompt and "As a scientist might think" not in prompt
