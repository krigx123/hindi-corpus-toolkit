import os

from hindi_corpus import analyze_text
from hindi_corpus.cli import main

DATA = os.path.join(os.path.dirname(__file__), "..", "data")


def test_web_sample_cleaning_reduces_types():
    r = analyze_text(open(os.path.join(DATA, "sample_web_news.txt"), encoding="utf-8").read())
    assert r.clean.types < r.raw.types
    assert r.cleaning.invisible_chars_removed > 0
    assert r.clean.top[0][0] in {"के", "में", "की", "है"}


def test_cli_analyze_and_segment(tmp_path, capsys):
    out = tmp_path / "s.txt"
    main(["segment", os.path.join(DATA, "sample_treebank.txt"), "-o", str(out)])
    lines = out.read_text(encoding="utf-8").splitlines()
    assert len(lines) >= 590
    main(["analyze", os.path.join(DATA, "sample_treebank.txt"), "--presegmented", "--json", str(tmp_path / "r.json")])
    assert "coverage" in capsys.readouterr().out
