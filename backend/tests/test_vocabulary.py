import pytest

from src.retrieval import _tokenize
from src.vocabulary import bridge


@pytest.mark.parametrize("question, word", [
    ("Why did Rama kill Bali by hiding?", "Ruma"),
    ("What was the agnee parikhsha?", "pyre"),
    ("the story of Jay & Vijay at Vishnu's dwar", "door-keepers"),
    ("Who am I?", "Atman"),
])
def test_bridge_supplies_the_books_own_words(question, word):
    assert word in bridge(question)[1]


def test_bridge_is_silent_on_ordinary_questions():
    assert bridge("Who is Hanuman?") == ("", "", [])


def test_tokenizer_folds_accents_but_keeps_devanagari_intact():
    assert _tokenize("Báli Sítá Rāma") == ["bali", "sita", "rama"]
    assert _tokenize("राम सीता") == ["राम", "सीता"]


def test_landmark_passages_lead_the_context_and_are_not_repeated():
    from langchain_core.documents import Document
    from src.agents import get_agent
    from src.rag import _join_overlapping, _retrieve_for
    from tests.conftest import FakeHybridIndex

    key = Document(page_content="What fame, from one thou hast not slain", metadata={"source_file": "v.pdf", "page": 1241})
    other = Document(page_content="other", metadata={"source_file": "x.pdf", "page": 0})
    index = FakeHybridIndex([(other, 0.4), (key, 0.01)])
    index.passages = lambda marks: [key] if marks else []

    out = _retrieve_for(get_agent("nyaya"), "Why did Rama kill Vali?", index, 6, 20, 0.25)
    assert out == [(key, 1.0), (other, 0.4)]
    assert _join_overlapping("abc " + "x" * 30, "x" * 30 + " def") == "abc " + "x" * 30 + " def"


def test_index_finds_passages_by_printed_page():
    from src.retrieval import HybridIndex
    from tests.test_agents import _Store

    index = HybridIndex(_Store(), "unused")
    assert [d.page_content for d in index.passages([("b.pdf", 2)])] == ["the self is brahman"]
    assert index.passages([("b.pdf", 1)]) == [] and index.passages([]) == []


def test_a_personal_dilemma_reaches_the_gita():
    from src import corpus
    _, _, marks = bridge("I am torn between my duty to my parents and the life I want")
    assert (corpus.GITA, 69) in marks
    assert bridge("What is the duty of a king?")[2] == []


def test_tara_is_valis_queen_unless_the_question_says_otherwise():
    assert "Vali" in bridge("Who is Tara?")[0]
    assert "Vali" not in bridge("Who is Tara, the wife of Brihaspati?")[0]
    assert bridge("What did Avatara mean?")[2] == []
