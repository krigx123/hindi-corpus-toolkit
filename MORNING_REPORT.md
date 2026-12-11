# Morning report: web frontend for the Hindi Corpus Toolkit

Branch: **`web-frontend`** (local commits only; **nothing has been pushed**, as you asked).

> **Read this first.** This work was done in a temporary cloud container. The commits on `web-frontend` exist only in that container until they are pushed. Ask me to push the branch (or copy the work out) before the session ends, or it is lost. The two exported models (`phase2/models/*.joblib`) are gitignored by the project, so on your Windows laptop you must create them once with `python web/dev.py --setup-models` (section 1).

## 1. How to start the app (Windows PowerShell, from the repository root)

**First time only:**

1. Check whether the project environment already exists:
   ```powershell
   Test-Path $HOME\.venvs\nlp\Scripts\python.exe
   ```
   If it prints `False`, create it with uv, which downloads its own Python 3.13 (works with only 3.14 installed):
   ```powershell
   python -m pip install uv
   ```
   ```powershell
   python -m uv venv --python 3.13 $HOME\.venvs\nlp
   ```
2. Install the Python packages into it (before activating, so your system Python's uv runs this):
   ```powershell
   python -m uv pip install --python $HOME\.venvs\nlp -r web/requirements.txt -r web/requirements-models.txt
   ```
3. Activate it:
   ```powershell
   & $HOME\.venvs\nlp\Scripts\Activate.ps1
   ```
4. Build the Phase 2 splits and export the two models. This takes about 10 minutes and downloads about 250 MB of public sources:
   ```powershell
   python web/dev.py --setup-models
   ```

**Every time:**

1. Activate the environment:
   ```powershell
   & $HOME\.venvs\nlp\Scripts\Activate.ps1
   ```
2. Start the app. Pick one:
   - **For development:** API on http://127.0.0.1:8000, app on http://127.0.0.1:5173, with live reload.
     ```powershell
     python web/dev.py
     ```
   - **For the viva:** builds once, serves everything on http://127.0.0.1:8000, works offline.
     ```powershell
     python web/dev.py --serve
     ```

Node.js 20 or newer must be installed (https://nodejs.org). The first run installs the npm packages by itself. `python web/dev.py --check` checks Python, the packages, Node and the models without starting anything. More detail is in [web/README.md](web/README.md).

**Tests:**

- API tests, 24 passing:
  ```powershell
  python -m pytest web/api/tests
  ```
- The repository's existing suite, 20 passing:
  ```powershell
  pytest
  ```
- Browser smoke test, 10 passing. Install the browser once, then run the test:
  ```powershell
  cd web/app
  npx playwright install chromium
  npm run test:e2e
  ```

## 2. What was built, screen by screen

The backend is `web/api/` (FastAPI). It wraps `hindi_corpus` and `phase2/scripts/ortho.py`; no NLP logic was rewritten. The new script `phase2/scripts/16_export_models.py` retrains and saves the publisher GBM and the word TF-IDF fake-news model. It ran here: the publisher GBM test accuracy is 94.32%, identical to `part1_fingerprint.json`.

The frontend is `web/app/` (Vite, React and TypeScript). It uses the bundled Anek Devanagari font and works offline.

Every screen has screenshots in `web/screenshots/`, named `<screen>-1440.png`, `<screen>-390.png`, `<screen>-1440-dark.png` and `<screen>-390-dark.png`.

| Screen | What it does | Screenshot |
| --- | --- | --- |
| **Overview** `/` | The project as a railway route: three grey Phase 1 stations (corpus 18.4 M words; splitter F1 0.9905; 7,446 types for 90% coverage) and three blue Phase 2 stations (94.3% fingerprint; 92.0% orthography-only probe; +1.4 to +3.2 transfer). An evidence table links each claim to its raw JSON file and to the screen that shows it. | `web/screenshots/overview-1440.png` |
| **Analyze** `/analyze` | Sample, paste or upload Hindi text. Summary table (raw vs clean) and tabs: raw vs clean (noise kinds, cleaning log, paragraph-by-paragraph diff), coverage, Zipf, vocabulary growth (Heaps), sentences (searchable), lengths, spelling variants, and downloads, including the ZIP from `hindi_corpus.export`. | `web/screenshots/analyze-1440.png` |
| **Orthography lens** `/lens` | Paste Hindi news; each convention is highlighted in place, in whole aksharas, with chips above the text to show one at a time. The prediction plate shows the publisher, its probability and, for test-split samples, the actual publisher ("AajTak · correct"). "Normalise" shows a cluster-level diff. "Replay word by word" re-reads the text in 5, 10, 25 … words, so the probability firms up against the paper's accuracy curve. Also shows "what drove the guess" (occlusion) and all 35 features. | `web/screenshots/lens-1440.png` |
| **Shortcut audit** `/audit` | Five sections: (1) content-blind probes against full detectors, with metric and test-set toggles; (2) de-styled and de-genred drops; (3) leave-one-publisher-out; (4) real BBC news flagged fake, by section; (5) a live detector that starts with the real BBC viral-survey headline, which it flags *Fake, 99.0%*, and lists the words that pushed it. | `web/screenshots/audit-1440.png` |
| **Methods and data** `/methods` | Sources and licences (with token counts), the Phase 2 datasets and splits (from `data_log.json`), how each claim was tested, run-to-run variance, the models this app uses against the paper's figures, limitations, how to reproduce, and the GitHub link. | `web/screenshots/methods-1440.png` |

**The five test words** (फ़िल्म हिन्दी यहाँ क्षत्रिय पोस्‍ट, from the lens's "Test words" button):
- the nukta is marked on फ़ि;
- the nasal cluster on न्दी;
- the chandrabindu on हाँ;
- क्षत्रिय is left whole and unmarked;
- स्‍ट is marked as a zero-width joiner with a visible "ZWJ" tag.

Normalising gives फिल्म हिंदी यहां क्षत्रिय पोस्ट. This is checked by both the API tests and the browser test.

**Numbers:** every number on screen comes from `phase2/results/*.json`, `phase2/data/data_log.json`, `web/api/data/phase1_corpus.json` (a 60 KB summary of the full Phase 1 corpus build, made by `web/api/scripts/snapshot_phase1.py`), or a live API call. None is typed in.

## 3. Decisions that matter

All of these are in [DECISIONS.md](DECISIONS.md), with the options considered.
- **Visual world (D5–D7):** an Indian Railways station board and timetable. Navy shell; station-board yellow only on the prediction plate and the active nav item; one blue for findings, grey for context. The font is Anek Devanagari (variable, bundled).
- **Highlighting (D10):** done on the server in whole aksharas, because browser grapheme clusters can split conjuncts.
- **Models (D11, D12):** rebuilt locally, not committed. The live detector is trained on publisher-masked text, as in the genre probe. Its own score (98.2%) is labelled separately from the paper's figures.
- **Number formatting (D14):** rounds the stored doubles exactly like Python (92.0%, not 92.1%). Probabilities never print 100%.
- **One command (D16):** `web/dev.py`, with `--serve` as one port and offline for the viva.
- **After the critique (D19–D21):**
  - lens samples come from the test split, with the true publisher;
  - no publisher is named below 10 Hindi words;
  - a Light/Dark/Auto theme switch for the projector.

## 4. Unfinished, skipped or worth knowing

- **Not pushed (by instruction).** See the note at the top.
- **The models and splits exist only in this container.** They are gitignored, so run `--setup-models` once on Windows.
- **Not tested on Windows itself.** The launcher was written for it: `npm.cmd`, `taskkill /T`, `PYTHONUTF8`, PowerShell paths. Here it was tested only on Linux. If something fails there, `python web/dev.py --check` is the first thing to run.
- **Critique and audit:**
  - Two independent reviews ran (a design review and a detector/browser audit). They found no contrast failures, no overflow and no Devanagari typography violations. Most of the 32 design findings were fixed.
  - Still open:
    - At 1280×720 the Phase 2 row of the Overview starts just below the fold. The lede now carries its two headline numbers, 94.3% and 92.0%, so they are visible at once.
    - The lens marks show their rule through the chips and the rule table, not on focusing an individual mark.
    - The Analyze screen has 8 tabs (they wrap on a phone).
  - The second critique's remaining findings are listed in section 6.
- **"Analyze" spelling:** kept US because the brief names the screen that way. The rest of the copy is British.
- **The old Streamlit app** is untouched and still works.

## 5. Five-minute viva demo path

Before you start, run `python web/dev.py --serve` and set **Theme: Light** in the top bar.

1. **Overview (40 s).** Read the title line. Trace the route from Phase 1 (18.4 M words, F1 0.9905) to Phase 2 (94.3%, 92.0%). Point at "Where each number comes from" and click one JSON file name to show the raw file.
2. **Orthography lens (2 min).**
   1. "Test article 1" is preloaded from the Phase 2 test split. The plate reads AajTak, *model confidence 99.8%*, *paper's model right at 100 words: 75.4%*, *actual publisher AajTak · correct*. Point at the yellow plate and the nukta and full-stop chips. Confidence is not accuracy, and the plate says both.
   2. Click **Replay word by word**. The plate is unsure at 10–25 words and settles near 100 words, against the paper's dashed accuracy curve.
   3. Click **Test words**: five words, every mark in its whole akshara. The plate refuses to guess ("Not enough Hindi to guess"), which is the honest answer for five words. Switch to **Normalise** to show फ़ि→फि, हिन्दी→हिंदी, यहाँ→यहां, and the hidden ZWJ removed.
   4. Invite an examiner to paste their own Hindi news text.
3. **Shortcut audit (1 min 30 s).**
   1. Section 1: the blue "Orthography only" bar at 92.0%, next to the full detectors. No words are read.
   2. Section 4: BBC's Social section is flagged fake 25%.
   3. Section 5: the real BBC headline about a viral fake survey reads **Fake 99.0%**. The words that pushed it are वायरल, सच, क्या है.
4. **Analyze (30 s).** The sample is already analysed. Show raw vs clean, then download the ZIP.
5. **Methods (20 s).** Limitations and run-to-run variance, for the "how sure are you?" question.

## 6. Critique rounds

| Round | Method | Nielsen total | Result |
| --- | --- | --- | --- |
| 1 | Two isolated reviewers: a design review (A) and a detector plus browser audit (B) | 26/40 | 32 design findings, 4 of them P1. The detector and browser found no contrast, overflow, focus or Devanagari-typography failures, only small text, a heading level and line length. P1s and nearly all P2s fixed. |
| 2 | One reviewer, plus the detector on source and on /lens and /audit | 30/40 | 10 findings, all fixed except F10 (below). |

Second-round fixes:
- **Replay** no longer scrolls the chart away, and the page keeps its height while the text is cut short.
- **The plate** shows *model confidence* next to *the paper's accuracy at that length*, and stays an "early guess" below 100 words.
- **"What drove the guess"** prints *absent* instead of the model's −1 placeholder.
- **The live detector** refuses text with fewer than 3 Devanagari words.
- **Phones** get a one-line prediction summary above the text.
- **The Overview lede** carries 94.3% and 92.0%.
- **The convention spotlight** resets with new text.
- **Chart labels** no longer collide.

Left as is, on purpose:
- **Audit section 1, "Mixed publishers" view:** it shows no majority line, because the results file has no majority baseline for that split. A note says so; inventing a line would break the "no made-up numbers" rule.
- **Detector advisories** that are false positives: the plate nested in its panel, the dashed underlines read as "stripes", and the convention swatches read as an "AI palette". These are the convention marks and the signature plate.

DESIGN.md and `.impeccable/design.json` were written from the shipped code by Impeccable's documenter.
