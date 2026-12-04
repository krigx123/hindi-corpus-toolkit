"""Turn an AnalysisReport into downloadable files, individually or as one ZIP."""
from __future__ import annotations

import io
import json
import zipfile

from .analyze import AnalysisReport
from .normalize import clean_paragraph
from .tokenize import words


def _freq_tsv(counts) -> str:
    total = sum(counts.values()) or 1
    out, cum = ["rank\tword\tfrequency\tpct_of_text\tcumulative_pct"], 0
    for rank, (w, c) in enumerate(counts.most_common(), 1):
        cum += c
        out.append(f"{rank}\t{w}\t{c}\t{100 * c / total:.4f}\t{100 * cum / total:.3f}")
    return "\n".join(out) + "\n"


def report_dict(r: AnalysisReport) -> dict:
    return {"summary": r.summary(), "raw": r.raw.as_dict(), "clean": r.clean.as_dict(),
            "noise": r.noise, "cleaning": r.cleaning.__dict__, "sentence_lengths": r.sentence_lengths,
            "word_lengths": r.word_lengths, "word_length_means": r.word_length_means,
            "heaps": {"K": r.heaps["K"], "beta": r.heaps["beta"]}, "variants": r.variants}


def export_files(r: AnalysisReport, input_text: str | None = None) -> dict[str, str]:
    """All outputs of one analysis as {file name: text content}."""
    files = {
        "sentences.txt": "\n".join(r.sentences) + "\n",
        "sentences_tokenized.txt": "\n".join(" ".join(words(s)) for s in r.sentences) + "\n",
        "frequency.tsv": _freq_tsv(r.clean_counts),
        "frequency_raw.tsv": _freq_tsv(r.raw_counts),
        "coverage.tsv": "coverage_pct\ttypes_needed\tpct_of_vocabulary\n" + "".join(
            f"{c['coverage_pct']}\t{c['types_needed']}\t{c['pct_of_vocabulary']}\n" for c in r.clean.coverage),
        "noise_categories.tsv": "kind\ttypes\ttokens\texamples\n" + "".join(
            f"{v['label']}\t{v['types']}\t{v['tokens']}\t{' '.join(f'{w}({c})' for w, c in v['examples'])}\n"
            for v in r.noise.values()),
        "sentence_lengths.tsv": "sentence_no\twords\tsentence\n" + "".join(
            f"{i}\t{len(words(s))}\t{s}\n" for i, s in enumerate(r.sentences, 1)),
        "spelling_variants.tsv": "spellings\ttotal\n" + "".join(
            f"{' | '.join(f'{w}({c})' for w, c in g)}\t{sum(c for _, c in g)}\n" for g in r.variants),
        "report.json": json.dumps(report_dict(r), ensure_ascii=False, indent=2),
    }
    if input_text is not None:
        files["input_original.txt"] = input_text
        files["input_cleaned.txt"] = "\n".join(
            clean_paragraph(l) for l in input_text.splitlines() if l.strip()) + "\n"
    files["README.txt"] = (
        "Hindi Corpus Toolkit - analysis export\n\n"
        f"Tokens (clean): {r.clean.tokens}   Types (clean): {r.clean.types}   "
        f"Tokens (raw): {r.raw.tokens}   Types (raw): {r.raw.types}   Sentences: {len(r.sentences)}\n\n"
        + "\n".join(f"- {name}" for name in sorted(files)) + "\n"
        "\nAll files are UTF-8 text. TSV files open in Excel / Google Sheets.\n")
    return files


def zip_bytes(files: dict[str, str], folder: str = "hindi_analysis") -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, content in files.items():
            z.writestr(f"{folder}/{name}", content.encode("utf-8"))
    return buf.getvalue()
