# Hindi Corpus Toolkit

Build, clean, segment and analyse Hindi text corpora — type-token analysis, coverage, Zipf and Heaps
curves, sentence segmentation, sentence- and word-length statistics, spelling-variant detection —
as a Python library, a command-line tool and a web app.

Built for Phase 1 of our NLP Experiential Learning project (language: **Hindi**). The same code
rebuilds our full corpus: **18.4 M words, 228 k word types, 1.12 M sentences** from six public sources.

![Web app: coverage tab](docs/img/app_coverage.png)

## Quick start

```bash
git clone https://github.com/krigx123/hindi-corpus-toolkit.git
cd hindi-corpus-toolkit
pip install -e ".[app]"          # library + CLI + web app
hindi-corpus app                 # opens http://localhost:8501
```

In the app, pick a sample, paste text or upload a `.txt` file (one paragraph per line). Tabs show
coverage, the frequency list and Zipf plot, what cleaning removed (raw vs clean), the segmented
sentences, length distributions, spelling variants and vocabulary growth. The Downloads tab has a
**Download all** button that saves every output (12 files) as one ZIP, plus each file separately.

## Command line

```bash
hindi-corpus analyze data/sample_web_news.txt              # summary table: raw vs clean, coverage, lengths
hindi-corpus analyze my.txt --json report.json             # full report as JSON
hindi-corpus analyze data/sample_treebank.txt --presegmented
hindi-corpus segment my.txt -o sentences.txt               # clean + one sentence per line
hindi-corpus clean my.txt -o clean.txt
hindi-corpus tokenize sentences.txt -o tokens.txt          # Devanagari words, space separated
hindi-corpus build --out corpus_build                      # rebuild the full Phase-1 corpus (needs ".[build]", git, ~2 GB RAM)
```

## Library

```python
from hindi_corpus import analyze_text, clean_paragraph, segment, words, aksharas

segment(clean_paragraph("डॉ. राम ने कहा. एस. के. सिंह आए। क्या वे रुके?"))
# ['डॉ. राम ने कहा.', 'एस. के. सिंह आए।', 'क्या वे रुके?']
words("BJP ने 2021 में अलग-अलग सीटें जीतीं।")   # ['ने', 'में', 'अलग-अलग', 'सीटें', 'जीतीं']
aksharas("हिन्दी")                              # 2

r = analyze_text(open("my.txt", encoding="utf-8").read())
r.clean.tokens, r.clean.types, r.clean.coverage, r.sentence_lengths
```

## What the pipeline does

| Step | Rule |
| --- | --- |
| Normalise | Unicode NFC; delete zero-width joiner/non-joiner, ZWSP, BOM, soft hyphen; unify quotes, dashes, spaces; decode HTML |
| Remove noise | URLs, e-mails, @handles, #hashtags; site breadcrumbs; `\|` used as danda → `।` |
| Fix spacing | add the missing space after `।`/`?`/`!` (`है।विश्वास` → `है। विश्वास`), remove the space before it |
| Filter | drop lines that are mostly Latin or another script, and lines with words of 16+ aksharas (lost spaces) |
| De-duplicate | exact and near-duplicate documents, boilerplate paragraphs (short, repeated 5+ times), repeated sentences |
| Words | maximal Devanagari runs; hyphenated compounds kept; numbers, English and punctuation excluded |
| Sentences | split after `। ॥ ? !` and after `.` unless decimal, ellipsis, abbreviation (`डॉ.`, `प्रो.`, `ई.पू.`) or initial (`एस. के.`) |

The sentence splitter scores **F1 0.990** on the gold sentences of the Hindi Dependency Treebank
(naive split on every punctuation mark: 0.910).

## Phase-1 results (full corpus)

| | Raw text (whitespace tokens) | Clean corpus (words) |
| --- | --- | --- |
| Tokens | 22,437,540 | 18,389,223 |
| Types | 386,868 | 228,252 |
| Types for 50 / 90 / 95 / 99 % coverage | 204 / 10,207 / 27,214 / 170,423 | 154 / 7,446 / 17,511 / 82,003 |
| Zipf slope (ranks 10–10k) | −1.15 | −1.17 |
| Heaps' law | V ≈ 8.1·N^0.64 | V ≈ 11.1·N^0.60 |
| Sentences | | 1,117,936 (mean 15.6 words, median 13) |
| Word length (running words) | | 2.2 aksharas / 3.8 code points |

More in [docs/RESULTS.md](docs/RESULTS.md).

| Coverage | Sentence length by source |
| --- | --- |
| ![coverage](docs/img/coverage.png) | ![sentence length](docs/img/sentence_length_by_source.png) |

## Sources used by `hindi-corpus build`

| Id | Source | Licence |
| --- | --- | --- |
| `literature` | [Hindi Aesthetics Corpus](https://github.com/gayatrivenugopal/Hindi-Aesthetics-Corpus) — 1,043 novels and stories | see repo |
| `bbc_news` | [BBC Hindi News Dataset](https://github.com/AadiSrivastava05/BBC-Hindi-News-Dataset-with-web-scraping-script) | MIT |
| `oneindia_boom` | [Hindi Fake News Detection Dataset](https://github.com/BSAkash/Hindi-Fake-News-Detection-Dataset) | MIT |
| `bhaskar_news` | [Multi-label Hindi news](https://github.com/virajparmaj/Multi-Label-Classification-of-Hindi-News-Articles) | see repo |
| `movie_reviews` | [Hindi-Text-Corpus](https://github.com/Aryan-Verma/Hindi-Text-Corpus) | see repo |
| `hdtb_treebank` | [UD_Hindi-HDTB](https://github.com/UniversalDependencies/UD_Hindi-HDTB) | CC BY-NC-SA 4.0 |

The corpus itself is not committed (about 500 MB, and the sources carry their own licences); `build`
downloads only the files it needs (sparse clones) and regenerates everything.

## Repository layout

```
src/hindi_corpus/      normalize.py  tokenize.py  segment.py  stats.py  variants.py  analyze.py  cli.py  app.py
src/hindi_corpus/pipeline/   sources.py (download + extract)  build.py (clean, dedup, segment, analyse, evaluate)
app/streamlit_app.py   entry point for `streamlit run` / Streamlit Community Cloud
data/                  small sample files (see data/README.md)
tests/                 pytest suite (library, CLI, web app)
docs/                  results and figures
```

## Deploying the app

On [Streamlit Community Cloud](https://share.streamlit.io): New app → this repository → main file
`app/streamlit_app.py`. `requirements.txt` already lists the app's dependencies.

## Development

```bash
pip install -e ".[dev,app,build]"
pytest
```

## Phase 2: orthographic shortcuts

[`phase2/`](phase2/) asks whether Hindi text classifiers read the news or the newsroom: spelling and
punctuation alone identify the publisher with 94.3% accuracy, and a Hindi fake-news benchmark turns out to be
solvable by style and genre cues. See [phase2/README.md](phase2/README.md).

## Web app

[`web/`](web/) holds a research front end for both phases: a FastAPI wrapper around this library and
`phase2/scripts/ortho.py`, and a React app told as two chapters. Phase 1 walks through the corpus (Corpus,
Cleaning lab, Sentences, Vocabulary, Lengths and variants, Analyze your text); Phase 2 has the Orthography lens
and the Shortcut audit; Overview and Methods cover both. Start it with `python web/dev.py`; see
[web/README.md](web/README.md).

## Licence

Code: MIT. Sample data: see [data/README.md](data/README.md).
