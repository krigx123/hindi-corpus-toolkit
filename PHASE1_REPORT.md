# Phase 1 revamp: report

Branch **`web-phase1`**, created from `web-frontend`. Local commits only: nothing has been pushed or merged, and `main` is untouched.

Phase 1 is now a chapter of its own with six stations, told with the same depth and design as Phase 2. The app reads as two equal chapters drawn as two railway lines, with Overview and Methods covering both.

## 1. How to run it

Nothing changed in how the app starts (Windows PowerShell, from the repository root, with the environment from `web/README.md` activated):

```powershell
python web/dev.py
```

This is for development: http://127.0.0.1:5173, with the API on :8000.

```powershell
python web/dev.py --serve
```

This is for the viva: one port, http://127.0.0.1:8000, and it works offline. I checked that all the new stations are served and render without errors in this mode.

The Phase 1 screens need no models: they read the committed snapshot in `web/api/data/`. To regenerate the snapshot after a corpus build (`python web/dev.py --setup-models` builds the corpus):

```powershell
python web/api/scripts/snapshot_phase1.py
```

Tests, all passing:
- `pytest`: 32 tests, including doctests.
- `python -m pytest web/api/tests`: 50 tests, 26 of them new.
- `cd web/app; npm run test:e2e`: 20 browser tests, 10 of them new.

## 2. What changed, screen by screen

Screenshots for every screen are in `web/screenshots/phase1/<screen>-{1440,390}[-dark].png`: the six stations, plus `overview` and `methods`.

| Screen | What it shows now | Screenshot |
| --- | --- | --- |
| **Navigation** | The top bar names the chapters: Overview · Phase 1 · Phase 2 · Methods. Inside a chapter, a strip under the bar draws its stations on a railway line, with the current stop in board yellow; on a phone it scrolls and centres the current stop. Every station ends with Previous / Next; Phase 1 runs on into Phase 2, and the audit ends at "End of the line → Methods". The phone menu lists both chapters and their stations, in Hindi and English. | `corpus-1440.png` (top) |
| **Corpus** `/corpus` | A waterfall from 22,437,540 raw tokens to 18,389,223 words. Every step is accounted for and they add up exactly; it can be switched per source (OneIndia/BOOM: 48% of raw tokens in duplicate documents). Below it: the six sources as a timetable board (genre, format, licence, documents, raw → clean tokens, sentences, share); what a whitespace split calls a "word" (only 55.2% of raw types are real words); and format checks on every source file (UTF-8, BOM, CR LF) and on the extracted text. | `corpus-1440.png` |
| **Cleaning lab** `/cleaning` | The ten cleaning rules as switches, in the order they run, each with its count of changes on your text. "One step" shows an akshara-level before/after for the selected rule; "All steps" shows raw → clean. Hidden characters (ZWJ, NBSP) appear as tags. There are a hand-made line that trips every rule, web articles and your own text. Also: why है। and है differ, and your text's raw-token kinds against the corpus. | `cleaning-1440.png` |
| **Sentences** `/sentences` | Every possible break is marked: solid means the sentence ends, dashed means a full stop that is not an end. Select a marker to see the rule (danda, ?, !, full stop, abbreviation, initial, decimal, ellipsis). Our splitter sits beside the naive split, with a gallery of tricky cases (डॉ. राम, एस. के. सिंह, 3.5 करोड़, quotes, \| as danda, a headline with no punctuation, ellipsis, English abbreviations). The treebank evaluation is shown as 0–1 scores, with real error cases (missed and extra breaks). | `sentences-1440.png` |
| **Vocabulary** `/vocabulary` | A coverage curve you can drag, tap or move with the keyboard: "154 words cover 50.0%". There are jump buttons for 50/90/99%, and the readout names word number N. You can look up any of the 228,252 types: rank, frequency, share, cumulative coverage, aksharas, code points and other spellings. Zipf and Heaps are drawn raw against clean. "Your text against the corpus" shows coverage by the top 100 / 1,000 / 10,000 words and the words the corpus never saw. | `vocabulary-1440.png` |
| **Lengths and variants** `/lengths` | Median sentence length by source (BBC 17, literature 11) and two full distributions compared. Word length in aksharas against code points, with a word breaker (क्षत्रिय → क्ष त्रि य; पोस्‍ट shows its ZWJ). The spelling-variant groups wear the lens's convention colours and can be filtered by convention. The page ends with a bridge to Phase 2 that quotes the BBC/Bhaskar फ़िल्म counts from `part2b_cross_publisher.json`. | `lengths-1440.png` |
| **Analyze** `/analyze` | The same one-stop tool, now the last Phase 1 station. Each result tab links "In depth" to the station that explains it, and the page hands over to Phase 2. | `analyze-1440.png` |
| **Overview** `/` | The lede tells both chapters with numbers from the data. The primary action is "Start with the corpus". Each route stop lists the chapter-strip stations it stands for. The evidence table gained Phase 1 claims: raw types that are real words, 90% coverage, merged spellings. | `overview-1440.png` |
| **Methods** `/methods` | A full Phase 1 method: collection and formats; cleaning rules, read from `hindi_corpus` through `/api/phase1/rules`; drop and de-duplication thresholds; what counts as a word; the akshara definition; the spelling-variant rules; sentence rules with the abbreviation and initial lists; Phase 1 limitations. | `methods-1440.png` |
| **Lens, Audit** | Unchanged in function. They now sit on the Phase 2 line with station footers, share one Hindi title style, and the audit lost its section numbers. The lens's phone summary no longer uses a side bar. | (in `web/screenshots/`) |

### Library and data changes (in `src/hindi_corpus`, all tested)

- **`variants.py`** now mirrors `phase2/scripts/ortho.py`:
  - nasal consonant → anusvara only before stops (क-भ), so उन्होंने and जन्म are left alone;
  - final ये/यें → ए/एं only after a letter or vowel sign, so the word ये is never merged with ए.
- **`normalize.py`:** the cleaning rules are named steps (`CLEAN_STEPS`, `clean_steps`). `clean_paragraph` is unchanged on all 725,135 raw corpus paragraphs.
- **`segment.py`:** `segment_explained` reports every decision. `segment` runs on the same core and is unchanged on all 677,412 cleaned paragraphs; a frozen reference copy in `tests/` checks this.
- **`tokenize.py`:** `split_aksharas` agrees with `aksharas()` on all 228,252 types except 20 debris tokens with no full akshara.
- **`pipeline/build.py`:** token accounting per removal step, which is additive. After a rebuild every other output file is byte-identical. `evaluate_segmenter(..., examples=n)` returns real error cases.
- **Snapshot:** `web/api/data/phase1_corpus.json` (63 kB) and `phase1_vocab.tsv.gz` (1.16 MB, every clean type). Total 1.2 MB.

### Snapshot spot-check against the Phase 1 build

| Figure (brief) | Snapshot | |
| --- | --- | --- |
| 26,876 documents; 22.4 M raw tokens | 26,876; 22,437,540 | same |
| 386,868 raw types, about 55% real words | 386,868; 55.2% | same |
| 18.4 M tokens, 228,252 types | 18,389,223; 228,252 | same |
| 154 / 7,446 / 82,003 words for 50 / 90 / 99% | 154 / 7,446 / 82,003 | same |
| Zipf −1.17; Heaps V ≈ 11.1·N^0.60 | −1.1652; K 11.184, β 0.5973 | same |
| F1 0.990 vs 0.910 | 0.9905 vs 0.9099 | same (four places shown) |
| 1,117,936 sentences; median 13 (news 17, fiction 11) | 1,117,936; 13 (BBC 17, literature 11) | same |
| 2.2 aksharas per running word, 3.9 per distinct word | 2.20; 3.89 | same |
| One source half duplicates | OneIndia/BOOM: 48% of raw tokens in duplicate documents | same |

**Changed by the variants fix:** merged spelling variants fell from **14,662 to 14,157** (505 fewer false merges such as ये/ए and उन्होंने/उंहोंने), in 12,284 groups. `docs/RESULTS.md` still says 14,662, the number from before the fix; it is outside this brief's scope, so I left it unchanged.

Groups by the convention that separates their frequent spellings (each counted spelling needs at least 5 uses and 1% of its group): nukta 2,012, chandrabindu 1,115, nasal cluster 778, य-spelling 272. These count groups, so they are not comparable with the per-type counts in `docs/RESULTS.md`.

## 3. Key decisions

All are in [DECISIONS.md](DECISIONS.md), D23–D30:
- **D23:** two chapters as two railway lines, with one route list feeding the top bar, strip, titles and next-station links.
- **D24:** the library explains itself (named cleaning steps, explained splits, akshara splits) and the frontend only draws. Identity was proven on the whole corpus.
- **D25:** token accounting in the build, so the raw → clean picture is exact.
- **D26:** the snapshot is two committed files, including the full vocabulary, needed for "never seen" and exact coverage.
- **D27:** the variant rules mirror `ortho.py`.
- **D28:** format checks are computed from the source files, not claimed.
- **D29:** the coverage explorer is a real slider, for pointer, touch and keyboard.
- **D30:** variant groups wear the lens's convention colours, and Lengths bridges to Phase 2.

DESIGN.md has a new "Phase 1 additions" section, and the Plate Rule now names the chapter-strip stop and the coverage cursor as "you are here" uses of yellow.

## 4. Unfinished or worth knowing

- **Not pushed.** Ask me to push `web-phase1` if you want it on GitHub; the container is temporary.
- **The corpus build is local.** Regenerating the snapshot needs the ~1 GB corpus build (`--setup-models` builds it).
- **`docs/RESULTS.md`** still shows the pre-fix variant count (see above).
- **Cleaning lab limit.** The lab takes up to 20,000 characters, because it shows every character of every step; a full 40,000-character text takes about 3 s on the API. Longer texts belong in Analyze, and the lab says so with a counter.
- **Font preload.** The Devanagari font (258 kB) is not preloaded, so there is a brief font swap on the first load.
- **The Phase 2 strip has only two stations**, so its line is shorter than Phase 1's.
- **Critique results.** The first round scored 28/40 with 23 design findings plus about 12 audit findings, and nearly all are fixed. The second round's result is in section 6.

## 5. Seven-minute viva demo path

Before you start, run `python web/dev.py --serve` and set **Theme: Light** in the top bar.

1. **Overview (30 s).** Read the lede: Phase 1 builds an 18.4 M-word corpus; Phase 2 finds the newsroom in its spelling. Point at the two lines and "Start with the corpus".
2. **Corpus (60 s).** The waterfall: 22.4 M raw tokens → 18.4 M words. Switch the source to OneIndia and BOOM, where half the tokens were duplicates. Scroll to "what a whitespace split calls a word": only 55% are real words.
3. **Cleaning lab (60 s).** The hand-made line trips every rule. Step through with Next rule, stopping on Zero-width characters: the ZWJ tag in पोस्‍ट. Turn "| typed as danda" off and on. Show है। against है.
4. **Sentences (45 s).** The default sentence is डॉ. एस. के. सिंह ने 3.5 करोड़ दिए…. Click the markers after डॉ. (abbreviation), एस. (initial) and 3.5 (decimal). The naive split makes 6+ sentences of it. F1 0.9905 against 0.9099.
5. **Vocabulary (45 s).** Press 50%, 90% and 99%, and drag the cursor: 154 words cover half the corpus. Look up हिन्दी: 2 aksharas, and its variant हिंदी.
6. **Lengths and variants (30 s).** Use the word breaker on क्षत्रिय, then the variant table with its convention chips. Read the bridge (BBC फ़िल्म 4,054 against Bhaskar 6) and click **Open the Orthography lens**.
7. **Orthography lens (90 s).** Test article 1: AajTak, model confidence 99.8%, actual AajTak · correct. **Replay word by word**: the guess firms up near 100 words. Click **Test words** and switch to **Normalise**.
8. **Shortcut audit (45 s).** The blue "Orthography only" bar is 92.0%. The BBC Social section is flagged fake 25%. The live detector calls a real BBC headline Fake, 99.0%.
9. **Methods (15 s, if asked).** The Phase 1 method and limitations, then the Phase 2 tests and variance.

## 6. Critique rounds

| Round | Method | Nielsen | Result |
| --- | --- | --- | --- |
| 1 | Two isolated reviewers: a design review (A), and a detector, browser and technical audit (B) | 28/40 | 23 design findings, about 12 audit findings. Fixed: station footers on Phase 2, the phone strip centring the current stop, Overview stops naming their stations, Corpus leading with the waterfall, data-backed copy, splitter scores as 0–1, typo spellings no longer tagging a group, word-breaker states, the lab's zero-width note, one Hindi title style, the slider's PageDown and End, the brand focus ring, 24px boundary targets, readable dropped lines, Lengths headings, context grey at 3:1, the lab length counter. |
| 2 | One reviewer, plus the detector on source and on the seven key routes | 33/40 | No console errors, overflow, contrast failures or Devanagari problems. 7 small findings, all fixed: the empty lab keeps its rules with an empty-state line (and dims a stale result over the limit); Phase 2 cards name their stations and Transfer points to Methods; the Phase 2 line ends at a dashed "End of the line: Methods" terminus; the phone strip fades only the edges that have more line; bars and values share a row in the lab's comparison table, with "1 type" in the singular; the code-point histogram labels its bars; shorter captions; padded term chips and station links. |

Detector advisories left as they are, all documented in DESIGN.md: the plate inside its panel, a table inside a figure, the dashed convention underlines read as "stripes", and the convention swatches read as an "AI palette".
