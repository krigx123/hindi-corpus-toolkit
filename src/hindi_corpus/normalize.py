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


# ---------------------------------------------------------------- cleaning rules as named steps
# Each step returns (new text, number of changes). `normalise_chars` runs the character steps,
# `clean_paragraph` runs them all, in this order; `clean_steps` runs them one at a time and reports.

def _nfc(s):
    t = unicodedata.normalize("NFC", s)
    return t, sum(1 for a, b in zip(t, s) if a != b) + abs(len(s) - len(t)) if t != s else 0


def _invisible(s):
    n = sum(1 for ch in s if ord(ch) in INVISIBLE)
    return s.translate(INVISIBLE), n


def _html(s):
    n = s.count('\\"') + s.count("\\'")
    s = s.replace('\\"', '"').replace("\\'", "'")
    t = html.unescape(s)
    n += 0 if t == s else len(re.findall(r"&(?:#\d+|#x[0-9a-fA-F]+|\w+);", s))
    t, k = _TAG.subn(" ", t)
    return t, n + k


def _quotes_dashes(s):
    n = 0
    for a, b in _QUOTES.items():
        n += s.count(a)
        s = s.replace(a, b)
    for a in "…–—−":
        n += s.count(a)
    s = s.replace("…", "...").replace("–", "-").replace("—", " - ").replace("−", "-")
    return s, n


def _spaces(s):
    n = sum(len(m) for m in _SPACES.findall(s))   # every character matched is a non-plain space (NBSP, thin, tab ...)
    return _SPACES.sub(" ", s), n


def _urls(s):
    s, n = _URL.subn(" ", s)
    s, k = _HANDLE.subn(" ", s)
    return s, n + k


def _pipe(s):
    s, a = re.subn(r"\s*\|\|\s*", " ॥ ", s)
    s, b = re.subn(r"(?<=[" + DEV + r"\s\"')])\s*\|", "।", s)
    c = s.count("|")
    return s.replace("|", " "), a + b + c


def _punct_spacing(s):
    n = 0
    # missing space after sentence punctuation: 'है।विश्वास' -> 'है। विश्वास'
    s, k = re.subn(r"([।॥?!])(?=[\w(])", r"\1 ", s); n += k
    s, k = re.subn(r"(?<=[" + DEV + r"]{2})\.(?=[" + DEV + r"A-Za-z])", ". ", s); n += k
    # no space before punctuation ('है ।' -> 'है।')
    s, k = re.subn(r"\s+([,;:?!)\]])", r"\1", s); n += k
    s, k = re.subn(r"\s+।", "।", s); n += k
    s, k = re.subn(r"(?<=[" + DEV + r"])\s+\.(?=\s|$)", ".", s); n += k
    return s, n


def _tidy(s):
    n = 0
    s, k = re.subn(r"\.{4,}", "...", s); n += k
    s, k = re.subn(r"^होम\s+(?:फ़िल्म|फिल्म)\s+समीक्षा\s+", "", s); n += k   # FilmiBeat breadcrumb
    s, k = re.subn(r"([।?!])\s*,+", r"\1", s); n += k
    s, k = re.subn(r",{2,}", ",", s); n += k
    return s, n


def _collapse(s):
    t = re.sub(r" {2,}", " ", s).strip()
    return t, len(re.findall(r" {2,}", s)) + (len(s) - len(s.strip()) > 0)


#: (key, label, why) for every cleaning step, in the order they run
CLEAN_STEPS = [
    ("nfc", "Unicode NFC", "the same letter can be stored as one code point or as letter + nukta; NFC picks one form", _nfc),
    ("invisible", "Zero-width characters", "U+200B-U+200F, U+2060, BOM and soft hyphen change no glyph but make a new word type", _invisible),
    ("html", "HTML debris", "escaped quotes, &amp;-entities and <tags> left by web scraping", _html),
    ("quotes_dashes", "Quotes, dashes, ellipsis", "curly and straight quotes, en/em dashes and … are unified", _quotes_dashes),
    ("spaces", "Unusual spaces", "no-break, thin and other wide spaces become one plain space", _spaces),
    ("urls", "URLs and handles", "links, e-mail addresses, @handles and #hashtags are not Hindi text", _urls),
    ("pipe", "| typed as danda", "a vertical bar after Hindi is a danda typed on a Latin keyboard; || is a double danda", _pipe),
    ("punct_spacing", "Spacing around । ? ! .", "है।विश्वास becomes है। विश्वास, and है । becomes है।, so the punctuation never fuses with a word", _punct_spacing),
    ("tidy", "Stray punctuation", "repeated dots, commas after a danda and a site breadcrumb", _tidy),
    ("collapse", "Collapse spaces", "runs of spaces left by the steps above become one", _collapse),
]
_CHAR_STEPS = ("nfc", "invisible", "html", "quotes_dashes", "spaces")
_FN = {k: f for k, _, _, f in CLEAN_STEPS}


def normalise_chars(s: str) -> str:
    """NFC, delete invisible characters, decode HTML, unify quotes/dashes/spaces."""
    for k in _CHAR_STEPS:
        s = _FN[k](s)[0]
    return s


def clean_paragraph(s: str) -> str:
    """Clean one paragraph of running text. Punctuation is kept (sentence splitting needs it)."""
    for k, _, _, f in CLEAN_STEPS:
        s = f(s)[0]
    return s


def clean_steps(s: str, enabled=None) -> tuple[str, list[dict]]:
    """Run the cleaning steps one at a time. `enabled` (a set of step keys; default all) switches steps
    off. Returns the result and, per step, {key, label, why, enabled, before, after, changes}.
    With every step enabled the result is exactly `clean_paragraph(s)`.

    >>> out, steps = clean_steps("यह | वह है।विश्वास")
    >>> out == clean_paragraph("यह | वह है।विश्वास"), [x["key"] for x in steps if x["changes"]]
    (True, ['pipe', 'punct_spacing'])
    """
    report = []
    for k, label, why, f in CLEAN_STEPS:
        on = enabled is None or k in enabled
        before = s
        if on:
            s, n = f(s)
        else:
            n = 0
        report.append({"key": k, "label": label, "why": why, "enabled": on, "before": before, "after": s,
                       "changes": n if s != before else 0})
    return s, report


def script_profile(s: str) -> tuple[int, int, int]:
    """Counts of (Devanagari letters, Latin letters, letters of other Indic/Perso-Arabic scripts)."""
    deva = len(re.findall(r"[ऀ-ॣॱ-ॿ]", s))
    latin = len(re.findall(r"[A-Za-z]", s))
    other = len(re.findall(r"[؀-ۿঀ-෿]", s))
    return deva, latin, other


def is_mostly_hindi(s: str, max_other_ratio: float = 0.1) -> bool:
    deva, latin, other = script_profile(s)
    return deva > 0 and latin <= deva and other <= max_other_ratio * deva
