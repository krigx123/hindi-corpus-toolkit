# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Primary:** the teacher and external examiners at the project viva. They have about five minutes to understand the project, try it live on their own Hindi text, and check the evidence behind each claim.
- **Also:** classmates, and the student presenting from a laptop and a projector.
- **Earlier users (from setup):** students and teachers using the toolkit for a college NLP project.

## Product Purpose
Hindi Corpus Toolkit is a research instrument in two phases.

- **Phase 1:**
  - Builds, cleans, segments and analyses Hindi text corpora.
  - Cleaning: Unicode NFC, zero-width characters, URLs, and `|` used as a danda.
  - Sentence splitting scores F1 0.990 against a treebank.
  - Analysis: type-token counts, coverage, Zipf and Heaps curves, sentence and word lengths, and spelling variants.
- **Phase 2, "Reading the newsroom, not the news":**
  - 35 content-free spelling and punctuation features identify the publisher of a Hindi news article.
  - A Hindi fake-news benchmark turns out to be solvable without reading, because its "fake" class is really fact-check articles.

Success means the viva audience leaves understanding the story from corpus to finding, having seen it work on their own text, and trusting every number because each one traces to a results file or a live computation.

## Positioning
Hindi-aware cleaning, and a lens on *how* Hindi is written rather than what it says.

- Devanagari-correct normalisation and segmentation.
- The orthographic conventions (nukta, danda vs full stop, chandrabindu, precomposed nukta, zero-width characters) are made visible in place.
- These conventions are shown to fingerprint newsrooms and to act as shortcuts for classifiers.

## Operating Context
- Presented live in a viva from a laptop on a projector. The room may be offline.
- Must run CPU-only on Windows (PowerShell) with Python 3.13 (the project venv is `$HOME\.venvs\nlp`). Python 3.14 cannot install gensim.
- Inputs:
  - Pasted or uploaded Hindi text.
  - Bundled samples from `data/`.
- Evidence:
  - Every reported Phase 2 number is in `phase2/results/*.json`.
  - Phase 1 corpus numbers come from the corpus build output.
- The original Streamlit app (`src/hindi_corpus/app.py`) stays working. The new web frontend is its successor and sits beside it.

## Capabilities and Constraints
- The analysis logic lives in `src/hindi_corpus/` (`analyze_text`, `export`) and `phase2/scripts/ortho.py` (`features`, `normalize_orthography`, `mask_publisher`). The web layer wraps it and never reimplements it.
- Phase 2 models are trained by `phase2/scripts/16_export_models.py` and saved with joblib:
  - the gradient-boosting publisher model;
  - the word TF-IDF fake-news model.
- `phase2/results/*.json` and `phase2/scripts/10`–`15` must not be modified.
- Fonts are bundled locally. There are no network calls at runtime and no paid services.
- **Stack:** the move off Streamlit was decided by the owner at setup. The new web frontend is Vite + React + TypeScript with a FastAPI backend (see DECISIONS.md).
- **Terminology:**
  - Phase 1: tokens, types, coverage, Zipf, Heaps, akshara, danda, raw vs clean.
  - Phase 2: nukta, chandrabindu, anusvara, precomposed nukta, de-styled, de-genred, probe, leave-one-publisher-out.

## Brand Commitments
- Name: Hindi Corpus Toolkit. Phase 2 title: "Reading the newsroom, not the news".
- Voice: academic, plain, factual and report-like. No marketing claims.
- Tone of the interface: a precise, quiet research instrument with an Indian editorial feel.
- Ruled out: generic SaaS gradients, purple-blue glass, emoji, and the stock "AI" look.

## Evidence on Hand
- `phase2/results/part1_fingerprint.json`: publisher accuracy, confusion matrix, feature groups, snippet length, importance.
- `phase2/results/part2_shortcut_audit.json`: probes, text levels, leave-one-publisher-out.
- `phase2/results/part2b_cross_publisher.json`: BBC→Bhaskar transfer, variant counts.
- `phase2/results/part2c_genre_probe.json`: BBC false alarms by section, example headlines.
- `phase2/results/embedding_checks.json`, `phase2/data/data_log.json`: embedding checks, dataset sizes and splits.
- Figures: `docs/img/`, `phase2/plots/`. Samples: `data/`.
- There are no testimonials, user counts or deployment metrics. None may be invented.

## Product Principles
1. **Show, don't claim.** The cleaning and the orthographic conventions are visible in place, on the user's own text.
2. **Every number is traceable.** It comes from a results file or a live API call, never typed by hand.
3. **Hindi typography first.** Devanagari is never split mid-cluster, letter-spaced, uppercased or truncated.
4. **Report, don't sell.** Limitations and run-to-run variance are stated as plainly as the findings.

## Accessibility & Inclusion
- WCAG AA contrast.
- Keyboard navigation with a visible focus.
- An alt text or a data table for every chart.
- Responsive down to a phone.
- Readable on a projector.
- Devanagari legibility at every size, with enough line-height for matras and conjuncts.
