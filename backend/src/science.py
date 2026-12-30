"""What modern research says where these questions touch it.

Hand-written from the cited sources, because the model's own memory is not a
source. The Vijnana guide may use these notes and nothing else from outside the
indexed books. Ids are mirrored in frontend/src/scienceData.js.
"""
import re
from dataclasses import dataclass
from typing import List


@dataclass(frozen=True)
class Note:
    id: str
    pattern: str
    finding: str
    source: str
    url: str


NOTES = (
    Note("time", r"\byugas?\b|kalpa|age of the (?:universe|earth)|big bang|creation|cosmo|brahma'?s? day|day of brahma|how old|universe",
         "The universe is about 13.8 billion years old, measured from the cosmic microwave background, and the Earth "
         "about 4.54 billion, from radiometric dating of meteorites. A kalpa of 4.32 billion years happens to be close "
         "to the Earth's age, but the Puranas reach it by arithmetic on divine years, not by measurement, so the "
         "match is not evidence of a prediction.",
         "NASA/JPL on Planck; US Geological Survey", "https://pubs.usgs.gov/gip/geotime/age.html"),
    Note("consciousness", r"conscious|awareness|witness|who am i|\bself\b|atman|\bmind\b|brain|soul",
         "No scientific theory of consciousness is settled. A 2025 preregistered study of 256 people tested two leading "
         "theories against each other (global neuronal workspace and integrated information) and challenged key claims "
         "of both. Brain activity tracks what people report experiencing; why there is experience at all remains open. "
         "This neither supports nor refutes a witness-self.",
         "Cogitate Consortium, Nature, 2025", "https://pubmed.ncbi.nlm.nih.gov/40307561/"),
    Note("free-will", r"free ?will|\bfate\b|destiny|determinis|karma|choice|choose",
         "Libet's experiments found brain activity building before people reported deciding to move, and this was read as "
         "evidence against free will. Schurger and colleagues (2012) showed the build-up can arise from random "
         "fluctuations crossing a threshold. The interpretation is still debated, and such small spontaneous movements "
         "say little about considered moral choices.",
         "Schurger et al., PNAS, 2012; Bogler et al., 2023", "https://pmc.ncbi.nlm.nih.gov/articles/PMC10602783/"),
    Note("meditation", r"meditat|dhyana|\byoga\b|mindful|breath|pranayama|anxi|stress|restless|calm",
         "A review of 47 trials with 3,515 participants found moderate evidence that mindfulness meditation programmes "
         "ease anxiety, with an effect of about 0.38 at eight weeks and 0.22 at three to six months. It is a real but "
         "modest benefit, and not a replacement for treatment.",
         "Goyal et al., JAMA Internal Medicine, 2014", "https://pubmed.ncbi.nlm.nih.gov/24395196/"),
    Note("moral-injury", r"guilt|remorse|regret|\bwar\b|\bkill|grief|moral|soldier|curse",
         "Clinicians use the term moral injury for the lasting distress of doing, failing to prevent, or witnessing acts "
         "that violate one's own deep moral beliefs. It was proposed because post-traumatic stress did not fully "
         "capture what some veterans carry. It overlaps with PTSD but is not a formal diagnosis, and its measurement "
         "is still being worked out.",
         "Litz et al., Clinical Psychology Review, 2009", "https://doi.org/10.1016/j.cpr.2009.07.003"),
    Note("setu", r"\bsetu\b|adam'?s bridge|bridge|\bnala\b|rameshwaram|rameswaram",
         "Satellite laser mapping published in 2024 describes Adam's Bridge as a continuous shallow submarine ridge "
         "between Dhanushkodi and Talaimannar, about 99.98 percent of it under water. The study measured the ridge's "
         "shape. It did not test who or what made it, and it does not show construction.",
         "Physical features of Adam's Bridge, Scientific Reports, 2024", "https://pmc.ncbi.nlm.nih.gov/articles/PMC11213924/"),
)


def notes_for(question: str) -> List[Note]:
    """At most two notes, the ones whose subject the question names most."""
    scored = [(len(re.findall(n.pattern, question or "", re.IGNORECASE)), n) for n in NOTES]
    return [n for hits, n in sorted(scored, key=lambda s: -s[0]) if hits][:2]


def as_context(notes: List[Note]) -> str:
    if not notes:
        return "<science_notes>\nNone on file for this question.\n</science_notes>"
    return "<science_notes>\n" + "\n".join(f"- {n.finding} (Source: {n.source})" for n in notes) + "\n</science_notes>"
