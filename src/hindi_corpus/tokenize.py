"""Word tokenisation and akshara (orthographic syllable) counting."""
from __future__ import annotations

import re

_DEPENDENT = "ऀ-ःऺ-ॏ॑-ॗॢॣ"
WORD_RE = re.compile(r"[ऀ-ॣॱ-ॿ]+(?:-[ऀ-ॣॱ-ॿ]+)*")
_INVALID_START = re.compile("^[" + _DEPENDENT + "]")
_LETTER = re.compile(r"[ऄ-हॐक़-ॡॲ-ॿ]")
NUKTA, VIRAMA = "़", "्"


def words(s: str) -> list[str]:
    """Devanagari word tokens.

    Numbers (0-9, ०-९), Latin words, punctuation and danda are not words.
    Hyphenated compounds (अलग-अलग, उथल-पुथल) stay one token.
    Fragments starting with a vowel sign / virama / nukta (encoding debris) are dropped.
    """
    return [w for w in WORD_RE.findall(s) if not _INVALID_START.match(w)]


def invalid_fragments(s: str) -> list[str]:
    return [w for w in WORD_RE.findall(s) if _INVALID_START.match(w)]


def whitespace_tokens(s: str) -> list[str]:
    """Naive tokenisation used for the 'raw' pass: split on whitespace only."""
    return s.split()


def aksharas(w: str) -> int:
    """Number of aksharas: letters not followed by a virama (a conjunct counts once).

    >>> aksharas("हिन्दी"), aksharas("स्त्री"), aksharas("किया")
    (2, 1, 2)
    """
    n = 0
    for i, ch in enumerate(w):
        if _LETTER.match(ch):
            j = i + 1
            if j < len(w) and w[j] == NUKTA:
                j += 1
            if not (j < len(w) and w[j] == VIRAMA):
                n += 1
    return n
