"""Tests for every route of the web API, with Devanagari edge cases.

Run from the repository root:  python -m pytest web/api/tests
Tests that need the exported Phase 2 models skip with a message when the models are missing
(create them with  python web/dev.py --setup-models).
"""
from __future__ import annotations

import io
import os
import re
import sys
import unicodedata
import zipfile

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("PYTHONUTF8", "1")

from fastapi.testclient import TestClient  # noqa: E402

import main  # noqa: E402
import paths  # noqa: E402
from orthography import clusters  # noqa: E402

ZWJ = "‍"
TEST_WORDS = f"फ़िल्म हिन्दी यहाँ क्षत्रिय पोस्{ZWJ}ट"   # the five words from the brief; पोस्‍ट carries U+200D
NEWS = ("बीबीसी हिन्दी की इस ख़बर में फ़िल्म के बारे में लिखा गया है। यहाँ कई लोग आए थे और उन्होंने कहा कि "
        "यह फ़ैसला सही है। सरकार ने भी इस पर अपनी राय दी है और आगे की योजना बताई है।") * 6


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app) as c:          # runs the lifespan: loads results and models
        yield c


def models_or_skip(*keys):
    for k in keys:
        if main.STATE[k] is None:
            pytest.skip("Phase 2 models are not exported here (python web/dev.py --setup-models)")


def joined(segments) -> str:
    return "".join(s["text"] for s in segments)


# ------------------------------------------------------------------------------------- health / results
def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert "part1_fingerprint" in body["results"]


def test_results_match_json_files(client):
    import json
    r = client.get("/api/results")
    assert r.status_code == 200
    d = r.json()
    for fn in os.listdir(paths.RESULTS):
        if fn.endswith(".json"):
            with open(os.path.join(paths.RESULTS, fn), encoding="utf-8") as f:
                assert d["phase2"][fn[:-5]] == json.load(f), fn     # served unchanged
    assert d["n_features"] == 35
    assert d["phase1"]["clean"]["tokens"] > 0
    assert d["repo_url"].startswith("https://github.com/")


def test_single_result_and_404(client):
    r = client.get("/api/results/part1_fingerprint")
    assert r.status_code == 200 and r.json()["ortho_gbm"]["test"]["accuracy"] == pytest.approx(0.9432)
    assert client.get("/api/results/..%2F..%2Fetc%2Fpasswd").status_code == 404
    assert client.get("/api/results/nope").status_code == 404


# ------------------------------------------------------------------------------------- samples
def test_samples(client):
    r = client.get("/api/samples")
    assert r.status_code == 200
    ids = {s["id"] for s in r.json()}
    assert {"web_news", "treebank"} <= ids
    t = client.get("/api/samples/web_news").json()["text"]
    assert re.search("[ऀ-ॿ]", t)
    assert client.get("/api/samples/missing").status_code == 404


def test_sample_articles(client):
    arts = client.get("/api/samples-articles").json()
    assert len(arts) > 5
    assert all(a["words"] >= 40 and a["text"].strip() for a in arts)


# ------------------------------------------------------------------------------------- analyze / export
def test_analyze_sample(client):
    text = client.get("/api/samples/web_news").json()["text"]
    r = client.post("/api/analyze", json={"text": text})
    assert r.status_code == 200
    d = r.json()
    assert d["summary"]["clean_tokens"] > 1000
    assert d["summary"]["raw_tokens"] >= d["summary"]["clean_tokens"]
    assert d["sentences_total"] >= len(d["sentences"]) > 100
    assert d["clean"] and d["raw"] and d["zipf"] and d["heaps"]


def test_analyze_test_words_keep_clusters(client):
    d = client.post("/api/analyze", json={"text": TEST_WORDS}).json()
    # NFC cleaning keeps every word; the ZWJ is removed by cleaning, so पोस्‍ट becomes पोस्ट
    words = {w for s in d["sentences"] for w in s["text"].split()}
    assert {"फ़िल्म", "हिन्दी", "यहाँ", "क्षत्रिय", "पोस्ट"} <= {unicodedata.normalize("NFC", w) for w in words}
    assert d["summary"]["clean_tokens"] == 5 and d["sentences_total"] == 1


def test_analyze_single_word_has_no_nan(client):
    r = client.post("/api/analyze", json={"text": "नमस्ते"})
    assert r.status_code == 200
    assert "NaN" not in r.text


def test_analyze_presegmented(client):
    d = client.post("/api/analyze", json={"text": "पहला वाक्य\nदूसरा वाक्य", "presegmented": True}).json()
    assert d["sentences_total"] == 2


@pytest.mark.parametrize("route", ["/api/analyze", "/api/export", "/api/orthography", "/api/detect"])
def test_empty_text_is_422(client, route):
    for text in ("", "   \n\t "):
        r = client.post(route, json={"text": text})
        assert r.status_code == 422
        assert "Hindi text" in r.json()["detail"]


def test_too_long_is_413(client):
    r = client.post("/api/orthography", json={"text": "क" * (main.MAX_LENS_CHARS + 1)})
    assert r.status_code == 413


def test_export_zip(client):
    r = client.post("/api/export", json={"text": NEWS})
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/zip"
    names = zipfile.ZipFile(io.BytesIO(r.content)).namelist()
    assert len(names) >= 5


# ------------------------------------------------------------------------------------- orthography
def test_clusters_never_split_conjuncts_or_matras():
    assert clusters("क्षत्रिय") == ["क्ष", "त्रि", "य"]
    assert clusters(f"पोस्{ZWJ}ट") == ["पो", f"स्{ZWJ}ट"]
    assert clusters("फ़िल्म") == ["फ़ि", "ल्म"]
    assert clusters("यहाँ") == ["य", "हाँ"]
    assert clusters("हिन्दी") == ["हि", "न्दी"]


def test_orthography_test_words(client):
    r = client.post("/api/orthography", json={"text": TEST_WORDS})
    assert r.status_code == 200
    d = r.json()
    assert joined(d["segments"]) == TEST_WORDS                 # nothing lost, ZWJ kept in place
    marked = {s["text"]: s["kinds"] for s in d["segments"] if s["kinds"]}
    assert marked == {"फ़ि": ["nukta"], "न्दी": ["nasal_cluster"], "हाँ": ["chandrabindu"], f"स्{ZWJ}ट": ["invisible"]}
    # every highlighted segment is a whole number of aksharas
    for s in d["segments"]:
        if s["kinds"]:
            assert "".join(clusters(s["text"])) == s["text"]
            assert not unicodedata.category(s["text"][0]).startswith("M")    # never starts with a matra or nukta
    assert "क्षत्रिय" in joined(s for s in d["segments"] if not s["kinds"])  # unmarked and whole
    zwj = next(s for s in d["segments"] if "invisible" in s["kinds"])
    assert zwj["hidden"] == ["ZWJ"]
    assert d["normalised"] == "फिल्म हिंदी यहां क्षत्रिय पोस्ट"
    assert d["changed"] is True
    assert d["mark_counts"]["nukta"] == 1 and d["mark_counts"]["invisible"] == 1


def test_orthography_diff_is_cluster_level(client):
    d = client.post("/api/orthography", json={"text": TEST_WORDS}).json()
    ops = [(o["op"], o["text"]) for o in d["diff"]]
    assert ("delete", "फ़ि") in ops and ("insert", "फि") in ops
    assert ("delete", "हाँ") in ops and ("insert", "हां") in ops
    assert ("insert", "स्ट") in ops
    for op, text in ops:
        assert not unicodedata.category(text[0]).startswith("M"), (op, text)
    # applying the diff rebuilds both texts
    assert "".join(t for o, t in ops if o != "insert") == TEST_WORDS
    assert "".join(t for o, t in ops if o != "delete") == d["normalised"]


def test_orthography_precomposed_bom_danda_pipe(client):
    text = "﻿फ़िल्म अच्छी है। बहुत | अच्छी."
    d = client.post("/api/orthography", json={"text": text}).json()
    kinds = {k for s in d["segments"] for k in s["kinds"]}
    assert {"invisible", "precomposed", "danda", "pipe"} <= kinds
    assert joined(d["segments"]) == text
    assert "﻿" not in d["normalised"] and "फ़" not in d["normalised"]
    assert any("BOM" in s.get("hidden", []) for s in d["segments"])


def test_orthography_features(client):
    d = client.post("/api/orthography", json={"text": NEWS}).json()
    assert len(d["features"]) == 35
    assert d["n_words"] == len(NEWS.split()) or d["n_words"] > 100
    assert d["snippet_length"] and all("accuracy" in s for s in d["snippet_length"])


def test_orthography_prediction(client):
    models_or_skip("publisher")
    d = client.post("/api/orthography", json={"text": NEWS}).json()
    p = d["prediction"]
    probs = [x["p"] for x in p["probabilities"]] if "p" in p["probabilities"][0] else [x["probability"] for x in p["probabilities"]]
    assert len(probs) == 6
    assert sum(probs) == pytest.approx(1, abs=1e-3)
    assert probs == sorted(probs, reverse=True)
    assert p["publisher"] in {"bbc", "bhaskar", "aajtak", "asianet", "oneindia", "boom"}
    assert d["model_error"] is None


# ------------------------------------------------------------------------------------- detector
def test_detect_viral_bbc_headline(client):
    models_or_skip("fakenews")
    g = client.get("/api/results/part2c_genre_probe").json()
    headline = g["examples_bbc_flagged_fake_by_both"][0]
    d = client.post("/api/detect", json={"text": headline}).json()
    assert d["raw"]["label"] == "fake" and d["raw"]["p_fake"] > 0.5
    assert d["raw"]["towards_fake"], "should list the words that pushed it"
    assert 0 <= d["normalised"]["p_fake"] <= 1


def test_detect_test_words(client):
    models_or_skip("fakenews")
    d = client.post("/api/detect", json={"text": TEST_WORDS}).json()
    assert d["normalised_text"] == "फिल्म हिंदी यहां क्षत्रिय पोस्ट"
    assert d["raw"]["label"] in {"fake", "real"}


def test_detect_uses_destyled_model_after_normalisation(client):
    """The 'normalised' verdict comes from the detector trained on de-styled text (the paper's level L1),
    so its probability differs from the raw detector's even when no word changes."""
    models_or_skip("fakenews")
    if main.STATE["fakenews_destyled"] is None:
        pytest.skip("de-styled detector not exported")
    d = client.post("/api/detect", json={"text": NEWS}).json()
    assert d["model_normalised"] is not None and d["model_note"] is None
    assert d["raw"]["p_fake"] != d["normalised"]["p_fake"]
    assert d["model_normalised"]["test"]["accuracy"] > 0.9
    nukta = client.post("/api/detect", json={"text": TEST_WORDS}).json()
    assert nukta["changed_words"] == 4                      # फ़िल्म हिन्दी यहाँ पोस्‍ट change; क्षत्रिय does not


def test_detector_samples_are_long_and_labelled(client):
    models_or_skip("fakenews")
    s = client.get("/api/detector-samples").json()
    if not s:
        pytest.skip("detector samples not exported")
    assert {x["kind"] for x in s} >= {"bbc_flagged", "benchmark_fake", "benchmark_real"}
    for x in s:
        assert x["words"] >= 150 and x["label"] in {"fake", "real"} and x["text"].strip()
        assert not any(k.startswith("p_fake") for k in x)       # the box computes verdicts live
    bbc = next(x for x in s if x["kind"] == "bbc_flagged")
    d = client.post("/api/detect", json={"text": bbc["text"]}).json()
    assert bbc["label"] == "real" and d["raw"]["label"] == "fake"     # a genuine story the detector calls fake


# ------------------------------------------------------------------------------------- models missing
def test_missing_models_explain_how_to_create_them(client, tmp_path, monkeypatch):
    saved = {k: main.STATE[k] for k in ("publisher", "fakenews", "fakenews_destyled", "detector_samples", "model_error")}
    monkeypatch.setattr(paths, "MODELS", str(tmp_path))
    try:
        main.STATE.update(publisher=None, fakenews=None, fakenews_destyled=None, detector_samples=[], model_error=None)
        main._load_models()
        r = client.post("/api/detect", json={"text": TEST_WORDS})
        assert r.status_code == 503
        assert "--setup-models" in r.json()["model_error"]
        d = client.post("/api/orthography", json={"text": TEST_WORDS}).json()
        assert d["prediction"] is None and "--setup-models" in d["model_error"]
        assert joined(d["segments"]) == TEST_WORDS          # highlighting still works without models
        assert client.get("/api/results").json()["models"]["publisher"] is False
    finally:
        main.STATE.update(saved)
