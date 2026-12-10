"""Orthographic features (content-free) and orthographic normalisation for Hindi.

Features count *how* a text is written, not *what* it says: nukta use, chandrabindu vs anusvara,
nasal consonant clusters vs anusvara, य-श्रुति spellings, sentence terminators, spacing around
punctuation, invisible characters, digit script, quote and dash styles, Unicode encoding choices.
Every feature is a rate (per 1,000 Devanagari letters or a share between two variants), so
it does not depend on document length or topic words.
"""
from __future__ import annotations

import re
import unicodedata

import numpy as np

DEV_LETTER = re.compile(r"[\u0900-\u0963\u0971-\u097F]")
PRECOMPOSED_NUKTA = "\u0958\u0959\u095a\u095b\u095c\u095d\u095e\u095f"   # क़ ख़ ग़ ज़ ड़ ढ़ फ़ य़ as single code points
NUKTA = "\u093c"
# letters whose nukta is optional in modern Hindi (loanword sounds); ड़ ढ़ are obligatory, kept apart
OPTIONAL_NUKTA_BASES = "कखगजफ"

FEATURE_GROUPS = {
    "nukta": ["nukta_optional_rate", "nukta_obligatory_rate", "nukta_share_ja", "nukta_share_pha", "nukta_share_ka_kha_ga"],
    "nasal": ["chandrabindu_rate", "anusvara_rate", "chandrabindu_share", "nasal_cluster_rate", "nasal_cluster_share"],
    "ya_shruti": ["yi_share", "ye_final_share", "candra_o_rate"],
    "punctuation": ["danda_per_sent", "fullstop_per_sent", "danda_share", "space_before_danda_share", "pipe_rate",
                    "comma_rate", "question_rate", "exclaim_rate", "colon_rate", "ellipsis_rate", "hyphen_rate",
                    "no_space_after_term_share"],
    "quotes_dashes": ["straight_dquote_rate", "curly_dquote_rate", "single_quote_rate", "dash_rate"],
    "encoding": ["zwj_rate", "zwnj_rate", "nbsp_rate", "precomposed_nukta_share", "devanagari_digit_share", "latin_letter_rate"],
}
FEATURES = [f for g in FEATURE_GROUPS.values() for f in g]


def _share(a, b):
    return a / (a + b) if (a + b) else -1.0      # -1 = phenomenon absent in this text


def features(raw: str) -> np.ndarray:
    """Content-free orthographic feature vector for one raw (un-normalised) text."""
    t = raw
    n_letters = max(1, len(DEV_LETTER.findall(t)))
    per_k = lambda c: 1000.0 * c / n_letters  # noqa: E731
    pre = sum(t.count(ch) for ch in PRECOMPOSED_NUKTA)
    d = unicodedata.normalize("NFD", t)            # decompose so both encodings are counted the same way
    nukta_opt = len(re.findall(f"[{OPTIONAL_NUKTA_BASES}]{NUKTA}", d))
    nukta_obl = len(re.findall(f"[डढ]{NUKTA}", d))
    share = lambda base: _share(len(re.findall(f"{base}{NUKTA}", d)), len(re.findall(f"{base}(?!{NUKTA})", d)))  # noqa: E731
    kkg = _share(len(re.findall(f"[कखग]{NUKTA}", d)), len(re.findall(f"[कखग](?!{NUKTA})", d)))
    cb, an = d.count("\u0901"), d.count("\u0902")
    nasal_cl = len(re.findall("[ङञणनम]\u094d[कखगघचछजझटठडढतथदधपफबभ]", d))
    yi, ii = len(re.findall("यी", d)), len(re.findall("(?<=[\u093e\u093f-\u094c\u0900-\u0903क-ह])ई", d))
    ye_f = len(re.findall("(?<=[\u0915-\u0939\u093e-\u094c])ये(?=\\s|[।.,?!]|$)", d)); e_f = len(re.findall("(?<=[\u0915-\u0939\u093e-\u094c])ए(?=\\s|[।.,?!]|$)", d))
    danda, fstop = t.count("।"), len(re.findall(r"(?<=[\u0900-\u097F])\.(?=\s|$|[\"'”’)])", t))
    terms = max(1, danda + fstop + t.count("?") + t.count("!"))
    sp_danda = len(re.findall(r"\s।", t))
    nospace = len(re.findall(r"[।?!](?=[\u0900-\u097F])", t))
    v = {
        "nukta_optional_rate": per_k(nukta_opt), "nukta_obligatory_rate": per_k(nukta_obl),
        "nukta_share_ja": share("ज"), "nukta_share_pha": share("फ"), "nukta_share_ka_kha_ga": kkg,
        "chandrabindu_rate": per_k(cb), "anusvara_rate": per_k(an), "chandrabindu_share": _share(cb, an),
        "nasal_cluster_rate": per_k(nasal_cl), "nasal_cluster_share": _share(nasal_cl, an),
        "yi_share": _share(yi, ii), "ye_final_share": _share(ye_f, e_f), "candra_o_rate": per_k(d.count("\u0949")),
        "danda_per_sent": danda / terms, "fullstop_per_sent": fstop / terms, "danda_share": _share(danda, fstop),
        "space_before_danda_share": _share(sp_danda, max(0, danda - sp_danda)), "pipe_rate": per_k(t.count("|")),
        "comma_rate": per_k(t.count(",")), "question_rate": per_k(t.count("?")), "exclaim_rate": per_k(t.count("!")),
        "colon_rate": per_k(t.count(":")), "ellipsis_rate": per_k(t.count("...") + t.count("…")),
        "hyphen_rate": per_k(t.count("-")), "no_space_after_term_share": nospace / terms,
        "straight_dquote_rate": per_k(t.count('"')), "curly_dquote_rate": per_k(t.count("“") + t.count("”")),
        "single_quote_rate": per_k(t.count("'") + t.count("‘") + t.count("’")),
        "dash_rate": per_k(t.count("–") + t.count("—")),
        "zwj_rate": per_k(t.count("\u200d")), "zwnj_rate": per_k(t.count("\u200c")), "nbsp_rate": per_k(t.count("\u00a0")),
        "precomposed_nukta_share": _share(pre, len(re.findall(NUKTA, t))),
        "devanagari_digit_share": _share(len(re.findall("[०-९]", t)), len(re.findall("[0-9]", t))),
        "latin_letter_rate": per_k(len(re.findall("[A-Za-z]", t))),
    }
    return np.array([v[f] for f in FEATURES], dtype=np.float32)


# ---------------------------------------------------------------- normalisation (the "fix")
def normalize_orthography(t: str) -> str:
    """Remove publisher spelling and punctuation conventions so that every source looks alike."""
    t = unicodedata.normalize("NFC", t)
    t = re.sub("[\u200b-\u200f\u2060\ufeff\u00ad]", "", t)
    t = re.sub("[\u00a0\u2000-\u200a\u202f]", " ", t)
    t = unicodedata.normalize("NFD", t)
    t = re.sub(f"([{OPTIONAL_NUKTA_BASES}]){NUKTA}", r"\1", t)          # optional nukta off (ड़ ढ़ kept)
    t = t.replace("\u0901", "\u0902")                                     # chandrabindu -> anusvara
    t = re.sub("[ङञणनम]\u094d(?=[कखगघचछजझटठडढतथदधपफबभ])", "\u0902", t)   # हिन्दी -> हिंदी (stops only: not उन्होंने, जन्म)
    t = t.replace("यी", "ई")
    t = re.sub("(?<=[\u0915-\u0939\u093e-\u094c])ये(?=\\s|[।.,?!\"']|$)", "ए", t)   # गये/लिये -> गए/लिए, not the word ये
    t = unicodedata.normalize("NFC", t)
    t = t.translate(str.maketrans("०१२३४५६७८९", "0123456789"))
    t = re.sub(r"[“”„«»]", '"', t); t = re.sub(r"[‘’]", "'", t); t = re.sub(r"[–—]", "-", t).replace("…", "...")
    t = re.sub(r"\s*\|\s*", "। ", t)
    t = re.sub(r"(?<=[\u0900-\u097F])\s*\.(?=\s|$|[\"')])", "।", t)    # Latin full stop as terminator -> danda
    t = re.sub(r"\s+([।?!,])", r"\1", t)
    t = re.sub(r"([।?!])(?=[\u0900-\u097F])", r"\1 ", t)
    return re.sub(r"[ \t]{2,}", " ", t).strip()


PUBLISHER_NAMES = ["बीबीसी", "आज तक", "आजतक", "वनइंडिया", "एशियानेट", "बूम", "भास्कर", "दैनिक भास्कर", "विश्वास न्यूज़",
                   "विश्वास न्यूज", "BBC", "Aaj Tak", "AajTak", "Oneindia", "OneIndia", "Asianet", "BOOM", "Boom", "Bhaskar"]


def mask_publisher(t: str) -> str:
    """Remove self-references to the publisher and URLs (content cues that give away the source)."""
    t = re.sub(r"https?://\S+|www\.\S+|\S+\.(com|in)\S*", " ", t)
    for n in sorted(PUBLISHER_NAMES, key=len, reverse=True):
        t = t.replace(n, " ")
    return re.sub(r" {2,}", " ", t)
