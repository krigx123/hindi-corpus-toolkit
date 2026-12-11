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


_SIGN = re.compile("[" + _DEPENDENT + "]")


def split_aksharas(w: str) -> list[str]:
    """The word cut into the aksharas that `aksharas` counts: a conjunct (consonants joined by virama)
    and its vowel signs stay one piece; nukta, virama and vowel signs never start a piece.

    >>> split_aksharas("क्षत्रिय"), split_aksharas("स्त्री"), split_aksharas("हिन्दी"), split_aksharas("फ़िल्म")
    (['क्ष', 'त्रि', 'य'], ['स्त्री'], ['हि', 'न्दी'], ['फ़ि', 'ल्म'])
    >>> split_aksharas("जगत्"), split_aksharas("भगवान्")
    (['ज', 'गत्'], ['भ', 'ग', 'वान्'])
    >>> all(len(split_aksharas(x)) == aksharas(x) for x in ["किया", "पोस्\u200dट", "उन्होंने", "ॐ", "अर्थात्"])
    True
    """
    out: list[str] = []
    cur = ""
    i = 0
    while i < len(w):
        ch = w[i]
        cur += ch
        if _LETTER.match(ch):
            j = i + 1
            if j < len(w) and w[j] == NUKTA:
                cur += w[j]
                j += 1
            if j < len(w) and w[j] == VIRAMA:
                cur += w[j]
                j += 1
                # a joiner after the virama belongs to the same conjunct (पोस्\u200dट)
                while j < len(w) and w[j] in "\u200c\u200d":
                    cur += w[j]
                    j += 1
                i = j
                continue
            # the letter ends this akshara: take its dependent signs along
            while j < len(w) and _SIGN.match(w[j]):
                cur += w[j]
                j += 1
            out.append(cur)
            cur = ""
            i = j
            continue
        i += 1
    if cur:
        # what is left never closed an akshara: trailing signs, or a word-final halant consonant
        # (जगत्, भगवान्), which `aksharas` does not count on its own -> it joins the previous akshara
        if out:
            out[-1] += cur
        else:
            out.append(cur)
    return out
