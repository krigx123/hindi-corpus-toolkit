"""Export the two Phase 2 models the web app needs, trained exactly as in the paper scripts.

1. publisher_gbm   - Part 1 orthographic fingerprint: HistGradientBoosting on the 35 features of
                     mask_publisher(text), same hyper-parameters as 11_fingerprint.py (ortho_gbm).
2. fakenews_tfidf  - Part 2c fake-news detector: word TF-IDF + logistic regression (nn_models.tfidf_word_lr)
                     trained on mask_publisher(text) of the fake-news train split, as in 12b_genre_probe.py.
3. fakenews_tfidf_destyled - the same detector trained and tested on de-styled text,
                     normalize_orthography(mask_publisher(text)): level L1 of 12_shortcut_audit.py. The web app
                     uses it for the "after normalisation" verdict, so that verdict comes from a model that has
                     never seen publisher spellings (feeding normalised text to the raw model changes little,
                     because the word tokenizer already ignores punctuation).
4. detector_samples.json - longer sample texts for the web app's "Try the detector" box: genuine BBC Hindi
                     articles the raw detector flags as fake (from the BBC source used by 12b_genre_probe.py),
                     plus fact-check and real-news articles from the fake-news test split, each with its label.

Both are saved with joblib to phase2/models/, together with a small JSON card that records the test
scores of the exported models, so they can be checked against phase2/results/*.json.

    python phase2/scripts/16_export_models.py          (Windows: python phase2\\scripts\\16_export_models.py)

Needs phase2/data/publishers.tsv and fakenews.tsv (built by 10_build_data.py; see run_all.py --from 01).
"""
import json
import os
import sys

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import accuracy_score, f1_score

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import DATA, MODELS, RESULTS, SEED  # noqa: E402
from ortho import FEATURE_GROUPS, FEATURES, features, mask_publisher, normalize_orthography  # noqa: E402


def need(path):
    if not os.path.exists(path):
        sys.exit(f"Missing {path}.\nBuild the Phase 2 datasets first:\n"
                 f"    python phase2/scripts/run_all.py --from 01   (stop after step 10), or\n"
                 f"    python phase2/scripts/10_build_data.py       (if phase2/corpus/sources exists)")
    return pd.read_csv(path, sep="\t")


def score(yt, yp):
    return {"accuracy": round(accuracy_score(yt, yp), 4), "macro_f1": round(f1_score(yt, yp, average="macro"), 4)}


def export_publisher():
    df = need(os.path.join(DATA, "publishers.tsv"))
    tr, te = (df[df.split == s].reset_index(drop=True) for s in ("train", "test"))
    Xtr = np.vstack(tr.text.map(lambda t: features(mask_publisher(t))))
    Xte = np.vstack(te.text.map(lambda t: features(mask_publisher(t))))
    # identical to gbm() in 11_fingerprint.py
    m = HistGradientBoostingClassifier(max_iter=300, learning_rate=0.06, max_leaf_nodes=15,
                                       l2_regularization=1.0, random_state=SEED).fit(Xtr, tr.publisher.values)
    test = score(te.publisher.values, m.predict(Xte))
    # per-feature "typical value" (training median, ignoring -1 = phenomenon absent) for local explanations
    typical = []
    for j in range(Xtr.shape[1]):
        col = Xtr[:, j]
        present = col[col >= 0]
        typical.append(float(np.median(present)) if len(present) else -1.0)
    bundle = {"model": m, "features": FEATURES, "feature_groups": FEATURE_GROUPS, "typical": typical,
              "classes": list(m.classes_), "test": test, "sklearn": sklearn.__version__}
    joblib.dump(bundle, os.path.join(MODELS, "publisher_gbm.joblib"), compress=3)
    return test


def destyle(t):
    """Level L1 of 12_shortcut_audit.py: publisher names and links removed, orthography normalised."""
    return normalize_orthography(mask_publisher(t))


def export_fakenews(prep=mask_publisher, fn="fakenews_tfidf.joblib", label="mask_publisher(text)"):
    from nn_models import tfidf_word_lr       # imported here: nn_models also imports torch
    df = need(os.path.join(DATA, "fakenews.tsv"))
    tr = df[df.split == "train"]
    te = df[df.split == "test"]
    _, (vec, lr) = tfidf_word_lr(tr.text.map(prep).tolist(), tr.label)
    pred = lr.predict(vec.transform(te.text.map(prep).tolist()))
    test = score(te.label.values, pred)
    test["f1_fake"] = round(f1_score(te.label.values, pred, pos_label="fake", average="binary"), 4)
    bundle = {"vectorizer": vec, "model": lr, "classes": list(lr.classes_), "input": label,
              "test": test, "sklearn": sklearn.__version__}
    joblib.dump(bundle, os.path.join(MODELS, fn), compress=3)
    return test, bundle


BBC_CSV = os.path.join(os.path.dirname(HERE), "corpus", "sources",
                       "AadiSrivastava05_BBC-Hindi-News-Dataset-with-web-scraping-script",
                       "bbc_hindi_articles_with_categories_cleaned.csv")
SAMPLE_WORDS = (150, 650)      # long enough for the detector to read like an article, short enough to read on screen


def p_fake(bundle, texts):
    lr = bundle["model"]
    return lr.predict_proba(bundle["vectorizer"].transform(texts))[:, list(lr.classes_).index("fake")]


def export_detector_samples(raw_b, destyled_b, per_kind=4):
    """Pick sample texts for the web app. Deterministic: sorted by a fixed key, no randomness."""
    from hindi_corpus import words
    from common import EN
    lo, hi = SAMPLE_WORDS
    out = []

    def add(kind, title, text, label, source, extra=None):
        out.append({"id": f"d{len(out) + 1}", "kind": kind, "title": title, "text": text, "label": label,
                    "source": source, "words": len(words(text)),
                    "p_fake_raw": round(float(p_fake(raw_b, [mask_publisher(text)])[0]), 4),
                    "p_fake_destyled": round(float(p_fake(destyled_b, [destyle(text)])[0]), 4), **(extra or {})})

    if os.path.exists(BBC_CSV):
        bbc = pd.read_csv(BBC_CSV).dropna(subset=["Content"])
        bbc["text"] = bbc.Headline.fillna("").astype(str).str.strip() + "\n" + bbc.Content.astype(str).str.strip()
        bbc = bbc.drop_duplicates("text")
        bbc["n"] = bbc.text.map(lambda t: len(words(t)))
        bbc = bbc[(bbc.n >= lo) & (bbc.n <= hi)].copy()
        bbc["p_raw"] = p_fake(raw_b, bbc.text.map(mask_publisher).tolist())
        bbc["changed"] = bbc.text.map(lambda t: destyle(t) != mask_publisher(t))
        # genuine BBC stories the raw detector calls fake, Social section first, most confident first
        flagged = bbc[(bbc.p_raw >= 0.5) & bbc.changed & ~bbc.Headline.astype(str).str.startswith("वीडियो")].copy()
        flagged["social"] = flagged.Category.map(lambda c: EN.get(c, c) == "Social")
        flagged["p_destyled"] = p_fake(destyled_b, flagged.text.map(destyle).tolist())
        flagged = flagged.sort_values(["social", "p_raw"], ascending=[False, False])
        # one story whose verdict flips once the spelling is normalised (if there is one), then the most confident
        flips = flagged[flagged.p_destyled < 0.5].head(1)
        chosen = pd.concat([flips, flagged.drop(flips.index).head(per_kind - len(flips))])
        for _, r in chosen.iterrows():
            add("bbc_flagged", r.Headline.strip(), r.text, "real", f"BBC Hindi, {EN.get(r.Category, r.Category)} section",
                {"section": EN.get(r.Category, r.Category)})
    df = need(os.path.join(DATA, "fakenews.tsv"))
    te = df[(df.split == "test") & (df.n_words >= lo) & (df.n_words <= hi)].sort_values(["publisher", "n_words"])
    for lab, kind in (("fake", "benchmark_fake"), ("real", "benchmark_real")):
        rows = te[te.label == lab]
        picked = rows.groupby("publisher").head(1).head(per_kind // 2)        # one per publisher, at most two
        for _, r in picked.iterrows():
            text = r.text.replace("\r\n", "\n")
            add(kind, text.split("\n")[0][:160], text, lab, f"fake-news benchmark, test split ({r.publisher})",
                {"publisher": r.publisher})
    json.dump({"samples": out, "words": list(SAMPLE_WORDS)}, open(os.path.join(MODELS, "detector_samples.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    return len(out)


if __name__ == "__main__":
    card = {"publisher_gbm": export_publisher()}
    print("publisher_gbm test:", card["publisher_gbm"], flush=True)
    card["fakenews_tfidf"], raw_b = export_fakenews()
    print("fakenews_tfidf test:", card["fakenews_tfidf"], flush=True)
    card["fakenews_tfidf_destyled"], destyled_b = export_fakenews(destyle, "fakenews_tfidf_destyled.joblib",
                                                                  "normalize_orthography(mask_publisher(text))")
    print("fakenews_tfidf_destyled test:", card["fakenews_tfidf_destyled"], flush=True)
    audit = json.load(open(os.path.join(RESULTS, "part2_shortcut_audit.json"), encoding="utf-8"))
    card["reference_L1_tfidf_word_lr_test"] = audit["levels"]["L1_destyled"]["tfidf_word_lr"]["all"]
    card["detector_samples"] = export_detector_samples(raw_b, destyled_b)
    print("detector samples:", card["detector_samples"], flush=True)
    ref = json.load(open(os.path.join(RESULTS, "part1_fingerprint.json"), encoding="utf-8"))["ortho_gbm"]["test"]
    card["reference_part1_ortho_gbm_test"] = ref
    card["publisher_gbm_matches_paper"] = card["publisher_gbm"] == ref
    card["sklearn"] = sklearn.__version__
    json.dump(card, open(os.path.join(MODELS, "model_card.json"), "w", encoding="utf-8"), indent=1)
    print(json.dumps(card, indent=1))
    print(f"Saved to {MODELS}")
