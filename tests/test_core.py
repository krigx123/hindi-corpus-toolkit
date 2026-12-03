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
