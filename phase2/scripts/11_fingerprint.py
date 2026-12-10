"""Part 1 - Orthographic fingerprinting: identify the publisher of a Hindi news text from HOW it is
written (spelling and punctuation conventions), not WHAT it says."""
import json, os, re
import numpy as np, pandas as pd
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.inspection import permutation_importance
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from hindi_corpus import words
from common import DATA, PLOTS, RESULTS, SEED, logistic_regression
from ortho import FEATURE_GROUPS, FEATURES, features, mask_publisher, normalize_orthography

df = pd.read_csv(f"{DATA}/publishers.tsv", sep="\t")
PUBS = ["bbc", "bhaskar", "aajtak", "asianet", "oneindia", "boom"]
tr, va, te = (df[df.split == s].reset_index(drop=True) for s in ("train", "val", "test"))
# self-references (publisher names, URLs) are removed before ANY model sees the text
for d in (tr, va, te):
    d["masked"] = d.text.map(mask_publisher)
X = {n: np.vstack(d.masked.map(features)) for n, d in (("tr", tr), ("va", va), ("te", te))}
y = {"tr": tr.publisher.values, "va": va.publisher.values, "te": te.publisher.values}
def score(yt, yp): return {"accuracy": round(accuracy_score(yt, yp), 4), "macro_f1": round(f1_score(yt, yp, average="macro"), 4)}
res = {"n": {"train": len(tr), "val": len(va), "test": len(te)}}

def gbm(): return HistGradientBoostingClassifier(max_iter=300, learning_rate=0.06, max_leaf_nodes=15,
                                                 l2_regularization=1.0, random_state=SEED)
def logreg(): return make_pipeline(StandardScaler(), logistic_regression(1.0, max_iter=3000))

res["majority_baseline"] = score(y["te"], np.full(len(te), pd.Series(y["tr"]).mode()[0]))
models = {}
for name, mk in (("ortho_logreg", logreg), ("ortho_gbm", gbm)):
    m = mk().fit(X["tr"], y["tr"]); models[name] = m
    res[name] = {"val": score(y["va"], m.predict(X["va"])), "test": score(y["te"], m.predict(X["te"]))}

# content models for comparison (word TF-IDF), on masked text and on masked + normalised text
def tfidf_lr(col_fn):
    v = TfidfVectorizer(tokenizer=words, preprocessor=None, lowercase=False, token_pattern=None,
                        ngram_range=(1, 1), min_df=2, sublinear_tf=True, max_features=50000)
    m = logistic_regression(10, max_iter=3000)
    m.fit(v.fit_transform(tr.masked.map(col_fn)), y["tr"])
    return score(y["te"], m.predict(v.transform(te.masked.map(col_fn))))
res["content_tfidf_words"] = {"test": tfidf_lr(lambda t: t)}
res["content_tfidf_words_normalised"] = {"test": tfidf_lr(normalize_orthography)}

# does the fingerprint survive orthographic normalisation? (it should collapse: proves the signal is orthographic)
Xn = {k: np.vstack(d.masked.map(lambda t: features(normalize_orthography(t)))) for k, d in (("tr", tr), ("te", te))}
m = gbm().fit(Xn["tr"], y["tr"]); res["ortho_gbm_after_normalisation"] = {"test": score(y["te"], m.predict(Xn["te"]))}

# feature groups: each group alone, and all-but-one
res["groups_alone"], res["groups_left_out"] = {}, {}
for g, fs in FEATURE_GROUPS.items():
    idx = [FEATURES.index(f) for f in fs]; rest = [i for i in range(len(FEATURES)) if i not in idx]
    res["groups_alone"][g] = score(y["te"], gbm().fit(X["tr"][:, idx], y["tr"]).predict(X["te"][:, idx]))
    res["groups_left_out"][g] = score(y["te"], gbm().fit(X["tr"][:, rest], y["tr"]).predict(X["te"][:, rest]))

# how much text is needed? first N words of each test article
def first_n_words(t, n):
    it = list(re.finditer(r"[ऀ-ॣॱ-ॿ]+", t))
    return t if len(it) <= n else t[: it[n - 1].end() + 1]
res["snippet_length"] = {}
for n in (10, 25, 50, 100, 200, 400):
    Xs = np.vstack(te.masked.map(lambda t: features(first_n_words(t, n))))
    res["snippet_length"][n] = score(y["te"], models["ortho_gbm"].predict(Xs))

# per-class, confusion, importance
best = models["ortho_gbm"]; pred = best.predict(X["te"])
res["per_publisher_f1"] = dict(zip(PUBS, [round(x, 4) for x in f1_score(y["te"], pred, labels=PUBS, average=None)]))
cm = confusion_matrix(y["te"], pred, labels=PUBS); res["confusion"] = {"labels": PUBS, "matrix": cm.tolist()}
pi = permutation_importance(best, X["te"], y["te"], n_repeats=8, random_state=SEED, scoring="accuracy")
imp = sorted(zip(FEATURES, pi.importances_mean), key=lambda x: -x[1])
res["permutation_importance_top"] = [[f, round(float(v), 4)] for f, v in imp[:15]]
allX = np.vstack([X["tr"], X["va"], X["te"]]); allp = np.concatenate([y["tr"], y["va"], y["te"]])
sig_feats = ["nukta_share_pha", "nukta_share_ja", "chandrabindu_share", "nasal_cluster_share", "danda_share",
             "space_before_danda_share", "no_space_after_term_share", "curly_dquote_rate", "straight_dquote_rate",
             "zwj_rate", "nbsp_rate", "precomposed_nukta_share", "yi_share", "comma_rate"]
sig = {}
for p in PUBS:
    rows = allX[allp == p]
    sig[p] = {f: round(float(np.median(rows[:, FEATURES.index(f)][rows[:, FEATURES.index(f)] >= 0])) if (rows[:, FEATURES.index(f)] >= 0).any() else -1, 3)
              for f in sig_feats}
res["publisher_signatures_median"] = sig
json.dump(res, open(f"{RESULTS}/part1_fingerprint.json", "w", encoding="utf-8"), indent=1)

# plots
plt.rcParams.update({"figure.dpi": 130, "axes.spines.top": False, "axes.spines.right": False})
fig, ax = plt.subplots(figsize=(5.6, 4.6))
cmn = cm / cm.sum(1, keepdims=True)
ax.imshow(cmn, cmap="Blues", vmin=0, vmax=1)
ax.set_xticks(range(6)); ax.set_yticks(range(6)); ax.set_xticklabels(PUBS, rotation=30); ax.set_yticklabels(PUBS)
for i in range(6):
    for j in range(6):
        ax.text(j, i, cm[i, j], ha="center", va="center", color="white" if cmn[i, j] > .5 else "#333", fontsize=9)
ax.set_xlabel("predicted publisher"); ax.set_ylabel("true publisher")
ax.set_title(f"Publisher from spelling & punctuation only\naccuracy {res['ortho_gbm']['test']['accuracy']:.1%} (chance 16.7%)", fontsize=10)
fig.tight_layout(); fig.savefig(f"{PLOTS}/p1_confusion.png"); plt.close(fig)
fig, ax = plt.subplots(figsize=(6, 3.6))
ns = list(res["snippet_length"]); acc = [res["snippet_length"][n]["accuracy"] for n in ns]
ax.plot(ns, acc, "-o", color="#1f6fd1"); ax.axhline(1/6, color="#999", ls="--"); ax.text(ns[-1], 1/6 + .02, "chance", ha="right", color="#777")
for n, a in zip(ns, acc): ax.annotate(f"{a:.0%}", (n, a), textcoords="offset points", xytext=(0, 7), ha="center", fontsize=8)
ax.set_xscale("log"); ax.set_xticks(ns); ax.set_xticklabels(ns); ax.set_ylim(0, 1.05)
ax.set_xlabel("words of text seen (first N words)"); ax.set_ylabel("accuracy")
ax.set_title("How much text does the fingerprint need?", fontsize=10)
fig.tight_layout(); fig.savefig(f"{PLOTS}/p1_snippet_length.png"); plt.close(fig)
print(json.dumps({k: v for k, v in res.items() if k not in ("publisher_signatures_median", "confusion")}, indent=1))
print(pd.DataFrame(sig).T.to_string())
