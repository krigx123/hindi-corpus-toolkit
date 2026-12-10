"""Export the two Phase 2 models the web app needs, trained exactly as in the paper scripts.

1. publisher_gbm   - Part 1 orthographic fingerprint: HistGradientBoosting on the 35 features of
                     mask_publisher(text), same hyper-parameters as 11_fingerprint.py (ortho_gbm).
2. fakenews_tfidf  - Part 2c fake-news detector: word TF-IDF + logistic regression (nn_models.tfidf_word_lr)
                     trained on mask_publisher(text) of the fake-news train split, as in 12b_genre_probe.py.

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
from ortho import FEATURE_GROUPS, FEATURES, features, mask_publisher  # noqa: E402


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


def export_fakenews():
    from nn_models import tfidf_word_lr       # imported here: nn_models also imports torch
    df = need(os.path.join(DATA, "fakenews.tsv"))
    tr = df[df.split == "train"]
    te = df[df.split == "test"]
    _, (vec, lr) = tfidf_word_lr(tr.text.map(mask_publisher).tolist(), tr.label)
    pred = lr.predict(vec.transform(te.text.map(mask_publisher).tolist()))
    test = score(te.label.values, pred)
    test["f1_fake"] = round(f1_score(te.label.values, pred, pos_label="fake", average="binary"), 4)
    bundle = {"vectorizer": vec, "model": lr, "classes": list(lr.classes_), "input": "mask_publisher(text)",
              "test": test, "sklearn": sklearn.__version__}
    joblib.dump(bundle, os.path.join(MODELS, "fakenews_tfidf.joblib"), compress=3)
    return test


if __name__ == "__main__":
    card = {"publisher_gbm": export_publisher()}
    print("publisher_gbm test:", card["publisher_gbm"], flush=True)
    card["fakenews_tfidf"] = export_fakenews()
    print("fakenews_tfidf test:", card["fakenews_tfidf"], flush=True)
    ref = json.load(open(os.path.join(RESULTS, "part1_fingerprint.json"), encoding="utf-8"))["ortho_gbm"]["test"]
    card["reference_part1_ortho_gbm_test"] = ref
    card["publisher_gbm_matches_paper"] = card["publisher_gbm"] == ref
    card["sklearn"] = sklearn.__version__
    json.dump(card, open(os.path.join(MODELS, "model_card.json"), "w", encoding="utf-8"), indent=1)
    print(json.dumps(card, indent=1))
    print(f"Saved to {MODELS}")
