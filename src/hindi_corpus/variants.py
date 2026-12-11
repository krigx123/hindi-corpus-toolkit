"""Spelling-variation analysis: types that differ only in nukta, chandrabindu/anusvara,
nasal consonant vs anusvara, or य-श्रुति (गयी/गई)."""
from __future__ import annotations

import collections
import re


#: stop consonants (क-भ); a nasal before one of these may be written as anusvara
STOPS = "कखगघचछजझटठडढतथदधपफबभ"
_AFTER = "क-ह\u093e-\u094c"   # a consonant or a dependent vowel sign


def canonical(w: str) -> str:
    """One spelling for words that differ only in nukta, chandrabindu/anusvara, nasal cluster/anusvara
    or य-श्रुति.

    >>> canonical("हिन्दी") == canonical("हिंदी"), canonical("उन्होंने"), canonical("जन्म")
    (True, 'उन्होंने', 'जन्म')
    >>> canonical("गये") == canonical("गए"), canonical("ये") == canonical("ए")
    (True, False)
    """
    w = w.replace("़", "")                               # nukta: ज़िंदगी ~ जिंदगी
    w = w.replace("ँ", "ं")                         # chandrabindu -> anusvara: पहुँच ~ पहुंच
    # nasal consonant + virama -> anusvara only before a stop (क-भ): हिन्दी ~ हिंदी, सम्बन्ध ~ संबंध,
    # but not before ह, न, म, य ...: उन्होंने, जन्म, अन्य keep their spelling (same rule as phase2 ortho.py)
    w = re.sub("[ङञणनम]्(?=[" + STOPS + "])", "ं", w)
    w = w.replace("यी", "ई")                                  # गयी ~ गई
    # final ये/यें -> ए/एं only after a consonant or vowel sign (गये ~ गए, लिये ~ लिए);
    # the word ये ('these') itself is never merged with ए
    w = re.sub("(?<=[" + _AFTER + "])ये$", "ए", w)
    w = re.sub("(?<=[" + _AFTER + "])यें$", "एं", w)
    w = w.replace("ॅ", "ॉ")
    return w


def variant_groups(counts: collections.Counter, min_secondary: int = 1) -> list[list[tuple[str, int]]]:
    """Groups of 2+ spellings of the same word, most frequent group first."""
    groups = collections.defaultdict(list)
    for w, c in counts.items():
        groups[canonical(w)].append((w, c))
    out = []
    for v in groups.values():
        if len(v) > 1:
            v.sort(key=lambda x: -x[1])
            if v[1][1] >= min_secondary:
                out.append(v)
    out.sort(key=lambda v: -v[1][1])
    return out


def normalise_spelling(text_tokens: list[str]) -> list[str]:
    return [canonical(t) for t in text_tokens]
