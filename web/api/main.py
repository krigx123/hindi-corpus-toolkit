"""FastAPI backend for the Hindi Corpus Toolkit web app.

It wraps the existing code and never reimplements it:
  - Phase 1: hindi_corpus.analyze_text, hindi_corpus.export, and (phase1.py) clean_steps,
    segment_explained, split_aksharas, variants, with the corpus snapshot in web/api/data
  - Phase 2: phase2/scripts/ortho.py (features, normalize_orthography, mask_publisher) and the models
    saved by phase2/scripts/16_export_models.py

Run (from the repository root):   python web/dev.py        or   uvicorn main:app --app-dir web/api
"""
from __future__ import annotations

import glob
import json
import logging
import math
import os
import time
from contextlib import asynccontextmanager

import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import paths
from hindi_corpus import analyze_text, clean_paragraph, is_mostly_hindi, words
from hindi_corpus.export import export_files, report_dict, zip_bytes
from hindi_corpus.normalize import normalise_chars
from orthography import FEATURE_LABELS, cluster_diff, mark_counts, segments
import phase1
from ortho import FEATURE_GROUPS, FEATURES, features, mask_publisher, normalize_orthography

log = logging.getLogger("hct")
MAX_CHARS = 2_000_000          # Phase 1 analysis
MAX_LENS_CHARS = 60_000        # orthography lens and detector (highlighting is per akshara)
PUBLISHERS = {"bbc": ("बीबीसी हिन्दी", "BBC Hindi"), "bhaskar": ("दैनिक भास्कर", "Dainik Bhaskar"),
              "aajtak": ("आज तक", "AajTak"), "asianet": ("एशियानेट न्यूज़", "Asianet News"),
              "oneindia": ("वनइंडिया", "OneIndia"), "boom": ("बूम", "BOOM")}
SAMPLES = {
    "web_news": ("sample_web_news.txt", "Noisy web news", "35 raw web news and fact-check articles: zero-width "
                 "characters, URLs, English boilerplate, missing spaces after ।", False),
    "treebank": ("sample_treebank.txt", "Hindi treebank", "First 600 sentences of the Hindi Dependency Treebank, "
                 "one sentence per line", True),
}
MODEL_HELP = ("The Phase 2 models have not been exported yet. From the repository root run:\n"
              "    python web/dev.py --setup-models\n"
              "(builds the Phase 1 corpus and the Phase 2 datasets if they are missing, then runs "
              "phase2/scripts/16_export_models.py; about 10 minutes).")

STATE: dict = {"publisher": None, "fakenews": None, "fakenews_destyled": None, "detector_samples": [],
               "model_error": None, "results": {}, "phase1": None}


# ---------------------------------------------------------------- startup
def _load_models():
    import joblib
    import sklearn
    for key, fn in (("publisher", "publisher_gbm.joblib"), ("fakenews", "fakenews_tfidf.joblib"),
                    ("fakenews_destyled", "fakenews_tfidf_destyled.joblib")):
        p = os.path.join(paths.MODELS, fn)
        if not os.path.exists(p):
            STATE["model_error"] = MODEL_HELP
            log.warning("model missing: %s\n%s", p, MODEL_HELP)
            continue
        try:
            b = joblib.load(p)
        except Exception as e:  # incompatible scikit-learn version, corrupt file, ...
            STATE["model_error"] = f"Could not load {fn} ({e}). Re-export the models:\n    python web/dev.py --setup-models"
            log.warning(STATE["model_error"])
            continue
        if b.get("sklearn") and b["sklearn"] != sklearn.__version__:
            log.warning("%s was saved with scikit-learn %s, this is %s: if predictions fail, re-export "
                        "with python web/dev.py --setup-models", fn, b["sklearn"], sklearn.__version__)
        STATE[key] = b
    sp = os.path.join(paths.MODELS, "detector_samples.json")
    if os.path.exists(sp):
        with open(sp, encoding="utf-8") as f:
            STATE["detector_samples"] = json.load(f).get("samples", [])


def _load_results():
    for p in sorted(glob.glob(os.path.join(paths.RESULTS, "*.json"))):
        with open(p, encoding="utf-8") as f:
            STATE["results"][os.path.splitext(os.path.basename(p))[0]] = json.load(f)
    dl = os.path.join(paths.PHASE2, "data", "data_log.json")
    if os.path.exists(dl):
        with open(dl, encoding="utf-8") as f:
            STATE["results"]["data_log"] = json.load(f)
    p1 = os.path.join(paths.API_DATA, "phase1_corpus.json")
    if os.path.exists(p1):
        with open(p1, encoding="utf-8") as f:
            STATE["phase1"] = json.load(f)


@asynccontextmanager
async def lifespan(_app):
    _load_results()
    _load_models()
    phase1.load()
    yield


app = FastAPI(title="Hindi Corpus Toolkit API", version="1.0", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=2000)
app.include_router(phase1.router)


# ---------------------------------------------------------------- helpers
def clean_json(x):
    """Replace NaN/inf (small texts give NaN Zipf/Heaps fits) by None, numpy scalars by Python ones."""
    if isinstance(x, float):
        return x if math.isfinite(x) else None
    if isinstance(x, (np.floating,)):
        return clean_json(float(x))
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, dict):
        return {str(k): clean_json(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [clean_json(v) for v in x]
    return x


def need_text(text: str, limit: int) -> str:
    text = text or ""
    if not text.strip():
        raise HTTPException(422, "Paste or upload some Hindi text first.")
    if len(text) > limit:
        raise HTTPException(413, f"Text is too long ({len(text):,} characters; the limit here is {limit:,}).")
    return text


class TextIn(BaseModel):
    text: str = Field("", description="Hindi text; each non-empty line is a paragraph")
    presegmented: bool = False
    dedup: bool = True


class LensIn(BaseModel):
    text: str = ""


def zipf_points(counts, n=60):
    ranked = [c for _, c in counts.most_common()]
    if not ranked:
        return []
    last = len(ranked)
    ranks = sorted({max(1, min(last, round(10 ** (i * math.log10(last) / (n - 1))))) for i in range(n)}) if last > 1 else [1]
    return [[r, ranked[r - 1]] for r in ranks]


def histogram(values: list[int]) -> list[list[int]]:
    h = {}
    for v in values:
        h[v] = h.get(v, 0) + 1
    return [[k, h[k]] for k in sorted(h)]


def paragraph_pairs(text: str, presegmented: bool, dedup: bool, limit: int = 60) -> list[dict]:
    """First paragraphs before and after cleaning, with why a paragraph was dropped (for display)."""
    lines = [l for l in text.replace("\r\n", "\n").replace("\r", "\n").lstrip("﻿").split("\n") if l.strip()]
    seen, out = set(), []
    for l in lines[:limit]:
        c = " ".join(normalise_chars(l).split()) if presegmented else clean_paragraph(l)
        if not is_mostly_hindi(c) or not words(c):
            status = "dropped_not_hindi"
        elif dedup and c in seen:
            status = "dropped_duplicate"
        else:
            status = "kept"
        seen.add(c)
        out.append({"raw": l, "clean": c, "status": status, "diff": cluster_diff(l, c) if status == "kept" else []})
    return out


# ---------------------------------------------------------------- Phase 1
@app.post("/api/analyze")
def analyze(body: TextIn):
    text = need_text(body.text, MAX_CHARS)
    t0 = time.perf_counter()
    r = analyze_text(text, presegmented=body.presegmented, dedup=body.dedup)
    rep = report_dict(r)
    sent_lens = [len(words(s)) for s in r.sentences]
    out = {
        "summary": rep["summary"],
        "raw": {k: v for k, v in rep["raw"].items() if k != "top"} | {"top": r.raw.top[:50]},
        "clean": {k: v for k, v in rep["clean"].items() if k != "top"} | {"top": r.clean.top[:100]},
        "noise": rep["noise"],
        "cleaning": rep["cleaning"],
        "sentence_lengths": rep["sentence_lengths"],
        "sentence_length_hist": histogram(sent_lens),
        "word_lengths": rep["word_lengths"],
        "word_length_means": rep["word_length_means"],
        "heaps": {"K": r.heaps["K"], "beta": r.heaps["beta"], "points": r.heaps["points"]},
        "zipf": {"clean": zipf_points(r.clean_counts), "raw": zipf_points(r.raw_counts)},
        "variants": [[[w, c] for w, c in g] for g in r.variants],
        "sentences": [{"text": s, "words": n} for s, n in zip(r.sentences[:3000], sent_lens)],
        "sentences_total": len(r.sentences),
        "paragraphs": paragraph_pairs(text, body.presegmented, body.dedup),
        "paragraphs_total": r.cleaning.paragraphs_in,
        "elapsed_ms": round(1000 * (time.perf_counter() - t0)),
    }
    return JSONResponse(clean_json(out))


@app.post("/api/export")
def export(body: TextIn):
    text = need_text(body.text, MAX_CHARS)
    r = analyze_text(text, presegmented=body.presegmented, dedup=body.dedup)
    data = zip_bytes(export_files(r, input_text=text))
    return Response(data, media_type="application/zip",
                    headers={"Content-Disposition": 'attachment; filename="hindi_analysis.zip"'})


@app.get("/api/samples")
def samples():
    return [{"id": k, "title": t, "description": d, "presegmented": pre} for k, (_, t, d, pre) in SAMPLES.items()]


@app.get("/api/samples/{sample_id}")
def sample(sample_id: str):
    if sample_id not in SAMPLES:
        raise HTTPException(404, "No such sample.")
    fn, title, desc, pre = SAMPLES[sample_id]
    with open(os.path.join(paths.DATA, fn), encoding="utf-8") as f:
        text = f.read()
    return {"id": sample_id, "title": title, "description": desc, "presegmented": pre, "text": text}


TEST_PER_PUBLISHER = 3


def _test_articles() -> list[dict]:
    """Articles from the Phase 2 publisher TEST split (never seen in training), with their true publisher.
    Only available once the splits are built (python web/dev.py --setup-models)."""
    tsv = os.path.join(paths.PHASE2, "data", "publishers.tsv")
    if not os.path.exists(tsv):
        return []
    import csv
    csv.field_size_limit(10**8)
    picked: dict[str, list] = {}
    with open(tsv, encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f, delimiter="\t"):
            n = int(r["n_words"])
            if r["split"] != "test" or not 120 <= n <= 700:
                continue
            lst = picked.setdefault(r["publisher"], [])
            if len(lst) < TEST_PER_PUBLISHER:
                lst.append(r)
    out, k = [], 0
    for i in range(TEST_PER_PUBLISHER):                      # interleave publishers: no answer in the list order
        for pub in sorted(picked):
            if i < len(picked[pub]):
                r = picked[pub][i]
                k += 1
                text = r["text"].replace("\r\n", "\n")
                out.append({"id": f"t{k}", "source": "test", "title": f"Test article {k}",
                            "headline": text.split("\n")[0][:200], "words": len(words(text)), "text": text,
                            "publisher": pub, "name_en": PUBLISHERS[pub][1], "name_hi": PUBLISHERS[pub][0]})
    return out


@app.get("/api/samples-articles")
def sample_articles():
    """Sample articles for the lens: the Phase 2 test split (true publisher known) when it has been built,
    then the web-news sample from data/ (publisher unknown)."""
    with open(os.path.join(paths.DATA, SAMPLES["web_news"][0]), encoding="utf-8") as f:
        raw = f.read().replace("\r\n", "\n")
    arts = [a.strip("\n") for a in raw.split("\n\n") if len(words(a)) >= 40]
    web = [{"id": f"w{i + 1}", "source": "web", "title": f"Web article {i + 1}", "headline": a.split("\n")[0][:200],
            "words": len(words(a)), "text": a, "publisher": None} for i, a in enumerate(arts)]
    return _test_articles() + web


# ---------------------------------------------------------------- Phase 2: orthography lens
def _publisher_prediction(raw: str) -> dict | None:
    b = STATE["publisher"]
    if b is None:
        return None
    m, classes = b["model"], b["classes"]
    x = features(mask_publisher(raw)).reshape(1, -1)
    proba = m.predict_proba(x)[0]
    best = int(np.argmax(proba))
    # local explanation by occlusion: set one feature to its typical (training median) value and see how
    # much the probability of the predicted publisher falls. Bigger fall = this feature drove the prediction.
    X = np.repeat(x, len(FEATURES), axis=0)
    for j, v in enumerate(b["typical"]):
        X[j, j] = v
    drops = proba[best] - m.predict_proba(X)[:, best]
    order = np.argsort(-drops)
    drivers = [{"feature": FEATURES[j], "label": FEATURE_LABELS[FEATURES[j]][0], "unit": FEATURE_LABELS[FEATURES[j]][1],
                "value": None if x[0, j] < 0 else float(x[0, j]),
                # -1 means the text never has the choice (e.g. no ज/ज़ at all): report it as absent
                "typical": None if b["typical"][j] < 0 else float(b["typical"][j]), "effect": round(float(drops[j]), 4)}
               for j in order[:6] if drops[j] > 0.005]
    return {"publisher": classes[best], "name_hi": PUBLISHERS[classes[best]][0], "name_en": PUBLISHERS[classes[best]][1],
            "probabilities": [{"publisher": c, "name_hi": PUBLISHERS[c][0], "name_en": PUBLISHERS[c][1],
                               "p": round(float(p), 4)} for c, p in sorted(zip(classes, proba), key=lambda t: -t[1])],
            "drivers": drivers}


@app.post("/api/orthography")
def orthography(body: LensIn):
    raw = need_text(body.text, MAX_LENS_CHARS)
    norm = normalize_orthography(raw)
    fv = features(mask_publisher(raw))
    feats = [{"name": f, "group": g, "label": FEATURE_LABELS[f][0], "unit": FEATURE_LABELS[f][1],
              "value": None if fv[FEATURES.index(f)] < 0 else round(float(fv[FEATURES.index(f)]), 4)}
             for g, fs in FEATURE_GROUPS.items() for f in fs]
    n_words = len(words(raw))
    snippet = STATE["results"].get("part1_fingerprint", {}).get("snippet_length", {})
    return JSONResponse(clean_json({
        "n_words": n_words,
        "n_chars": len(raw),
        "segments": segments(raw),
        "mark_counts": mark_counts(raw),
        "normalised": norm,
        "diff": cluster_diff(raw, norm),
        "changed": raw != norm,
        "features": feats,
        "prediction": _publisher_prediction(raw),
        "model_error": None if STATE["publisher"] else STATE["model_error"],
        "snippet_length": [{"words": int(k), **v} for k, v in snippet.items()],
    }))


# ---------------------------------------------------------------- Phase 2: fake-news detector
def _detect_one(text: str, b: dict) -> dict:
    vec, lr = b["vectorizer"], b["model"]
    X = vec.transform([text])
    proba = lr.predict_proba(X)[0]
    classes = list(lr.classes_)
    p_fake = float(proba[classes.index("fake")])
    # term contributions to the decision (tf-idf weight x coefficient); positive pushes towards "fake"
    sign = -1.0 if classes[1] == "real" else 1.0
    row = X.tocoo()
    coef = lr.coef_[0]
    vocab = vec.get_feature_names_out()
    contrib = sorted(((vocab[j], sign * v * coef[j]) for j, v in zip(row.col, row.data)), key=lambda t: -abs(t[1]))
    return {"label": "fake" if p_fake >= 0.5 else "real", "p_fake": round(p_fake, 4),
            "towards_fake": [{"term": t, "weight": round(float(w), 4)} for t, w in contrib if w > 0][:8],
            "towards_real": [{"term": t, "weight": round(float(-w), 4)} for t, w in contrib if w < 0][:8]}


@app.post("/api/detect")
def detect(body: LensIn):
    """Two detectors, as in the paper's audit: L0 trained and run on the text as published (names and links
    removed), and L1 trained and run on de-styled text (also orthography normalised). Running the L0 model on
    normalised text would barely move: its word tokenizer already ignores punctuation, and most words have no
    spelling choice. If the L1 model has not been exported yet, the L0 model is used for both and the reply says so."""
    raw = need_text(body.text, MAX_LENS_CHARS)
    if STATE["fakenews"] is None:
        return JSONResponse({"model_error": STATE["model_error"] or MODEL_HELP}, status_code=503)
    masked = mask_publisher(raw)
    destyled = normalize_orthography(masked)
    l1 = STATE["fakenews_destyled"]
    # words whose letters change (punctuation-only changes such as है. -> है। do not count: the tokenizer drops it)
    changed_words = sum(1 for t in masked.split() if words(t) and words(t) != words(normalize_orthography(t)))
    return JSONResponse(clean_json({
        "n_words": len(words(raw)),
        "raw": _detect_one(masked, STATE["fakenews"]),
        "normalised": _detect_one(destyled, l1 or STATE["fakenews"]),
        "normalised_text": destyled,
        "changed_words": changed_words,
        "model": {"name": "Word TF-IDF + logistic regression", "trained_on": "fake-news train split, publisher names "
                  "and URLs removed", "test": STATE["fakenews"].get("test")},
        "model_normalised": {"name": "Word TF-IDF + logistic regression", "trained_on": "the same split, de-styled "
                             "(orthography normalised, names and URLs removed)", "test": l1.get("test")} if l1 else None,
        "model_note": None if l1 else ("The de-styled detector has not been exported yet, so the raw detector reads the "
                                       "normalised text. Re-export the models: python web/dev.py --setup-models"),
    }))


@app.get("/api/detector-samples")
def detector_samples():
    """Longer sample texts for the detector box, with their true labels (made by 16_export_models.py)."""
    return JSONResponse([{k: v for k, v in s.items() if not k.startswith("p_fake")} for s in STATE["detector_samples"]])


# ---------------------------------------------------------------- evidence
@app.get("/api/results")
def results():
    return JSONResponse(clean_json({"phase2": STATE["results"], "phase1": STATE["phase1"],
                                    "models": _model_status(), "repo_url": paths.REPO_URL,
                                    "n_features": len(FEATURES), "feature_groups": {g: len(v) for g, v in FEATURE_GROUPS.items()}}))


@app.get("/api/results/{name}")
def result(name: str):
    if name == "phase1_corpus" and STATE["phase1"] is not None:
        return JSONResponse(clean_json(STATE["phase1"]))
    if name not in STATE["results"]:
        raise HTTPException(404, "No such results file.")
    return JSONResponse(clean_json(STATE["results"][name]))


def _model_status():
    card = os.path.join(paths.MODELS, "model_card.json")
    out = {"publisher": STATE["publisher"] is not None, "fakenews": STATE["fakenews"] is not None,
           "error": STATE["model_error"], "card": None}
    if os.path.exists(card):
        with open(card, encoding="utf-8") as f:
            out["card"] = json.load(f)
    return out


@app.get("/api/health")
def health():
    return {"ok": True, "models": _model_status(), "results": sorted(STATE["results"])}


# ---------------------------------------------------------------- the built frontend (python web/dev.py --serve)
if os.path.isdir(paths.DIST):
    app.mount("/assets", StaticFiles(directory=os.path.join(paths.DIST, "assets")), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(404, "Not found")
        f = os.path.join(paths.DIST, full_path)
        if full_path and os.path.isfile(f) and os.path.realpath(f).startswith(os.path.realpath(paths.DIST)):
            return FileResponse(f)
        return FileResponse(os.path.join(paths.DIST, "index.html"))
