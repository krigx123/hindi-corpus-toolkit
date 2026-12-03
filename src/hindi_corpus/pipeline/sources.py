"""Download the six public source collections (sparse git clones) and extract them to plain text.

Output of `extract_all`: <out>/raw/<source>.txt, one paragraph per line, blank line between documents.
Only format conversion happens here (CSV/XLSX/CoNLL-U -> text, CRLF -> LF, BOM removal).
"""
from __future__ import annotations

import csv
import glob
import os
import re
import subprocess

csv.field_size_limit(2**31 - 1)

#: source id -> (GitHub repo, files needed, description)
SOURCES = {
    "bbc_news": ("AadiSrivastava05/BBC-Hindi-News-Dataset-with-web-scraping-script",
                 ["bbc_hindi_articles_with_categories_cleaned.csv"], "BBC Hindi news (headline + body)"),
    "oneindia_boom": ("BSAkash/Hindi-Fake-News-Detection-Dataset", ["authentic.xlsx", "fake.xlsx"],
                      "Hindi web news + fact-checks (OneIndia, BOOM, ...)"),
    "bhaskar_news": ("virajparmaj/Multi-Label-Classification-of-Hindi-News-Articles",
                     ["english_wala_hindi_dataset.xlsx"], "Dainik Bhaskar news"),
    "movie_reviews": ("Aryan-Verma/Hindi-Text-Corpus",
                      [f"Datasets/{f}" for f in ("1_AajTakDataset.csv", "2_FilmiBeatDataset.csv",
                                                 "3_JagranDataset.csv", "4_NavBharatDataset.csv")],
                      "Film reviews (AajTak, FilmiBeat, Jagran, NavBharat Times)"),
    "hdtb_treebank": ("UniversalDependencies/UD_Hindi-HDTB",
                      ["hi_hdtb-ud-train.conllu", "hi_hdtb-ud-dev.conllu", "hi_hdtb-ud-test.conllu"],
                      "Hindi Dependency Treebank raw sentences"),
    "literature": ("gayatrivenugopal/Hindi-Aesthetics-Corpus", ["Corpus"],
                   "Novels, stories, essays (Hindi Aesthetics Corpus; punctuation pre-stripped)"),
}
PRESEGMENTED = {"literature", "hdtb_treebank"}


def repo_dir(src_dir: str, source: str) -> str:
    return os.path.join(src_dir, SOURCES[source][0].replace("/", "_"))


def fetch(src_dir: str, sources=None, log=print) -> None:
    """Sparse, blob-filtered shallow clone of each source repository (only the needed files)."""
    os.makedirs(src_dir, exist_ok=True)
    for s in sources or SOURCES:
        repo, paths, _ = SOURCES[s]
        d = repo_dir(src_dir, s)
        if not os.path.isdir(os.path.join(d, ".git")):
            subprocess.run(["git", "clone", "-q", "--depth", "1", "--filter=blob:none", "--no-checkout",
                            f"https://github.com/{repo}", d], check=True)
            subprocess.run(["git", "-C", d, "sparse-checkout", "set", "--no-cone", *paths], check=True)
            subprocess.run(["git", "-C", d, "checkout", "-q"], check=True)
        rev = subprocess.run(["git", "-C", d, "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
        log(f"{s}: {repo} @ {rev}")


def _nl(s) -> str:
    return str(s).replace("\r\n", "\n").replace("\r", "\n").replace("﻿", "")


def _paras(s) -> list[str]:
    return [l.strip() for l in _nl(s).split("\n") if l.strip()]


def _nan(x) -> bool:
    return x is None or (isinstance(x, float) and x != x)


def _docs(source: str, d: str):
    import pandas as pd  # only needed for the full build

    if source == "bbc_news":
        df = pd.read_csv(os.path.join(d, "bbc_hindi_articles_with_categories_cleaned.csv"))
        for _, r in df.iterrows():
            head = "" if _nan(r["Headline"]) else _nl(r["Headline"]).strip()
            # newlines in this scrape fall *inside* sentences (inline links/spans) -> join with a space
            body = "" if _nan(r["Content"]) else re.sub(r"\s*\n\s*", " ", _nl(r["Content"])).strip()
            yield [head, body]
    elif source == "oneindia_boom":
        for fn in ("authentic.xlsx", "fake.xlsx"):
            for _, r in pd.read_excel(os.path.join(d, fn)).iterrows():
                yield (["" if _nan(r["Title"]) else _nl(r["Title"]).strip()]
                       + ([] if _nan(r["Summary"]) else _paras(r["Summary"])))
    elif source == "bhaskar_news":
        for _, r in pd.read_excel(os.path.join(d, "english_wala_hindi_dataset.xlsx")).iterrows():
            yield ([] if _nan(r["title"]) else _paras(r["title"])) + ([] if _nan(r["desc"]) else _paras(r["desc"]))
    elif source == "movie_reviews":
        spec = [("1_AajTakDataset.csv", ["title", "summary"]), ("2_FilmiBeatDataset.csv", ["MovieReviews"]),
                ("3_JagranDataset.csv", ["MovieReviews"]), ("4_NavBharatDataset.csv", ["MovieReviews"])]
        for fn, cols in spec:
            for _, r in pd.read_csv(os.path.join(d, "Datasets", fn)).iterrows():
                yield [p for c in cols if not _nan(r[c]) for p in _paras(r[c])]
    elif source == "hdtb_treebank":
        for p in sorted(glob.glob(os.path.join(d, "*.conllu"))):
            with open(p, encoding="utf-8") as f:
                yield [l[len("# text = "):].strip() for l in f if l.startswith("# text = ")]
    elif source == "literature":
        for p in sorted(glob.glob(os.path.join(d, "Corpus", "*"))):
            with open(p, "rb") as f:
                b = f.read()
            if b.strip():
                yield _paras(b.decode("utf-8", errors="replace"))


def extract_all(src_dir: str, out_dir: str, log=print) -> dict:
    raw = os.path.join(out_dir, "raw")
    os.makedirs(raw, exist_ok=True)
    stats = {}
    for s in SOURCES:
        n_docs = n_par = 0
        with open(os.path.join(raw, s + ".txt"), "w", encoding="utf-8", newline="\n") as f:
            for paras in _docs(s, repo_dir(src_dir, s)):
                paras = [p for p in paras if p]
                if paras:
                    f.write("\n".join(paras) + "\n\n")
                    n_docs += 1
                    n_par += len(paras)
        stats[s] = {"documents": n_docs, "paragraphs": n_par}
        log(f"extracted {s}: {n_docs} documents, {n_par} lines")
    return stats


def load_docs(path: str) -> list[list[str]]:
    docs, cur = [], []
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\n")
            if line.strip():
                cur.append(line)
            elif cur:
                docs.append(cur)
                cur = []
    if cur:
        docs.append(cur)
    return docs
