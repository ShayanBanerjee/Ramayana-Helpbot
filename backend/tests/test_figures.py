import re
from pathlib import Path

import pytest

from src import art, figures
from src.agents import AGENTS, convene, get_agent, route
from src.rag import answer_question
from tests.conftest import FakeHybridIndex, FakeLLM
from langchain_core.documents import Document

SRC = Path(__file__).resolve().parents[2] / "frontend" / "src"
TOLD = (
    "Da[aratha had four sons. ZúrpaGakhá came to the hut where Ráma and LakshmaG dwelt with Sítá. "
    "Jamáyu fought RávaG. King Sagar and Bhagírath. They crossed the Jumna to Chitrakúma's hill."
)


def tree(*rows):
    return "Told.\n\n```tree\ntitle: A family\n" + "\n".join(rows) + "\n```\n\nMore.\n\n## You might also ask\n- Why?"


def test_places_match_the_frontend_and_the_road_comes_first():
    js = (SRC / "sacredGeography.js").read_text()
    found = re.findall(r'^\s+id: "(\w+)", group: "(\w+)", name: "([^"]+)"', js, re.M)
    assert {i: n for i, _, n in found} == {i: name for i, (name, _) in figures.PLACES.items()}
    assert figures.ROAD == tuple(i for i, group, _ in found if group == "road")


def test_every_kind_of_drawing_has_a_guide_and_a_renderer():
    assert {a.figure for a in AGENTS if a.figure} == {*figures.KINDS, "pictures"}
    assert re.search(r"FIGURE_KINDS = \[(.*?)\]", (SRC / "Figure.jsx").read_text())[1].replace('"', "").split(", ") == list(figures.KINDS)


@pytest.mark.parametrize("question, guide", [
    ("Show me Ravana's family tree", "vamsha"),
    ("Who were the ancestors of Rama?", "vamsha"),
    ("Show me the route of Rama's exile on the map", "yatra"),
    ("Which places did Rama visit?", "yatra"),
    ("Put the Ramayana in order", "krama"),
    ("How did painters show the golden deer?", "chitra"),
])
def test_questions_that_want_a_drawing_reach_its_guide(question, guide):
    assert route(question).id == guide


@pytest.mark.parametrize("question", [
    "What is the picture of dharma in the Gita?", "What did Krishna teach in order to end his doubt?", "Why did Vibhishana leave his brother?",
])
def test_ordinary_questions_do_not(question):
    guide = route(question)
    assert guide is None or not guide.figure


def test_the_old_spellings_of_a_name_count_as_that_name():
    known = figures.Evidence([TOLD])
    for name in ("Dasharatha", "Shurpanakha", "Rama", "Lakshmana", "Sita", "Jatayu", "Ravana", "Sagara", "Bhagiratha", "Chitrakuta"):
        assert known.has(name), name
    for name in ("Kumbhakarna", "Mandodari", "Krishna", "Hanuman"):
        assert not known.has(name), name


def test_a_name_the_books_did_not_give_takes_its_branch_with_it():
    out = figures.keep_valid(
        tree("- Dasharatha | king, says Hanuman", "  - Rama | his eldest", "  - Meghanada | invented", "    - Lakshmana", "  - Lakshmana | his brother"),
        "tree", [TOLD],
    )
    assert "- Dasharatha\n  - Rama | his eldest\n  - Lakshmana | his brother\n```" in out
    assert "Meghanada" not in out and "Hanuman" not in out
    assert out.startswith("Told.") and out.endswith("- Why?")


def test_a_drawing_with_too_little_left_or_not_asked_for_is_removed():
    text = tree("- Dasharatha", "  - Rama", "  - Meghanada")
    assert figures.keep_valid(text, "tree", [TOLD]) == "Told.\n\nMore.\n\n## You might also ask\n- Why?"
    good = tree("- Dasharatha", "  - Rama", "  - Lakshmana")
    assert "```" not in figures.keep_valid(good, "", [TOLD])
    assert "```" not in figures.keep_valid(good, "map", [TOLD])
    assert figures.keep_valid(good + "\n\n" + good, "tree", [TOLD]).count("```tree") == 1
    assert figures.keep_valid("Plain words.", "tree", [TOLD]) == "Plain words."


def test_an_unclosed_drawing_is_still_closed():
    out = figures.keep_valid("Told.\n\n```tree\n- Dasharatha\n  - Rama\n  - Lakshmana", "tree", [TOLD])
    assert out.endswith("```") and out.count("```") == 2


def test_a_map_holds_only_places_that_were_offered():
    text = "Told.\n\n```map\n- ayodhya | He leaves.\n- atlantis | No.\n- dwarka | Not offered.\n- lanka | He fights Ravana.\n```"
    out = figures.keep_valid(text, "map", [TOLD], ["ayodhya", "lanka"])
    assert "- ayodhya | He leaves.\n- lanka | He fights Ravana." in out
    assert "atlantis" not in out and "dwarka" not in out


def test_places_are_offered_from_the_question_and_the_passages():
    assert figures.places_for("Show me the route of Rama's exile", []) == list(figures.ROAD)
    assert figures.places_for("Where did they go?", ["to Bharadvája's holy shade", "Chitrakúma's hill", "KishkindhÁ"]) == [
        "prayag", "chitrakoot", "kishkindha"]
    assert figures.places_for("Where does the soul go?", ["beyond the sun"]) == []
    assert figures.guidance("map", []) == ""


def ask(monkeypatch, answer, question, passages=TOLD, **how):
    llm = FakeLLM(default=answer, script={"Classify the user's message": "RAMAYANA"})
    monkeypatch.setattr("src.rag._make_llm", lambda: llm)
    index = FakeHybridIndex([(Document(page_content=passages, metadata={"source_file": "a.pdf", "page": 1}), 0.9)])
    return answer_question(question, index, **how), llm


def test_the_answer_carries_a_checked_drawing_and_the_next_question_does_not_see_it(monkeypatch):
    drawn = tree("- Dasharatha", "  - Rama", "  - Lakshmana", "  - Meghanada")
    (answer, _, meta), llm = ask(monkeypatch, drawn, "Show me the family tree of Dasharatha")
    assert meta["agent"] == "vamsha" and "```tree" in answer and "Meghanada" not in answer
    assert "DRAWING." in llm.calls[-1]
    (_, _, _), llm = ask(monkeypatch, "x", "And then?", history=[{"role": "assistant", "content": answer}])
    rewrite = next(c for c in llm.calls if "And then?" in c and "Told." in c)
    assert "```" not in rewrite


def test_a_character_and_a_council_draw_nothing(monkeypatch):
    drawn = tree("- Dasharatha", "  - Rama", "  - Lakshmana")
    (answer, _, _), llm = ask(monkeypatch, drawn, "Show me your family tree", persona_id="ravana")
    assert "```" not in answer and not any("DRAWING." in c for c in llm.calls)
    (answer, _, _), llm = ask(monkeypatch, drawn, "Show me the family tree of Dasharatha", council=True)
    assert "```" not in answer and not any("DRAWING." in c for c in llm.calls)


def test_the_guide_to_paintings_gets_notes_and_shows_up_to_four(monkeypatch):
    codes = "\n\n".join(f"![](art:{i})\n\nLook." for i in (*art.FEATURED, "ganga"))
    (answer, _, meta), llm = ask(monkeypatch, "Told.\n\n" + codes, "Show me some paintings")
    assert meta["agent"] == "chitra" and answer.count("![](art:") == 4 and "ganga" not in answer
    assert art.LIBRARY["golden-deer"]["look"] in llm.calls[-1]
    assert "chitra" not in [a.id for a in convene("Compare the paintings of Sita")]
    assert get_agent("chitra").figure == "pictures"


def test_notes_on_paintings_are_for_paintings_that_exist():
    assert all(i in art.LIBRARY and art.LIBRARY[i].get("look") for i in art.FEATURED)
    assert sum(1 for p in art.LIBRARY.values() if p.get("look")) >= 20


def test_paintings_can_be_asked_for_by_who_is_in_them():
    assert {"govardhan", "kaliya"} <= set(art.pictures_for("krishna govardhan kaliya", by_caption=True))
    shown = art.pictures_for("Show me paintings of Krishna", by_caption=True)
    assert len(shown) == art.OFFERED and all("Krishna" in art.LIBRARY[i]["title"] + art.LIBRARY[i]["alt"] for i in shown)
    assert art.pictures_for("Show me some paintings", by_caption=True) == []
    assert art.pictures_for("What did Krishna teach about duty?") == []
