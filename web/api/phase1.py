"""Phase 1 routes: cleaning lab, sentence splitter, vocabulary and akshara lookups.

Every route wraps hindi_corpus (normalize.clean_steps, segment.segment_explained, tokenize,
variants, analyze.classify_raw_token); nothing here reimplements the NLP. The corpus figures come
from web/api/data (phase1_corpus.json and phase1_vocab.tsv.gz, written by scripts/snapshot_phase1.py).
"""
from __future__ import annotations

import bisect
import collections
import gzip
import hashlib
import os
import re
import unicodedata

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

import paths
from hindi_corpus.analyze import NOISE_LABELS, classify_raw_token
from hindi_corpus.normalize import CLEAN_STEPS, clean_steps, is_mostly_hindi
from hindi_corpus.segment import RULES, naive_segment, segment_explained
from hindi_corpus.tokenize import aksharas, split_aksharas, words
from hindi_corpus.variants import canonical
from orthography import INVISIBLE_NAMES, cluster_diff

router = APIRouter(prefix="/api/phase1", tags=["phase1"])

MAX_LAB_CHARS = 40_000     # cleaning lab and splitter show every character, so keep inputs page-sized
MAX_LAB_LINES = 200
MAX_COMPARE_CHARS = 2_000_000
TOP_N = (100, 1000, 10000)


class TextIn(BaseModel):
    text: str = ""


class CleanIn(BaseModel):
    text: str = ""
    enabled: list[str] | None = None     # step keys; None = all


class SegmentIn(BaseModel):
    text: str = ""
    clean: bool = True                   # clean each line first, as the corpus build does


def _need(text: str, limit: int) -> str:
    if not (text or "").strip():
        raise HTTPException(422, "Paste or type some Hindi text first.")
    if len(text) > limit:
        raise HTTPException(413, f"Text is too long ({len(text):,} characters; the limit here is {limit:,}).")
    return text


def _lines(text: str) -> list[str]:
    return [l for l in text.replace("\r\n", "\n").replace("\r", "\n").lstrip("﻿").split("\n") if l.strip()]


# ---------------------------------------------------------------- vocabulary (loaded once)
class Vocab:
    """All clean word types of the corpus with frequencies, rank order (from phase1_vocab.tsv.gz)."""

    def __init__(self, path: str):
        self.words: list[str] = []
        self.freq: list[int] = []
        with gzip.open(path, "rt", encoding="utf-8") as f:
            next(f)
            for line in f:
                w, c = line.rstrip("\n").split("\t")
                self.words.append(w)
                self.freq.append(int(c))
        self.rank = {w: i + 1 for i, w in enumerate(self.words)}
        self.total = sum(self.freq)
        self.cum: list[int] = []
        run = 0
        for c in self.freq:
            run += c
            self.cum.append(run)
        self.groups: dict[str, list[int]] = collections.defaultdict(list)
        for i, w in enumerate(self.words):
            self.groups[canonical(w)].append(i)

    def coverage_at(self, n: int) -> float:
        n = max(1, min(n, len(self.words)))
        return self.cum[n - 1] / self.total

    def rank_for_coverage(self, share: float) -> int:
        return bisect.bisect_left(self.cum, share * self.total) + 1

    def entry(self, i: int) -> dict:
        w = self.words[i]
        return {"word": w, "rank": i + 1, "frequency": self.freq[i], "share": self.freq[i] / self.total,
                "cumulative": self.cum[i] / self.total}


VOCAB: Vocab | None = None


def load() -> None:
    global VOCAB
    p = os.path.join(paths.API_DATA, "phase1_vocab.tsv.gz")
    VOCAB = Vocab(p) if os.path.exists(p) else None


def _vocab() -> Vocab:
    if VOCAB is None:
        raise HTTPException(503, "The corpus vocabulary is missing (web/api/data/phase1_vocab.tsv.gz). "
                                 "Rebuild it: python web/api/scripts/snapshot_phase1.py")
    return VOCAB


# ---------------------------------------------------------------- cleaning lab
@router.get("/rules")
def rules():
    """Every rule the Phase 1 pipeline applies, as hindi_corpus defines them (for the Methods screen)."""
    from hindi_corpus.pipeline import build
    from hindi_corpus.segment import BASE_ABBR, INITIALS
    from hindi_corpus.variants import STOPS
    return {
        "cleaning": clean_rules(),
        "segmentation": RULES,
        "abbreviations": sorted(BASE_ABBR),
        "initials": sorted(INITIALS),
        "variant_stops": STOPS,
        "build": {"boilerplate_min_repeat": build.BOILER_MIN_REPEAT, "near_duplicate_overlap": build.NEAR_DUP_OVERLAP,
                  "long_paragraph_words": build.LONG_PARA_WORDS, "glued_aksharas": build.GLUED_AKSHARAS},
    }


@router.get("/clean-rules")
def clean_rules():
    return [{"key": k, "label": label, "why": why} for k, label, why, _ in CLEAN_STEPS]


def _noise(tokens: list[str]) -> list[dict]:
    types, toks, ex = collections.Counter(), collections.Counter(), collections.defaultdict(list)
    for w, c in collections.Counter(tokens).most_common():
        k = classify_raw_token(w)
        types[k] += 1
        toks[k] += c
        if len(ex[k]) < 6:
            ex[k].append([w, c])
    return [{"kind": k, "label": NOISE_LABELS[k], "types": types[k], "tokens": toks[k], "examples": ex[k]}
            for k in sorted(types, key=lambda k: -toks[k])]


def _same_word_groups(tokens: list[str], limit: int = 6) -> list[dict]:
    """Raw whitespace tokens that are one word once punctuation is split off: है। / है / है, ..."""
    g = collections.defaultdict(collections.Counter)
    for t in tokens:
        ws = words(t)
        if len(ws) == 1:
            g[ws[0]][t] += 1
    out = [{"word": w, "spellings": c.most_common(6)} for w, c in g.items() if len(c) > 1]
    out.sort(key=lambda x: -sum(n for _, n in x["spellings"]))
    return out[:limit]


@router.post("/clean")
def clean(body: CleanIn):
    """Run the cleaning steps on every line, one step at a time, and report what each changed."""
    text = _need(body.text, MAX_LAB_CHARS)
    keys = {k for k, *_ in CLEAN_STEPS}
    enabled = None if body.enabled is None else set(body.enabled) & keys
    lines = _lines(text)
    totals = collections.Counter()
    out_lines, seen = [], set()
    for l in lines[:MAX_LAB_LINES]:
        result, steps = clean_steps(l, enabled)
        for s in steps:
            totals[s["key"]] += s["changes"]
        if not is_mostly_hindi(result) or not words(result):
            status = "dropped_not_hindi"
        elif hashlib.md5(result.encode()).digest() in seen:
            status = "dropped_duplicate"
        else:
            status = "kept"
        seen.add(hashlib.md5(result.encode()).digest())
        out_lines.append({
            "raw": l, "clean": result, "status": status, "diff": cluster_diff(l, result),
            "steps": [{"key": s["key"], "changes": s["changes"],
                       "diff": cluster_diff(s["before"], s["after"]) if s["changes"] else None} for s in steps],
            "hidden": sorted({INVISIBLE_NAMES[ch] for ch in l if ch in INVISIBLE_NAMES}),
        })
    raw_tokens = [t for l in lines for t in l.split()]
    clean_words = [w for x in out_lines if x["status"] == "kept" for w in words(x["clean"])]
    return {
        "rules": [{"key": k, "label": label, "why": why, "enabled": enabled is None or k in enabled,
                   "changes": totals[k]} for k, label, why, _ in CLEAN_STEPS],
        "lines": out_lines, "lines_total": len(lines), "lines_shown": len(out_lines),
        "raw_tokens": len(raw_tokens), "raw_types": len(set(raw_tokens)),
        "clean_tokens": len(clean_words), "clean_types": len(set(clean_words)),
        "noise": _noise(raw_tokens), "same_word": _same_word_groups(raw_tokens),
    }


# ---------------------------------------------------------------- sentence splitter
def _naive_breaks(p: str) -> list[int]:
    """Character offsets where the naive baseline (hindi_corpus.segment.naive_segment) ends a sentence."""
    return [m.start() for m in re.finditer(r"(?<=[।?!.])\s+", p)] + ([len(p)] if p.strip() else [])


@router.post("/segment")
def segment_text(body: SegmentIn):
    from hindi_corpus import clean_paragraph   # imported here: cleaning is optional for this route
    text = _need(body.text, MAX_LAB_CHARS)
    paras = []
    for l in _lines(text)[:MAX_LAB_LINES]:
        p = clean_paragraph(l) if body.clean else l.strip()
        if not p:
            continue
        sents, decisions = segment_explained(p)
        naive = naive_segment(p)
        paras.append({"text": p, "sentences": sents, "naive_sentences": naive,
                      "decisions": [{**d, "explanation": RULES.get(d["rule"], "number with a decimal point: not an end")}
                                    for d in decisions],
                      "naive_breaks": _naive_breaks(p)})
    return {"paragraphs": paras, "rules": RULES,
            "sentences": sum(len(p["sentences"]) for p in paras),
            "naive_sentences": sum(len(p["naive_sentences"]) for p in paras),
            "differ": sum(p["sentences"] != p["naive_sentences"] for p in paras)}


# ---------------------------------------------------------------- vocabulary
def _word_detail(v: Vocab, w: str) -> dict:
    i = v.rank.get(w)
    base = v.entry(i - 1) if i else {"word": w, "rank": None, "frequency": 0, "share": 0.0, "cumulative": None}
    group = [v.entry(j) for j in v.groups.get(canonical(w), []) if v.words[j] != w]
    return {**base, "in_corpus": i is not None, "aksharas": split_aksharas(w), "akshara_count": aksharas(w),
            "codepoints": _codepoints(w), "variants": group[:8], "canonical": canonical(w)}


def _codepoints(w: str) -> list[dict]:
    return [{"char": ch, "code": f"U+{ord(ch):04X}", "name": unicodedata.name(ch, INVISIBLE_NAMES.get(ch, "?")).title()}
            for ch in w]


@router.get("/vocab/search")
def vocab_search(q: str = Query("", max_length=60), limit: int = Query(25, ge=1, le=100)):
    v = _vocab()
    q = unicodedata.normalize("NFC", q.strip())
    if not q:
        return {"query": q, "results": [v.entry(i) for i in range(limit)], "total": len(v.words)}
    exact = [v.rank[q] - 1] if q in v.rank else []
    starts = [i for i, w in enumerate(v.words) if w.startswith(q) and w != q][:limit]
    contains = [i for i, w in enumerate(v.words) if q in w and not w.startswith(q)][:limit] if len(starts) < limit else []
    idx = (exact + starts + contains)[:limit]
    return {"query": q, "results": [v.entry(i) for i in idx], "total": len(v.words)}


@router.get("/vocab/word/{w}")
def vocab_word(w: str):
    w = unicodedata.normalize("NFC", w.strip())
    if not w or len(w) > 60:
        raise HTTPException(422, "Give one word.")
    return _word_detail(_vocab(), w)


@router.get("/vocab/coverage")
def vocab_coverage(n: int | None = Query(None, ge=1), share: float | None = Query(None, gt=0, le=1)):
    """How much of the corpus the top-n words cover, or how many words a coverage share needs."""
    v = _vocab()
    if share is not None:
        n = v.rank_for_coverage(share)
    n = n or 100
    n = min(n, len(v.words))
    return {"n": n, "coverage": v.coverage_at(n), "types": len(v.words), "tokens": v.total,
            "word_at_n": v.entry(n - 1)}


@router.post("/vocab/compare")
def vocab_compare(body: TextIn):
    """Your text against the corpus vocabulary: how much of it the corpus's top-N words cover, and
    which of its words the corpus never saw."""
    from hindi_corpus import clean_paragraph
    v = _vocab()
    text = _need(body.text, MAX_COMPARE_CHARS)
    toks = [w for l in _lines(text) for w in words(clean_paragraph(l))]
    if not toks:
        raise HTTPException(422, "No Devanagari words found in this text.")
    c = collections.Counter(toks)
    n = len(toks)
    tiers = []
    for top in (*TOP_N, len(v.words)):
        covered = sum(k for w, k in c.items() if v.rank.get(w, 10**9) <= top)
        tiers.append({"top": top, "tokens_covered": covered, "share": covered / n,
                      "corpus_share": v.coverage_at(top)})
    unseen = [(w, k) for w, k in c.most_common() if w not in v.rank]
    return {"tokens": n, "types": len(c), "tiers": tiers,
            "unseen_types": len(unseen), "unseen_tokens": sum(k for _, k in unseen),
            "unseen": [{"word": w, "count": k, "aksharas": aksharas(w)} for w, k in unseen[:60]],
            "rarest_seen": sorted(({"word": w, "count": k, "rank": v.rank[w]} for w, k in c.items() if w in v.rank),
                                  key=lambda x: -x["rank"])[:12]}


@router.get("/aksharas/{w}")
def akshara_split(w: str):
    w = unicodedata.normalize("NFC", w.strip())
    if not w or len(w) > 60:
        raise HTTPException(422, "Give one word.")
    return {"word": w, "aksharas": split_aksharas(w), "akshara_count": aksharas(w), "codepoints": _codepoints(w)}
