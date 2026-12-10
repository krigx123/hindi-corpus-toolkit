# Phase 2 — Reading the newsroom, not the news

**Orthographic shortcuts in Hindi text classification.** Built on the Phase 1 corpus and toolkit in this repository.

| Part | Question | Result |
| --- | --- | --- |
| 1. Fingerprinting | Can spelling and punctuation alone (nukta, danda vs full stop, chandrabindu, encoding) identify the publisher of a Hindi news article? | **94.3%** accuracy over 6 publishers (chance 16.7%), better than a word TF-IDF model that reads the content (91.1%) |
| 2. Shortcut audit | Do Hindi fake-news detectors read the news or the newsroom? | Content-blind probes reach **92.0%** (orthography) and **83.0%** (publisher) vs 98% for full detectors. The "fake" class is fact-check articles: detectors flag **25–49%** of real BBC Hindi social-media stories as fake |
| 2b. Transfer | Does orthographic normalisation help a BBC-trained topic model on Dainik Bhaskar? | 23% fewer unknown words; **+1.4 to +3.2** macro-F1 for TF-IDF models (FastText-model gains are within run-to-run noise) |

![probes](plots/p2_probes.png)
![bbc flagged](plots/p2c_bbc_flagged.png)

## Run it

Python 3.9–3.13 (gensim has no Python 3.14 build yet) and Git. From the repository root:

```
pip install -e ".[build]" gensim scikit-learn torch matplotlib
python phase2/scripts/run_all.py            # Windows: python phase2\scripts\run_all.py
```

About 25 minutes on a 2-core laptop, ~2 GB RAM. The first step rebuilds the Phase 1 corpus and downloads
the six public sources (~250 MB) into `phase2/corpus/`. Resume a failed run with `--from <step>`.

## Contents

| Path | What it is |
| --- | --- |
| `scripts/ortho.py` | 35 content-free orthographic features and the orthographic normaliser |
| `scripts/nn_models.py` | TF-IDF + logistic regression, averaged FastText, text CNN (PyTorch) |
| `scripts/02b…15_*.py` | Embeddings, datasets, Part 1, Part 2, genre probe, transfer, embedding checks, figures |
| `scripts/run_all.py` | Cross-platform runner (`run_all.sh` for Linux/macOS) |
| `results/*.json` | Every number of the reference run |
| `plots/` | Figures |

The datasets are rebuilt by `10_build_data.py` and are not committed (the sources carry their own licences).
A second full run on a Windows laptop reproduced every TF-IDF and gradient-boosting number exactly; scores of
FastText-based models moved by up to ~4 points because multi-threaded FastText training is not bit-for-bit repeatable.
