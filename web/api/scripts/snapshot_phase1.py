"""Copy the Phase 1 corpus numbers from a corpus build into web/api/data/phase1_corpus.json.

The web app shows Phase 1 headline numbers (tokens, types, sentences, coverage, Zipf, Heaps,
segmenter F1). They come from the output of `hindi-corpus build` (phase2/corpus/analysis by
default), never typed in by hand. The corpus itself is ~500 MB and not committed, so this
snapshot is: rerun this script after rebuilding the corpus.

    python web/api/scripts/snapshot_phase1.py [path/to/corpus/analysis]
"""
import csv
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "phase2", "corpus", "analysis")
OUT = os.path.join(ROOT, "web", "api", "data", "phase1_corpus.json")


def load(*p):
    with open(os.path.join(SRC, *p), encoding="utf-8") as f:
        return json.load(f)


def tsv(*p):
    with open(os.path.join(SRC, *p), encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f, delimiter="\t"))


def zipf_points(rows, n=48):
    """Log-spaced (rank, frequency) points of the rank-frequency curve."""
    last = len(rows)
    ranks = sorted({max(1, min(last, round(10 ** (i * math.log10(last) / (n - 1))))) for i in range(n)})
    return [[r, int(rows[r - 1]["frequency"])] for r in ranks]


def summary(tag):
    s = load(tag, "summary.json")
    keep = ("tokens", "types", "ttr", "hapax", "dis_legomena", "coverage", "zipf_slope", "heaps_K", "heaps_beta",
            "types_freq_ge_5", "per_source")
    out = {k: s[k] for k in keep if k in s}
    out["top"] = s.get("top", [])[:20]
    freq = tsv(tag, "frequency.tsv")
    out["zipf_points"] = zipf_points(freq)
    out["heaps_points"] = [[int(r["tokens"]), int(r["types"])] for r in tsv(tag, "heaps.tsv")]
    return out


def main():
    if not os.path.isdir(SRC):
        sys.exit(f"No corpus analysis at {SRC}. Build the corpus first: hindi-corpus build --out phase2/corpus")
    lengths = load("length_stats.json")
    clog = load("cleaning_log.json")
    snap = {
        "source": "hindi-corpus build (Phase 1), analysis folder",
        "raw": summary("pass1_raw"),
        "clean": summary("pass2_clean"),
        "segmenter_eval": load("segmenter_eval.json"),
        "sentence_length_words": lengths["sentence_length_words"],
        "word_length_means": lengths["word_length_means"],
        "cleaning_per_source": clog["per_source"],
        "sentences_per_source": clog["segmentation"]["sentences_per_source"],
        "sentences_total": clog["segmentation"]["sentences_total"],
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(snap, f, ensure_ascii=False, indent=1)
    print(f"wrote {OUT}: {snap['clean']['tokens']:,} clean tokens, {snap['clean']['types']:,} types, "
          f"{snap['sentences_total']:,} sentences")


if __name__ == "__main__":
    main()
