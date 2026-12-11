import collections

from hindi_corpus import aksharas, analyze_text, canonical, clean_paragraph, coverage_table, segment, words
from hindi_corpus.analyze import classify_raw_token
from hindi_corpus.segment import is_unpunctuated, naive_segment


def test_clean_removes_zero_width_and_urls():
    s = clean_paragraph("पोस्‍ट देखें https://example.com/x @ANI है।विश्वास")
    assert "‍" not in s and "http" not in s and "@ANI" not in s
    assert "पोस्ट" in s and "है। विश्वास" in s


def test_clean_pipe_and_space_before_danda():
    assert clean_paragraph("यह ठीक है | वह गया ।") == "यह ठीक है। वह गया।"


def test_words_excludes_numbers_latin_punct_and_keeps_hyphen_compounds():
    assert words("BJP ने 2021 में अलग-अलग १२ सीटें, जीतीं।") == ["ने", "में", "अलग-अलग", "सीटें", "जीतीं"]


def test_words_drops_fragments_starting_with_signs():
    assert words("ं राम") == ["राम"]


def test_aksharas():
    assert aksharas("हिन्दी") == 2
    assert aksharas("स्त्री") == 1
    assert aksharas("किया") == 2
    assert aksharas("ज़िंदगी") == 3


def test_segment_danda_and_full_stop():
    assert segment("यह एक वाक्य है। यह दूसरा है. तीसरा क्या है?") == [
        "यह एक वाक्य है।", "यह दूसरा है.", "तीसरा क्या है?"]


def test_segment_abbreviations_initials_decimals():
    p = "डॉ. राम ने कहा. एस. के. सिंह आए. उन्हें 3.5 करोड़ मिले."
    assert segment(p) == ["डॉ. राम ने कहा.", "एस. के. सिंह आए.", "उन्हें 3.5 करोड़ मिले."]


def test_segment_keeps_closing_quote():
    assert segment('उन्होंने कहा, "यह गलत है।" फिर वे चले गए।') == [
        'उन्होंने कहा, "यह गलत है।"', "फिर वे चले गए।"]


def test_naive_baseline_breaks_on_abbreviation():
    assert len(naive_segment("डॉ. राम आए।")) == 2


def test_unpunctuated_detection():
    long = " ".join(["राम"] * 45)
    assert is_unpunctuated(long)
    assert not is_unpunctuated(long + "।")


def test_coverage_table():
    c = collections.Counter({"a": 50, "b": 30, "c": 20})
    rows = {r["coverage_pct"]: r["types_needed"] for r in coverage_table(c)}
    assert rows[50] == 1 and rows[80] == 2 and rows[100] == 3


def test_canonical_spelling():
    assert canonical("हिन्दी") == canonical("हिंदी")
    assert canonical("यहाँ") == canonical("यहां")
    assert canonical("गयी") == canonical("गई")
    assert canonical("फ़िल्म") == canonical("फिल्म")


def test_classify_raw_token():
    assert classify_raw_token("है।") == "punct_attached"
    assert classify_raw_token("2021") == "number"
    assert classify_raw_token("BJP") == "latin_word"
    assert classify_raw_token("पोस्‍ट") == "invisible_chars"
    assert classify_raw_token("राम") == "devanagari_word"


def test_analyze_text_end_to_end():
    text = "यह पहला वाक्य है। यह दूसरा वाक्य है।\nयह पहला वाक्य है। यह दूसरा वाक्य है।\nThis is English only.\n"
    r = analyze_text(text)
    assert r.cleaning.dropped_duplicate == 1
    assert r.cleaning.dropped_not_hindi == 1
    assert len(r.sentences) == 2
    assert r.clean.tokens == 8 and r.clean.types == 5
    assert r.raw.tokens > r.clean.tokens


def test_presegmented():
    r = analyze_text("एक वाक्य बिना विराम\nदूसरा वाक्य", presegmented=True)
    assert r.sentences == ["एक वाक्य बिना विराम", "दूसरा वाक्य"]


def test_canonical_nasal_rule_only_before_stops():
    # nasal cluster -> anusvara only before a stop consonant (क-भ), as in phase2 ortho.py
    assert canonical("सम्बन्ध") == canonical("संबंध")
    assert canonical("उन्होंने") == "उन्होंने"      # न् before ह: left alone
    assert canonical("जन्म") == "जन्म"              # न् before म: left alone
    assert canonical("अन्य") == "अन्य"              # न् before य: left alone
    assert canonical("उन्होंने") != canonical("उंहोंने")


def test_canonical_ye_rule_needs_a_preceding_letter():
    assert canonical("गये") == canonical("गए")
    assert canonical("लिये") == canonical("लिए")
    assert canonical("गयें") == canonical("गएं")
    assert canonical("ये") == "ये"                  # the word ये ('these') is never merged with ए
    assert canonical("ये") != canonical("ए")


def test_variant_groups_do_not_merge_ye_and_e():
    import collections
    from hindi_corpus.variants import variant_groups
    groups = variant_groups(collections.Counter({"ये": 50, "ए": 20, "गये": 5, "गए": 9, "उन्होंने": 7, "उंहोंने": 1}))
    flat = [sorted(w for w, _ in g) for g in groups]
    assert sorted(["गए", "गये"]) in flat
    assert not any("ये" in g and "ए" in g for g in flat)
    assert not any("उन्होंने" in g for g in flat)


TRICKY = [
    "डॉ. राम ने कहा कि वह कल आएंगे। फिर वे चले गए.",
    "एस. के. सिंह ने 3.5 करोड़ रुपये दिए। क्या यह सही है?",
    'उन्होंने कहा, "हम जीतेंगे!" और सभा समाप्त हुई।',
    "यह बात... फिर कभी। ठीक है | आगे बढ़ते हैं",
    "प्रधानमंत्री आज दिल्ली में बैठक करेंगे",
    "Dr. Singh और U.S. के अधिकारी 2.5 घंटे बात करते रहे। अंत में समझौता हुआ!",
    "डॉ. एस. के. सिंह ने 3.5 करोड़ दिए।",
]


def test_segment_explained_matches_reference_segmenter():
    import pathlib
    from hindi_corpus import clean_paragraph
    from hindi_corpus.segment import segment_explained
    import segment_reference as ref
    paras = list(TRICKY)
    for f in pathlib.Path(__file__).resolve().parent.parent.joinpath("data").glob("*.txt"):
        paras += [clean_paragraph(l) for l in f.read_text(encoding="utf-8").splitlines() if l.strip()]
    assert len(paras) > 100
    for p in paras:
        new_sents, decisions = segment_explained(p)
        assert new_sents == ref.segment(p) == segment(p)
        # every boundary decision sits on a real token of the paragraph
        for d in decisions:
            assert p[d["start"]:d["end"]] == d["token"]
        assert sum(d["boundary"] for d in decisions) in (len(new_sents), len(new_sents) - 1)


def test_segment_explained_reasons():
    from hindi_corpus.segment import segment_explained
    _, ds = segment_explained("डॉ. राम और Dr. Singh ने 3.5 करोड़ दिए... फिर? हाँ!")
    rules = {d["token"]: (d["boundary"], d["rule"]) for d in ds}
    assert rules["डॉ."] == (False, "abbreviation")
    assert rules["Dr."] == (False, "latin_abbreviation")
    assert rules["दिए..."] == (False, "ellipsis")
    assert rules["फिर?"] == (True, "question")
    assert rules["हाँ!"] == (True, "exclamation")
    assert rules["3.5"] == (False, None)


def test_clean_steps_match_reference_cleaner():
    import pathlib
    from hindi_corpus.normalize import CLEAN_STEPS, clean_steps
    import normalize_reference as ref
    lines = ["यह | वह है।विश्वास", "पोस्‍ट देखें https://t.co/x @user #टैग", "&quot;नमस्ते&quot; <b>राम</b> ॥ अंत||",
             "होम फ़िल्म समीक्षा अच्छी फ़िल्म...., है ।", "“उद्धरण” – और — अंत…", "﻿हिन्दी​  शब्द"]
    for f in pathlib.Path(__file__).resolve().parent.parent.joinpath("data").glob("*.txt"):
        lines += [l for l in f.read_text(encoding="utf-8").splitlines() if l.strip()]
    for l in lines:
        out, steps = clean_steps(l)
        assert out == ref.clean_paragraph(l) == clean_paragraph(l)
        assert [s["key"] for s in steps] == [k for k, *_ in CLEAN_STEPS]
        assert steps[0]["before"] == l and steps[-1]["after"] == out


def test_clean_steps_can_switch_rules_off():
    from hindi_corpus.normalize import clean_steps
    out, steps = clean_steps("यह | वह", enabled={"collapse"})
    assert "|" in out
    out, steps = clean_steps("पो‍स्ट", enabled={"invisible"})
    assert out == "पोस्ट" and steps[1]["changes"] == 1


def test_split_aksharas_matches_aksharas_count():
    from hindi_corpus.tokenize import split_aksharas
    for w in ["फ़िल्म", "हिन्दी", "यहाँ", "क्षत्रिय", "पोस्‍ट", "स्त्री", "उन्होंने", "अलग-अलग", "श्रृंखला"]:
        parts = split_aksharas(w)
        assert "".join(parts) == w
        assert len(parts) == aksharas(w)


def test_clean_step_counts():
    from hindi_corpus.normalize import clean_steps
    _, steps = clean_steps("क ख ग घ‍ “उ” — अंत…")
    c = {s["key"]: s["changes"] for s in steps}
    assert c["spaces"] == 2           # one NBSP, one thin space; plain spaces are not counted
    assert c["invisible"] == 1
    assert c["quotes_dashes"] == 4    # two curly quotes, an em dash, an ellipsis
