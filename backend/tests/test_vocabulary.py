import pytest

from src import corpus as c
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


def test_a_personal_choice_reaches_passages_about_choosing():
    from src import corpus as c

    pages = bridge("I have a hard choice to make between what I want and what others expect of me.")[2]
    assert (c.GITA, 69) in pages and (c.VALMIKI, 430) in pages
    assert (c.VALMIKI, 430) not in bridge("Why did Kaikeyi choose Bharata?")[2]


def test_kali_is_the_goddess_unless_the_age_is_meant():
    from src import corpus as c

    assert (c.DEVI_BHAGAVATA, 352) in bridge("Who is Kali?")[2]
    assert (c.DEVI_BHAGAVATA, 352) not in bridge("What happens in the Kali Yuga?")[2]


def test_consolation_is_for_the_grieving_not_for_every_death():
    from src import corpus as c

    assert (c.VALMIKI, 772) not in bridge("How did Dasharatha die?")[2]
    assert (c.VALMIKI, 1586) not in bridge("What is a setup in drama?")[2]


def test_tara_is_valis_queen_unless_the_question_says_otherwise():
    assert "Vali" in bridge("Who is Tara?")[0]
    assert "Vali" not in bridge("Who is Tara, the wife of Brihaspati?")[0]
    assert bridge("What did Avatara mean?")[2] == []


def test_local_legends_reach_the_pages_that_tell_them():
    from src import corpus as c

    for question, page in {
        "Why did Rama worship Durga in autumn?": (c.DEVI_BHAGAVATA, 196),
        "Who is Behula?": (c.DEVI_BHAGAVATA, 735),
        "What do the scriptures say about Kalighat?": (c.DEVI_BHAGAVATA, 527),
        "What happened at Gangasagar?": (c.VALMIKI, 204),
        "Did Dwarka really sink into the sea?": (c.VISHNU_DUTT, 510),
        "What happens at Gaya?": (c.AGNI, 469),
        "How was the bridge to Lanka built?": (c.VALMIKI, 1586),
        "What happens at Ram Setu?": (c.VALMIKI, 1586),
        "My father died last month and I can't stop crying": (c.VALMIKI, 772),
    }.items():
        assert page in bridge(question)[2], question


def test_stories_of_the_universe_reach_their_pages():
    from src import corpus as c

    for question, page in {
        "In the Yoga Vasishtha, how does Queen Lila find other worlds inside a small house?": (c.YOGA_VASISHTHA, 146),
        "What do the scriptures say about many universes, and has science found any?": (c.YOGA_VASISHTHA, 151),
        "What does the Devi Bhagavata say about countless universes in the pores of the Maha Virat?": (c.DEVI_BHAGAVATA, 610),
        "What happened when King Kakudmin took Revati to Brahma's court?": (c.BHAGAVATA_STUDY, 211),
        "Why did Vishvamitra create new stars for King Trishanku?": (c.VALMIKI, 260),
        "What does the Rig Veda's creation hymn say existed before the world?": (c.RIG_VEDA_2, 586),
    }.items():
        assert page in bridge(question)[2], question
    assert (c.YOGA_VASISHTHA, 146) not in bridge("What is the rasa lila of Krishna?")[2]


@pytest.mark.parametrize("question, page", [
    ("Is there a story where time runs differently in heaven?", (c.BHAGAVATA_STUDY, 211)),
    ("Does time pass more slowly in Brahma's world?", (c.BHAGAVATA_STUDY, 211)),
    ("Did Rama do right by Sita? Weigh both sides.", (c.UTTARA_KANDA, 180)),
    ("Was Rama unfair to Sita?", (c.UTTARA_KANDA, 180)),
])
def test_everyday_wording_reaches_the_page(question, page):
    assert page in bridge(question)[2]
