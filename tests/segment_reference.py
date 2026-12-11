# Frozen copy of hindi_corpus.segment before segment_explained was added (reference for tests only).
"""Rule-based Hindi sentence segmentation (handles both । and the Latin full stop)."""
from __future__ import annotations

import re

from hindi_corpus.tokenize import words

TERMINATORS = "।॥?!"
CLOSERS = "\"')]}"

#: abbreviations written with a full stop (titles, units, era, references)
BASE_ABBR = frozenset({
    "डॉ", "डा", "डाॅ", "प्रो", "श्री", "सुश्री", "कु", "स्व", "पं", "मो", "मु", "नं", "सं", "पू", "रु", "रू",
    "कि", "मी", "मि", "लि", "प्रा", "इं", "क्र", "पृ", "वि", "प्र", "सि", "अं", "ले", "जन", "फ़र", "फर",
    "अग", "सित", "अक्टू", "नव", "दिस", "यु",
})
#: English letter names in Devanagari, used as initials (एस. के. सिंह, ए.आर. रहमान)
INITIALS = frozenset(
    "ए बी सी डी ई एफ़ एफ जी एच आई जे के एल एम एन ओ पी क्यू आर एस टी यू वी डब्ल्यू एक्स वाई ज़ेड जेड ऍफ़ ऍफ".split()
)


def segment(paragraph: str, abbreviations=BASE_ABBR) -> list[str]:
    """Split one cleaned paragraph into sentences.

    A sentence ends after । ॥ ? ! (closing quotes/brackets stay attached) and after '.',
    unless the '.' is a decimal point, part of '...', or follows an abbreviation or an initial.
    The end of the paragraph is always a sentence end.
    """
    toks = re.split(r"(\s+)", paragraph)
    n = len(toks)
    sents: list[str] = []
    cur: list[str] = []

    def next_word(i: int):
        for k in range(i + 1, n):
            if toks[k].strip():
                return toks[k]
        return None

    for i, t in enumerate(toks):
        cur.append(t)
        if not t.strip():
            continue
        core = t.rstrip(CLOSERS)
        if not core:
            continue
        end = core[-1]
        brk = False
        if end in TERMINATORS:
            brk = True
        elif end == "." and not core.endswith("..."):
            stem = core[:-1].lstrip("\"'([{")
            last = stem.split(".")[-1] if stem else ""
            nw = next_word(i)
            if re.search(r"\d$", stem) and nw and re.match(r"\d", nw):
                brk = False
            elif stem in abbreviations or last in abbreviations or re.fullmatch(r"[A-Za-z]{1,3}", stem or "x"):
                brk = False
            elif stem in INITIALS or last in INITIALS:
                brk = False
            else:
                brk = True
        if brk:
            s = "".join(cur).strip()
            if s:
                sents.append(s)
            cur = []
    s = "".join(cur).strip()
    if s:
        sents.append(s)
    return sents


def is_unpunctuated(paragraph: str, min_words: int = 40) -> bool:
    """True for long paragraphs with no sentence punctuation at all (punctuation stripped upstream)."""
    return len(words(paragraph)) > min_words and not re.search(
        r"[।॥?!]|[ऀ-ॿ]\.(\s|$|[\"')])", paragraph)


def naive_segment(paragraph: str) -> list[str]:
    """Baseline: split after every । ? ! . followed by whitespace."""
    return [s.strip() for s in re.split(r"(?<=[।?!.])\s+", paragraph) if s.strip()]
