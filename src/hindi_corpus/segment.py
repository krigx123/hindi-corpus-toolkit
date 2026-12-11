"""Rule-based Hindi sentence segmentation (handles both । and the Latin full stop)."""
from __future__ import annotations

import re

from .tokenize import words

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


#: why a token ending in punctuation was (or was not) a sentence end
RULES = {
    "danda": "danda । ends a sentence",
    "double_danda": "double danda ॥ ends a sentence",
    "question": "question mark ends a sentence",
    "exclamation": "exclamation mark ends a sentence",
    "full_stop": "full stop after a word ends a sentence",
    "decimal": "decimal point between digits (3.5): not an end",
    "ellipsis": "ellipsis ...: not an end",
    "abbreviation": "abbreviation (डॉ., प्रो., श्री.): not an end",
    "latin_abbreviation": "short Latin abbreviation (Dr., No., U.S.): not an end",
    "initial": "initial (एस. के.): not an end",
}
_TERM_RULE = {"।": "danda", "॥": "double_danda", "?": "question", "!": "exclamation"}


def _decide(toks: list[str], i: int, abbreviations) -> tuple[bool, str] | None:
    """Decision for token i: (is a sentence end, rule) if it ends in sentence punctuation, else None."""
    t = toks[i]
    core = t.rstrip(CLOSERS)
    if not core:
        return None
    end = core[-1]
    if end in TERMINATORS:
        return True, _TERM_RULE[end]
    if end != ".":
        return None
    if core.endswith("..."):
        return False, "ellipsis"
    stem = core[:-1].lstrip("\"'([{")
    last = stem.split(".")[-1] if stem else ""
    nw = next((toks[k] for k in range(i + 1, len(toks)) if toks[k].strip()), None)
    if re.search(r"\d$", stem) and nw and re.match(r"\d", nw):
        return False, "decimal"
    if stem in abbreviations or last in abbreviations:
        return False, "abbreviation"
    if re.fullmatch(r"[A-Za-z]{1,3}", stem or "x"):
        return False, "latin_abbreviation"
    if stem in INITIALS or last in INITIALS:
        return False, "initial"
    return True, "full_stop"


def segment_explained(paragraph: str, abbreviations=BASE_ABBR) -> tuple[list[str], list[dict]]:
    """`segment`, plus every decision it made.

    Returns (sentences, decisions). Each decision is about one token that ends in sentence
    punctuation: {"start", "end"} character offsets of the token in `paragraph`, "token",
    "boundary" (True if a sentence ends after it) and "rule" (a key of RULES). The sentences are
    exactly those of `segment(paragraph)`.

    >>> sents, ds = segment_explained("डॉ. एस. के. सिंह ने 3.5 करोड़ दिए। धन्यवाद!")
    >>> sents
    ['डॉ. एस. के. सिंह ने 3.5 करोड़ दिए।', 'धन्यवाद!']
    >>> [(d["token"], d["rule"]) for d in ds]
    [('डॉ.', 'abbreviation'), ('एस.', 'initial'), ('के.', 'initial'), ('3.5', None), ('दिए।', 'danda'), ('धन्यवाद!', 'exclamation')]
    """
    toks = re.split(r"(\s+)", paragraph)
    sents: list[str] = []
    decisions: list[dict] = []
    cur: list[str] = []
    pos = 0
    for i, t in enumerate(toks):
        cur.append(t)
        start, pos = pos, pos + len(t)
        if not t.strip():
            continue
        d = _decide(toks, i, abbreviations)
        if d is None:
            # a number with an inner decimal point is reported (rule None) so a UI can show it was not a break
            if re.fullmatch(r"\d+\.\d+", t.rstrip(CLOSERS + ",;:")):
                decisions.append({"start": start, "end": pos, "token": t, "boundary": False, "rule": None})
            continue
        brk, rule = d
        decisions.append({"start": start, "end": pos, "token": t, "boundary": brk, "rule": rule})
        if brk:
            s = "".join(cur).strip()
            if s:
                sents.append(s)
            cur = []
    s = "".join(cur).strip()
    if s:
        sents.append(s)
    return sents, decisions


def segment(paragraph: str, abbreviations=BASE_ABBR) -> list[str]:
    """Split one cleaned paragraph into sentences.

    A sentence ends after । ॥ ? ! (closing quotes/brackets stay attached) and after '.',
    unless the '.' is a decimal point, part of '...', or follows an abbreviation or an initial.
    The end of the paragraph is always a sentence end. `segment_explained` gives the reasons.
    """
    return segment_explained(paragraph, abbreviations)[0]


def is_unpunctuated(paragraph: str, min_words: int = 40) -> bool:
    """True for long paragraphs with no sentence punctuation at all (punctuation stripped upstream)."""
    return len(words(paragraph)) > min_words and not re.search(
        r"[।॥?!]|[ऀ-ॿ]\.(\s|$|[\"')])", paragraph)


def naive_segment(paragraph: str) -> list[str]:
    """Baseline: split after every । ? ! . followed by whitespace."""
    return [s.strip() for s in re.split(r"(?<=[।?!.])\s+", paragraph) if s.strip()]
