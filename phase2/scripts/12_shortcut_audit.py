"""Part 2 - Shortcut audit of Hindi fake-news detection: does the classifier read the news, or the newsroom?

Text levels (what the model is allowed to see):
  L0 raw         text as published
  L1 de-styled   + orthography normalised, publisher names/URLs removed
  L2 de-genred   + fact-check genre words removed (फैक्ट चेक, दावा, फर्जी, पड़ताल, ...)
Probes that never read content: publisher prior, orthography only, length only.
Tests: random test split, within-publisher test (only publishers that have both labels),
and leave-one-publisher-out (train without a publisher, test on it).
"""
import json, re
import numpy as np, pandas as pd
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from gensim.models import FastText
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from hindi_corpus import words
from common import DATA, MODELS, PLOTS, RESULTS, SEED
from nn_models import fasttext_avg_lr, scores, tfidf_char_lr, tfidf_word_lr, train_cnn
from ortho import features, mask_publisher, normalize_orthography

GENRE_WORDS = ["फैक्ट", "फ़ैक्ट", "चेक", "दावा", "दावे", "दावों", "दावें", "फर्जी", "फ़र्ज़ी", "फर्ज़ी", "फेक", "फ़ेक", "सच", "सच्चाई",
               "झूठ", "झूठा", "झूठी", "गलत", "ग़लत", "अफवाह", "अफ़वाह", "पड़ताल", "भ्रामक", "हमने", "सर्च", "रिवर्स", "कैप्शन",
               "वायरल", "पोस्ट", "शेयर", "ट्वीट", "यूजर", "यूज़र", "जांच", "जाँच", "निष्कर्ष", "दावेदार", "एडिटेड", "मॉर्फ्ड"]
GW = set(normalize_orthography(w) for w in GENRE_WORDS)
def L0(t): return t
def L1(t): return normalize_orthography(mask_publisher(t))
def L2(t):
    t = L1(t)
    return re.sub(r"[ऀ-ॣॱ-ॿ]+", lambda m: " " if m.group(0) in GW else m.group(0), t)
LEVELS = {"L0_raw": L0, "L1_destyled": L1, "L2_degenred": L2}

df = pd.read_csv(f"{DATA}/fakenews.tsv", sep="\t")
tr, va, te = (df[df.split == s].reset_index(drop=True) for s in ("train", "val", "test"))
both = [p for p in df.publisher.unique() if df[df.publisher == p].label.nunique() == 2 and (df.publisher == p).sum() >= 200]
wv = FastText.load(f"{MODELS}/fasttext_clean.model").wv
res = {"sizes": {"train": len(tr), "val": len(va), "test": len(te)},
       "publisher_label_table": df.groupby(["publisher", "label"]).size().unstack(fill_value=0).to_dict(orient="index"),
       "mixed_publishers": both, "median_words": df.groupby("label").n_words.median().to_dict()}
within = te.publisher.isin(both)

# ---------------- probes that never read the content
prior = tr.groupby("publisher").label.agg(lambda s: s.value_counts().idxmax()).to_dict()
glob = tr.label.value_counts().idxmax()
p = te.publisher.map(prior).fillna(glob)
res["probe_majority"] = scores(te.label, np.full(len(te), glob), "fake")
res["probe_publisher_prior"] = {"all": scores(te.label, p, "fake"), "within": scores(te.label[within], p[within], "fake")}
lm = LogisticRegression().fit(np.log1p(tr[["n_words"]]), tr.label)
res["probe_length_only"] = {"all": scores(te.label, lm.predict(np.log1p(te[["n_words"]])), "fake")}
F = {k: np.vstack(d.text.map(lambda t: features(mask_publisher(t)))) for k, d in (("tr", tr), ("te", te))}
g = HistGradientBoostingClassifier(max_iter=300, learning_rate=0.06, random_state=SEED).fit(F["tr"], tr.label)
pg = g.predict(F["te"])
res["probe_orthography_only"] = {"all": scores(te.label, pg, "fake"), "within": scores(te.label[within], pg[within], "fake")}
Fn = {k: np.vstack(d.text.map(lambda t: features(L1(t)))) for k, d in (("tr", tr), ("te", te))}
pg = HistGradientBoostingClassifier(max_iter=300, learning_rate=0.06, random_state=SEED).fit(Fn["tr"], tr.label).predict(Fn["te"])
res["probe_orthography_only_after_L1"] = {"all": scores(te.label, pg, "fake"), "within": scores(te.label[within], pg[within], "fake")}

# ---------------- classifiers at each level
def run_models(level_fn, train_df, test_df, val_df, cnn=True):
    a, b, v = train_df.text.map(level_fn).tolist(), test_df.text.map(level_fn).tolist(), val_df.text.map(level_fn).tolist()
    out = {}
    pr, _ = tfidf_word_lr(a, train_df.label); out["tfidf_word_lr"] = pr(b)
    pr, _ = tfidf_char_lr(a, train_df.label); out["tfidf_char_lr"] = pr(b)
    pr, _ = fasttext_avg_lr(a, train_df.label, wv); out["fasttext_avg_lr"] = pr(b)
    if cnn:
        pr, _ = train_cnn(a, train_df.label.tolist(), v, val_df.label.tolist(), wv, epochs=8); out["cnn_fasttext"] = pr(b)
    return out

res["levels"] = {}
for lv, fn in LEVELS.items():
    preds = run_models(fn, tr, te, va)
    res["levels"][lv] = {m: {"all": scores(te.label, pr, "fake"), "within": scores(te.label[within], pr[within], "fake"),
                             "per_publisher_acc": {pu: round(float((pr[te.publisher == pu] == te.label[te.publisher == pu]).mean()), 4)
                                                   for pu in ["aajtak", "asianet", "oneindia", "boom"]}}
                         for m, pr in preds.items()}
    print(lv, {m: r["all"]["macro_f1"] for m, r in res["levels"][lv].items()}, flush=True)

# ---------------- leave-one-publisher-out (word TF-IDF and CNN, L0 vs L2)
res["leave_publisher_out"] = {}
for held in ["aajtak", "asianet", "boom"]:
    trh, vah, teh = tr[tr.publisher != held], va[va.publisher != held], df[df.publisher == held]
    res["leave_publisher_out"][held] = {"test_size": len(teh), "fake_share": round(float((teh.label == "fake").mean()), 3)}
    for lv in ("L0_raw", "L2_degenred"):
        preds = run_models(LEVELS[lv], trh, teh, vah, cnn=True)
        res["leave_publisher_out"][held][lv] = {m: scores(teh.label, pr, "fake") for m, pr in preds.items()}
    print(held, json.dumps(res["leave_publisher_out"][held]), flush=True)
json.dump(res, open(f"{RESULTS}/part2_shortcut_audit.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)

# ---------------- plot: macro-F1 by level, all vs within-publisher
fig, axs = plt.subplots(1, 2, figsize=(9, 3.8), sharey=True)
models = ["tfidf_word_lr", "tfidf_char_lr", "fasttext_avg_lr", "cnn_fasttext"]
cols = ["#9aa0a8", "#6b7280", "#7fb0e8", "#1f6fd1"]
for ax, part, title in zip(axs, ("all", "within"), ("Whole test set", "Within mixed publishers (AajTak, Asianet, OneIndia)")):
    x = np.arange(3)
    for i, m in enumerate(models):
        vals = [res["levels"][lv][m][part]["macro_f1"] for lv in LEVELS]
        ax.bar(x + (i - 1.5) * 0.2, vals, 0.2, color=cols[i], label=m)
    ax.set_xticks(x); ax.set_xticklabels(["raw", "de-styled", "de-styled\n+ de-genred"])
    ax.set_title(title, fontsize=9); ax.set_ylim(0.4, 1.0); ax.spines[["top", "right"]].set_visible(False)
axs[0].set_ylabel("macro-F1"); axs[0].legend(fontsize=7, frameon=False, loc="lower left")
fig.tight_layout(); fig.savefig(f"{PLOTS}/p2_levels.png", dpi=130); plt.close(fig)
