import io
import zipfile

from hindi_corpus import analyze_text
from hindi_corpus.export import export_files, zip_bytes

TEXT = "यह पहला वाक्य है। यह दूसरा वाक्य है।\nhindustantimes.com\nफ़िल्म और फिल्म देखी।\n"


def test_export_files_and_zip():
    r = analyze_text(TEXT)
    files = export_files(r, TEXT)
    for name in ("sentences.txt", "sentences_tokenized.txt", "frequency.tsv", "frequency_raw.tsv", "coverage.tsv",
                 "noise_categories.tsv", "sentence_lengths.tsv", "spelling_variants.tsv", "report.json",
                 "input_original.txt", "input_cleaned.txt", "README.txt"):
        assert name in files
    assert files["sentences.txt"].splitlines() == r.sentences
    assert "फ़िल्म" in files["spelling_variants.tsv"]
    z = zipfile.ZipFile(io.BytesIO(zip_bytes(files)))
    assert sorted(z.namelist()) == sorted(f"hindi_analysis/{n}" for n in files)
    assert z.read("hindi_analysis/sentences.txt").decode("utf-8") == files["sentences.txt"]
