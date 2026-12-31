import random

import numpy as np
import pytest
from rank_bm25 import BM25Okapi

from src.keywords import KeywordIndex, best


def test_scores_are_the_same_as_the_reference():
    random.seed(4)
    words = [f"w{i}" for i in range(60)]
    passages = [random.choices(words, weights=range(60, 0, -1), k=random.randint(1, 40)) for _ in range(300)]
    ours, theirs = KeywordIndex(passages), BM25Okapi(passages)
    for _ in range(40):
        query = random.choices(words + ["unknown"], k=random.randint(1, 9))  # with repeats
        assert ours.scores(query) == pytest.approx(theirs.get_scores(query))


def test_best_keeps_order_between_equals_and_leaves_out_zeros():
    scores = np.array([0.0, 2.0, 3.0, 2.0, 2.0, 0.0])
    assert best(scores, 3) == [2, 1, 3]
    assert best(scores, 9) == [2, 1, 3, 4]
    assert best(scores, 2, among=np.array([0, 3, 4])) == [3, 4]


def test_an_empty_library_finds_nothing():
    assert best(KeywordIndex([]).scores(["rama"]), 5) == []
