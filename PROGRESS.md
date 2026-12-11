# PROGRESS — web frontend (overnight build)

Read this file and DECISIONS.md first when resuming. Branch: `web-frontend` (local only, never pushed).
Venv used here: `~/.venvs/nlp` (Python 3.13). Frontend: `web/app` (npm).

## Status

| Step | State |
| --- | --- |
| Read repo, Phase 2 results, Impeccable skill | done |
| Phase 1 corpus rebuilt (`phase2/corpus`, gitignored), `10_build_data.py` run: data_log.json reproduced byte-for-byte | done |
| `phase2/scripts/16_export_models.py` written and run: `phase2/models/*.joblib` (gitignored); publisher GBM reproduces 94.32% | done |
| `web/api` FastAPI backend (analyze, export, orthography, detect, results, samples) | done |
| `web/api/data/phase1_corpus.json` snapshot from corpus build (`web/api/scripts/snapshot_phase1.py`) | done |
| Impeccable init (PRODUCT.md) + direction (concept-seed, contract in `.impeccable/surfaces/`) | done |
| Frontend scaffold (Vite + React + TS, tokens, shell, charts) | done |
| Screen: Orthography lens | done (22c21d9; late-sample fix 5b9ddac) |
| Screen: Analyze | done (3896d14) |
| Screen: Shortcut audit | done (3935d24) |
| Screen: Overview | done (7aac961) |
| Screen: Methods | done (ac7c06c) |
| `web/dev.py` + `web/README.md` (dev, --serve, --setup-models, --check, --install) | done (f31686f) |
| API pytest (`web/api/tests`, 24 pass) + Playwright smoke (`web/app/tests`, 10 pass) + root pytest (20 pass) | done |
| critique (dual-agent: design review + detector/browser) → fixes → polish | done (32 design findings; P1s and most P2s fixed, see DECISIONS D19–D22) |
| final screenshots `web/screenshots/` (5 screens × 1440/390 × light/dark) | done |
| second critique (30/40, up from 26) and fixes | done |
| DESIGN.md + .impeccable/design.json (documenter) | done |
| MORNING_REPORT.md | done |
| Next, if continuing | push `web-frontend` only if the user asks; try `python web/dev.py` on Windows |

## Screen plans (Impeccable `shape`, answered from the brief; nobody to confirm overnight)

### Shell
- **Top bar:** navy, with the bilingual name stacked (हिन्दी कॉर्पस टूलकिट over "Hindi Corpus Toolkit").
- **Nav:** five links (Overview, Analyze, Orthography lens, Shortcut audit, Methods). The current one sits on a small station-board yellow plate.
- **Theme:** dark mode follows the OS.
- **Skip link:** "Skip to content".
- **Page headings:** bilingual, with the Hindi line above the English one.

### Orthography lens (`/lens`) — the centrepiece
- **Job:** paste Hindi news and see how it is *written*, with the newsroom guessed from that alone.
- **Layout:**
  - Desktop: two columns. The left holds the input textarea (paste, sample article picker, or the "test words" line) and, below it, the *reading view*. The right holds the prediction panel.
  - Phone: the prediction panel stacks under the reading view.
- **Reading view:**
  - The text is rendered from API segments, as whole aksharas.
  - Each convention keeps its fixed colour: a background tint plus a bottom rule (dashed for variant forms).
  - Invisible characters are shown as small labelled tags (ZWJ, BOM, ...).
  - Hovering or focusing a mark reveals its rule.
- **Legend:** a table of conventions with counts in this text.
- **Normalise toggle:** switches the reading view to an akshara-level diff. Removed aksharas are struck through and stay visible; inserted ones are underlined.
- **Prediction panel:**
  - A yellow station plate with the predicted publisher (Hindi above English) and its probability.
  - Probability bars for all six publishers.
  - A "firming up" counter: the word count against the paper's snippet-length curve (accuracy by words seen, marker at the current count, note that ~100 words are needed).
  - "What drove it": top features by occlusion, showing this text's value against the typical value.
  - All 35 feature values in a collapsible table, grouped.
- **States:**
  - Empty: a prompt to paste, plus sample buttons.
  - Loading: the previous result stays dimmed, and the update happens live, debounced.
  - Model missing: a message with the setup command.
  - Fewer than 25 words: the prediction is shown as "not yet reliable".

### Analyze (`/analyze`)
- **Input panel:** Sample, Paste, or Upload .txt; the presegmented and dedup options; an Analyze button; a Download ZIP button.
- **Summary:** a timetable-style table of raw vs clean (tokens, types, TTR, hapax, sentences, mean sentence length).
- **Tabs:**
  - Raw vs clean: paragraph pairs with an akshara diff and why paragraphs were dropped, plus noise categories.
  - Coverage: a curve plus a table.
  - Zipf: log-log raw and clean, with the slope.
  - Sentences: a searchable list with word counts.
  - Lengths: sentence-length and word-length histograms (aksharas or code points).
  - Spelling variants: grouped table.
  - Downloads: a ZIP of 12 files, built with `hindi_corpus.export`.

### Shortcut audit (`/audit`)
Five evidence sections, each a chart with a "show table" option:
1. **Content-blind probes vs full detectors.** A metric toggle (accuracy or macro-F1) and a scope toggle (whole test set or within mixed publishers). The orthography-only probe is the accent; a dashed majority baseline.
2. **De-styled and de-genred:** each model at three text levels.
3. **Leave-one-publisher-out:** the held-out publisher, raw vs de-genred.
4. **BBC false alarms by section,** with a model selector. Social is the accent; a dashed Bhaskar baseline.
5. **Try the detector:** a textarea prefilled with a real BBC headline from `part2c_genre_probe.json` (which the model flags as fake), example chips for the other headlines, a raw vs normalised p(fake), and the terms pushing towards fake.

### Overview (`/`)
- **Thesis line and primary action:** try the Orthography lens.
- **Route line:**
  - Phase 1 stations in grey: corpus, cleaning and segmentation, statistics.
  - An interchange, then Phase 2 stations in blue: fingerprint, shortcut audit, transfer.
  - Every number comes from JSON.
  - The route turns only at 90°.
  - On a phone it runs vertically.

### Methods (`/methods`)
- **Content:**
  - Sources and licences.
  - Phase 2 datasets and splits (from `data_log.json`).
  - How each part was tested.
  - Limitations.
  - Run-to-run variance.
  - How to reproduce.
  - A link to the repository.
- **Form:** a Read surface with a 70ch measure.

## Open issues
- None yet.
