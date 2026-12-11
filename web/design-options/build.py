"""Build five design-direction mockups of the web app from the project's real data.

    python web/design-options/build.py

Every number comes from web/api/data/phase1_corpus.json, phase2/results/*.json, or a live call to the
exported publisher model (if it exists); the conventions are marked by web/api/orthography.py. The five
pages show the same content in five visual directions, so they can be compared like for like:
    1-station-board.html  2-proof-sheet.html  3-bahi-khata.html  4-doordarshan.html  5-shirorekha.html
and index.html links them.
"""
from __future__ import annotations

import html
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "web", "api"))
import paths  # noqa: E402  (adds src/ and phase2/scripts to sys.path)
from orthography import segments  # noqa: E402

E = html.escape


def load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


P1 = load("web", "api", "data", "phase1_corpus.json")
FP = load("phase2", "results", "part1_fingerprint.json")
SA = load("phase2", "results", "part2_shortcut_audit.json")
GP = load("phase2", "results", "part2c_genre_probe.json")


def n(x):  # 18389223 -> 18,389,223
    return f"{x:,}"


def m(x):  # 18389223 -> 18.4 M
    return f"{x / 1e6:.1f} M"


def pc(x, d=1):  # 0.9432 -> 94.3%
    return f"{x * 100:.{d}f}%"


# ---------------------------------------------------------------- data shared by every direction
cov = {r["coverage_pct"]: r["types_needed"] for r in P1["clean"]["coverage"]}
acct = {}
for a in P1["token_accounting"].values():
    for k, v in a.items():
        acct[k] = acct.get(k, 0) + v
N = {
    "docs": n(P1["documents_total"]), "raw": n(P1["raw"]["tokens"]), "raw_m": m(P1["raw"]["tokens"]),
    "clean": n(P1["clean"]["tokens"]), "clean_m": m(P1["clean"]["tokens"]), "types": n(P1["clean"]["types"]),
    "sents": n(P1["sentences_total"]), "f1": f"{P1['segmenter_eval']['segmenter']['f1']:.4f}",
    "f1_naive": f"{P1['segmenter_eval']['naive_baseline']['f1']:.4f}", "cov50": n(cov[50]), "cov90": n(cov[90]),
    "cov99": n(cov[99]), "real_words": pc(P1["noise_categories"]["devanagari_word"]["types"] / P1["raw"]["types"], 0),
    "fp": pc(FP["ortho_gbm"]["test"]["accuracy"]), "chance": pc(FP["majority_baseline"]["accuracy"]),
    "words_model": pc(FP["content_tfidf_words"]["test"]["accuracy"]), "ortho_probe": pc(SA["probe_orthography_only"]["all"]["accuracy"]),
    "social": pc(GP["flagged_fake_share"]["tfidf_word_lr"]["bbc_by_category"]["Social"]),
    "variants": n(P1["variants"]["types_merged"]),
    "median": str(P1["sentence_length_words"]["all"]["median"]),
}

STEPS = [("raw_tokens", "Raw text", "whitespace tokens", "total"),
         ("not_hindi", "Not Hindi", "captions, menus, other scripts", "step"),
         ("spaces_missing", "Lost spaces", "words glued together", "step"),
         ("duplicate_documents", "Duplicate documents", "the same article twice", "find"),
         ("near_duplicate_documents", "Near duplicates", "mostly seen before", "step"),
         ("boilerplate", "Boilerplate", "bylines, prompts", "step"),
         ("duplicate_paragraphs", "Repeated paragraphs", "inside kept documents", "step"),
         ("kept_raw_tokens", "Kept text", "", "total"),
         ("noise", "Not words", "numbers, English, links", "step"),
         ("clean_word_tokens", "Clean words", "Devanagari word tokens", "total")]
acct["noise"] = acct["kept_raw_tokens"] - acct["clean_word_tokens"]


def waterfall():
    top, level, rows = acct["raw_tokens"], 0, []
    for key, label, sub, kind in STEPS:
        v = acct[key]
        if kind == "total":
            a, b, level = 0, v, v
        else:
            a, b, level = level - v, level, level - v
        sign = "− " if kind != "total" else ""
        rows.append(f'<div class="wf-row k-{kind}"><div class="wf-l"><b>{sign}{E(label)}</b>{f"<small>{E(sub)}</small>" if sub else ""}</div>'
                    f'<div class="wf-t"><i style="--a:{a / top:.4f};--b:{b / top:.4f}"></i><em style="--b:{b / top:.4f}">{n(v)}</em></div></div>')
    return '<div class="wf" role="img" aria-label="Raw tokens to clean words, step by step">' + "".join(rows) + "</div>"


NAMES = {"bbc_news": "BBC Hindi", "oneindia_boom": "OneIndia, BOOM", "bhaskar_news": "Dainik Bhaskar",
         "movie_reviews": "Film reviews", "hdtb_treebank": "Treebank", "literature": "Literature"}


def sources_table():
    rows = "".join(
        f'<tr><th scope="row">{E(NAMES[s["id"]])}<small>{E(s["genre"])}</small></th><td class="n">{n(s["documents_in"])}</td>'
        f'<td class="n">{n(s["raw_tokens"])}</td><td class="n">{n(s["clean_tokens"])}</td><td class="n">{n(s["sentences"])}</td></tr>'
        for s in P1["sources"])
    return ('<div style="overflow-x:auto"><table class="tt"><thead><tr><th>Source</th><th class="n">Documents</th><th class="n">Raw tokens</th>'
            f'<th class="n">Clean words</th><th class="n">Sentences</th></tr></thead><tbody>{rows}'
            f'<tr class="tot"><th scope="row">All six</th><td class="n">{N["docs"]}</td><td class="n">{N["raw"]}</td>'
            f'<td class="n">{N["clean"]}</td><td class="n">{N["sents"]}</td></tr></tbody></table></div>')


TEST_WORDS = "फ़िल्म हिन्दी यहाँ क्षत्रिय पोस्‍ट"
LABEL = {"nukta": "nukta", "precomposed": "precomposed nukta", "chandrabindu": "chandrabindu", "nasal_cluster": "nasal cluster",
         "ya_shruti": "य-spelling", "danda": "danda", "fullstop": "Latin full stop", "pipe": "pipe as danda", "invisible": "zero-width", "nbsp": "no-break space"}


def marked(text):
    out = []
    for s in segments(text):
        t = E(s["text"])
        if not s["kinds"]:
            out.append(t)
            continue
        tag = "".join(f'<span class="zw">{h}</span>' for h in s.get("hidden", []))
        out.append(f'<mark class="{" ".join("m-" + k for k in s["kinds"])}" title="{E(", ".join(LABEL.get(k, k) for k in s["kinds"]))}">{t}{tag}</mark>')
    return "".join(out)


# a real test-split article and the live model's guess (falls back to the paper's figures without models)
try:
    import main  # noqa: E402
    main._load_results()
    main._load_models()
    art = main.sample_articles()[0]
    pred = main._publisher_prediction(art["text"])
except Exception:  # models not exported here
    art, pred = None, None
excerpt = " ".join(art["text"].split()[:38]) if art else TEST_WORDS
LENS = {"text": marked(TEST_WORDS) + "<br>" + marked(excerpt),
        "pub_hi": pred["name_hi"] if pred else "—", "pub_en": pred["name_en"] if pred else "Prediction needs the models",
        "p": pc(pred["probabilities"][0]["p"]) if pred else "", "actual": art["name_en"] if art else ""}

NAV1 = ["Corpus", "Cleaning", "Sentences", "Vocabulary", "Lengths and variants", "Analyze your text"]
NAV2 = ["Orthography lens", "Shortcut audit"]
HI1 = ["कॉर्पस", "सफ़ाई", "वाक्य", "शब्द-भंडार", "लंबाई और वर्तनी", "अपना पाठ"]
HI2 = ["वर्तनी लेंस", "शॉर्टकट जाँच"]


from hindi_corpus.tokenize import split_aksharas  # noqa: E402


def hero_aksharas(word="न्यूज़रूम"):
    """The hero word cut by hindi_corpus.tokenize.split_aksharas, with each akshara's code-point count."""
    parts = split_aksharas(word)
    cells = "".join(f'<span class="ak"><b lang="hi">{E(a)}</b><small>{len(a)} code point{"s" if len(a) != 1 else ""}</small></span>' for a in parts)
    return f'<div class="aks" role="img" aria-label="{E(word)}: {len(parts)} aksharas, {len(word)} code points">{cells}</div>', len(parts), len(word)


AKS_HTML, AKS_N, AKS_CP = hero_aksharas()


def fill(tpl: str, extra: dict | None = None) -> str:
    vals = {**N, **{f"lens_{k}": v for k, v in LENS.items()}, "waterfall": waterfall(), "sources": sources_table(),
            "fonts": FONTS, "hero_aks": AKS_HTML, "aks_n": str(AKS_N), "aks_cp": str(AKS_CP), **(extra or {})}
    for k, v in vals.items():
        tpl = tpl.replace("[[" + k + "]]", v)
    return tpl


def face(fam, file, w):
    return (f'@font-face{{font-family:"{fam}";src:url(fonts/{file}-devanagari-{w}-normal.woff2) format("woff2");font-weight:{w};'
            f'unicode-range:U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF;font-display:swap}}'
            f'@font-face{{font-family:"{fam}";src:url(fonts/{file}-latin-{w}-normal.woff2) format("woff2");font-weight:{w};'
            f'unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215;font-display:swap}}')


FONTS = "".join([
    '@font-face{font-family:"Anek";src:url(fonts/anek-devanagari-devanagari-wght-normal.woff2) format("woff2");font-weight:100 800;unicode-range:U+0900-097F,U+200C-200D,U+25CC;font-display:swap}',
    '@font-face{font-family:"Anek";src:url(fonts/anek-devanagari-latin-wght-normal.woff2) format("woff2");font-weight:100 800;unicode-range:U+0000-00FF,U+2000-206F,U+2212;font-display:swap}',
    face("Tiro", "tiro-devanagari-hindi", 400), face("Hind", "hind", 400), face("Hind", "hind", 600),
    face("Martel", "martel", 400), face("Martel", "martel", 700), face("Martel", "martel", 800),
    face("Mukta", "mukta", 400), face("Mukta", "mukta", 500), face("Mukta", "mukta", 700),
    face("Khand", "khand", 500), face("Khand", "khand", 600), face("Khand", "khand", 700),
    face("Rozha", "rozha-one", 400), face("Yantra", "yantramanav", 400), face("Yantra", "yantramanav", 500), face("Yantra", "yantramanav", 700),
])


def main_():
    tdir = os.path.join(HERE, "templates")
    names = sorted(f for f in os.listdir(tdir) if f.endswith(".html"))
    for f in names:
        with open(os.path.join(tdir, f), encoding="utf-8") as fh:
            out = fill(fh.read())
        with open(os.path.join(HERE, f), "w", encoding="utf-8") as fh:
            fh.write(out)
        print("wrote", f)


if __name__ == "__main__":
    main_()
