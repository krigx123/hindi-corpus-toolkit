"""Embeddings for Phase 2 experiments: FastText on the Phase 1 sources that are NOT used in any
Phase 2 evaluation (literature, film reviews, treebank). No BBC, Bhaskar or fake-news text is seen,
so the cross-publisher and fake-news tests stay clean."""
import json, os, time
from gensim.models import FastText
from hindi_corpus import words
from common import CORPUS, MODELS, SEED
KEEP = {"literature", "movie_reviews", "hdtb_treebank"}
out = os.path.join(MODELS, "embedding_corpus_clean.txt"); n_s = n_t = 0
with open(out, "w", encoding="utf-8") as f, open(os.path.join(CORPUS, "sentences_source.tsv"), encoding="utf-8") as src:
    for line in src:
        s, sent = line.rstrip("\n").split("\t", 1)
        if s in KEEP:
            w = words(sent)
            if w: f.write(" ".join(w) + "\n"); n_s += 1; n_t += len(w)
params = dict(vector_size=100, window=5, min_count=3, sg=1, min_n=3, max_n=5, epochs=5, workers=os.cpu_count() or 2,
              seed=SEED, bucket=1_000_000)
t0 = time.time(); m = FastText(corpus_file=out, **params)
m.save(os.path.join(MODELS, "fasttext_clean.model"))
json.dump({"sources": sorted(KEEP), "sentences": n_s, "tokens": n_t, "vocab": len(m.wv), "minutes": round((time.time()-t0)/60, 1),
           **{k: v for k, v in params.items() if k != "workers"}}, open(os.path.join(MODELS, "embedding_clean_log.json"), "w", encoding="utf-8"), indent=1)
print(n_s, n_t, len(m.wv))
