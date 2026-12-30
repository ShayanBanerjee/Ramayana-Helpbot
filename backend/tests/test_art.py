import os

from src import art
from src.rag import answer_question
from tests.conftest import FakeHybridIndex, FakeLLM

PUBLIC = os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "public", "library")


def test_every_picture_is_complete_and_in_both_sizes():
    assert len(art.LIBRARY) > 50
    for art_id, picture in art.LIBRARY.items():
        assert picture["title"] and picture["alt"] and picture["credit"] and picture["keys"], art_id
        assert all(k == k.lower() for k in picture["keys"]), art_id
        for path in (f"{art_id}.jpg", f"small/{art_id}.jpg"):
            assert os.path.exists(os.path.join(PUBLIC, path)), path


def test_pictures_are_offered_by_name_most_specific_first():
    assert "golden-deer" in art.pictures_for("Why did Rama chase the golden deer?")
    assert art.pictures_for("How was the Ganga brought to earth?")[0] == "ganga"
    assert art.pictures_for("What is a good life?") == []
    assert len(art.pictures_for("Hanuman Sita Ravana Lanka Vali Sugriva Bharata battle")) == art.OFFERED


def test_only_offered_pictures_survive_once_each():
    offered = ["ganga", "gajendra", "vamana"]
    text = (
        "One.\n![](art:ganga)\nTwo ![a](https://evil.example/x.png) here.\n\n![](art:nothing)\n![](art:ganga)\n"
        '![](art:gajendra "t")\n![](art:vamana)\nEnd.'
    )
    kept = art.keep_valid(text, offered)
    assert kept.count("![") == 2 and "evil" not in kept and "nothing" not in kept
    assert "One.\n\n![](art:ganga)\n\nTwo" in kept and kept.endswith("End.")


def test_an_answer_can_carry_a_picture_but_the_next_question_does_not_see_it(monkeypatch):
    llm = FakeLLM(default="He falls.\n\n![](art:ganga)\n\n![](art:vali)", script={"Classify the user's message": "RAMAYANA"})
    monkeypatch.setattr("src.rag._make_llm", lambda: llm)
    answer, _, _ = answer_question("Tell me of the Ganga", FakeHybridIndex())
    assert answer == "He falls.\n\n![](art:ganga)"
    assert any("art:ganga" in call for call in llm.calls)

    llm.calls.clear()
    answer_question("And then?", FakeHybridIndex(), history=[{"role": "assistant", "content": answer}])
    rewrite = next(c for c in llm.calls if "He falls." in c)
    assert "art:" not in rewrite
