# Frozen copy of hindi_corpus.normalize before the cleaning rules became named steps (reference for tests only).
"""Character- and paragraph-level normalisation for Hindi web and book text."""
from __future__ import annotations

import html
import re
import unicodedata

DEV = "ऀ-ॿ"

#: zero-width and direction characters that change no glyph but create new word types
INVISIBLE = dict.fromkeys(map(ord, "​‌‍‎‏⁠﻿­"), None)
_SPACES = re.compile(r"[  -   　\t]+")
_URL = re.compile(
    r"(https?://\S+|www\.\S+|pic\.twitter\.com/\S+|\S+@\S+\.\w+|\b[\w.-]+\.(?:com|in|org|net|gov\.in)\b\S*)",
    re.I,
)
_HANDLE = re.compile(r"(?<!\w)[@#][A-Za-z0-9_]+")
_TAG = re.compile(r"<[^>]{1,200}>")
_QUOTES = {"“": '"', "”": '"', "„": '"', "‘": "'", "’": "'",
           "«": '"', "»": '"', "''": '"', "``": '"'}


def normalise_chars(s: str) -> str:
    """NFC, delete invisible characters, decode HTML, unify quotes/dashes/spaces."""
    s = unicodedata.normalize("NFC", s)
    s = s.translate(INVISIBLE)
    s = s.replace('\\"', '"').replace("\\'", "'")
    s = html.unescape(s)
    s = _TAG.sub(" ", s)
    for a, b in _QUOTES.items():
        s = s.replace(a, b)
    s = s.replace("…", "...").replace("–", "-").replace("—", " - ").replace("−", "-")
    s = _SPACES.sub(" ", s)
    return s


def clean_paragraph(s: str) -> str:
    """Clean one paragraph of running text. Punctuation is kept (sentence splitting needs it)."""
    s = normalise_chars(s)
    s = _URL.sub(" ", s)
    s = _HANDLE.sub(" ", s)
    # '|' typed as danda, '||' as double danda
    s = re.sub(r"\s*\|\|\s*", " ॥ ", s)
    s = re.sub(r"(?<=[" + DEV + r"\s\"')])\s*\|", "।", s)
    s = s.replace("|", " ")
    # missing space after sentence punctuation: 'है।विश्वास' -> 'है। विश्वास'
    s = re.sub(r"([।॥?!])(?=[\w(])", r"\1 ", s)
    s = re.sub(r"(?<=[" + DEV + r"]{2})\.(?=[" + DEV + r"A-Za-z])", ". ", s)
    # no space before punctuation ('है ।' -> 'है।')
    s = re.sub(r"\s+([,;:?!)\]])", r"\1", s)
    s = re.sub(r"\s+।", "।", s)
    s = re.sub(r"(?<=[" + DEV + r"])\s+\.(?=\s|$)", ".", s)
    s = re.sub(r"\.{4,}", "...", s)
    s = re.sub(r"^होम\s+(?:फ़िल्म|फिल्म)\s+समीक्षा\s+", "", s)  # FilmiBeat breadcrumb
    s = re.sub(r"([।?!])\s*,+", r"\1", s)
    s = re.sub(r",{2,}", ",", s)
    s = re.sub(r" {2,}", " ", s).strip()
    return s


def script_profile(s: str) -> tuple[int, int, int]:
    """Counts of (Devanagari letters, Latin letters, letters of other Indic/Perso-Arabic scripts)."""
    deva = len(re.findall(r"[ऀ-ॣॱ-ॿ]", s))
    latin = len(re.findall(r"[A-Za-z]", s))
    other = len(re.findall(r"[؀-ۿঀ-෿]", s))
    return deva, latin, other


def is_mostly_hindi(s: str, max_other_ratio: float = 0.1) -> bool:
    deva, latin, other = script_profile(s)
    return deva > 0 and latin <= deva and other <= max_other_ratio * deva
