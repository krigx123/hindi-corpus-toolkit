"""Build the two Phase 2 datasets from the Phase 1 sources (raw text, minimal processing).

A. publishers.tsv  - news documents labelled with their publisher (6 publishers), for fingerprinting.
B. fakenews.tsv    - the Hindi fake-news dataset with label (fake/real) AND publisher, for the shortcut audit.
C. topics.tsv      - BBC and Bhaskar articles on three shared topics, for cross-publisher transfer.

Text is kept as the publisher wrote it (no Phase 1 cleaning), because the cleaning step itself
erases some of the conventions we want to study. Duplicates are removed on the normalised text.
"""
import hashlib, json, os, re
from urllib.parse import urlparse
import pandas as pd
from sklearn.model_selection import train_test_split
from hindi_corpus import words
from common import DATA, SEED
from ortho import mask_publisher, normalize_orthography

RAW = os.environ.get("RAW_SOURCES", "/home/claude/raw")
CAP = 900
nl = lambda s: "" if pd.isna(s) else str(s).replace("\r\n", "\n").replace("\r", "\n").strip()  # noqa: E731
key = lambda t: hashlib.md5(re.sub(r"\s+", " ", mask_publisher(normalize_orthography(t))).encode()).hexdigest()  # noqa: E731
DOMAIN = {"hindi.asianetnews.com": "asianet", "hindi.oneindia.com": "oneindia", "www.aajtak.in": "aajtak",
          "hindi.boomlive.in": "boom", "www.bhaskar.com": "bhaskar", "www.amarujala.com": "amarujala",
          "www.livehindustan.com": "livehindustan", "www.vishvasnews.com": "vishvasnews", "zeenews.india.com": "zeenews"}

rows = []
bbc = pd.read_csv(f"{RAW}/AadiSrivastava05_BBC-Hindi-News-Dataset-with-web-scraping-script/bbc_hindi_articles_with_categories_cleaned.csv")
for _, r in bbc.iterrows():
    rows.append({"publisher": "bbc", "label": "real", "topic": nl(r["Category"]), "text": nl(r["Headline"]) + "\n" + nl(r["Content"])})
bh = pd.read_excel(f"{RAW}/virajparmaj_Multi-Label-Classification-of-Hindi-News-Articles/english_wala_hindi_dataset.xlsx")
BH_T = {"World News": "विदेश", "Entertainment": "मनोरंजन", "Science & Tech": "विज्ञान"}
for _, r in bh.iterrows():
    tags = [t for t in BH_T if r[t] == 1]
    title = nl(r["title"]).split("\n")[0]                      # 2nd line of the title is the category label: dropped
    rows.append({"publisher": "bhaskar", "label": "real", "topic": BH_T[tags[0]] if len(tags) == 1 else "",
                 "text": title + "\n" + nl(r["desc"])})
for fn, lab in (("authentic", "real"), ("fake", "fake")):
    d = pd.read_excel(f"{RAW}/BSAkash_Hindi-Fake-News-Detection-Dataset/{fn}.xlsx")
    for _, r in d.iterrows():
        dom = DOMAIN.get(urlparse(str(r["URL"])).netloc, "")
        rows.append({"publisher": dom or "other", "label": lab, "topic": "", "src": "fakenews",
                     "text": nl(r["Title"]) + "\n" + nl(r["Summary"])})
df = pd.DataFrame(rows)
df["src"] = df["src"].fillna("news")
df["n_words"] = df["text"].map(lambda t: len(words(t)))
df["key"] = df["text"].map(key)
log = {"documents_in": len(df)}
# an identical text under two labels / publishers is ambiguous: drop all copies; otherwise keep one
amb = df.groupby("key").agg(nl=("label", "nunique"), np=("publisher", "nunique"),
                            nt=("topic", lambda x: x[x != ""].nunique()))
bad = amb[(amb.nl > 1) | (amb.np > 1) | (amb.nt > 1)].index
log["ambiguous_texts_dropped"] = int(df.key.isin(bad).sum())
df = df[~df.key.isin(bad)].drop_duplicates("key")
log["after_dedup"] = len(df)

def split(d, strat):
    tr, rest = train_test_split(d, test_size=0.3, stratify=strat(d), random_state=SEED)
    va, te = train_test_split(rest, test_size=0.5, stratify=strat(rest), random_state=SEED)
    return pd.concat([tr.assign(split="train"), va.assign(split="val"), te.assign(split="test")])

# A. publishers (news register only, >= 80 words, balanced by capping)
pubs = ["bbc", "bhaskar", "asianet", "oneindia", "aajtak", "boom"]
A = df[df.publisher.isin(pubs) & (df.n_words >= 80)]
A = A[(A.publisher.isin(["bbc", "bhaskar"]) & (A.src == "news")) | (~A.publisher.isin(["bbc", "bhaskar"]) & (A.src == "fakenews"))]
A = pd.concat([g.sample(min(len(g), CAP), random_state=SEED) for _, g in A.groupby("publisher")])
A = split(A, lambda d: d.publisher)
A[["split", "publisher", "label", "n_words", "text"]].to_csv(f"{DATA}/publishers.tsv", sep="\t", index=False)
log["publishers"] = A.groupby(["publisher", "split"]).size().unstack().to_dict(orient="index")

# B. fake news (all publishers of that dataset, >= 30 words)
B = df[(df.src == "fakenews") & (df.n_words >= 30)].copy()
B["strat"] = B.label + "|" + B.publisher.where(B.publisher.map(B.publisher.value_counts()) >= 20, "other")
B = split(B, lambda d: d.strat)
B[["split", "publisher", "label", "n_words", "text"]].to_csv(f"{DATA}/fakenews.tsv", sep="\t", index=False)
log["fakenews"] = B.groupby(["publisher", "label"]).size().unstack(fill_value=0).to_dict(orient="index")
log["fakenews_split"] = B.split.value_counts().to_dict()

# C. cross-publisher topics: BBC (train/val) -> Bhaskar (test), three shared topics
C = df[(df.publisher.isin(["bbc", "bhaskar"])) & df.topic.isin(BH_T.values()) & (df.n_words >= 50)]
C = pd.concat([split(C[C.publisher == "bbc"], lambda d: d.topic).query("split != 'test'"),
               C[C.publisher == "bhaskar"].assign(split="test")])
C[["split", "publisher", "topic", "n_words", "text"]].to_csv(f"{DATA}/topics.tsv", sep="\t", index=False)
log["topics"] = C.groupby(["publisher", "topic"]).size().unstack(fill_value=0).to_dict(orient="index")
json.dump(log, open(f"{DATA}/data_log.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1, default=int)
print(json.dumps(log, ensure_ascii=False, indent=1, default=int))
