# Decisions — web frontend

Every choice made while building `web/` overnight, with the options considered and why. Newest decisions are appended at the end of each section.

## Process

### D1. Impeccable commands used
- **Installed version:** Impeccable skill (engine v0.1.42). Its commands: `init` (alias `teach`), `shape`, `craft` (a deprecated alias for the new-work flow), `critique`, `audit`, `polish`, and others.
- **Mapping to the brief:** `init` → `init`; `shape` → `shape`; `craft` → new-work flow (the `craft` alias points there); `critique`, `audit` and `polish` have the same names.
- **No one to answer questions overnight:** Impeccable's decision rounds expect a person (a decision page or a question tool). With nobody awake, every round was answered from the brief, as the overnight instructions asked. Where the skill says to proceed unattended, the assigned direction was taken and its assumptions recorded here.

### D2. Branch
- Work is on the local branch `web-frontend`, as asked, committed in small steps and never pushed.

## Product and design direction

### D3. PRODUCT.md updated, not replaced
- PRODUCT.md already existed from the Impeccable setup, written from the owner's answers then.
- It was updated with this brief's facts: the viva audience, Phase 2, the five screens, the tone, the stack decision, and the Windows constraints.
- The owner's earlier answers were kept: students and teachers, Hindi-aware cleaning, Devanagari legibility, academic tone, and moving off Streamlit.

### D4. Mode: Operate (with Read for Methods)
- **Options:** Persuade (a landing page), Operate (a working tool), Read (a document).
- **Choice:** Operate. The viva audience comes to *use* the tool on their own text and check evidence.
- **Exception:** The Methods page is a Read surface inside the same shell.

### D5. Visual world: "Indian Railways station board and timetable"
- **Grounded candidates** (seven, from the audience's own world, ordered by resonance):
  1. Copy-editor's proof sheet on Hindi newsprint (red-pencil marks in the margin)
  2. Census of India statistical report (bilingual numbered tables, cloth binding)
  3. Hindi dictionary entry pages (headwords with variant spellings, cross-references)
  4. Devanagari type-foundry specimen (glyph and matra grids)
  5. **Indian Railways station nameboards and the *Trains at a Glance* timetable** (yellow plates with Hindi set above English; dense bilingual timetable columns)
  6. India Post cancellation postmarks
  7. Hand-painted Devanagari shop signboards
- **How the direction was picked:** Impeccable's `concept-seed` (seed reference `seed:1898ec16e1c269a8`) assigned candidate **5**. It does this on purpose, to avoid the model's top-ranked "default" (here, the newsprint proof sheet). Nobody was available to re-roll, so the assignment was built, as the skill requires for unattended runs.
- **Why it works:**
  - The station nameboard is the most familiar bilingual Devanagari object in India.
  - Hindi above English is exactly the stacking this app needs.
  - A timetable's column rhythm suits evidence tables.
  - A route line with stations tells the project's story from Phase 1 to Phase 2.
- **What it is not:** Operate-mode rules limit the world to type, palette, density and one signature move. Navigation, controls and layout stay standard web components.
- **Challengers dealt by the seed, weighed against it:**
  - All six were declined: a streaming poster wall, an airline ticket wallet, an orienteering map, an acetate manual, a midnight transit-map mural, and an emission-line rail.
  - The reason was the same for each: weaker audience identification and weaker clarity for a research tool.
  - Each still gave one discipline (the "raises" in the direction contract):
    - Orienteering map: one fixed colour per orthographic convention, used everywhere, with a legend table.
    - Ticket wallet: nothing disappears; it is struck through. Normalisation shows struck originals.
    - Emission-line rail: state shown by line form (solid or dashed), not hue. Chance levels are dashed.
    - Acetate manual: few type sizes, and a strict prose measure.
    - Transit mural: lines bend only at fixed angles. The Overview route is drawn with 90° turns only.
    - Streaming wall: focus reveals detail. Hovering or focusing a highlighted mark reveals its rule.

### D6. Palette
- **Options:**
  - Restrained grey plus one accent: the category default.
  - Committed navy shell with a station-board yellow signature.
  - A full palette.
- **Choice:** Committed shell.
  - Indian Railways navy for the top bar and headings.
  - A cool white ground. Cream was ruled out by Impeccable's calibration, and the scene doesn't call for it.
  - Station-board yellow is used *only* for the signature plates (the predicted publisher and the current station).
  - Chart findings are navy-blue in light mode and a lighter blue in dark mode.
  - Context is grey.
  - Orthographic conventions get their own fixed six-colour legend.
- **Scene:** A projector in a lit seminar room favours a light theme with strong contrast. A laptop at night favours dark. Both themes are built, and the OS preference decides.

### D7. Typeface
- **Options:** Noto Sans Devanagari (safe, very complete), Mukta, Hind (both workhorses), Tiro Devanagari Hindi (serif, bookish), Anek Devanagari (variable width and weight, signage-like).
- **Choice:** Anek Devanagari for Devanagari and Anek Latin for English.
  - Both are variable, from EkType (Mumbai), and drawn as one multi-script family.
  - They match the railway-signage world without being a costume.
  - One family carries UI, data and text, as Operate mode recommends.
  - Both are bundled locally through `@fontsource-variable` packages, so the app works offline.
- **Devanagari text:** body line-height is 1.7, with no letter-spacing and no uppercase on Devanagari.

## Engineering

### D8. Frontend stack
- **Options:**
  - Vite + React + TS (the brief's default).
  - SvelteKit.
  - Astro.
  - Plain HTML.
- **Choice:** Vite + React + TypeScript.
  - Impeccable's planning raised nothing that argues against it.
  - The app is interactive: a live lens, toggles and charts.
  - It needs no server rendering, and FastAPI can serve the built files.

### D9. Charts: hand-written SVG components, no chart library
- **Why:**
  - Full control of zero baselines, value labels, one accent plus grey, dashed reference lines, dark mode and accessible tables.
  - A smaller bundle, and nothing that needs a network connection.

### D10. Highlighting is computed on the server, in whole aksharas
- **Problem:** The browser's `Intl.Segmenter` grapheme clusters split conjuncts like क्ष (क्‌ + ष) in many browsers.
- **Choice:** The API splits text into orthographic syllables (aksharas) in Python and tags each with the conventions it contains. The UI only renders the given clusters, so a highlight can never split a conjunct or detach a matra.

### D11. Models are exported, not committed
- **Options:** commit the `.joblib` files; download them from a release; rebuild them locally.
- **Choice:** rebuild locally with `python web/dev.py --setup-models` (runs the corpus build, `10_build_data.py` and the new `16_export_models.py`). `phase2/models/` is already gitignored, pickles are tied to the scikit-learn version, and the data carries the sources' licences. The export checks itself against the paper (publisher GBM 94.32% = `part1_fingerprint.json`) and writes `model_card.json`, which the Methods screen shows.

### D12. The exported fake-news detector reads masked text
- **Options:** train on raw text (the 98.4% figure of `part2_shortcut_audit.json`) or on text with publisher names and URLs masked (the recipe of `12b_genre_probe.py`).
- **Choice:** masked, like the genre probe. The "Try the detector" box replays the genre-probe finding (a real BBC viral-news headline flagged fake), so it should be the same detector. Its own test accuracy (98.2%) is shown separately and labelled, never mixed with the paper's numbers.

### D13. Phase 1 headline numbers come from a committed snapshot
- **Problem:** the Overview and Methods need the full-corpus numbers (18.4 M words, F1 0.9905), but the 500 MB corpus is not in git.
- **Choice:** `web/api/scripts/snapshot_phase1.py` copies the summary JSON of `hindi-corpus build`'s analysis folder into `web/api/data/phase1_corpus.json` (60 KB). Every on-screen Phase 1 number is read from it.

### D14. Numbers are formatted from the stored doubles, never retyped
- Percentages round the exact stored double (0.9205 → 92.0%, as in the README), using string arithmetic on `toFixed` rather than `x*100`.
- Probabilities never print 100%: values ≥ 99.95% show "> 99.9%".
- The splitter F1 is shown to four places (0.9905) because the JSON holds 0.9905 and the README rounds it to 0.990; four places avoids a rounding disagreement.
- Changes are signed with a true minus sign; "−0.3 pts" vs "+0.3 pts" is explicit.

### D15. "Drivers" in the lens are occlusion effects
- **Options:** permutation importance (global, from the results), SHAP (new dependency), occlusion.
- **Choice:** occlusion: for this text, set each feature to its training median and measure the drop in the predicted publisher's probability. It needs no new dependency, explains *this* text, and reads plainly ("without this, the probability falls by 12 pts").

### D16. One command, two modes
- `python web/dev.py`: API (uvicorn) + Vite dev server with live reload.
- `python web/dev.py --serve`: builds the app and serves everything from FastAPI on one port. Recommended for the viva: no Node process at runtime, works offline.
- Python processes run with `PYTHONUTF8=1` so Hindi file I/O works on Windows consoles. Children are stopped with `taskkill /T` on Windows.

### D17. Truncation only at word boundaries
- Long Devanagari labels (headline chips, article titles) are shortened by whole words (`shortenWords`), never by characters, so no akshara is cut.

### D18. Tests
- `web/api/tests` (pytest, TestClient): every route; the five test words; ZWJ, BOM, precomposed nukta, danda, pipe; empty and oversize input; the missing-models path. Model-dependent tests skip with an explanation when the models are absent.
- `web/app/tests/smoke.spec.ts` (Playwright): starts `dev.py --serve` on port 8123, pastes text into every screen at 1440 and 390 px, and fails on any console error.

### D19. Lens samples come from the Phase 2 test split, with the true publisher
- **Problem (critique):** the unedited web-news samples in `data/` have no publisher, so a "> 99.9% OneIndia" could not be checked.
- **Choice:** when `phase2/data/publishers.tsv` exists, `/api/samples-articles` first lists 3 test-split articles per publisher (120–700 words; never trained on), interleaved so the list order gives nothing away. The plate then shows "actual publisher: AajTak · correct / missed". The model gets 16 of these 18 right; the two misses are left in on purpose. The web-news samples follow, labelled "publisher unknown".

### D20. The lens names no publisher below 10 Devanagari words
- **Problem (critique):** English text (0 Hindi words) still produced "BOOM 85.8%".
- **Choice:** under 10 Devanagari words the plate says "Not enough Hindi to guess" and shows no bars; 10–24 words is a dashed "early guess" plate; 25+ is the normal plate. Matches the paper's snippet-length curve (near chance at 10–25 words).

### D21. Theme: Auto / Light / Dark, remembered
- **Problem (critique):** dark mode followed the OS only; a presenting laptop in dark mode would force the dark theme onto a projector in a lit room.
- **Choice:** a small "Theme:" button in the top bar cycles Auto → Light → Dark (saved in localStorage). An inline script in `index.html` sets `<html data-theme>` before first paint; the CSS reads only `[data-theme="dark"]`.

### D22. Spelling: "Analyze" kept
- The brief names the screen "Analyze"; elsewhere the copy is British ("normalise", "licences"). Kept as the brief has it.

## Open
(none)
