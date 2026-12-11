"""Tests for the Phase 1 routes (web/api/phase1.py) and the Phase 1 snapshot, with Devanagari edge cases.

Run from the repository root:  python -m pytest web/api/tests
"""
from __future__ import annotations

import json
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("PYTHONUTF8", "1")

from fastapi.testclient import TestClient  # noqa: E402

import main  # noqa: E402
import paths  # noqa: E402

ZWJ = "‍"
NBSP = " "
TEST_WORDS = f"फ़िल्म हिन्दी यहाँ क्षत्रिय पोस्{ZWJ}ट"
TRICKY = "डॉ. एस. के. सिंह ने 3.5 करोड़ दिए।"


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app) as c:
        yield c


def snapshot():
    with open(os.path.join(paths.API_DATA, "phase1_corpus.json"), encoding="utf-8") as f:
        return json.load(f)


# ------------------------------------------------------------------------------------- snapshot
def test_snapshot_is_small_and_complete():
    size = sum(os.path.getsize(os.path.join(paths.API_DATA, f)) for f in os.listdir(paths.API_DATA))
    assert size < 3_000_000
    s = snapshot()
    for key in ("sources", "format_checks", "token_accounting", "noise_categories", "sentence_length_histograms_by_source",
                "word_length_histograms", "variants", "segmenter_errors", "segmenter_eval", "raw", "clean"):
        assert key in s, key
    assert len(s["sources"]) == 6
    assert s["documents_total"] == sum(x["documents_in"] for x in s["sources"])


def test_snapshot_token_accounting_adds_up():
    s = snapshot()
    removed = ("not_hindi", "spaces_missing", "duplicate_documents", "near_duplicate_documents", "boilerplate",
               "duplicate_paragraphs", "kept_raw_tokens")
    for src, a in s["token_accounting"].items():
        assert sum(a.get(k, 0) for k in removed) == a["raw_tokens"], src
    assert sum(a["raw_tokens"] for a in s["token_accounting"].values()) == s["raw"]["tokens"]
    assert sum(a["clean_word_tokens"] for a in s["token_accounting"].values()) == s["clean"]["tokens"]


def test_snapshot_figures_are_consistent():
    s = snapshot()
    cov = {r["coverage_pct"]: r["types_needed"] for r in s["clean"]["coverage"]}
    assert cov[50] < cov[90] < cov[99] <= s["clean"]["types"]
    assert s["sentences_total"] == sum(s["sentences_per_source"].values())
    for src, h in s["sentence_length_histograms_by_source"].items():
        assert sum(h.values()) == s["sentences_per_source"][src], src
    seg = s["segmenter_eval"]
    assert seg["segmenter"]["f1"] > seg["naive_baseline"]["f1"]
    assert s["segmenter_errors"] and all(e["gold"] != e["predicted"] for e in s["segmenter_errors"])
    for src, fc in s["format_checks"].items():
        x = fc["extracted"]
        assert x["utf8_valid"] and not x["bom"] and x["crlf_lines"] == 0, src   # extraction gives clean UTF-8 + LF


def test_results_route_serves_the_extended_snapshot(client):
    d = client.get("/api/results").json()
    assert d["phase1"]["documents_total"] == snapshot()["documents_total"]
    assert d["phase1"]["variants"]["types_merged"] > 0


# ------------------------------------------------------------------------------------- cleaning lab
def test_clean_rules(client):
    rules = client.get("/api/phase1/clean-rules").json()
    keys = [r["key"] for r in rules]
    assert keys[0] == "nfc" and "invisible" in keys and "pipe" in keys and keys[-1] == "collapse"
    assert all(r["why"] for r in rules)


def test_clean_reports_each_step(client):
    text = f"यह | वह है।विश्वास https://x.com पोस्{ZWJ}ट{NBSP}देखें\nonly english here\nयह | वह है।विश्वास https://x.com पोस्{ZWJ}ट{NBSP}देखें"
    d = client.post("/api/phase1/clean", json={"text": text}).json()
    changes = {r["key"]: r["changes"] for r in d["rules"]}
    for k in ("invisible", "spaces", "urls", "pipe", "punct_spacing"):
        assert changes[k] > 0, k
    assert [l["status"] for l in d["lines"]] == ["kept", "dropped_not_hindi", "dropped_duplicate"]
    first = d["lines"][0]
    assert "ZWJ" in first["hidden"] and "NBSP" in first["hidden"]
    assert first["clean"] == "यह। वह है। विश्वास पोस्ट देखें"
    inv = next(s for s in first["steps"] if s["key"] == "invisible")
    assert inv["changes"] == 1 and any(o["op"] == "delete" and "ZWJ" in o.get("hidden", []) for o in inv["diff"])


def test_clean_with_rules_switched_off(client):
    d = client.post("/api/phase1/clean", json={"text": "यह | वह", "enabled": ["collapse"]}).json()
    assert d["lines"][0]["clean"] == "यह | वह"
    assert {r["key"]: r["enabled"] for r in d["rules"]}["pipe"] is False


def test_clean_diff_keeps_aksharas_whole(client):
    d = client.post("/api/phase1/clean", json={"text": TEST_WORDS}).json()
    for op in d["lines"][0]["diff"]:
        assert op["text"] and not op["text"][0] in "ािी़्ँं"   # never starts with a sign
    assert d["lines"][0]["clean"] == "फ़िल्म हिन्दी यहाँ क्षत्रिय पोस्ट"


def test_clean_noise_and_same_word(client):
    d = client.post("/api/phase1/clean", json={"text": "यह सही है। वह भी है, और यह है 2024 में https://a.in"}).json()
    kinds = {n["kind"] for n in d["noise"]}
    assert {"devanagari_word", "punct_attached", "number", "url_handle"} <= kinds
    hai = next(g for g in d["same_word"] if g["word"] == "है")
    assert {s for s, _ in hai["spellings"]} >= {"है।", "है,", "है"}
    assert d["raw_types"] > d["clean_types"]


@pytest.mark.parametrize("route", ["/api/phase1/clean", "/api/phase1/segment", "/api/phase1/vocab/compare"])
def test_empty_text_is_422(client, route):
    assert client.post(route, json={"text": "  \n"}).status_code == 422


def test_lab_limit_is_413(client):
    assert client.post("/api/phase1/clean", json={"text": "क" * 40_001}).status_code == 413


# ------------------------------------------------------------------------------------- sentence splitter
def test_segment_tricky_sentence(client):
    d = client.post("/api/phase1/segment", json={"text": TRICKY + " क्या यह सही है? हाँ!"}).json()
    p = d["paragraphs"][0]
    assert p["sentences"] == [TRICKY, "क्या यह सही है?", "हाँ!"]
    assert len(p["naive_sentences"]) > len(p["sentences"])          # the naive split breaks after डॉ. एस. के.
    rules = {x["token"]: (x["boundary"], x["rule"]) for x in p["decisions"]}
    assert rules["डॉ."] == (False, "abbreviation")
    assert rules["एस."] == (False, "initial") and rules["के."] == (False, "initial")
    assert rules["3.5"] == (False, None)
    assert rules["दिए।"] == (True, "danda")
    for x in p["decisions"]:
        assert p["text"][x["start"]:x["end"]] == x["token"] and x["explanation"]
    assert p["naive_breaks"][-1] == len(p["text"])


def test_segment_cleans_pipe_first(client):
    d = client.post("/api/phase1/segment", json={"text": "पहला वाक्य | दूसरा वाक्य"}).json()
    assert d["paragraphs"][0]["sentences"] == ["पहला वाक्य।", "दूसरा वाक्य"]
    raw = client.post("/api/phase1/segment", json={"text": "पहला वाक्य | दूसरा वाक्य", "clean": False}).json()
    assert raw["paragraphs"][0]["sentences"] == ["पहला वाक्य | दूसरा वाक्य"]


def test_segment_headline_without_punctuation(client):
    d = client.post("/api/phase1/segment", json={"text": "प्रधानमंत्री आज दिल्ली में बैठक करेंगे"}).json()
    assert d["paragraphs"][0]["sentences"] == ["प्रधानमंत्री आज दिल्ली में बैठक करेंगे"]
    assert d["paragraphs"][0]["decisions"] == []


# ------------------------------------------------------------------------------------- vocabulary
def test_vocab_search_and_word(client):
    s = snapshot()
    top = client.get("/api/phase1/vocab/search").json()
    assert top["total"] == s["clean"]["types"]
    assert top["results"][0]["word"] == s["clean"]["top"][0][0] and top["results"][0]["rank"] == 1
    r = client.get("/api/phase1/vocab/search", params={"q": "फ़िल्म"}).json()["results"]
    assert r[0]["word"] == "फ़िल्म"
    w = client.get("/api/phase1/vocab/word/हिन्दी").json()
    assert w["in_corpus"] and w["aksharas"] == ["हि", "न्दी"] and w["akshara_count"] == 2
    assert "हिंदी" in [v["word"] for v in w["variants"]]
    u = client.get("/api/phase1/vocab/word/उन्होंने").json()
    assert u["canonical"] == "उन्होंने"                                 # न् before ह is not an anusvara variant
    assert "उंहोंने" not in [v["word"] for v in u["variants"]]
    missing = client.get("/api/phase1/vocab/word/झकझकाहटवाला").json()
    assert missing["in_corpus"] is False and missing["rank"] is None


def test_vocab_coverage_matches_snapshot(client):
    s = snapshot()
    cov = {r["coverage_pct"]: r["types_needed"] for r in s["clean"]["coverage"]}
    for pct in (50, 90, 99):
        assert client.get("/api/phase1/vocab/coverage", params={"share": pct / 100}).json()["n"] == cov[pct]
    d = client.get("/api/phase1/vocab/coverage", params={"n": cov[50]}).json()
    assert 0.5 <= d["coverage"] < 0.51


def test_vocab_compare_test_words(client):
    d = client.post("/api/phase1/vocab/compare", json={"text": TEST_WORDS + " झकझकाहटवाला"}).json()
    assert d["tokens"] == 6
    assert [x["word"] for x in d["unseen"]] == ["झकझकाहटवाला"]
    shares = [t["share"] for t in d["tiers"]]
    assert shares == sorted(shares) and d["tiers"][-1]["corpus_share"] == pytest.approx(1.0)


def test_vocab_compare_rejects_text_without_hindi(client):
    assert client.post("/api/phase1/vocab/compare", json={"text": "only english"}).status_code == 422


@pytest.mark.parametrize("word,parts", [("क्षत्रिय", ["क्ष", "त्रि", "य"]), ("स्त्री", ["स्त्री"]), ("यहाँ", ["य", "हाँ"]),
                                         ("फ़िल्म", ["फ़ि", "ल्म"]), (f"पोस्{ZWJ}ट", ["पो", f"स्{ZWJ}ट"])])
def test_aksharas(client, word, parts):
    d = client.get(f"/api/phase1/aksharas/{word}").json()
    assert d["aksharas"] == parts and "".join(d["aksharas"]) == word
    assert [c["char"] for c in d["codepoints"]] == list(word)
    if ZWJ in word:
        assert any(c["code"] == "U+200D" for c in d["codepoints"])


def test_rules_route(client):
    d = client.get("/api/phase1/rules").json()
    assert [r["key"] for r in d["cleaning"]][:2] == ["nfc", "invisible"]
    assert "abbreviation" in d["segmentation"] and "डॉ" in d["abbreviations"] and "एस" in d["initials"]
    assert d["build"]["glued_aksharas"] == 16 and d["build"]["boilerplate_min_repeat"] == 5
