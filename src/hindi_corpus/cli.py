"""Command-line interface: `hindi-corpus <command>`."""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys


def _read(path: str) -> str:
    if path == "-":
        return sys.stdin.read()
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read()


def _write_lines(path: str | None, lines):
    out = open(path, "w", encoding="utf-8") if path else sys.stdout
    for l in lines:
        out.write(l + "\n")
    if path:
        out.close()


def cmd_analyze(a):
    from .analyze import analyze_text
    r = analyze_text(_read(a.file), presegmented=a.presegmented)
    print(f"{'':28}{'raw':>14}{'clean':>14}")
    for label, x, y in [("tokens", r.raw.tokens, r.clean.tokens), ("types", r.raw.types, r.clean.types),
                        ("type-token ratio", r.raw.ttr, r.clean.ttr), ("hapax legomena", r.raw.hapax, r.clean.hapax)]:
        print(f"{label:28}{x:>14,}{y:>14,}" if isinstance(x, int) else f"{label:28}{x:>14}{y:>14}")
    print("\ncoverage (clean): " + ", ".join(f"{c['coverage_pct']}%→{c['types_needed']:,}" for c in r.clean.coverage
                                            if c["coverage_pct"] in (10, 25, 50, 75, 90, 95, 99)))
    sl = r.sentence_lengths
    print(f"sentences: {sl.get('n', 0):,}  mean {sl.get('mean')} words, median {sl.get('median')}")
    print(f"word length (tokens): {r.word_length_means['tokens_aksharas']} aksharas, "
          f"{r.word_length_means['tokens_codepoints']} code points")
    print("top words: " + " ".join(f"{w}({c})" for w, c in r.clean.top[:a.top]))
    if a.json:
        rep = {"summary": r.summary(), "raw": r.raw.as_dict(), "clean": r.clean.as_dict(), "noise": r.noise,
               "cleaning": r.cleaning.__dict__, "sentence_lengths": r.sentence_lengths,
               "word_lengths": r.word_lengths, "variants": r.variants}
        with open(a.json, "w", encoding="utf-8") as f:
            json.dump(rep, f, ensure_ascii=False, indent=2)
        print(f"\nwrote {a.json}")


def cmd_clean(a):
    from .normalize import clean_paragraph
    _write_lines(a.output, (clean_paragraph(l) for l in _read(a.file).splitlines() if l.strip()))


def cmd_segment(a):
    from .normalize import clean_paragraph
    from .segment import segment
    _write_lines(a.output, (s for l in _read(a.file).splitlines() if l.strip() for s in segment(clean_paragraph(l))))


def cmd_tokenize(a):
    from .tokenize import words
    _write_lines(a.output, (" ".join(words(l)) for l in _read(a.file).splitlines() if l.strip()))


def cmd_build(a):
    from .pipeline import build, sources
    src = a.src or os.path.join(a.out, "sources")
    if not a.skip_fetch:
        sources.fetch(src)
        sources.extract_all(src, a.out)
    res = build.run(a.out)
    ev = build.evaluate_segmenter(os.path.join(a.out, "raw", "hdtb_treebank.txt"))
    with open(os.path.join(a.out, "analysis", "segmenter_eval.json"), "w") as f:
        json.dump(ev, f, indent=2)
    print(json.dumps({"pass1_tokens": res["pass1"]["tokens"], "pass1_types": res["pass1"]["types"],
                      "pass2_tokens": res["pass2"]["tokens"], "pass2_types": res["pass2"]["types"],
                      "sentences": res["segmentation"]["sentences_total"], "segmenter": ev}, indent=2))


def cmd_app(a):
    app = os.path.join(os.path.dirname(__file__), "app.py")
    sys.exit(subprocess.call([sys.executable, "-m", "streamlit", "run", app, *a.streamlit_args]))


def main(argv=None):
    p = argparse.ArgumentParser(prog="hindi-corpus", description="Build, clean, segment and analyse Hindi text.")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("analyze", help="type-token, coverage, sentence and word length analysis of a text file")
    s.add_argument("file", help="UTF-8 text, one paragraph per line ('-' for stdin)")
    s.add_argument("--presegmented", action="store_true", help="each line is already one sentence")
    s.add_argument("--json", help="write the full report as JSON")
    s.add_argument("--top", type=int, default=20)
    s.set_defaults(fn=cmd_analyze)
    for name, fn, h in [("clean", cmd_clean, "normalise and clean each line"),
                        ("segment", cmd_segment, "clean, then write one sentence per line"),
                        ("tokenize", cmd_tokenize, "write the Devanagari word tokens of each line")]:
        s = sub.add_parser(name, help=h)
        s.add_argument("file")
        s.add_argument("-o", "--output")
        s.set_defaults(fn=fn)
    s = sub.add_parser("build", help="rebuild the full Phase-1 corpus from the public sources")
    s.add_argument("--out", default="corpus_build")
    s.add_argument("--src", help="where to clone sources (default: OUT/sources)")
    s.add_argument("--skip-fetch", action="store_true", help="reuse OUT/raw/ from an earlier run")
    s.set_defaults(fn=cmd_build)
    s = sub.add_parser("app", help="launch the web app (needs the [app] extra)")
    s.add_argument("streamlit_args", nargs=argparse.REMAINDER)
    s.set_defaults(fn=cmd_app)
    a = p.parse_args(argv)
    a.fn(a)


if __name__ == "__main__":
    main()
