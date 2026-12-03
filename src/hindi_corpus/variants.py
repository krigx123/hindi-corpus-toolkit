"""Spelling-variation analysis: types that differ only in nukta, chandrabindu/anusvara,
nasal consonant vs anusvara, or य-श्रुति (गयी/गई)."""
from __future__ import annotations

import collections
import re


def canonical(w: str) -> str:
    w = w.replace("़", "")                               # nukta: ज़िंदगी ~ जिंदगी
    w = w.replace("ँ", "ं")                         # chandrabindu -> anusvara: पहुँच ~ पहुंच
    w = re.sub("[ङञणनम]्(?=[क-ह])", "ं", w)        # हिन्दी ~ हिंदी
    w = w.replace("यी", "ई")                                  # गयी ~ गई
    w = re.sub("ये$", "ए", w)                                 # गये ~ गए (also merges ये/ए: upper bound)
    w = re.sub("यें$", "एं", w)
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
