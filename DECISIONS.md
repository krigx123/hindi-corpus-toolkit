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

## Open
(none yet)
