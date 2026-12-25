"""Is this text about this place? (D9, D15, 2026-12-25)

Tier: Library (build_dossier.py and field_stubs/dossier_drops.py)

An article is found by its title, and a title can belong to something else: Bard
in the Aosta valley got the article on poets, Maratea the Marathi phrasebook, Eu
the European Union. A text belongs to a place when its opening names the place,
or when it names the country the place is in (a page on the region or on the
town next door). Measured on the 1,969 texts of 2026-12-25: 13 name neither, six
of them about something else and six about a neighbour that they never tie to the
place; the 13th is a spelling (Koufonisi for Koufonisia) and passes on its stem.

A name alone proves little, so two kinds never count: a list of namesakes or a
person with a birth date (65 texts), and six openings read by hand that carry the
right name and are about something else (WRONG). Together 82 of the 1,969 go.

No imports from the pipeline: the gate also runs where those are absent.
"""
from __future__ import annotations

import re
import unicodedata

OPENING = 600       # characters in which a text about a place has named it
# Letters NFKD leaves alone; the same table as FOLD in common.py (a test holds them together).
LETTERS = str.maketrans({
    "ø": "o", "Ø": "O", "ł": "l", "Ł": "L", "æ": "ae", "Æ": "AE",
    "œ": "oe", "Œ": "OE", "ð": "d", "Ð": "D", "þ": "th", "Þ": "Th",
    "ß": "ss", "đ": "d", "Đ": "D",
})
# A word that half the map carries says nothing about which place is meant.
COMMON = {"Bay", "Beach", "Castle", "Cave", "Caves", "Coast", "East", "Forest", "High", "Hill", "Hills", "Island",
          "Islands", "Lake", "Monte", "Mount", "National", "North", "Park", "Peninsula", "Porto", "Saint",
          "Sainte", "Santa", "South", "Valley", "Villa", "West"}
COUNTRY_WORDS = {
    "United Kingdom": ("England", "Scotland", "Wales", "Northern Ireland", "Britain", "UK"),
    "Netherlands": ("Dutch", "Holland"),
    "Czechia": ("Czech",),
    "Czech Republic": ("Czechia", "Czech"),
}
# "There is more than one place called Rye", "Shannon may refer to:", "Ainhoa Risacher (born 13 July 2007)".
# A place text may name a person born there or "more than one place to swim", so both are tied down.
NO_PLACE = re.compile(
    r"(?:more than one|several) (?:place|article)s? (?:in the world )?(?:called|named|by the name)"
    r"|^\S+ may refer to|^[^.]{0,80}\(born \d", re.I)
# How the text starts, not which place has it: a right text for the same place passes by itself.
WRONG = (
    "Federico Castelluccio is an Italian-born American actor",      # Castelluccio di Norcia
    "Ainhoa Risacher (born",                                        # Ainhoa, a basketball player
    "Chateauneuf-du-Pape is a French wine",                         # Chateauneuf in Burgundy
    "Toro is one of the headquarters area of Toro Local Government Area",   # Toro in Spain; this one is in Nigeria
    "Coca (Erythroxylum coca) is a plant",                          # Coca in Spain
    "The Hahn Automation Group Holding GmbH",                       # Frankfurt-Hahn
)
_TAIL = re.compile(r"\s*\([^)]*\)\s*$")


def _plain(s):
    s = unicodedata.normalize("NFKD", (s or "").translate(LETTERS))
    return "".join(c for c in s if not unicodedata.combining(c))


def _has(word, text, stem=False):
    return re.search(rf"(?<!\w){re.escape(word)}" + ("" if stem else r"(?!\w)"), text) is not None


def is_something_else(text):
    """True for a list of namesakes, a person, or a text known to be about something else."""
    text = (text or "").strip()
    return NO_PLACE.search(text[:300]) is not None or _plain(text).startswith(WRONG)


def opening_names(text, name):
    """True when the opening carries the name, case and all: "a bard" is not Bard."""
    if is_something_else(text):
        return False
    head, name = _plain(text)[:OPENING], _plain(_TAIL.sub("", name or "")).strip()
    if not name:
        return False
    if _has(name, head):
        return True
    words = [w for w in re.findall(r"\w{4,}", name) if w[0].isupper() and w not in COMMON]
    return any(_has(w[:-1], head, stem=True) if len(w) > 6 else _has(w, head) for w in words)


def is_about(text, name, country):
    """True when the text names the place in its opening or its country anywhere."""
    if is_something_else(text):
        return False
    if opening_names(text, name):
        return True
    text = _plain(text)
    return any(_has(_plain(c), text) for c in (country, *COUNTRY_WORDS.get(country, ())) if c)
