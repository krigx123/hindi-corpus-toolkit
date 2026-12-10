# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Students and teachers working on a college NLP project (Phase 1 of an NLP Experiential Learning course, language: Hindi). Students use the web app to clean, segment and analyse Hindi text (bundled samples, pasted text or an uploaded `.txt`) and to show their results; teachers use it to review and assess that work.

## Product Purpose
Hindi Corpus Toolkit builds, cleans, segments and analyses Hindi text corpora: type-token analysis, coverage, Zipf and Heaps curves, sentence segmentation, sentence- and word-length statistics, spelling-variant detection and vocabulary growth. It ships as a Python library, a command-line tool (`hindi-corpus`) and a web app. Success: a student or teacher can go from raw Hindi text to trustworthy, explainable statistics and downloadable outputs without writing code.

## Positioning
Hindi-aware cleaning. Unlike generic text-analysis tools, the pipeline understands Devanagari: Unicode normalisation, danda (`।`) handling and spacing fixes, script filtering, de-duplication, Devanagari word extraction and a sentence splitter that handles abbreviations (`डॉ.`, `प्रो.`) and initials (`एस. के.`). It scores F1 0.990 on Hindi Dependency Treebank gold sentences versus 0.910 for a naive split, and the app shows raw versus clean so the effect of cleaning is visible.

## Operating Context
Used in a college course setting: students preparing and presenting project results, teachers checking them. Inputs are bundled sample files in `data/`, pasted text, or uploaded `.txt` files (one paragraph per line). Outputs are tabbed views (coverage, frequency list and Zipf plot, cleaning raw vs clean, segmented sentences, length distributions, spelling variants, vocabulary growth) and a Downloads tab with a "Download all" ZIP of 12 files plus each file separately.

## Capabilities and Constraints
- Current web app is Streamlit (`src/hindi_corpus/app.py`, entry `app/streamlit_app.py`), deployable on Streamlit Community Cloud.
- **Decided direction:** move off Streamlit to a better frontend / UI experience. The replacement stack and hosting are **undecided**.
- The Python library (`src/hindi_corpus/`) and CLI are the source of truth for all analysis; any new frontend must reuse them, not reimplement the pipeline.
- Full corpus rebuild (`hindi-corpus build`) is CLI-only and heavy (~2 GB RAM); the web app works on samples and user text.
- Terminology: tokens, types, coverage, Zipf, Heaps, aksharas, danda, raw vs clean.

## Brand Commitments
- Name: Hindi Corpus Toolkit.
- Voice: academic tone — plain, factual, report-like; no marketing claims.

## Evidence on Hand
- Full-corpus results: 18.4 M words, 228 k word types, 1.12 M sentences from six public sources (README, `docs/RESULTS.md`).
- Sentence splitter F1 0.990 on HDTB gold sentences.
- Figures in `docs/img/` (coverage, Zipf, Heaps, sentence and word length) and app screenshots (`app_coverage.png`, `app_cleaning.png`, `app_lengths.png`).
- Sample data in `data/`.
- No testimonials, user counts or deployment metrics exist; do not invent them.

## Product Principles
1. Show the Hindi-specific cleaning, don't just claim it: raw vs clean stays visible and explainable.
2. Numbers must be trustworthy and traceable to the library's output.
3. Serve both the student doing the work and the teacher checking it.
4. Report, don't sell: academic clarity over persuasion.

## Accessibility & Inclusion
Devanagari legibility is required: Hindi text, conjuncts and matras must render clearly at every size, with fonts that fully support Devanagari.
