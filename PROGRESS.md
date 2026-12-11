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

---

# PROGRESS — Phase 1 revamp (branch `web-phase1`, from `web-frontend`; local only)

Read this section first when resuming the Phase 1 work. Brief: give Phase 1 the same depth as Phase 2.

## Status

| Step | State |
| --- | --- |
| Read web/README, MORNING_REPORT, DECISIONS, PRODUCT, DESIGN, README, hindi_corpus, web/api, web/app | done |
| variants.py fixed (nasal only before stops; ये never merged with ए), tests; spelling-variant merges 14,662 → 14,157 | done |
| segment.py: `segment_explained` (reasons per boundary) on the same decision core; identical output on all 677,412 corpus paragraphs; frozen reference test | done |
| normalize.py: cleaning rules as named steps (`CLEAN_STEPS`, `clean_steps`); identical on all 725,135 raw paragraphs | done |
| tokenize.py: `split_aksharas` (agrees with `aksharas` on all 228,252 types but 20 debris tokens) | done |
| build.py: token accounting → cleaning_log.json `token_accounting`; corpus rebuilt (`--skip-fetch`): all other outputs byte-identical | done |
| snapshot_phase1.py extended; data 63 kB JSON + 1.16 MB vocab .tsv.gz | done |
| API: /api/phase1/{clean, clean-rules, rules, segment, vocab/search, vocab/word, vocab/coverage, vocab/compare, aksharas}; 26 new tests | done |
| IA: two chapters (top bar) + chapter strip + next-station links (`src/lib/routes.ts`, `components/ChapterStrip.tsx`) | done |
| Stations: Corpus, Cleaning lab, Sentences, Vocabulary, Lengths & variants; Analyze in-depth links; Overview + Methods updated | done |
| Smoke tests: 10 Phase 1 browser tests added (20 total) | done |
| critique (dual: design review 28/40 + detector/browser audit) → fixes (polish) | done |
| screenshots web/screenshots/phase1 (8 screens × 1440/390 × light/dark), docs, PHASE1_REPORT.md | done |
| `--serve` offline check of the new stations | done |
| second critique after polish (33/40) and its 7 fixes; screenshots refreshed | done |

## Shape: information architecture (Impeccable shape, answered from the brief)
- **Two chapters, drawn as two railway lines.** Top bar: Overview · Phase 1: the corpus · Phase 2: the finding · Methods. Inside a chapter, a "line strip" under the top bar shows its stations in order, with the current one on the board-yellow plate:
  - Phase 1: Corpus → Cleaning → Sentences → Vocabulary → Lengths & variants → Analyze (your text);
  - Phase 2: Orthography lens → Shortcut audit.
- Every station page ends with "Next station" and "Previous". The Lengths & variants page hands over to the Orthography lens (the bridge between the chapters).
- Phone: the menu lists both chapters with their stations; the line strip scrolls horizontally.
- Routes: `/corpus`, `/cleaning`, `/sentences`, `/vocabulary`, `/lengths`, `/analyze`, `/lens`, `/audit`, `/methods`, `/`.

## Shape: Phase 1 screens
- **Corpus** (Operate/Read): six source "timetable cards" (genre, format, licence, documents, raw → clean tokens, sentences) and a format-check strip (UTF-8 valid, BOM, CRLF, converted to LF plain text). Then one waterfall from 22.4 M raw whitespace tokens to 18.4 M clean words: not Hindi, glued words, exact-duplicate documents, near-duplicate documents, boilerplate, duplicate paragraphs, then noise removed inside kept text. Per-source table toggle.
- **Cleaning lab**: input (sample / paste); rule list with switches, each with its count of changes for this text; character-level before/after for the selected step and for all steps; hidden characters shown as tags; the "है। vs है" explainer; raw-token noise breakdown for this text next to the full corpus.
- **Sentences**: playground marking every candidate boundary (solid = boundary, open = not), tap a marker to see the rule; ours vs naive side by side; gallery of tricky cases; treebank evaluation (P/R/F1, ours vs naive) and real error cases.
- **Vocabulary**: coverage curve with a draggable cursor ("N words cover X%"); word search over all 228,252 types with a detail (rank, frequency, share, cumulative coverage, aksharas, variants); Zipf and Heaps raw vs clean; "your text vs the corpus".
- **Lengths & variants**: sentence-length distributions by source (news vs fiction), word length in aksharas vs code points with a word broken into both; variant groups with a link to the lens.
- **Analyze**: same tool; each result links to the station that explains it.


## Shirorekha re-skin (after Phase 1)
- Done: user chose direction 5. Fonts swapped to Rozha One + Yantramanav (@fontsource, offline); tokens, shell, chapter strip, page heads, panels, figures, tables, plate, Overview hero rewritten in `web/app/src/styles.css` (Shirorekha layer at the end) and `pages/Overview.tsx`. DESIGN.md rewritten; DECISIONS D31.
- Checked: all 10 screens at 1440/390, light/dark, no console errors, no horizontal overflow; pytest 32, API 50, Playwright 20 pass. Screenshots in `web/screenshots/` refreshed.
