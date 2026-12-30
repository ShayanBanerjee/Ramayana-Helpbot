import re
from pathlib import Path

import pytest
from langchain_core.documents import Document

from src import corpus
from src.agents import AGENTS, COUNCIL_SIZE, convene, convene_all, get_agent, route
from src.rag import _sources_from_scored_docs, answer_question
from src.retrieval import HybridIndex
from tests.conftest import FakeHybridIndex


@pytest.mark.parametrize("question, expected", [
    ("Why did Rama kill Bali from hiding?", "nyaya"),
    ("Why did Rama kill Vali while hidden behind a tree?", "nyaya"),
    ("What did Sita say before the Agni Pariksha?", "maithili"),
    ("Who am I?", "atman"),
    ("What does Advaita Vedanta teach about maya?", "atman"),
    ("Tell me the story of Jaya and Vijaya", "katha"),
    ("Tell me about Jay & Vijay at Vishnu's gate", "katha"),
    ("How was Hanuman born?", "katha"),
    ("How long is a yuga?", "loka"),
    ("How does Tulsidas's telling differ from Valmiki's?", "tulana"),
    ("I am torn between my parents and my career", "sarathi"),
    ("Is there scientific evidence for Ram Setu?", "vijnana"),
    ("Is this just a myth, an atheist might ask?", "tarka"),
    ("What does bhakti mean to a devotee?", "bhakta"),
])
def test_route_picks_the_specialist(question, expected):
    assert route(question).id == expected


@pytest.mark.parametrize("question", ["Who is Hanuman?", "Summarize the Balakanda in a few key events.", "", None])
def test_route_leaves_general_questions_to_the_general_guide(question):
    assert route(question) is None


def test_get_agent_ignores_unknown_and_malformed_ids():
    assert get_agent("nyaya").id == "nyaya"
    for bad in ("nope", None, 7, ["nyaya"], {}):
        assert get_agent(bad) is None


def test_council_is_three_distinct_agents_led_by_the_relevant_one():
    for q in ("Why did Rama kill Vali?", "Who is Hanuman?", "Sita, Vali, maya, yuga, origin, compare"):
        agents = convene(q)
        assert len(agents) == COUNCIL_SIZE == len({a.id for a in agents})
    assert convene("What did Sita feel?")[0].id == "maithili"


def test_agents_never_lean_on_an_excluded_text():
    for a in AGENTS:
        assert not set(a.sources) & set(corpus.EXCLUDED_SOURCES)


def test_frontend_lists_the_same_agents():
    js = Path(__file__).resolve().parents[2] / "frontend" / "src" / "agentsData.js"
    ids = re.findall(r'^\s+id: "(\w+)"', js.read_text(), re.M)
    assert sorted(ids) == sorted(a.id for a in AGENTS)


def test_answer_uses_chosen_agent_over_automatic_routing(fake_llm):
    fake_llm.script = {"Classify the user's message": "RAMAYANA"}
    _, _, meta = answer_question("Who am I?", FakeHybridIndex(), agent_id="katha")
    assert meta["agent"] == "katha"
    assert "KATHA" in fake_llm.calls[-1]


def test_unknown_agent_falls_back_to_routing(fake_llm):
    fake_llm.script = {"Classify the user's message": "RAMAYANA"}
    _, _, meta = answer_question("Who am I?", FakeHybridIndex(), agent_id="zeus")
    assert meta["agent"] == "atman"


def test_council_returns_three_views_and_a_synthesis(fake_llm):
    fake_llm.script = {
        "Classify the user's message": "RAMAYANA",
        "closing word": "## Answer\nThe voices part ways.",
        "one of several voices": "My view.",
    }
    answer, sources, meta = answer_question("Why did Rama kill Vali?", FakeHybridIndex(), council=True)
    assert "part ways" in answer
    assert [v["view"] for v in meta["council"]] == ["My view."] * 3
    assert meta["council"][0]["agent"] == "nyaya"
    assert len(sources) == 1  # the same page from all three agents is cited once


def test_off_topic_question_never_convenes_the_council(fake_llm):
    fake_llm.script = {"Classify the user's message": "OFF_TOPIC"}
    _, _, meta = answer_question("Best pizza?", FakeHybridIndex(), council=True)
    assert meta == {"intent": "off_topic"}
    assert len(fake_llm.calls) == 1


def test_passages_are_only_exposed_for_public_domain_corpus_texts():
    def src(name):
        return _sources_from_scored_docs([(Document(page_content="text", metadata={"source_file": name, "page": 0}), 0.9)])[0]

    assert src(corpus.VALMIKI)["passage"] == "text"
    assert src("someones_uploaded_receipt.pdf")["passage"] is None  # user upload
    assert src("shiva_purana_shastri_part1.pdf")["passage"] is None  # modern translation


def test_chat_api_passes_agent_and_mode_and_returns_public_meta(client, fake_hybrid_index, monkeypatch):
    seen = {}

    def fake_answer(question, index, **kw):
        seen.update(kw)
        return "ok", [], {"intent": "ramayana", "agent": "atman", "search_query": "internal"}

    monkeypatch.setattr("src.chat.answer_question", fake_answer)
    res = client.post("/api/chat", json={"question": "Who am I?", "agent": "atman", "mode": "council"})
    assert seen["agent_id"] == "atman" and seen["council"] is True
    assert res.get_json()["meta"] == {"agent": "atman"}
    assert client.get("/api/chat/history").get_json()["messages"][-1]["meta"]["agent"] == "atman"


class _Store:
    """Vector store whose unfiltered search never surfaces the specialist's book."""

    docs = [
        Document(page_content="rama walks in the forest", metadata={"source_file": "a.pdf", "page": 1}),
        Document(page_content="the self is brahman", metadata={"source_file": "b.pdf", "page": 1}),
    ]

    def get(self, include=None, limit=None, offset=0):
        page = self.docs[offset:offset + limit]
        return {"documents": [d.page_content for d in page], "metadatas": [d.metadata for d in page]}

    def similarity_search_with_relevance_scores(self, query, k, filter=None):
        pool = [d for d in self.docs if d.metadata["source_file"] in filter["source_file"]["$in"]] if filter else self.docs[:1]
        return [(d, 0.5) for d in pool]


def test_preferred_sources_join_the_candidates_and_rerank_sees_the_plain_question():
    index = HybridIndex(_Store(), "unused")
    seen = []

    class Reranker:
        def predict(self, pairs):
            seen.extend(pairs)
            return [5.0 if "self" in p[1] else -5.0 for p in pairs]

    index._reranker = Reranker()
    out = index.retrieve("zzz extra words", prefer_sources=("b.pdf",), rerank_query="zzz")
    assert [d.metadata["source_file"] for d, _ in out] == ["b.pdf"]
    assert {p[0] for p in seen} == {"zzz"}
