---
version: 1
slug: "web-app-src-app-tsx"
primary_target: "web/app/src/App.tsx"
related_targets: ["web/app/src"]
---

# Surface brief: Hindi Corpus Toolkit web app (web/app)

Scope: the five-screen successor to the Streamlit app — Overview, Analyze (Phase 1), Orthography lens (Phase 2 centrepiece), Shortcut audit, Methods & data.
Mode: Operate (Methods is Read inside the same shell).
Audience: teacher and examiners at a viva on a projector, classmates, the presenting student on a laptop.
Job: understand the project in five minutes, try it live on their own Hindi text, see the evidence behind each claim.
Proof: phase2/results/*.json, web/api/data/phase1_corpus.json (snapshot of the corpus build), live API calls. Nothing typed by hand.
Constraints: Devanagari never split, letter-spaced, uppercased or truncated; offline fonts; WCAG AA; keyboard; phone width; light and dark.

## Direction contract

THESIS: An Indian research instrument that reads like the railways' bilingual signage and timetables — Hindi set above English, numbers in disciplined columns — instead of the category default of a grey SaaS dashboard with KPI cards and a purple gradient.

OWN-WORLD: Cool white ground, Indian Railways navy shell bar and headings, ink near-black; station-board yellow appears only as signature plates (predicted publisher, current station in the nav). Findings are drawn in one blue, context in grey; orthographic conventions keep one fixed colour each (legend table, used identically in text, features and charts). Anek Devanagari variable is the only face; timetable tables with tabular numerals, hairline rules, bilingual column heads.

STORY: The visitor reads the project as a route from the Phase 1 corpus to the Phase 2 finding, opens the Orthography lens, pastes Hindi news and watches nukta, danda vs full stop, chandrabindu and invisible characters light up in place while the predicted publisher firms up past ~100 words; then checks each claim in the Shortcut audit and Methods.

FIRST VIEWPORT: Navy top bar (bilingual name, five nav stations, active one on a yellow plate). Overview: a one-sentence thesis and the route line — Phase 1 stations in grey, Phase 2 stations in the finding blue, joined by an interchange — each station carrying its result number from JSON and a link into its screen; primary action "Try the Orthography lens" beside the thesis.

FORM: Indian Railways station nameboards and the Trains at a Glance timetable; ordered-list position 5 of 7; seed:1898ec16e1c269a8.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Raises (from declined challengers): fixed colour per convention with a legend table (orienteering map); nothing disappears, normalised characters are struck through (ticket wallet); reference lines carry state by dash, not hue (emission-line rail); few type sizes and a strict prose measure (acetate manual); the route bends only at 90 degrees (transit mural); focus or hover on a mark reveals its rule (streaming wall).

Open decisions: none for the builder; dark mode follows the OS.
