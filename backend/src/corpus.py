"""What is known about the texts this app ships with.

Two jobs:

1. Named groups of `source_file`s, so a specialist (src/agents.py) can lean on
   the books it is a specialist in.
2. An allowlist of texts whose passages may be shown verbatim to a reader
   (manuscript mode). It is an ALLOWLIST on purpose: anyone with an account can
   upload a PDF into the shared index, and some indexed translations are modern
   and still in copyright. A file that isn't listed here can still ground an
   answer and be cited by page, but its raw text is never sent to the browser.
"""

VALMIKI = "valmiki_ramayana_griffith.pdf"
UTTARA_KANDA = "ramayana_uttara_kandam_dutt.pdf"
ADHYATMA = "adhyatma_ramayana_baijnath.pdf"
UTTARA_RAMA_CHARITA = "uttara_rama_charita_belvalkar.pdf"
RAMCHARITMANAS = "ramcharitmanas_growse.pdf"
GITA = "bhagavad_gita_telang.pdf"
UPANISHADS_1 = "upanishads_max_muller_vol1.pdf"
UPANISHADS_2 = "upanishads_max_muller_vol2.pdf"
VEDANTA_SUTRAS_1 = "vedanta_sutras_shankara_thibaut_part1.pdf"
VEDANTA_SUTRAS_2 = "vedanta_sutras_shankara_thibaut_part2.pdf"
VIVEKACHUDAMANI = "vivekachudamani_madhavananda.pdf"
MANDUKYA = "mandukya_gaudapada_dvivedi.pdf"
YOGA_VASISHTHA = "laghu_yoga_vasishtha_aiyer.pdf"
JNANA_YOGA = "jnana_yoga_vivekananda.pdf"
ATMA_BODHA = "atma_bodha_taylor.pdf"
BHAGAVATA = "srimad_bhagavatam_dutt.pdf"
BHAGAVATA_STUDY = "bhagavata_purana_study_sinha.pdf"
VISHNU_DUTT = "vishnu_purana_dutt.pdf"
MARKANDEYA = "markandeya_purana_dutt.pdf"
DEVI_BHAGAVATA = "devi_bhagavata_purana.pdf"
AGNI = "agni_puranam_dutt.pdf"
RIG_VEDA_2 = "rigveda_griffith_vol2.pdf"

RAMAYANA_TEXTS = (VALMIKI, UTTARA_KANDA, ADHYATMA, RAMCHARITMANAS, UTTARA_RAMA_CHARITA)
ADVAITA_TEXTS = (
    UPANISHADS_1, UPANISHADS_2, VEDANTA_SUTRAS_1, VEDANTA_SUTRAS_2, VIVEKACHUDAMANI,
    MANDUKYA, YOGA_VASISHTHA, JNANA_YOGA, ATMA_BODHA, GITA,
)
VAISHNAVA_PURANAS = (BHAGAVATA, BHAGAVATA_STUDY, VISHNU_DUTT)

# Published before 1931 — safe to quote at length.
PUBLIC_DOMAIN_SOURCES = frozenset(RAMAYANA_TEXTS + ADVAITA_TEXTS + VAISHNAVA_PURANAS) | {
    DEVI_BHAGAVATA,
    MARKANDEYA,
    AGNI,
    "garuda_puranam_dutt.pdf",
    "rigveda_griffith_vol1.pdf",
    "rigveda_griffith_vol2.pdf",
}

# Files that must never be indexed, with the reason. ingest.py skips them.
EXCLUDED_SOURCES = {
    "vishnu_purana_wilson.pdf": (
        "archive.org item in.ernet.dli.2015.47536 is catalogued as Wilson's Vishnu Purana but is a missionary "
        "compilation: a short abridgement bound with polemical tracts ('The Upanishads', 'Christianity in India')"
    ),
}


def may_show_passage(source_file) -> bool:
    return source_file in PUBLIC_DOMAIN_SOURCES
