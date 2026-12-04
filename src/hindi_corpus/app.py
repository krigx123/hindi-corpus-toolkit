"""Streamlit web app: paste or upload Hindi text and see the full Phase-1 analysis.

Run:  hindi-corpus app      (or)      streamlit run app/streamlit_app.py
"""
from __future__ import annotations

import math
import os

import altair as alt
import pandas as pd
import streamlit as st

from hindi_corpus import analyze_text
from hindi_corpus.export import export_files, zip_bytes
from hindi_corpus.normalize import clean_paragraph
from hindi_corpus.tokenize import words

ACCENT, GREY = "#1f6fd1", "#9aa0a8"
HERE = os.path.dirname(os.path.abspath(__file__))
DATA_DIRS = [os.path.join(HERE, "..", "..", "data"), os.path.join(os.getcwd(), "data")]
SAMPLES = {"Noisy web news (35 articles)": "sample_web_news.txt",
           "Hindi treebank (600 sentences, one per line)": "sample_treebank.txt"}

st.set_page_config(page_title="Hindi Corpus Toolkit", page_icon="अ", layout="wide")
st.markdown("""<style>
.block-container{padding-top:2rem;max-width:1200px}
[data-testid="stMetricValue"]{font-size:1.6rem}
.small{color:#6b7280;font-size:.85rem}
</style>""", unsafe_allow_html=True)


def find_sample(name):
    for d in DATA_DIRS:
        p = os.path.join(d, name)
        if os.path.exists(p):
            return open(p, encoding="utf-8").read()
    return None


@st.cache_data(show_spinner="Analysing…", max_entries=8)
def run(text: str, presegmented: bool, dedup: bool):
    r = analyze_text(text, presegmented=presegmented, dedup=dedup)
    freq = pd.DataFrame(r.clean_counts.most_common(), columns=["word", "frequency"])
    freq.insert(0, "rank", range(1, len(freq) + 1))
    total = freq["frequency"].sum() or 1
    freq["% of text"] = (freq["frequency"] / total * 100).round(4)
    freq["cumulative %"] = (freq["frequency"].cumsum() / total * 100).round(3)
    raw_freq = pd.DataFrame(r.raw_counts.most_common(), columns=["token", "frequency"])
    raw_freq.insert(0, "rank", range(1, len(raw_freq) + 1))
    return r, freq, raw_freq


# ---------------------------------------------------------------- sidebar: input
with st.sidebar:
    st.header("Input")
    mode = st.radio("Text source", ["Sample", "Paste", "Upload .txt"], horizontal=True)
    text = ""
    if mode == "Sample":
        choice = st.selectbox("Sample", list(SAMPLES))
        text = find_sample(SAMPLES[choice]) or ""
        if not text:
            st.warning("Sample files not found; paste text instead.")
    elif mode == "Paste":
        text = st.text_area("Hindi text, one paragraph per line", height=260,
                            placeholder="यहाँ हिंदी पाठ चिपकाएँ…")
    else:
        up = st.file_uploader("UTF-8 text file", type=["txt", "tsv", "csv"])
        if up is not None:
            raw = up.read()
            for enc in ("utf-8-sig", "utf-16"):
                try:
                    text = raw.decode(enc)
                    break
                except UnicodeDecodeError:
                    continue
    presegmented = st.checkbox("Each line is already one sentence",
                               value=(mode == "Sample" and "treebank" in (choice if mode == "Sample" else "")))
    dedup = st.checkbox("Remove duplicate paragraphs", value=True)
    st.markdown('<p class="small">Cleaning: NFC, zero-width characters, URLs/handles, '
                '| → ।, missing spaces after ।, non-Hindi lines, duplicates. '
                'Words = Devanagari tokens (numbers, English and punctuation excluded).</p>',
                unsafe_allow_html=True)

st.title("Hindi Corpus Toolkit")
st.caption("Type-token, coverage, sentence segmentation and length analysis for Hindi text — "
           "the Phase-1 pipeline of our NLP project, as an app.")

if not text.strip():
    st.info("Choose a sample, paste text or upload a file in the sidebar.")
    st.stop()
if len(text) > 30_000_000:
    st.error("This demo handles up to ~30 MB of text. Use the `hindi-corpus analyze` CLI for larger files.")
    st.stop()

r, freq, raw_freq = run(text, presegmented, dedup)
if r.clean.tokens == 0:
    st.warning("No Devanagari words found in this text.")
    st.stop()

# ---------------------------------------------------------------- headline metrics
c = st.columns(6)
c[0].metric("Tokens (clean)", f"{r.clean.tokens:,}", f"{r.clean.tokens - r.raw.tokens:,} vs raw", delta_color="off")
c[1].metric("Types (clean)", f"{r.clean.types:,}", f"{r.clean.types - r.raw.types:,} vs raw", delta_color="off")
c[2].metric("Type-token ratio", f"{r.clean.ttr:.4f}")
c[3].metric("Sentences", f"{len(r.sentences):,}")
c[4].metric("Words / sentence", f"{r.sentence_lengths.get('mean', 0)}")
c[5].metric("Aksharas / word", f"{r.word_length_means['tokens_aksharas']}")

tabs = st.tabs(["Coverage", "Frequency", "Cleaning (raw vs clean)", "Sentences", "Lengths",
                "Spelling variants", "Vocabulary growth", "Downloads"])

# ---------------------------------------------------------------- coverage
with tabs[0]:
    cov = pd.DataFrame(r.clean.coverage)
    left, right = st.columns([1, 2])
    with left:
        st.subheader("Types needed for coverage")
        st.dataframe(cov.rename(columns={"coverage_pct": "coverage %", "types_needed": "types needed",
                                         "pct_of_vocabulary": "% of vocabulary"}),
                     hide_index=True, width="stretch")
        half = next((x["types_needed"] for x in r.clean.coverage if x["coverage_pct"] == 50), None)
        ninety = next((x["types_needed"] for x in r.clean.coverage if x["coverage_pct"] == 90), None)
        st.markdown(f"**{half:,}** words cover half of the text; **{ninety:,}** cover 90%.")
    with right:
        idx = sorted({int(10 ** (i / 40)) for i in range(int(40 * math.log10(len(freq))) + 1)} | {len(freq)})
        curve = freq.iloc[[i - 1 for i in idx]][["rank", "cumulative %"]]
        rawc = raw_freq.copy()
        rawc["cumulative %"] = rawc["frequency"].cumsum() / rawc["frequency"].sum() * 100
        ridx = sorted({int(10 ** (i / 40)) for i in range(int(40 * math.log10(len(rawc))) + 1)} | {len(rawc)})
        both = pd.concat([curve.assign(text="clean"), rawc.iloc[[i - 1 for i in ridx]][["rank", "cumulative %"]].assign(text="raw")])
        ch = alt.Chart(both).mark_line(strokeWidth=2).encode(
            x=alt.X("rank:Q", scale=alt.Scale(type="log"), title="number of most frequent types (log)"),
            y=alt.Y("cumulative %:Q", title="% of running text covered", scale=alt.Scale(domain=[0, 100])),
            color=alt.Color("text:N", scale=alt.Scale(domain=["clean", "raw"], range=[ACCENT, GREY]), title=None),
            tooltip=["text", "rank", alt.Tooltip("cumulative %:Q", format=".2f")])
        pts = alt.Chart(cov[cov.coverage_pct.isin([50, 90, 95])]).mark_point(filled=True, size=70, color=ACCENT).encode(
            x="types_needed:Q", y="coverage_pct:Q", tooltip=["coverage_pct", "types_needed"])
        st.altair_chart((ch + pts).properties(height=380, title="Coverage curve"), width="stretch")

# ---------------------------------------------------------------- frequency / zipf
with tabs[1]:
    left, right = st.columns([1, 1.4])
    with left:
        st.subheader("Frequency list (clean)")
        q = st.text_input("Find a word", "")
        view = freq[freq["word"].str.contains(q)] if q else freq
        st.dataframe(view.head(2000), hide_index=True, width="stretch", height=430)
    with right:
        idx = sorted({int(10 ** (i / 40)) for i in range(int(40 * math.log10(len(freq))) + 1)})
        z = freq.iloc[[i - 1 for i in idx]]
        zr = raw_freq.iloc[[i - 1 for i in sorted({int(10 ** (i / 40)) for i in range(int(40 * math.log10(len(raw_freq))) + 1)})]]
        zz = pd.concat([z[["rank", "frequency"]].assign(text="clean"), zr[["rank", "frequency"]].assign(text="raw")])
        st.altair_chart(alt.Chart(zz).mark_line(strokeWidth=2).encode(
            x=alt.X("rank:Q", scale=alt.Scale(type="log"), title="rank (log)"),
            y=alt.Y("frequency:Q", scale=alt.Scale(type="log"), title="frequency (log)"),
            color=alt.Color("text:N", scale=alt.Scale(domain=["clean", "raw"], range=[ACCENT, GREY]), title=None),
        ).properties(height=330, title=f"Zipf plot — slope {r.clean.zipf_slope} (ranks 10–10,000)"),
            width="stretch")
        top = freq.head(25)
        st.altair_chart(alt.Chart(top).mark_bar(color=GREY).encode(
            x=alt.X("frequency:Q"), y=alt.Y("word:N", sort="-x", title=None),
            tooltip=["rank", "word", "frequency", "% of text"]).properties(height=430, title="Top 25 words"),
            width="stretch")

# ---------------------------------------------------------------- cleaning
with tabs[2]:
    st.subheader("What a whitespace split counts as a 'word'")
    noise = pd.DataFrame([{"kind": v["label"], "types": v["types"], "% of types": round(100 * v["types"] / r.raw.types, 2),
                           "tokens": v["tokens"], "% of tokens": round(100 * v["tokens"] / r.raw.tokens, 2),
                           "examples": "  ".join(f"{w} ({n})" for w, n in v["examples"][:6])}
                          for v in r.noise.values()])
    st.dataframe(noise, hide_index=True, width="stretch")
    lg = r.cleaning
    cc = st.columns(5)
    cc[0].metric("Paragraphs in", f"{lg.paragraphs_in:,}")
    cc[1].metric("Not Hindi (dropped)", f"{lg.dropped_not_hindi:,}")
    cc[2].metric("Duplicates (dropped)", f"{lg.dropped_duplicate:,}")
    cc[3].metric("Zero-width chars removed", f"{lg.invisible_chars_removed:,}")
    cc[4].metric("Unpunctuated paragraphs", f"{lg.unpunctuated:,}")
    st.subheader("Before → after")
    lines = [l for l in text.splitlines() if l.strip()]
    changed = [(l, clean_paragraph(l)) for l in lines[:400] if clean_paragraph(l) != l.strip()][:12]
    for before, after in changed:
        with st.container(border=True):
            st.markdown(f"<span class='small'>raw</span><br>{before[:600]}", unsafe_allow_html=True)
            st.markdown(f"<span class='small'>clean</span><br>{after[:600]}", unsafe_allow_html=True)
    if not changed:
        st.caption("Cleaning did not change any of the first 400 lines.")

# ---------------------------------------------------------------- sentences
with tabs[3]:
    st.subheader(f"{len(r.sentences):,} sentences")
    sdf = pd.DataFrame({"sentence": r.sentences})
    sdf["words"] = sdf["sentence"].map(lambda s: len(words(s)))
    q = st.text_input("Filter sentences", "", key="sf")
    v = sdf[sdf["sentence"].str.contains(q)] if q else sdf
    st.dataframe(v.head(5000), width="stretch", height=480)

# ---------------------------------------------------------------- lengths
with tabs[4]:
    sl = r.sentence_lengths
    st.markdown(f"Sentence length: mean **{sl['mean']}**, median **{sl['median']}**, mode **{sl['mode']}**, "
                f"90th percentile **{sl['p90']}**, max **{sl['max']}** words.")
    h = sdf["words"].clip(upper=80).value_counts().sort_index().rename_axis("words").reset_index(name="sentences")
    h["% of sentences"] = (h["sentences"] / h["sentences"].sum() * 100).round(2)
    base = alt.Chart(h).mark_bar(color=GREY).encode(
        x=alt.X("words:O", title="sentence length (words; 80 = 80 or more)", axis=alt.Axis(values=list(range(0, 81, 5)), labelAngle=0)),
        y=alt.Y("% of sentences:Q"), tooltip=["words", "sentences", "% of sentences"])
    rule = alt.Chart(pd.DataFrame({"x": [sl["median"]]})).mark_rule(color=ACCENT, strokeWidth=2).encode(x="x:O")
    st.altair_chart((base + rule).properties(height=320, title="Sentence length (blue = median)"), width="stretch")
    wl = []
    for k, label in [("tokens_aksharas", "tokens"), ("types_aksharas", "types")]:
        tot = sum(r.word_lengths[k].values())
        wl += [{"unit": "aksharas", "length": n, "kind": label, "%": c / tot * 100} for n, c in r.word_lengths[k].items() if n <= 14]
    for k, label in [("tokens_codepoints", "tokens"), ("types_codepoints", "types")]:
        tot = sum(r.word_lengths[k].values())
        wl += [{"unit": "code points", "length": n, "kind": label, "%": c / tot * 100} for n, c in r.word_lengths[k].items() if n <= 22]
    wdf = pd.DataFrame(wl)
    m = r.word_length_means
    st.markdown(f"Word length: running words average **{m['tokens_aksharas']}** aksharas "
                f"({m['tokens_codepoints']} code points); distinct words **{m['types_aksharas']}** "
                f"({m['types_codepoints']}).")
    for unit in ("aksharas", "code points"):
        st.altair_chart(alt.Chart(wdf[wdf.unit == unit]).mark_line(point=True).encode(
            x=alt.X("length:O", title=f"word length ({unit})", axis=alt.Axis(labelAngle=0)), y=alt.Y("%:Q", title="% of tokens / types"),
            color=alt.Color("kind:N", scale=alt.Scale(domain=["tokens", "types"], range=[ACCENT, GREY]), title=None),
            tooltip=["kind", "length", alt.Tooltip("%:Q", format=".2f")]).properties(height=260),
            width="stretch")

# ---------------------------------------------------------------- variants
with tabs[5]:
    st.subheader("Same word, different spellings")
    st.caption("Types that become identical after removing nukta, chandrabindu→anusvara, nasal consonant+virama→anusvara, "
               "and यी/ये→ई/ए. The last rule also merges ये/ए, so treat counts as an upper bound.")
    if r.variants:
        st.dataframe(pd.DataFrame([{"spellings": "  ·  ".join(f"{w} ({c:,})" for w, c in g),
                                    "total": sum(c for _, c in g)} for g in r.variants]),
                     hide_index=True, width="stretch")
    else:
        st.write("No spelling variants found.")

# ---------------------------------------------------------------- heaps
with tabs[6]:
    hp = pd.DataFrame(r.heaps["points"], columns=["tokens read", "distinct types"])
    if len(hp) > 2:
        st.altair_chart(alt.Chart(hp).mark_line(color=ACCENT, strokeWidth=2).encode(
            x=alt.X("tokens read:Q", scale=alt.Scale(type="log")), y=alt.Y("distinct types:Q", scale=alt.Scale(type="log"))
        ).properties(height=360, title=f"Heaps' law: V ≈ {r.heaps['K']:.2f}·N^{r.heaps['beta']:.3f}"),
            width="stretch")
        st.caption("Paragraphs are read in a fixed random order. An exponent near 0.6 means doubling the text adds ~50% more types.")

# ---------------------------------------------------------------- downloads
with tabs[7]:
    files = export_files(r, text)
    st.subheader("Download everything")
    st.download_button(f"Download all ({len(files)} files, .zip)", zip_bytes(files),
                       "hindi_analysis.zip", mime="application/zip", type="primary", icon=":material/download:")
    st.caption("One ZIP with the sentences, word tokens, frequency lists (clean and raw), coverage table, "
               "noise categories, sentence lengths, spelling variants, the original and cleaned input, "
               "and the full report as JSON.")
    st.subheader("Individual files")
    labels = {"sentences.txt": "Sentences, one per line", "sentences_tokenized.txt": "Word tokens per sentence",
              "frequency.tsv": "Frequency list (clean)", "frequency_raw.tsv": "Frequency list (raw)",
              "coverage.tsv": "Coverage table", "noise_categories.tsv": "What cleaning removed",
              "sentence_lengths.tsv": "Sentence lengths", "spelling_variants.tsv": "Spelling variants",
              "report.json": "Full report (JSON)", "input_cleaned.txt": "Cleaned input text"}
    cols = st.columns(2)
    for i, (name, label) in enumerate(labels.items()):
        cols[i % 2].download_button(f"{label} — {name}", files[name], name, key=f"dl-{name}",
                                    width="stretch")
