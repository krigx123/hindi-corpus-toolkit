# Hindi Corpus Toolkit: web app

A research front end for both phases of the project, told as two chapters drawn as two railway lines. The top bar names the chapters; inside a chapter, a strip under the bar shows its stations in order, and every station ends with a link to the next.

| Chapter | Screen | Path | What it does |
| --- | --- | --- | --- |
| | Overview | `/` | The project as one route, from the Phase 1 corpus to the Phase 2 finding, with an evidence table that links every headline number to its raw JSON file. |
| Phase 1: the corpus | Corpus | `/corpus` | The six sources (genre, format, licence, documents, raw → clean tokens), format checks on every source file, a waterfall from 22.4 M raw tokens to 18.4 M words, and what a whitespace split calls a "word". |
| | Cleaning lab | `/cleaning` | Each cleaning rule as a switch, with its count of changes and an akshara-level before/after; hidden characters shown as tags; why है। and है differ; raw-token kinds for your text against the corpus. |
| | Sentences | `/sentences` | Every possible sentence break marked; select one to see the rule that decided it. Our splitter beside the naive split, a gallery of tricky cases, the treebank evaluation and real error cases. |
| | Vocabulary | `/vocabulary` | A coverage curve you can drag (or move with the keyboard); a lookup over all 228,252 word types (rank, share, aksharas, code points, other spellings); Zipf and Heaps; your text against the corpus. |
| | Lengths and variants | `/lengths` | Sentence length by source (news against fiction), word length in aksharas against code points with a word broken into both, and the spelling-variant groups in the lens's convention colours, leading into Phase 2. |
| | Analyze your text | `/analyze` | The one-stop tool: everything above on your own text, with a link from each result to the station that explains it, and a ZIP of every output. |
| Phase 2: the finding | Orthography lens | `/lens` | Hindi news text with each spelling and punctuation convention highlighted in place, the predicted publisher and the features behind it, normalisation as a diff, and how the prediction firms up as more text is added. |
| | Shortcut audit | `/audit` | Content-blind probes, de-styled and de-genred results, leave-one-publisher-out, BBC false alarms, and a live detector. |
| | Methods and data | `/methods` | Sources and licences, the Phase 1 method (collection, format checks, cleaning rules, words, aksharas, sentences, limitations), the Phase 2 datasets and tests, variance and reproduction. |

The code is in two parts:

- **`web/api/`**: a FastAPI app that wraps the existing code (`hindi_corpus` and `phase2/scripts/ortho.py`). It does not reimplement any NLP.
- **`web/app/`**: Vite, React and TypeScript. The fonts are bundled, so the app works offline.

## Start it on Windows (PowerShell)

You need:

- **Python 3.13.** Python 3.14 cannot install gensim, which the Phase 2 pipeline needs.
- **Node.js 20 or newer (LTS)**, from https://nodejs.org.
- **Git.**

Run every command from the repository root.

### First time only

Check whether the project environment already exists:

```powershell
Test-Path $HOME\.venvs\nlp\Scripts\python.exe
```

If that prints `False`, create it with uv. uv downloads its own Python 3.13, so this works even if only Python 3.14 is installed:

```powershell
python -m pip install uv
```

```powershell
python -m uv venv --python 3.13 $HOME\.venvs\nlp
```

Install the Python packages into it. Do this before activating, so `python` is still your system Python, which has uv (a uv environment has no pip of its own):

```powershell
python -m uv pip install --python $HOME\.venvs\nlp -r web/requirements.txt -r web/requirements-models.txt
```

Activate it:

```powershell
& $HOME\.venvs\nlp\Scripts\Activate.ps1
```

Build the datasets and export the models. This takes about 10 minutes and downloads about 250 MB:

```powershell
python web/dev.py --setup-models
```

### Every time

Activate the environment:

```powershell
& $HOME\.venvs\nlp\Scripts\Activate.ps1
```

Start the app:

```powershell
python web/dev.py
```

This starts the API on http://127.0.0.1:8000 and the app on http://127.0.0.1:5173, and opens a browser.
The first run also installs the npm packages. Press Ctrl+C to stop both.

### For the viva, or with no network

```powershell
python web/dev.py --serve
```

This builds the app once, then serves everything from the API on http://127.0.0.1:8000. It uses one port, needs no Vite and works offline.

On a projector in a lit room, set **Theme: Light** with the button in the top bar. It cycles Auto, Light and Dark and remembers the choice.

### Other options

| Command | What it does |
| --- | --- |
| `python web/dev.py --check` | Checks Python, the packages, Node and the models, then exits. |
| `python web/dev.py --install` | Installs `web/requirements.txt` into the Python you run it with. |
| `python web/dev.py --api-port 8001 --app-port 5174` | Uses other ports. |
| `python web/dev.py --no-browser` | Starts without opening a browser. |

On macOS or Linux the commands are the same. Activate the environment with `source ~/.venvs/nlp/bin/activate`.

## Models

The Phase 2 scripts do not save their models. `phase2/scripts/16_export_models.py` retrains the models the app uses, on the same training splits, and saves them to `phase2/models/`. That folder is gitignored, so every new clone has to run `--setup-models` once.

| Model | Used by | Check |
| --- | --- | --- |
| `publisher_gbm.joblib`: gradient boosting on the 35 orthographic features | Orthography lens | Test accuracy must match `part1_fingerprint.json` (94.3%). |
| `fakenews_tfidf.joblib`: word TF-IDF and logistic regression | Shortcut audit, "Try the detector" (as written) | Trained on text with publisher names and links masked, as in the genre probe. |
| `fakenews_tfidf_destyled.joblib`: the same detector on de-styled text | "Try the detector" (spelling normalised) | Test scores must match level L1 of `part2_shortcut_audit.json` (97.9%). |
| `detector_samples.json` | "Try the detector" sample list | Genuine BBC articles flagged as fake, and labelled benchmark test articles, 150–650 words. |

`--setup-models` runs these steps, and skips any whose output already exists:

1. Run `hindi-corpus build` into `phase2/corpus/`.
2. Run `phase2/scripts/10_build_data.py` to make `phase2/data/*.tsv`.
3. Run `16_export_models.py`.

Without the models, the app still starts. Analyze and every results chart work, and the lens and the detector explain how to create the models.

If you exported the models before December 2026, run `python web/dev.py --setup-models` again to add the de-styled detector and the samples. It takes about a minute, because the splits already exist. Until then, the detector box falls back to headlines and says so.

Once `--setup-models` has built `phase2/data/publishers.tsv`, the lens's sample list starts with 18 articles from the Phase 2 test split (three per publisher, never trained on), and the prediction plate shows the true publisher next to the guess.

## Tests

API tests run with pytest, from the repository root:

```powershell
python -m pytest web/api/tests
```

The browser smoke test is a Playwright test. It pastes sample text into every screen and fails on any console error. It uses a fresh port and starts the API and app itself.

Install the browser once:

```powershell
cd web/app
npx playwright install chromium
```

Run the test:

```powershell
npm run test:e2e
```

The repository's existing suite still runs with plain `pytest` from the root.

## API

| Route | Input | Returns |
| --- | --- | --- |
| `POST /api/analyze` | `{text, presegmented?, dedup?}` | Phase 1 analysis from `hindi_corpus.analyze_text`, trimmed for display. |
| `POST /api/export` | Same as `/api/analyze` | ZIP of every table and figure, from `hindi_corpus.export`. |
| `POST /api/orthography` | `{text}` | Text segments with marks at akshara boundaries, counts, the 35 features, normalised text, a cluster diff, and the predicted publisher with probabilities and drivers. |
| `POST /api/detect` | `{text}` | Fake-news verdict on raw and normalised text, with the words that pushed it each way. |
| `GET /api/results` | | The `phase2/results/*.json` files, `data_log.json`, the Phase 1 corpus summary and the model status. |
| `GET /api/samples`, `/api/samples/{id}`, `/api/samples-articles` | | Sample texts from `data/`. |
| `POST /api/phase1/clean` | `{text, enabled?: [step keys]}` | Every cleaning step on every line (`hindi_corpus.normalize.clean_steps`): counts, akshara diffs, hidden characters, line status, raw-token kinds. |
| `GET /api/phase1/rules`, `/api/phase1/clean-rules` | | The cleaning steps, sentence rules, abbreviations, initials and build thresholds, as `hindi_corpus` defines them. |
| `POST /api/phase1/segment` | `{text, clean?}` | Sentences with every boundary decision and its rule (`segment_explained`), and the naive split. |
| `GET /api/phase1/vocab/search?q=` | | Word types of the corpus, ranked. |
| `GET /api/phase1/vocab/word/{word}` | | Rank, frequency, share, cumulative coverage, aksharas, code points and other spellings. |
| `GET /api/phase1/vocab/coverage?n=` or `?share=` | | Exact coverage of the top-n words, or the n a coverage share needs. |
| `POST /api/phase1/vocab/compare` | `{text}` | Your text against the corpus: coverage by top-N words, words the corpus never saw. |
| `GET /api/phase1/aksharas/{word}` | | A word split into aksharas and code points. |

Interactive docs are at http://127.0.0.1:8000/docs while the API runs.

## Layout

```
web/
  dev.py                 one command to start everything
  requirements*.txt      Python packages
  api/                   FastAPI app (main.py, phase1.py, orthography.py, paths.py, data/, scripts/, tests/)
  app/                   Vite + React + TypeScript (src/pages, src/charts, src/components, tests/)
  screenshots/           final screenshots at 1440 px and 390 px, light and dark (phase1/ for the Phase 1 stations)
```

`web/api/data/` holds the Phase 1 snapshot, because the ~1 GB corpus build is not in the repository:

- `phase1_corpus.json` (63 kB): sources, format checks, the token funnel, noise kinds, coverage curves, Zipf and Heaps points, lengths per source, variant groups, the segmenter evaluation and error cases.
- `phase1_vocab.tsv.gz` (1.2 MB): every clean word type with its frequency.

To regenerate both after a corpus build (`python web/dev.py --setup-models` builds the corpus), run:

```powershell
python web/api/scripts/snapshot_phase1.py
```
