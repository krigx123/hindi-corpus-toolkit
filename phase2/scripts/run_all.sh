#!/usr/bin/env bash
# Phase 2 end to end (about 25 minutes on a 2-core CPU).
# Needs: pip install "hindi-corpus[build]" gensim scikit-learn torch matplotlib
#        (hindi-corpus = our Phase 1 toolkit: https://github.com/krigx123/hindi-corpus-toolkit)
set -e
cd "$(dirname "$0")/.."
# 1. Phase 1 corpus + the six public sources (sparse git clones)
[ -d corpus/clean ] || hindi-corpus build --out corpus
export RAW_SOURCES="$PWD/corpus/sources"
cd scripts
python3 02b_train_embeddings_clean.py   # FastText on literature + film reviews + treebank only
python3 10_build_data.py                # publishers / fakenews / topics datasets
python3 11_fingerprint.py               # Part 1
python3 12_shortcut_audit.py            # Part 2
python3 12b_genre_probe.py              # Part 2c
python3 13_cross_publisher_topics.py    # Part 2b
python3 14_embedding_checks.py
python3 15_plots.py
