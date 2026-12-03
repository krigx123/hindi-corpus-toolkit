"""One-call analysis of a Hindi text: raw vs clean type-token analysis, coverage,
sentence segmentation, sentence/word lengths, spelling variation."""
from __future__ import annotations

import collections
import hashlib
import re
import unicodedata
from dataclasses import dataclass, field

from .normalize import clean_paragraph, is_mostly_hindi, normalise_chars
from .segment import is_unpunctuated, segment
from .stats import (TypeTokenReport, describe, heaps_curve, mean_of_hist, type_token,
                    word_length_distribution)
from .tokenize import aksharas, invalid_fragments, words
from .variants import variant_groups

_DEVA_WORD = re.compile(r"^[ऀ-ॣॱ-ॿ]+$")

NOISE_LABELS = {
    "devanagari_word": "Clean Devanagari word",
    "punct_attached": "Word with punctuation/digits attached",
    "number": "Number",
    "latin_word": "English (Latin) word",
    "invisible_chars": "Word containing zero-width characters",
    "deva_latin_mixed": "Devanagari glued to Latin",
    "url_handle": "URL / e-mail / @handle",
    "punctuation_only": "Punctuation only",
    "other_script": "Other script (Gujarati, Urdu, ...)",
    "other": "Other",
}


def classify_raw_token(t: str) -> str:
    """Why a whitespace token is (or is not) a clean Hindi word."""
    if _DEVA_WORD.match(t):
        return "devanagari_word"
    if re.search(r"[​-‏﻿­]", t):
        return "invisible_chars"
    if re.fullmatch(r"[0-9०-९.,:/\-%]+", t) and re.search(r"[0-9०-९]", t):
        return "number"
    if re.fullmatch(r"[A-Za-z]+", t):
        return "latin_word"
    if re.search(r"https?://|www\.|\.com|@", t):
        return "url_handle"
    if all(unicodedata.category(ch).startswith(("P", "S")) for ch in t):
        return "punctuation_only"
    if re.search(r"[ऀ-ॿ]", t) and re.search(r"[A-Za-z]", t):
        return "deva_latin_mixed"
    if re.search(r"[ऀ-ॣॱ-ॿ]", t):
        return "punct_attached"
    if re.search(r"[؀-ۿঀ-෿]", t):
        return "other_script"
    return "other"


@dataclass
class CleaningLog:
    paragraphs_in: int = 0
    dropped_not_hindi: int = 0
    dropped_duplicate: int = 0
    unpunctuated: int = 0
    invalid_fragments: int = 0
    invisible_chars_removed: int = 0
    paragraphs_out: int = 0


@dataclass
class AnalysisReport:
    raw: TypeTokenReport
    clean: TypeTokenReport
    noise: dict
    cleaning: CleaningLog
    sentences: list[str]
    sentence_lengths: dict
    word_lengths: dict
    word_length_means: dict
    heaps: dict
    variants: list
    clean_counts: collections.Counter = field(repr=False, default_factory=collections.Counter)
    raw_counts: collections.Counter = field(repr=False, default_factory=collections.Counter)

    def summary(self) -> dict:
        return {
            "raw_tokens": self.raw.tokens, "raw_types": self.raw.types,
            "clean_tokens": self.clean.tokens, "clean_types": self.clean.types,
            "sentences": len(self.sentences),
            "mean_sentence_length": self.sentence_lengths.get("mean"),
            "mean_word_length_aksharas_tokens": self.word_length_means["tokens_aksharas"],
        }


def analyze_text(text: str, presegmented: bool = False, dedup: bool = True) -> AnalysisReport:
    """Analyse a text. Each non-empty line is a paragraph (or a sentence if `presegmented`)."""
    text = text.replace("\r\n", "\n").replace("\r", "\n").lstrip("﻿")
    lines = [l for l in text.split("\n") if l.strip()]
    log = CleaningLog(paragraphs_in=len(lines))

    raw_counts = collections.Counter(t for l in lines for t in l.split())
    noise_types, noise_tokens, noise_ex = collections.Counter(), collections.Counter(), collections.defaultdict(list)
    for w, c in raw_counts.most_common():
        k = classify_raw_token(w)
        noise_types[k] += 1
        noise_tokens[k] += c
        if len(noise_ex[k]) < 8:
            noise_ex[k].append((w, c))
    noise = {k: {"label": NOISE_LABELS[k], "types": noise_types[k], "tokens": noise_tokens[k],
                 "examples": noise_ex[k]} for k in sorted(noise_types, key=lambda k: -noise_tokens[k])}

    seen, paras = set(), []
    for l in lines:
        log.invisible_chars_removed += len(re.findall(r"[​-‏⁠﻿­]", l))
        c = re.sub(r" {2,}", " ", normalise_chars(l)).strip() if presegmented else clean_paragraph(l)
        if not is_mostly_hindi(c) or not words(c):
            log.dropped_not_hindi += 1
            continue
        log.invalid_fragments += len(invalid_fragments(c))
        h = hashlib.md5(c.encode()).digest()
        if dedup and h in seen:
            log.dropped_duplicate += 1
            continue
        seen.add(h)
        paras.append(c)
    log.paragraphs_out = len(paras)

    sentences = []
    for p in paras:
        if presegmented:
            sentences.append(p)
        elif is_unpunctuated(p):
            log.unpunctuated += 1
        else:
            sentences.extend(s for s in segment(p) if words(s))

    para_tokens = [words(p) for p in paras]
    clean_counts = collections.Counter(t for toks in para_tokens for t in toks)
    wl = word_length_distribution(clean_counts)
    pts, K, beta = heaps_curve(para_tokens)
    return AnalysisReport(
        raw=type_token(raw_counts), clean=type_token(clean_counts), noise=noise, cleaning=log,
        sentences=sentences, sentence_lengths=describe(len(words(s)) for s in sentences),
        word_lengths={k: dict(sorted(v.items())) for k, v in wl.items()},
        word_length_means={k: mean_of_hist(v) for k, v in wl.items()},
        heaps={"points": pts, "K": K, "beta": beta},
        variants=variant_groups(clean_counts)[:50],
        clean_counts=clean_counts, raw_counts=raw_counts,
    )


def akshara_length(w: str) -> int:
    return aksharas(w)
