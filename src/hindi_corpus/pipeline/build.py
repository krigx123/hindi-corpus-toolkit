"""Clean, de-duplicate, segment and analyse the extracted corpus (the Phase-1 pipeline)."""
from __future__ import annotations

import collections
import hashlib
import json
import os
import re

from ..analyze import classify_raw_token
from ..normalize import clean_paragraph, normalise_chars, script_profile
from ..segment import is_unpunctuated, naive_segment, segment
from ..stats import describe, heaps_curve, type_token, word_length_distribution, mean_of_hist
from ..tokenize import aksharas, invalid_fragments, words
from ..variants import variant_groups
from .sources import PRESEGMENTED, SOURCES, load_docs

BOILER_MIN_REPEAT = 5       # a short paragraph repeated this often is site boilerplate
NEAR_DUP_OVERLAP = 0.5      # share of a document's long paragraphs already seen -> near duplicate
LONG_PARA_WORDS = 8
GLUED_AKSHARAS = 16         # a "word" this long is several words whose spaces were lost


def _h(s: str) -> bytes:
    return hashlib.md5(s.encode("utf-8")).digest()[:8]


def _dump(path, obj):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)


def _freq_tsv(path, counts):
    N, cum = sum(counts.values()), 0
    with open(path, "w", encoding="utf-8") as f:
        f.write("rank\ttype\tfrequency\trel_freq_pct\tcumulative_coverage_pct\n")
        for r, (w, c) in enumerate(sorted(counts.items(), key=lambda x: (-x[1], x[0])), 1):
            cum += c
            f.write(f"{r}\t{w}\t{c}\t{100*c/N:.6f}\t{100*cum/N:.4f}\n")


def _tt_pass(tag, docs_by_source, tokenize, ana):
    out = os.path.join(ana, tag)
    os.makedirs(out, exist_ok=True)
    total, per_src, doc_tokens = collections.Counter(), {}, []
    for s, docs in docs_by_source.items():
        c = collections.Counter()
        for d in docs:
            toks = [t for line in d for t in tokenize(line)]
            c.update(toks)
            doc_tokens.append(toks)
        per_src[s] = {"tokens": sum(c.values()), "types": len(c)}
        total.update(c)
    rep = type_token(total, top_n=50)
    pts, K, beta = heaps_curve(doc_tokens)
    del doc_tokens
    _freq_tsv(os.path.join(out, "frequency.tsv"), total)
    with open(os.path.join(out, "heaps.tsv"), "w") as f:
        f.write("tokens\ttypes\n" + "".join(f"{a}\t{b}\n" for a, b in pts))
    summary = {**rep.as_dict(), "per_source": per_src, "heaps_K": round(K, 3), "heaps_beta": round(beta, 4),
               "types_freq_ge_5": sum(1 for v in total.values() if v >= 5)}
    _dump(os.path.join(out, "summary.json"), summary)
    return summary, total


def run(out_dir: str, log=print) -> dict:
    raw_dir, clean_dir, ana = (os.path.join(out_dir, d) for d in ("raw", "clean", "analysis"))
    os.makedirs(clean_dir, exist_ok=True)
    os.makedirs(ana, exist_ok=True)
    raw_docs = {s: load_docs(os.path.join(raw_dir, s + ".txt")) for s in SOURCES}

    # ---- pass 1: raw text, whitespace tokens
    s1, raw_counts = _tt_pass("pass1_raw", raw_docs, str.split, ana)
    cats = collections.defaultdict(lambda: {"types": 0, "tokens": 0, "examples": []})
    for w, c in raw_counts.most_common():
        k = cats[classify_raw_token(w)]
        k["types"] += 1
        k["tokens"] += c
        if len(k["examples"]) < 20:
            k["examples"].append([w, c])
    _dump(os.path.join(ana, "pass1_raw", "noise_categories.json"), dict(cats))
    del raw_counts
    log(f"pass 1: {s1['tokens']:,} tokens, {s1['types']:,} types")

    # ---- cleaning
    clog, cleaned, para_count, invalid = {}, {}, collections.Counter(), collections.Counter()
    # token accounting: where the raw whitespace tokens go (reporting only; does not change any output)
    acct = {s: collections.Counter() for s in SOURCES}
    rawn = {}   # raw whitespace-token count of each kept paragraph, aligned with `cleaned`
    for s, docs in raw_docs.items():
        L = dict(docs_in=len(docs), paras_in=0, paras_dropped_script=0, paras_dropped_spaces_missing=0)
        out_docs, out_n = [], []
        for d in docs:
            nd, nn = [], []
            for p in d:
                L["paras_in"] += 1
                pn = len(p.split())
                acct[s]["raw_tokens"] += pn
                c = re.sub(r" {2,}", " ", normalise_chars(p)).strip() if s == "literature" else clean_paragraph(p)
                deva, latin, other = script_profile(c)
                ws = words(c)
                if deva == 0 or latin > deva or other > 0.1 * deva or not ws:
                    L["paras_dropped_script"] += 1
                    acct[s]["not_hindi"] += pn
                    continue
                if max(aksharas(w) for w in ws) >= GLUED_AKSHARAS:
                    L["paras_dropped_spaces_missing"] += 1
                    acct[s]["spaces_missing"] += pn
                    continue
                invalid.update(invalid_fragments(c))
                nd.append(c)
                nn.append(pn)
            if nd:
                out_docs.append(nd)
                out_n.append(nn)
        cleaned[s] = out_docs
        rawn[s] = out_n
        clog[s] = L
        if s not in PRESEGMENTED:
            for d in out_docs:
                para_count.update(_h(p) for p in d)
    del raw_docs

    seen_docs, seen_long = set(), set()
    for s in SOURCES:
        L = clog[s]
        L.update(docs_exact_duplicate=0, docs_near_duplicate=0, paras_boilerplate=0, paras_duplicate=0)
        kept, seen_para = [], set()
        A = acct[s]
        for d, dn in zip(cleaned[s], rawn[s]):
            dh = _h("\n".join(d))
            if dh in seen_docs:
                L["docs_exact_duplicate"] += 1
                A["duplicate_documents"] += sum(dn)
                continue
            seen_docs.add(dh)
            longs = [_h(p) for p in d if len(p.split()) >= LONG_PARA_WORDS]
            if longs and sum(x in seen_long for x in longs) / len(longs) >= NEAR_DUP_OVERLAP:
                L["docs_near_duplicate"] += 1
                A["near_duplicate_documents"] += sum(dn)
                continue
            seen_long.update(longs)
            if s in PRESEGMENTED:
                kept.append(d)
                A["kept_raw_tokens"] += sum(dn)
                continue
            nd = []
            for p, pn in zip(d, dn):
                ph = _h(p)
                if para_count[ph] >= BOILER_MIN_REPEAT and len(p.split()) < 40:
                    L["paras_boilerplate"] += 1
                    A["boilerplate"] += pn
                elif ph in seen_para:
                    L["paras_duplicate"] += 1
                    A["duplicate_paragraphs"] += pn
                else:
                    seen_para.add(ph)
                    nd.append(p)
                    A["kept_raw_tokens"] += pn
            if nd:
                kept.append(nd)
        cleaned[s] = kept
        L.update(docs_out=len(kept), paras_out=sum(len(d) for d in kept))
        with open(os.path.join(clean_dir, s + ".txt"), "w", encoding="utf-8") as f:
            f.writelines("\n".join(d) + "\n\n" for d in kept)

    # ---- sentence segmentation
    seg = {"unpunctuated_paragraphs": 0, "sentences_duplicate_removed": 0}
    seen_sent, per_src, lengths = set(), collections.Counter(), collections.defaultdict(list)
    files = {k: open(os.path.join(clean_dir, fn), "w", encoding="utf-8") for k, fn in
             [("s", "sentences.txt"), ("t", "sentences_source.tsv"), ("k", "sentences_tokenized.txt"),
              ("u", "unpunctuated_paragraphs.txt")]}
    for s, docs in cleaned.items():
        for d in docs:
            for p in d:
                if s in PRESEGMENTED:
                    sents = [p]
                elif is_unpunctuated(p):
                    seg["unpunctuated_paragraphs"] += 1
                    files["u"].write(f"{s}\t{p}\n")
                    continue
                else:
                    sents = segment(p)
                for x in sents:
                    w = words(x)
                    if not w:
                        continue
                    if len(w) >= 4:
                        hx = _h(x)
                        if hx in seen_sent:
                            seg["sentences_duplicate_removed"] += 1
                            continue
                        seen_sent.add(hx)
                    files["s"].write(x + "\n")
                    files["t"].write(f"{s}\t{x}\n")
                    files["k"].write(" ".join(w) + "\n")
                    per_src[s] += 1
                    lengths[s].append(len(w))
    for f in files.values():
        f.close()
    seg.update(sentences_per_source=dict(per_src), sentences_total=sum(per_src.values()))
    del rawn
    for s in SOURCES:   # clean word tokens of the kept text, for the raw -> clean token waterfall
        acct[s]["clean_word_tokens"] = sum(len(words(p)) for d in cleaned[s] for p in d)
    _dump(os.path.join(ana, "cleaning_log.json"),
          {"per_source": clog, "segmentation": seg, "invalid_fragments": invalid.most_common(30),
           "token_accounting": {s: dict(v) for s, v in acct.items()}})
    log(f"clean: {seg['sentences_total']:,} sentences")

    # ---- pass 2: clean words
    s2, clean_counts = _tt_pass("pass2_clean", cleaned, words, ana)
    vg = variant_groups(clean_counts)
    _dump(os.path.join(ana, "pass2_clean", "spelling_variation.json"),
          {"types_merged": sum(len(v) - 1 for v in vg), "top_groups": vg[:60]})
    wl = word_length_distribution(clean_counts)
    allsl = [x for v in lengths.values() for x in v]
    _dump(os.path.join(ana, "length_stats.json"), {
        "sentence_length_words": {"all": describe(allsl), **{s: describe(v) for s, v in lengths.items()}},
        "sentence_length_histogram": dict(sorted(collections.Counter(allsl).items())),
        "word_length_histograms": {k: dict(sorted(v.items())) for k, v in wl.items()},
        "word_length_means": {k: mean_of_hist(v) for k, v in wl.items()},
    })
    log(f"pass 2: {s2['tokens']:,} tokens, {s2['types']:,} types")
    return {"pass1": s1, "pass2": s2, "segmentation": seg}


def evaluate_segmenter(raw_hdtb_path: str, group: int = 8, examples: int = 0) -> dict:
    """Score `segment` and the naive baseline against HDTB gold sentences glued into paragraphs.

    With `examples` > 0, also return up to that many paragraphs where `segment` disagrees with the
    gold sentences (key "errors": gold sentences, predicted sentences, missed and extra breaks).
    """
    gold_all = [l.strip() for l in open(raw_hdtb_path, encoding="utf-8") if l.strip()]
    errors: list[dict] = []

    def score(fn, keep=False):
        tp = npred = ngold = 0
        for i in range(0, len(gold_all), group):
            gold = [clean_paragraph(g) for g in gold_all[i:i + group]]
            pred = fn(clean_paragraph(" ".join(gold_all[i:i + group])))
            g = set(gold)
            tp += sum(p in g for p in pred)
            npred += len(pred)
            ngold += len(gold)
            if keep and len(errors) < examples and pred != gold:
                errors.append({"gold": gold, "predicted": pred,
                               "kind": "missed break" if len(pred) < len(gold) else
                                       "extra break" if len(pred) > len(gold) else "moved break"})
        P, R = tp / npred, tp / ngold
        return {"precision": round(P, 4), "recall": round(R, 4), "f1": round(2 * P * R / (P + R), 4),
                "gold": ngold, "predicted": npred}
    out = {"segmenter": score(segment, keep=examples > 0), "naive_baseline": score(naive_segment)}
    if examples:
        out["errors"] = errors
    return out
