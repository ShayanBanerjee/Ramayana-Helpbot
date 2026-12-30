from src.quotes import quotations, verify

PASSAGE = "“What fame, from one thou hast not slain\nIn front of battle, canst thou gain,\nWhose secret hand has laid me low\nWhen madly fighting with my foe?"


def test_finds_blockquotes_and_inline_quotes_but_not_short_phrases():
    answer = '> "What fame, from one thou hast not slain\n> In front of battle, canst thou gain"\n\nHe calls it "a hidden bow" and says "whose secret hand has laid me low".'
    assert len(quotations(answer)) == 2


def test_real_quotations_pass_despite_case_accents_and_scanning_errors():
    answer = '> *What fame, from one thou hast not slain / in front of battle, canst thou gain*\n\n"Whose secret hand hath laid me low when madly fighting"'
    assert verify(answer, [PASSAGE]) == {"checked": 2, "missing": []}


def test_invented_quotations_are_reported():
    out = verify('Rama said, "I did it because destiny commanded my arrow to fly."', [PASSAGE])
    assert out["checked"] == 1 and len(out["missing"]) == 1


def test_ellipsis_joins_two_real_excerpts():
    assert verify('"What fame, from one thou hast not slain ... when madly fighting with my foe"', [PASSAGE])["missing"] == []


def test_answers_without_quotations_have_nothing_to_check():
    assert verify("Vali objects to the hidden arrow.", [PASSAGE]) == {"checked": 0, "missing": []}


def test_verse_across_a_page_break_is_found():
    pages = ["Sumitra's son, a pile prepare, 1752 The Ramayana", "My refuge in my dark despair. I will not live to bear this weight"]
    assert verify('"Sumitrá\'s son, a pile prepare, / My refuge in my dark despair."', pages)["missing"] == []


def test_untidy_blockquotes_do_not_swallow_the_prose_between_quotes():
    answer = '> "What fame, from one thou hast not slain\nIn front of battle, canst thou gain"\n\nHe calls it a "stranger\'s blow" and says he had done no harm at all, then speaks of "virtue\'s mask" again.'
    assert verify(answer, [PASSAGE]) == {"checked": 1, "missing": []}
