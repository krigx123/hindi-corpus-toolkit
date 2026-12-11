"""Copy the Phase 1 corpus numbers from a corpus build into web/api/data/ (small files, committed).

The web app's Phase 1 screens (Overview, Corpus, Cleaning, Sentences, Vocabulary, Lengths,
Methods) read every number from these files, never from hand-typed values. The corpus itself is
~1 GB and not committed, so this is a snapshot: rerun this script after rebuilding the corpus.

    hindi-corpus build --out phase2/corpus            (or: python web/dev.py --setup-models)
    python web/api/scripts/snapshot_phase1.py [path/to/corpus]

Writes
    web/api/data/phase1_corpus.json     sources, format checks, cleaning funnel, noise, coverage,
                                        Zipf/Heaps, lengths, variants, segmenter evaluation + errors
    web/api/data/phase1_vocab.tsv.gz    every clean word type with its frequency (rank order)
"""
from __future__ import annotations

import collections
import csv
import glob
import gzip
import json
import math
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
sys.path.insert(0, os.path.join(ROOT, "src"))

from hindi_corpus.analyze import NOISE_LABELS  # noqa: E402
from hindi_corpus.pipeline.build import evaluate_segmenter  # noqa: E402
from hindi_corpus.pipeline.sources import PRESEGMENTED, SOURCES, repo_dir  # noqa: E402
from hindi_corpus.variants import STOPS, variant_groups  # noqa: E402

CORPUS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "phase2", "corpus")
ANA = os.path.join(CORPUS, "analysis")
OUT_DIR = os.path.join(ROOT, "web", "api", "data")
csv.field_size_limit(2**31 - 1)

#: descriptive facts about each source (from README.md's source table); numbers are computed below
SOURCE_META = {
    "bbc_news": {"name": "BBC Hindi News Dataset", "genre": "News", "licence": "MIT",
                 "format": "CSV: headline, body, section"},
    "oneindia_boom": {"name": "Hindi Fake News Detection Dataset", "genre": "Web news and fact-checks",
                      "licence": "MIT", "format": "Excel (XLSX): title, summary, URL"},
    "bhaskar_news": {"name": "Multi-label Hindi news (Dainik Bhaskar)", "genre": "News", "licence": "see repository",
                     "format": "Excel (XLSX): title, description, topic flags"},
    "movie_reviews": {"name": "Hindi-Text-Corpus (film reviews)", "genre": "Film reviews", "licence": "see repository",
                      "format": "CSV, four review sites"},
    "hdtb_treebank": {"name": "UD Hindi-HDTB", "genre": "Treebank (news and essays)", "licence": "CC BY-NC-SA 4.0",
                      "format": "CoNLL-U: one sentence per '# text' line"},
    "literature": {"name": "Hindi Aesthetics Corpus", "genre": "Fiction and essays", "licence": "see repository",
                   "format": "Plain text, one file per work; punctuation stripped upstream"},
}


def load(*p):
    with open(os.path.join(ANA, *p), encoding="utf-8") as f:
        return json.load(f)


def freq_rows(tag):
    with open(os.path.join(ANA, tag, "frequency.tsv"), encoding="utf-8", newline="") as f:
        return [(r["type"], int(r["frequency"]), float(r["cumulative_coverage_pct"]))
                for r in csv.DictReader(f, delimiter="\t")]


def log_ranks(last, n):
    return sorted({max(1, min(last, round(10 ** (i * math.log10(last) / (n - 1))))) for i in range(n)})


def summary(tag, rows):
    s = load(tag, "summary.json")
    keep = ("tokens", "types", "ttr", "hapax", "dis_legomena", "coverage", "zipf_slope", "heaps_K", "heaps_beta",
            "types_freq_ge_5", "per_source")
    out = {k: s[k] for k in keep if k in s}
    out["top"] = s.get("top", [])[:20]
    out["zipf_points"] = [[r, rows[r - 1][1]] for r in log_ranks(len(rows), 48)]
    # cumulative coverage at ~240 log-spaced ranks: enough for a smooth, draggable curve
    out["coverage_curve"] = [[r, round(rows[r - 1][2], 3)] for r in log_ranks(len(rows), 240)]
    with open(os.path.join(ANA, tag, "heaps.tsv"), encoding="utf-8") as f:
        out["heaps_points"] = [[int(r["tokens"]), int(r["types"])] for r in csv.DictReader(f, delimiter="\t")]
    return out


# ---------------------------------------------------------------- format checks (file / iconv / dos2unix style)
def check_bytes(b: bytes) -> dict:
    try:
        b.decode("utf-8")
        valid, bad = True, 0
    except UnicodeDecodeError:
        valid = False
        bad = b.decode("utf-8", errors="replace").count("�")
    return {"bytes": len(b), "utf8_valid": valid, "invalid_sequences": bad, "bom": b.startswith(b"\xef\xbb\xbf"),
            "crlf_lines": b.count(b"\r\n"), "cr_only": b.count(b"\r") - b.count(b"\r\n")}


def check_xlsx(path: str) -> dict:
    """An .xlsx is a zip of XML parts; check that the text parts declare and decode as UTF-8."""
    with zipfile.ZipFile(path) as z:
        parts = [n for n in z.namelist() if n.endswith(".xml")]
        heads = [z.read(n)[:100] for n in parts]
        ok = all(b"UTF-8" in h.upper() or not h.startswith(b"<?xml") for h in heads)
        shared = z.read("xl/sharedStrings.xml") if "xl/sharedStrings.xml" in z.namelist() else b""
    c = check_bytes(shared)
    return {"bytes": os.path.getsize(path), "utf8_valid": ok and c["utf8_valid"], "invalid_sequences": c["invalid_sequences"],
            "bom": False, "crlf_lines": c["crlf_lines"], "cr_only": c["cr_only"], "xml_parts": len(parts)}


def format_checks():
    out = {}
    src_dir = os.path.join(CORPUS, "sources")
    for s, (repo, paths, _desc) in SOURCES.items():
        d = repo_dir(src_dir, s)
        files = []
        for p in paths:
            full = os.path.join(d, p)
            if os.path.isdir(full):          # literature: a folder of plain-text works
                agg = collections.Counter()
                n = 0
                for fp in sorted(glob.glob(os.path.join(full, "*"))):
                    with open(fp, "rb") as f:
                        c = check_bytes(f.read())
                    n += 1
                    agg["bytes"] += c["bytes"]
                    agg["files_invalid_utf8"] += not c["utf8_valid"]
                    agg["invalid_sequences"] += c["invalid_sequences"]
                    agg["bom"] += c["bom"]
                    agg["crlf_lines"] += c["crlf_lines"]
                    agg["files_with_crlf"] += c["crlf_lines"] > 0
                files.append({"name": os.path.basename(p) + "/ (" + str(n) + " files)", "kind": "folder of .txt",
                              "files": n, **dict(agg), "utf8_valid": agg["files_invalid_utf8"] == 0})
            elif os.path.exists(full):
                kind = os.path.splitext(p)[1].lstrip(".").upper() or "file"
                if p.endswith(".xlsx"):
                    c = check_xlsx(full)
                else:
                    with open(full, "rb") as f:
                        c = check_bytes(f.read())
                files.append({"name": os.path.basename(p), "kind": kind, **c})
        rp = os.path.join(CORPUS, "raw", s + ".txt")
        with open(rp, "rb") as f:
            rb = f.read()
        raw = check_bytes(rb)
        raw["lines"] = rb.count(b"\n")
        out[s] = {"source_files": files, "extracted": raw}
    return out


# ---------------------------------------------------------------- lengths per source
def sentence_length_hist():
    """Sentence length (words) histograms per source, from the aligned sentences_source.tsv and
    sentences_tokenized.txt written by the build."""
    hist = collections.defaultdict(collections.Counter)
    with open(os.path.join(CORPUS, "clean", "sentences_source.tsv"), encoding="utf-8") as fs, \
            open(os.path.join(CORPUS, "clean", "sentences_tokenized.txt"), encoding="utf-8") as ft:
        for ls, lt in zip(fs, ft):
            hist[ls.split("\t", 1)[0]][len(lt.split())] += 1
    return {s: dict(sorted(h.items())) for s, h in hist.items()}


def variant_kinds(group) -> list[str]:
    """Which spelling conventions separate the spellings of one variant group (the lens's convention names).
    One-off typos (गयी़, ग़ई) would tag गई/गयी as a nukta group, so only spellings with at least 5 uses and
    1% of the group's uses take part."""
    total = sum(c for _, c in group)
    ws = [w for w, c in group if c >= max(5, 0.01 * total)]
    kinds = []
    has = lambda pat: [bool(re.search(pat, w)) for w in ws]  # noqa: E731
    if len(set(has("\u093c"))) > 1:
        kinds.append("nukta")
    if len(set(has("\u0901"))) > 1:
        kinds.append("chandrabindu")
    if len(set(has("[ङञणनम]\u094d[" + STOPS + "]"))) > 1:
        kinds.append("nasal_cluster")
    if len(set(has("यी|(?<=[\u0915-\u0939\u093e-\u094c])यें?$"))) > 1:
        kinds.append("ya_shruti")
    return kinds


def pick_errors(errors, k=8):
    """A varied handful of real segmenter errors: up to 3 per kind, shortest paragraphs first."""
    by = collections.defaultdict(list)
    for e in sorted(errors, key=lambda e: sum(map(len, e["gold"]))):
        if len(by[e["kind"]]) < 3:
            by[e["kind"]].append(e)
    return [e for kind in ("missed break", "extra break", "moved break") for e in by[kind]][:k]


def main():
    if not os.path.isdir(ANA):
        sys.exit(f"No corpus analysis at {ANA}. Build the corpus first: python web/dev.py --setup-models")
    raw_rows, clean_rows = freq_rows("pass1_raw"), freq_rows("pass2_clean")
    raw, clean = summary("pass1_raw", raw_rows), summary("pass2_clean", clean_rows)
    lengths = load("length_stats.json")
    clog = load("cleaning_log.json")
    seg = clog["segmentation"]
    acct = clog.get("token_accounting")
    if not acct:
        sys.exit("cleaning_log.json has no token_accounting: rebuild the corpus with this version of hindi_corpus.")

    sources = []
    for s, (repo, paths, desc) in SOURCES.items():
        L = clog["per_source"][s]
        sources.append({
            "id": s, **SOURCE_META[s], "description": desc, "repo": f"https://github.com/{repo}", "files": paths,
            "presegmented": s in PRESEGMENTED,
            "documents_in": L["docs_in"], "documents_out": L["docs_out"],
            "paragraphs_in": L["paras_in"], "paragraphs_out": L["paras_out"],
            "raw_tokens": raw["per_source"][s]["tokens"], "raw_types": raw["per_source"][s]["types"],
            "clean_tokens": clean["per_source"][s]["tokens"], "clean_types": clean["per_source"][s]["types"],
            "sentences": seg["sentences_per_source"].get(s, 0),
        })

    noise = load("pass1_raw", "noise_categories.json")
    noise = {k: {"label": NOISE_LABELS.get(k, k), **v} for k, v in sorted(noise.items(), key=lambda kv: -kv[1]["tokens"])}

    counts = collections.Counter({w: c for w, c, _ in clean_rows})
    vg = variant_groups(counts)
    ev = evaluate_segmenter(os.path.join(CORPUS, "raw", "hdtb_treebank.txt"), examples=60)

    snap = {
        "source": "hindi-corpus build (Phase 1): analysis folder, cleaning log, clean sentences",
        # kept from the first snapshot (Overview, Methods, Phase 2 screens read these)
        "raw": raw, "clean": clean,
        "segmenter_eval": {k: ev[k] for k in ("segmenter", "naive_baseline")},
        "sentence_length_words": lengths["sentence_length_words"],
        "word_length_means": lengths["word_length_means"],
        "cleaning_per_source": clog["per_source"],
        "sentences_per_source": seg["sentences_per_source"],
        "sentences_total": seg["sentences_total"],
        # new for the Phase 1 screens
        "documents_total": sum(x["documents_in"] for x in sources),
        "sources": sources,
        "format_checks": format_checks(),
        "token_accounting": acct,
        "segmentation": {k: v for k, v in seg.items() if k != "sentences_per_source"},
        "invalid_fragments": clog.get("invalid_fragments", [])[:15],
        "noise_categories": noise,
        "sentence_length_histogram": lengths["sentence_length_histogram"],
        "sentence_length_histograms_by_source": sentence_length_hist(),
        "word_length_histograms": lengths["word_length_histograms"],
        "variants": {"rule": "hindi_corpus.variants.canonical (nasal only before stops; ये never merged with ए)",
                     "types_merged": sum(len(v) - 1 for v in vg), "groups": len(vg), "top_groups": vg[:80],
                     "top_group_kinds": [variant_kinds(g) for g in vg[:80]],
                     "kind_counts": dict(collections.Counter(k for g in vg for k in variant_kinds(g))),
                     "kind_rule": "a spelling counts towards a group's convention with at least 5 uses and 1% of the group"},
        "segmenter_errors": pick_errors(ev.get("errors", [])),
    }
    os.makedirs(OUT_DIR, exist_ok=True)
    out = os.path.join(OUT_DIR, "phase1_corpus.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(snap, f, ensure_ascii=False, separators=(",", ":"))
    voc = os.path.join(OUT_DIR, "phase1_vocab.tsv.gz")
    with gzip.open(voc, "wt", encoding="utf-8", compresslevel=9) as f:
        f.write("word\tfrequency\n")
        f.writelines(f"{w}\t{c}\n" for w, c, _ in clean_rows)
    print(f"wrote {out} ({os.path.getsize(out) / 1e3:.0f} kB) and {voc} ({os.path.getsize(voc) / 1e3:.0f} kB): "
          f"{clean['tokens']:,} clean tokens, {clean['types']:,} types, {seg['sentences_total']:,} sentences, "
          f"{snap['variants']['types_merged']:,} variant spellings merged")


if __name__ == "__main__":
    main()
