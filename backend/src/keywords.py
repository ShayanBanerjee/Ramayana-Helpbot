"""Keyword search over the whole library: BM25, scored exactly as rank_bm25's BM25Okapi does.

That library walks every passage in Python for every word of a question, holding the interpreter lock, so
readers who ask at the same moment wait for one another. Here each word keeps the list of passages it is in, with
its score worked out beforehand, and a question only adds up its own words' lists. tests/test_keywords.py checks the
two against each other.
"""
import math
from array import array
from collections import Counter
from typing import List, Sequence

import numpy as np

K1, B, EPSILON = 1.5, 0.75, 0.25


class KeywordIndex:
    def __init__(self, passages: Sequence[Sequence[str]]):
        self.size = len(passages)
        self._terms: dict = {}
        term_of, passage_of, times = array("i"), array("i"), array("i")
        lengths = np.fromiter((len(p) for p in passages), dtype=np.float64, count=self.size)
        for at, words in enumerate(passages):
            for word, n in Counter(words).items():
                term_of.append(self._terms.setdefault(word, len(self._terms)))
                passage_of.append(at)
                times.append(n)

        terms, where, tf = (np.frombuffer(a, dtype=np.int32) if len(a) else np.zeros(0, np.int32) for a in (term_of, passage_of, times))
        order = np.argsort(terms, kind="stable")
        self._where = where[order]
        spread = np.bincount(terms, minlength=len(self._terms))
        self._starts = np.concatenate(([0], np.cumsum(spread)))

        idf = [math.log(self.size - n + 0.5) - math.log(n + 0.5) for n in spread.tolist()]
        # A word in more than half of the passages would count against them; it gets a small weight instead.
        floor = EPSILON * (sum(idf) / len(idf)) if idf else 0
        weight = np.array([x if x >= 0 else floor for x in idf])
        tf = tf[order]
        length = lengths[self._where] / (lengths.mean() if self.size else 1)
        self._scores = weight[terms[order]] * (tf * (K1 + 1) / (tf + K1 * (1 - B + B * length))) if len(tf) else np.zeros(0)

    def scores(self, query: Sequence[str]) -> np.ndarray:
        total = np.zeros(self.size)
        for word in query:
            term = self._terms.get(word)
            if term is not None:
                span = slice(self._starts[term], self._starts[term + 1])
                total[self._where[span]] += self._scores[span]  # a passage is in a word's list once
        return total


def best(scores: np.ndarray, n: int, among: np.ndarray = None) -> List[int]:
    """Where the `n` highest scores above zero are, highest first and, between equals, the earliest first."""
    where = np.flatnonzero(scores > 0) if among is None else among[scores[among] > 0]
    if len(where) > n:
        found = scores[where]
        where = where[found >= np.partition(found, -n)[-n]]
    return where[np.lexsort((where, -scores[where]))][:n].tolist()
