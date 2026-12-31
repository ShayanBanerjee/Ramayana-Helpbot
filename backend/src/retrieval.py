"""Hybrid retrieval: BM25 keyword search + Chroma vector search, merged and
re-ranked by a cross-encoder.

Pure vector similarity alone tends to miss exact-name lookups ("Kumbhakarna",
"Vibhishana") when the embedding model wasn't trained heavily on Indic proper
nouns, and it can't distinguish "mentions this term" from "is actually about
this term" as precisely as a cross-encoder that reads the query and the
passage together. Combining BM25 (keyword recall) + vector search (semantic
recall) + cross-encoder re-ranking (precision) is the standard way to raise
both recall and precision over naive top-k vector search.
"""
import math
import re
import threading
import unicodedata
from collections import OrderedDict
from typing import List, Optional, Sequence, Tuple

import numpy as np
from langchain_core.documents import Document

from src.keywords import KeywordIndex, best

# \w plus the Devanagari Unicode block, so Sanskrit/Hindi terms tokenize
# as words instead of being dropped by a latin-only \w match.
_TOKEN_RE = re.compile(r"[\wऀ-ॿ]+")


# Combining accents only — NOT the Devanagari vowel signs, which carry meaning.
_ACCENTS_RE = re.compile(r"[\u0300-\u036f]")


def _tokenize(text: str) -> List[str]:
    # Griffith prints "Báli", readers type "Bali": fold accents so they are one word.
    folded = _ACCENTS_RE.sub("", unicodedata.normalize("NFD", text.lower()))
    return _TOKEN_RE.findall(unicodedata.normalize("NFC", folded))


def _fetch_all_documents(vectorstore, page_size: int = 1000) -> List[Document]:
    """Paginates through the whole collection rather than one unbounded
    .get() call — Chroma's SQLite backend has a hard cap on SQL variables
    per query, which an unpaginated fetch exceeds once the corpus reaches
    tens of thousands of chunks (hit in practice at ~29,000 chunks across
    an 11-book corpus, with "too many SQL variables").
    """
    docs: List[Document] = []
    offset = 0
    while True:
        raw = vectorstore.get(include=["documents", "metadatas"], limit=page_size, offset=offset)
        texts = raw.get("documents") or []
        if not texts:
            break
        metas = raw.get("metadatas") or []
        docs.extend(Document(page_content=t, metadata=m or {}) for t, m in zip(texts, metas))
        offset += len(texts)
    return docs


REMEMBERED = 512  # searches whose result is kept, a few KB each


class HybridIndex:
    """Combines a BM25 keyword index with the Chroma vector store, and
    re-ranks the merged candidates with a cross-encoder before handing back
    a final scored, thresholded list.

    The BM25 index is rebuilt from the vectorstore's full corpus in memory —
    fine at book-corpus scale (thousands of chunks), and simplest to keep in
    sync with ingestion without a second persistent index to maintain.
    """

    def __init__(self, vectorstore, reranker_model: str):
        self.vectorstore = vectorstore
        self._reranker_model_name = reranker_model
        self._reranker = None
        self._keyword_index = (None, [])
        self._by_page: dict = {}
        self._by_book: dict = {}
        # The same search comes back often: the site's own questions, a council's voices, a retry.
        self._remembered: OrderedDict = OrderedDict()
        self._memory_lock = threading.Lock()
        # Sub-agents and readers retrieve concurrently, but the embedder and cross-encoder are not
        # thread-safe (their fast tokenizers raise "Already borrowed"), and torch already spreads one
        # batch over every core. One at a time is both the safe and the fast way.
        self._model_lock = threading.Lock()
        self.refresh()

    def refresh(self) -> None:
        docs = _fetch_all_documents(self.vectorstore)
        tokenized = [_tokenize(d.page_content) for d in docs]
        # Built aside and swapped in together, so a question asked mid-upload never sees half an index.
        self._keyword_index = (KeywordIndex(tokenized) if tokenized else None, docs)
        by_page: dict = {}
        by_book: dict = {}
        for at, d in enumerate(docs):
            by_book.setdefault(d.metadata.get("source_file"), []).append(at)
            page = d.metadata.get("page")
            by_page.setdefault((d.metadata.get("source_file"), page + 1 if isinstance(page, int) else page), []).append(d)
        self._by_page = by_page
        self._by_book = {book: np.array(where) for book, where in by_book.items()}
        with self._memory_lock:
            self._remembered.clear()

    @property
    def size(self) -> int:
        """Chunks indexed. Changes when a book is added."""
        return len(self._keyword_index[1])

    @property
    def _bm25(self):
        return self._keyword_index[0]

    def _reranker_instance(self):
        if self._reranker is None:
            from sentence_transformers import CrossEncoder
            self._reranker = CrossEncoder(self._reranker_model_name)
        return self._reranker

    def warm_up(self):
        """Loads the re-ranker and runs every model once, so the first reader after a start doesn't wait for it."""
        try:
            self.retrieve("Who is Rama?")
        except Exception as error:
            print(f"Warm-up skipped: {error}")

    def _bm25_candidates(self, query: str, n: int, prefer_sources: Sequence[str] = ()) -> List[Document]:
        bm25, docs = self._keyword_index
        if not bm25 or not docs:
            return []
        scores = bm25.scores(_tokenize(query))
        picked = best(scores, n)
        books = [self._by_book[b] for b in dict.fromkeys(prefer_sources) if b in self._by_book]
        if books:
            picked += best(scores, n, among=np.sort(np.concatenate(books)))
        return [docs[i] for i in dict.fromkeys(picked)]

    def _vector_candidates_with_scores(
        self, query: str, n: int, prefer_sources: Sequence[str] = ()
    ) -> List[Tuple[Document, float]]:
        scored = self.vectorstore.similarity_search_with_relevance_scores(query, k=n)
        if prefer_sources:
            scored += self.vectorstore.similarity_search_with_relevance_scores(
                query, k=n, filter={"source_file": {"$in": list(prefer_sources)}}
            )
        return scored

    def passages(self, landmarks: Sequence[Tuple[str, int]]) -> List[Document]:
        """Every chunk of the given (source_file, printed page) pairs, in the order given."""
        return [d for mark in dict.fromkeys(map(tuple, landmarks)) for d in self._by_page.get(mark, ())]

    def retrieve(
        self,
        query: str,
        k: int = 6,
        fetch_k: int = 20,
        score_threshold: float = 0.25,
        prefer_sources: Sequence[str] = (),
        rerank_query: Optional[str] = None,
    ) -> List[Tuple[Document, float]]:
        """`prefer_sources` widens the candidate pool with the best passages from those books and
        gives them up to two thirds of the `k` places — but only for passages that clear
        `score_threshold`, so an irrelevant favourite never displaces a relevant outsider.
        `rerank_query` is what the cross-encoder scores against, for when `query` has been
        padded with search vocabulary that would only confuse it.
        """
        asked = (query, k, fetch_k, score_threshold, tuple(prefer_sources), rerank_query)
        with self._memory_lock:
            index = self._keyword_index
            if asked in self._remembered:
                self._remembered.move_to_end(asked)
                return list(self._remembered[asked])
        found, sound = self._search(*asked)
        with self._memory_lock:
            # Not one made without the re-ranker, nor one overtaken by a new book.
            if sound and index is self._keyword_index:
                self._remembered[asked] = found
                if len(self._remembered) > REMEMBERED:
                    self._remembered.popitem(last=False)
        return list(found)

    def _search(self, query, k, fetch_k, score_threshold, prefer_sources, rerank_query):
        """(passages with their scores, whether every model did its part)"""
        sound = True
        with self._model_lock:
            vector_scored = self._vector_candidates_with_scores(query, fetch_k, prefer_sources)
        vector_docs = [d for d, _ in vector_scored]
        bm25_docs = self._bm25_candidates(query, fetch_k, prefer_sources)

        merged: dict = {}
        for d in vector_docs + bm25_docs:
            key = (d.metadata.get("source_file"), d.metadata.get("page"), d.page_content[:120])
            merged[key] = d
        candidates = list(merged.values())
        if not candidates:
            return [], True

        try:
            pairs = [[rerank_query or query, d.page_content] for d in candidates]
            with self._model_lock:
                raw_scores = self._reranker_instance().predict(pairs)
            scored = list(zip(candidates, (1.0 / (1.0 + math.exp(-float(s))) for s in raw_scores)))
        except Exception:
            # Cross-encoder unavailable (offline / model not cached yet) —
            # degrade to vector relevance instead of failing the request.
            vector_score_by_text = {d.page_content: s for d, s in vector_scored}
            sound = False
            scored = [(d, vector_score_by_text.get(d.page_content, 0.2)) for d in candidates]

        filtered = [pair for pair in scored if pair[1] >= score_threshold]
        if not filtered:
            filtered = sorted(scored, key=lambda p: p[1], reverse=True)[: min(3, len(scored))]
        filtered.sort(key=lambda p: p[1], reverse=True)
        if prefer_sources:
            reserved = [p for p in filtered if p[0].metadata.get("source_file") in prefer_sources][: -(-2 * k // 3)]
            rest = [p for p in filtered if not any(p is r for r in reserved)]
            filtered = sorted(reserved + rest[: k - len(reserved)], key=lambda p: p[1], reverse=True)
        return filtered[:k], sound
