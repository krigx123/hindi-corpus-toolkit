"""Presentation helpers for the Orthography lens: akshara clusters, convention marks, cluster diff.

Nothing here decides anything about the text's orthography that ortho.py does not already
define: the mark patterns mirror the regular expressions in phase2/scripts/ortho.py so that a
highlighted character is exactly a character that a feature counts. The helpers only make the
counts visible, in whole aksharas, so a highlight never splits a conjunct or detaches a matra.
"""
from __future__ import annotations

import difflib
import re

import paths  # noqa: F401  (sets sys.path)
from ortho import NUKTA, PRECOMPOSED_NUKTA

# ---------------------------------------------------------------- akshara (orthographic syllable) clusters
_C = "क-हक़-य़ॸ-ॿ"            # consonants (incl. precomposed nukta letters)
_V = "ऄ-औॠॡॲ-ॷ"              # independent vowels
_MATRA = "ऺऻा-ौॎॏॕ-ॗॢॣ"
_MOD = "ऀ-ः"                                      # candrabindu (inverted), chandrabindu, anusvara, visarga
_JOIN = "‌‍"                                      # ZWNJ / ZWJ may sit after a virama inside a cluster
CLUSTER = re.compile(
    f"(?:[{_C}]{NUKTA}?(?:्[{_JOIN}]?[{_C}]{NUKTA}?)*(?:्[{_JOIN}]?|[{_MATRA}]{NUKTA}?)?"
    f"|[{_V}]{NUKTA}?)[{_MOD}]*[॑-॔]*"
    r"|\r\n|[\s\S]"
)


def clusters(text: str) -> list[str]:
    """Split text into aksharas (Devanagari) and single characters (everything else).

    >>> clusters("क्षत्रिय")
    ['क्ष', 'त्रि', 'य']
    >>> clusters("पोस्‍ट")
    ['पो', 'स्‍ट']
    """
    return CLUSTER.findall(text)


# ---------------------------------------------------------------- convention marks (mirror ortho.features)
MARKS = {
    "nukta": f"[{NUKTA}]",                                          # combining nukta (फ़ = फ + ़)
    "precomposed": f"[{PRECOMPOSED_NUKTA}]",                       # फ़ as one code point U+095E
    "chandrabindu": "ँ",
    "nasal_cluster": "[ङञणनम]्[कखगघचछजझटठडढतथदधपफबभ]",          # हिन्दी (vs हिंदी)
    "ya_shruti": "यी|(?<=[क-हा-ौ])ये(?=\\s|[।.,?!]|$)",  # गयी, गये (vs गई, गए)
    "danda": "।",
    "fullstop": r"(?<=[ऀ-ॿ])\.(?=\s|$|[\"'”’)])",         # Latin full stop ending a Hindi sentence
    "pipe": r"\|",                                                  # | typed for a danda
    "invisible": "[​-‏⁠﻿­]",              # zero-width and soft-hyphen characters
    "nbsp": "[  ]",
}
MARK_RE = {k: re.compile(v) for k, v in MARKS.items()}
INVISIBLE_NAMES = {"​": "ZWSP", "‌": "ZWNJ", "‍": "ZWJ", "‎": "LRM", "‏": "RLM",
                   "⁠": "WJ", "﻿": "BOM", "­": "SHY", " ": "NBSP", " ": "NNBSP"}


def mark_spans(text: str) -> list[tuple[int, int, str]]:
    spans = []
    for kind, rx in MARK_RE.items():
        spans.extend((m.start(), m.end(), kind) for m in rx.finditer(text))
    return spans


def segments(text: str) -> list[dict]:
    """Text as a list of segments {text, kinds}; marked aksharas stand alone, unmarked runs are merged.

    Invisible characters carry their names so the UI can show them.
    """
    cl = clusters(text)
    kinds_at = [set() for _ in text]
    for a, b, k in mark_spans(text):
        for i in range(a, b):
            kinds_at[i].add(k)
    out, pos, plain = [], 0, []
    for c in cl:
        ks = set().union(*kinds_at[pos:pos + len(c)]) if c else set()
        pos += len(c)
        if ks:
            if plain:
                out.append({"text": "".join(plain), "kinds": []})
                plain = []
            seg = {"text": c, "kinds": sorted(ks)}
            hidden = [INVISIBLE_NAMES[ch] for ch in c if ch in INVISIBLE_NAMES]
            if hidden:
                seg["hidden"] = hidden
            out.append(seg)
        else:
            plain.append(c)
    if plain:
        out.append({"text": "".join(plain), "kinds": []})
    return out


def mark_counts(text: str) -> dict[str, int]:
    return {k: len(rx.findall(text)) for k, rx in MARK_RE.items()}


# ---------------------------------------------------------------- cluster-level diff (raw -> normalised)
def cluster_diff(a: str, b: str) -> list[dict]:
    """Diff two texts in whole aksharas: [{op: equal|delete|insert, text}]; a replacement is delete then insert."""
    ca, cb = clusters(a), clusters(b)
    out = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, ca, cb, autojunk=False).get_opcodes():
        if op == "equal":
            out.append({"op": "equal", "text": "".join(ca[i1:i2])})
        else:
            if i2 > i1:
                d = {"op": "delete", "text": "".join(ca[i1:i2])}
                hidden = [INVISIBLE_NAMES[ch] for ch in d["text"] if ch in INVISIBLE_NAMES]
                if hidden:
                    d["hidden"] = hidden
                out.append(d)
            if j2 > j1:
                out.append({"op": "insert", "text": "".join(cb[j1:j2])})
    return out


# ---------------------------------------------------------------- plain-language feature labels (display only)
FEATURE_LABELS = {
    "nukta_optional_rate": ("Optional nukta (क़ ख़ ग़ ज़ फ़)", "per 1,000 letters"),
    "nukta_obligatory_rate": ("Obligatory nukta (ड़ ढ़)", "per 1,000 letters"),
    "nukta_share_ja": ("ज़ written with nukta", "share of ज/ज़"),
    "nukta_share_pha": ("फ़ written with nukta", "share of फ/फ़"),
    "nukta_share_ka_kha_ga": ("क़ ख़ ग़ written with nukta", "share"),
    "chandrabindu_rate": ("Chandrabindu ँ", "per 1,000 letters"),
    "anusvara_rate": ("Anusvara ं", "per 1,000 letters"),
    "chandrabindu_share": ("Chandrabindu vs anusvara", "share ँ of ँ+ं"),
    "nasal_cluster_rate": ("Nasal consonant cluster (न्द)", "per 1,000 letters"),
    "nasal_cluster_share": ("Nasal cluster vs anusvara (हिन्दी / हिंदी)", "share"),
    "yi_share": ("यी spelling (गयी vs गई)", "share"),
    "ye_final_share": ("Final ये (गये vs गए)", "share"),
    "candra_o_rate": ("Candra O ॉ", "per 1,000 letters"),
    "danda_per_sent": ("Danda । per sentence end", "share of terminators"),
    "fullstop_per_sent": ("Full stop . per sentence end", "share of terminators"),
    "danda_share": ("Danda vs full stop", "share । of ।+."),
    "space_before_danda_share": ("Space before danda", "share"),
    "pipe_rate": ("Pipe | used as danda", "per 1,000 letters"),
    "comma_rate": ("Commas", "per 1,000 letters"),
    "question_rate": ("Question marks", "per 1,000 letters"),
    "exclaim_rate": ("Exclamation marks", "per 1,000 letters"),
    "colon_rate": ("Colons", "per 1,000 letters"),
    "ellipsis_rate": ("Ellipses", "per 1,000 letters"),
    "hyphen_rate": ("Hyphens", "per 1,000 letters"),
    "no_space_after_term_share": ("No space after । ? !", "share of terminators"),
    "straight_dquote_rate": ('Straight quotes "', "per 1,000 letters"),
    "curly_dquote_rate": ("Curly quotes “ ”", "per 1,000 letters"),
    "single_quote_rate": ("Single quotes", "per 1,000 letters"),
    "dash_rate": ("En and em dashes", "per 1,000 letters"),
    "zwj_rate": ("Zero-width joiner", "per 1,000 letters"),
    "zwnj_rate": ("Zero-width non-joiner", "per 1,000 letters"),
    "nbsp_rate": ("No-break space", "per 1,000 letters"),
    "precomposed_nukta_share": ("Precomposed nukta letters", "share of nukta letters"),
    "devanagari_digit_share": ("Devanagari digits ०–९", "share of digits"),
    "latin_letter_rate": ("Latin letters", "per 1,000 letters"),
}
