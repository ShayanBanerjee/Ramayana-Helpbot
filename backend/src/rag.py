import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Dict, List, Optional, Tuple

from src import art, figures, legends, listener, science
from src.agents import Agent, convene, convene_all, get_agent, route
from src.corpus import may_show_passage
from src.llm import get_llm
from src.moderation import DISTRESS, check
from src.personas import get_persona, voice_for
from src.prompts import (
    AGENT_GUIDANCE_TEMPLATE,
    BASE_SYSTEM_PROMPT,
    CONTEXTUALIZE_PROMPT,
    COSMOLOGY_GUIDANCE,
    COUNCIL_SYNTHESIS_TEMPLATE,
    COUNCIL_VIEW_TEMPLATE,
    DISTRESS_RESPONSE,
    FINAL_CHECK,
    INTENT_CLASSIFIER_PROMPT,
    LENGTHS,
    LENSES,
    LISTENER_TEMPLATE,
    MODERATION_BLOCKED_RESPONSE,
    NO_HUMOUR,
    OFF_TOPIC_RESPONSE,
    SMALLTALK_SYSTEM_PROMPT,
    TOPIC_NOTE,
    TROUBLES,
    USER_PROMPT_TEMPLATE,
    VOICE_FINAL_CHECK,
    VOICE_PROMPT_TEMPLATE,
)
from src.quotes import verify
from src.vocabulary import books_for, bridge

log = logging.getLogger(__name__)


# Questions about "multiverse" / other worlds / cosmic structure. The Valmiki
# Ramayana never says "multiverse", so a plain vector/BM25 search for that word
# finds nothing useful — we append the text's own vocabulary to the *search*
# query (not the question the model sees) so retrieval reaches the passages on
# lokas, heavens and underworlds.
_COSMOLOGY_RE = re.compile(
    r"multiverse|parallel (?:universe|world|reality|realit)|other (?:world|universe|realm|dimension)s?|"
    r"many (?:world|universe)s?|multiple (?:world|universe)s?|cosmos|cosmolog|cosmic|\bloka|triloka|"
    r"three worlds|svarga|heaven|patala|rasatala|underworld|netherworld|brahmaloka|brahmanda|"
    r"dimension|realms?\b|creation of the (?:world|universe)",
    re.IGNORECASE,
)
_COSMOLOGY_SEARCH_TERMS = "loka triloka three worlds Svarga heaven Patala Rasatala Brahmaloka nether regions"


def is_cosmology_question(question: str) -> bool:
    return bool(_COSMOLOGY_RE.search(question or ""))


def expand_cosmology_query(search_query: str) -> str:
    """Adds the text's own world/loka vocabulary to a cosmology search query."""
    return f"{search_query} {_COSMOLOGY_SEARCH_TERMS}"


LANDMARK_SCORE = 1.0
BESIDE_LANDMARKS = 3  # ranked passages added when the landmarks already carry the story
MAX_LANDMARKS = 8  # pages, of about two chunks each: enough to be sure, not enough to drown the rest


def _display_page(meta: dict):
    # PyPDFLoader's "page" metadata is 0-indexed; show the human page number.
    page = meta.get("page")
    return page + 1 if isinstance(page, int) else page


def _build_context(scored_docs) -> str:
    if not scored_docs:
        return "No relevant context was retrieved from the indexed PDFs."
    parts = []
    for i, (d, score) in enumerate(scored_docs, 1):
        meta = d.metadata or {}
        parts.append(
            f"[Chunk {i}] source_file={meta.get('source_file')} page={_display_page(meta)} "
            f"relevance={score:.2f}\n{d.page_content.strip()}"
        )
    return "\n\n".join(parts)


def _join_overlapping(a: str, b: str) -> str:
    """Joins neighbouring chunks, dropping the overlap the text splitter leaves between them."""
    if b in a:
        return a
    for n in range(min(len(a), len(b)), 20, -1):
        if a.endswith(b[:n]):
            return a + b[n:]
    return a + "\n…\n" + b


def _sources_from_scored_docs(scored_docs) -> List[Dict[str, Any]]:
    sources = []
    for d, score in scored_docs:
        meta = d.metadata or {}
        sources.append({
            "source_file": meta.get("source_file"),
            "page": _display_page(meta),
            "relevance": round(float(score), 3),
            # The passage itself, for manuscript mode — public-domain corpus texts only.
            "passage": d.page_content.strip() if may_show_passage(meta.get("source_file")) else None,
        })
    # de-duplicate, keep the highest-relevance occurrence of each (file, page)
    best_by_key = {}
    for s in sources:
        key = (s.get("source_file"), s.get("page"))
        best = best_by_key.get(key)
        if best is None or s["relevance"] > best["relevance"]:
            best_by_key[key] = s
        elif s["relevance"] == best["relevance"] and s["passage"] and best["passage"]:
            best["passage"] = _join_overlapping(best["passage"], s["passage"])
    return sorted(best_by_key.values(), key=lambda s: s["relevance"], reverse=True)


def _usage_from(resp) -> Dict[str, int]:
    """Pulls token counts off a LangChain AIMessage's `usage_metadata` (set
    by ChatOpenAI on real calls). Missing/absent on FakeLLM responses in
    tests, so this degrades to zeros rather than raising.
    """
    u = getattr(resp, "usage_metadata", None) or {}
    return {
        "input_tokens": u.get("input_tokens", 0),
        "output_tokens": u.get("output_tokens", 0),
        "total_tokens": u.get("total_tokens", 0),
    }


def _make_llm():
    return get_llm()


Emit = Callable[[Dict[str, Any]], None]


def _silent(event: Dict[str, Any]) -> None:
    pass


def _write(llm, prompt: str, emit: Emit):
    """The answer the reader is waiting for: streamed as `token` events when someone is listening."""
    if emit is _silent or not hasattr(llm, "stream"):
        return llm.invoke(prompt)
    text, last = "", None
    for last in llm.stream(prompt):
        if last.content:
            text += last.content
            emit({"type": "token", "text": last.content})
    if last is not None:
        last.content = text
    return last


def classify_intent(question: str, llm=None) -> str:
    """Routes a message to one of SMALLTALK / RAMAYANA / OFF_TOPIC before any
    retrieval happens. Defaults to RAMAYANA on any unparseable/unexpected
    response — a classifier failure should never block a legitimate content
    question, only skip the (optional) small-talk/redirect shortcuts.
    """
    llm = llm or _make_llm()
    resp = llm.invoke(INTENT_CLASSIFIER_PROMPT.format(question=question))
    label = (resp.content or "").strip().upper()
    if "SMALLTALK" in label:
        return "SMALLTALK"
    if "OFF_TOPIC" in label or "OFF TOPIC" in label:
        return "OFF_TOPIC"
    return "RAMAYANA"


def contextualize_question(question: str, history: List[Dict[str, str]], llm=None) -> str:
    """Rewrites a follow-up question ("what about his brother?") into a
    standalone query using recent chat turns, so retrieval doesn't miss the
    referent. No-ops (returns the question unchanged) when there's no history
    to disambiguate against, which also keeps single-turn requests fast and
    keeps this out of the hot path for the common case.
    """
    if not history:
        return question

    llm = llm or _make_llm()
    turns = "\n".join(f"{h['role']}: {figures.without_figures(art.without_pictures(h['content']))}" for h in history)
    prompt = CONTEXTUALIZE_PROMPT.format(history=turns, question=question)
    resp = llm.invoke(prompt)
    rewritten = (resp.content or "").strip()
    return rewritten or question


def _add_usage(*usages: Dict[str, int]) -> Dict[str, int]:
    return {k: sum(u[k] for u in usages) for k in ("input_tokens", "output_tokens", "total_tokens")}


def _retrieve_for(agent: Optional[Agent], search_query: str, hybrid_index, k, fetch_k, score_threshold):
    meaning, topic_terms, landmarks = bridge(search_query)
    named, topic = books_for(search_query)
    books = named or (agent.sources if agent else ())
    if agent is None and not topic_terms and not landmarks and not books:
        return hybrid_index.retrieve(search_query, k=k, fetch_k=fetch_k, score_threshold=score_threshold)
    # Topic vocabulary is specific; the agent's own terms are a fallback for when there is none.
    extra = topic_terms or (agent.search_terms if agent else "")
    hint = meaning or (agent.rerank_hint if agent else "")
    found = hybrid_index.retrieve(
        f"{search_query} {extra}".strip(),
        k=k,
        fetch_k=fetch_k,
        score_threshold=score_threshold,
        prefer_sources=books,
        rerank_query=hint or topic or search_query,
    )
    if named and not any((d.metadata or {}).get("source_file") in named for d, _ in found):
        # The topic alone missed the book that was asked for, so look again with the question whole.
        again = hybrid_index.retrieve(search_query, k=k, fetch_k=fetch_k, score_threshold=score_threshold, prefer_sources=named)
        found = [p for p in again if (p[0].metadata or {}).get("source_file") in named] + found
    # Hand-verified passages come first at full relevance; ranking fills in around them.
    own = [mark for mark in (agent.landmarks if agent else ()) if mark not in landmarks]
    key_docs = hybrid_index.passages([*own, *landmarks][:MAX_LANDMARKS])
    key_texts = {d.page_content for d in key_docs}
    beside = [p for p in found if p[0].page_content not in key_texts]
    if len({(d.metadata or {}).get("page") for d in key_docs}) >= 3:
        beside = beside[:BESIDE_LANDMARKS]
    return [(d, LANDMARK_SCORE) for d in key_docs] + beside


def _guidance_for(agent: Agent, question: str) -> str:
    if agent.id != "vijnana":
        return agent.guidance
    return agent.guidance + "\n\n" + science.as_context(science.notes_for(question))


def _hold_council(agents, question, search_query, retrieve, llm, emit: Emit, ending: str = "", lenses: str = ""):
    """Every sub-agent reads its own books and writes its own view at the same time, then one voice
    draws them together. One that fails is left out; the council only fails if nobody can speak.
    """
    def consult(agent: Agent):
        try:
            emit({"type": "agent", "id": agent.id, "state": "reading"})
            scored = retrieve(agent, search_query)
            emit({"type": "agent", "id": agent.id, "state": "writing", "passages": len(scored)})
            reply = llm.invoke(BASE_SYSTEM_PROMPT + "\n\n" + COUNCIL_VIEW_TEMPLATE.format(
                context=_build_context(scored), question=question, guidance=_guidance_for(agent, question)
            ))
            emit({"type": "agent", "id": agent.id, "state": "done", "view": reply.content})
            return agent, scored, reply, None
        except Exception as error:
            emit({"type": "agent", "id": agent.id, "state": "failed"})
            return agent, [], None, error

    with ThreadPoolExecutor(max_workers=len(agents), thread_name_prefix="sabha") as pool:
        results = list(pool.map(consult, agents))
    spoke = [(a, scored, reply) for a, scored, reply, error in results if error is None]
    if not spoke:
        raise results[0][3]

    council = [{"agent": a.id, "view": reply.content} for a, _, reply in spoke]
    views = "\n\n".join(f"### {a.name}\n{reply.content}" for a, _, reply in spoke)
    emit({"type": "stage", "stage": "weaving"})
    closing = _write(llm, COUNCIL_SYNTHESIS_TEMPLATE.format(question=question, views=views, lenses=lenses) + ending, emit)

    all_scored = [pair for _, scored, _ in spoke for pair in scored]
    usage = _add_usage(*(_usage_from(r) for r in [*(reply for _, _, reply in spoke), closing]))
    return closing.content, all_scored, council, usage


def _prepare(question: str, history, llm):
    """Safety check, topic and follow-up rewriting, all at once: none depends on another, and the
    reader waits for the slowest instead of the sum."""
    with ThreadPoolExecutor(max_workers=3, thread_name_prefix="prepare") as pool:
        verdict = pool.submit(check, question)
        intent = pool.submit(classify_intent, question, llm)
        search_query = pool.submit(contextualize_question, question, history or [], llm)
        # Safety decides first, even if one of the others failed.
        if verdict.result():
            return verdict.result(), None, question
        return None, intent.result(), search_query.result()


def answer_question(
    question: str,
    hybrid_index,
    k: int = 6,
    fetch_k: int = 20,
    score_threshold: float = 0.25,
    history: List[Dict[str, str]] = None,
    agent_id: str = None,
    council: bool = False,
    persona_id: str = None,
    full_sabha: bool = False,
    model: str = "",
    style: Dict[str, Any] = None,
    emit: Emit = _silent,
) -> Tuple[str, List[Dict[str, Any]], Dict[str, Any]]:
    """`agent_id` picks a specialist from src/agents.py; None (or an unknown id) routes
    automatically. `persona_id` has a character answer in the first person (src/personas.py).
    `council` asks three specialists at once; `full_sabha` asks five: the best guide, a devotee, a
    sceptic, a scientist and a character's own voice.

    `style` holds the superuser's choices: {"lenses": bool, "length": "short" | "normal" | "long", "humour": bool}.

    `model` writes the answer; the small jobs before it always go to the everyday model.

    `emit` receives progress events, from several threads: {"type": "stage" | "agent" | "token", ...}.
    """
    llm = _make_llm()
    began = time.monotonic()
    emit({"type": "stage", "stage": "listening"})
    verdict, intent, search_query = _prepare(question, history, llm)
    if verdict == DISTRESS:
        return DISTRESS_RESPONSE, [], {"intent": "distress"}
    if verdict:
        return MODERATION_BLOCKED_RESPONSE, [], {"intent": "blocked"}

    listened = time.monotonic()
    writer = get_llm(model) if model else llm
    persona = get_persona(persona_id)
    # Choosing a voice or a council is itself a statement of topic: "Were you afraid?" is on topic for Ravana.
    if intent == "OFF_TOPIC" and not persona:
        return OFF_TOPIC_RESPONSE, [], {"intent": "off_topic"}

    if intent == "SMALLTALK" and not persona:
        resp = _write(llm, SMALLTALK_SYSTEM_PROMPT.format(question=question), emit)
        return resp.content, [], {"intent": "smalltalk", "tokens": _usage_from(resp)}

    if persona:
        search_query = f"{persona.name}: {search_query}"
    offered = art.pictures_for(f"{question} {search_query}")
    pictures = "\n\n" + art.guidance(offered) if offered else ""
    cosmology = is_cosmology_question(question) or is_cosmology_question(search_query)
    if cosmology:
        search_query = expand_cosmology_query(search_query)

    draws, places = "", []
    meta = {"intent": "ramayana", "model": getattr(writer, "model_name", None), "search_query": search_query}
    if cosmology:
        meta["cosmology"] = True
    # Read from the reader's own words, not the rewritten search query, which has lost the mood.
    audience = listener.read(question)
    meta["listener"] = audience.id
    tone = "\n\n" + LISTENER_TEMPLATE.format(guidance=audience.guidance)
    style = {"lenses": True, "length": "normal", "humour": True, **(style or {})}
    if not style["humour"]:
        tone += "\n\n" + NO_HUMOUR
    # Somebody in pain doesn't need their question studied, a child's answer is kept short, and a character stays in character.
    lenses = LENSES if style["lenses"] and not persona and audience.id not in ("heavy-heart", "child") else ""
    words, least = LENGTHS[style["length"]]
    legend = None if persona else legends.legend_for(question)
    if legend:
        meta["legend"] = legend["id"]
        tone += "\n\n" + legends.guidance(legend)

    def retrieve(agent, query):
        return _retrieve_for(agent, query, hybrid_index, k, fetch_k, score_threshold)

    if council or full_sabha:
        agents = [*convene_all(question), voice_for(question)] if full_sabha else convene(question)
        emit({"type": "stage", "stage": "council", "agents": [a.id for a in agents]})
        answer, scored_docs, views, usage = _hold_council(agents, question, search_query, retrieve, writer, emit, tone + pictures, lenses)
        read = listened  # guides read and write at the same time, so it can't be split
        meta["council"] = views
        spoken = [answer, *(v["view"] for v in views)]
    else:
        agent = persona or get_agent(agent_id) or route(question) or route(search_query)
        emit({"type": "stage", "stage": "reading", "agent": agent.id if agent else None})
        draws = "" if persona or not agent else agent.figure
        if draws == "pictures":
            offered = art.pictures_for(f"{question} {search_query}", by_caption=True) or list(art.FEATURED)
            # "Show me paintings of Krishna" finds little by itself: look for the scenes that are painted.
            search_query += ". " + ". ".join(art.LIBRARY[i]["title"] for i in offered if i in art.LIBRARY)
        scored_docs = retrieve(agent, search_query)
        read = time.monotonic()
        prompt = BASE_SYSTEM_PROMPT + "\n\n"
        if persona:
            trouble = TROUBLES[sum(map(ord, question + persona.id)) % len(TROUBLES)]
            prompt += VOICE_PROMPT_TEMPLATE.format(trouble=trouble, context=_build_context(scored_docs), question=question, name=persona.name, guidance=persona.guidance)
            meta["persona"] = persona.id
        else:
            prompt += USER_PROMPT_TEMPLATE.format(context=_build_context(scored_docs), question=question, words=words, lenses=lenses)
        if agent and not persona:
            prompt += "\n\n" + AGENT_GUIDANCE_TEMPLATE.format(guidance=_guidance_for(agent, question))
            meta["agent"] = agent.id
        about = bridge(search_query)[0]
        if about:
            prompt += "\n\n" + TOPIC_NOTE.format(about=about)
        if draws == "pictures":
            pictures = "\n\n" + art.reading(offered)
        elif draws:
            places = figures.places_for(question, [d.page_content for d, _ in scored_docs]) if draws == "map" else []
            pictures += "\n\n" + figures.guidance(draws, places)
        if cosmology:
            prompt += "\n\n" + COSMOLOGY_GUIDANCE
        # A character keeps their own voice, except with someone who is hurting.
        if not persona or audience.id == "heavy-heart":
            prompt += tone
        check_last = VOICE_FINAL_CHECK.format(name=persona.name) if persona else FINAL_CHECK.format(least=least, count="four" if lenses else "two")
        prompt += "\n\n" + check_last + pictures
        emit({"type": "stage", "stage": "writing", "passages": len(scored_docs)})
        resp = _write(writer, prompt, emit)
        answer, usage = resp.content, _usage_from(resp)
        agents, spoken = [agent] if agent else [], [answer]

    passages = [d.page_content for d, _ in scored_docs]
    answer = art.keep_valid(answer, offered, art.OFFERED if draws == "pictures" else art.SHOWN)
    answer = figures.keep_valid(answer, draws, [*passages, question, bridge(search_query)[0]], places)
    if any(a.id == "vijnana" for a in agents):
        meta["science"] = [{"id": n.id, "source": n.source, "url": n.url} for n in science.notes_for(question)]

    meta["quotes"] = verify("\n\n".join(spoken), [*passages, question])
    # Never the question itself: logs are kept for longer than readers' messages, and by other means.
    log.info("Answered from %d passages by %s; %d quotations checked, %d not found", len(scored_docs),
             ", ".join(a.id for a in agents) or "general", meta["quotes"]["checked"], len(meta["quotes"]["missing"]))
    meta.update(
        chunk_count=len(scored_docs),
        top_relevance=round(max((s for _, s in scored_docs), default=0.0), 3),
        tokens=usage,
        books=sorted({b for d, _ in scored_docs if (b := (d.metadata or {}).get("source_file"))}),  # so that counting them needs no passages
        timings={"listen": round(listened - began, 2), "read": round(read - listened, 2),
                 "write": round(time.monotonic() - read, 2)},
    )
    return answer, _sources_from_scored_docs(scored_docs), meta
