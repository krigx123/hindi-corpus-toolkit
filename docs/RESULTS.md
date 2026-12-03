# Phase-1 results

Numbers from `hindi-corpus build` (December 2026 snapshot of the six sources).

## Corpus by source

| Source | Documents in → out | Raw tokens | Clean word tokens | Clean types | Sentences |
| --- | --- | --- | --- | --- | --- |
| literature | 1,043 → 1,039 | 7,955,983 | 7,696,654 | 137,478 | 570,488 |
| bbc_news | 4,796 → 3,972 | 5,018,672 | 4,051,761 | 66,843 | 208,223 |
| oneindia_boom | 12,644 → 8,623 | 4,984,240 | 2,404,926 | 55,890 | 122,583 |
| bhaskar_news | 5,302 → 5,112 | 2,380,037 | 2,196,548 | 43,331 | 131,686 |
| movie_reviews | 3,088 → 3,080 | 1,753,074 | 1,714,677 | 46,284 | 68,317 |
| hdtb_treebank | 3 → 3 | 345,534 | 324,657 | 17,929 | 16,639 |
| **All** | **26,876 → 21,829** | **22,437,540** | **18,389,223** | **228,252** | **1,117,936** |

## What was removed

- 4,865 exact-duplicate documents (3,961 in the fact-check set, 771 in BBC) and 173 near duplicates
- 6,299 boilerplate paragraphs (e.g. Bhaskar category labels बॉलीवुड ×1,271, कोरोना - वैक्सीनेशन ×1,145)
- 3,460 paragraphs mostly in English or Gujarati; 127 paragraphs whose spaces were lost in scraping
- 45,638 repeated sentences (4+ words); 1,882 paragraphs without any punctuation set aside
- 83,867 zero-width joiners (they split पोस्‍ट / पोस्ट into two types)

## Coverage (clean)

| Coverage | 10% | 25% | 50% | 75% | 80% | 90% | 95% | 98% | 99% |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Types needed | 4 | 15 | 154 | 1,471 | 2,374 | 7,446 | 17,511 | 44,138 | 82,003 |

![coverage](img/coverage.png)
![zipf](img/zipf.png)
![heaps](img/heaps.png)

## Sentence length (words)

| Source | Mean | Median | 90th pct | ≤ 3 words |
| --- | --- | --- | --- | --- |
| literature | 13.1 | 11 | 25 | 9.8% |
| bbc_news | 18.7 | 17 | 31 | 0.6% |
| bhaskar_news | 15.9 | 14 | 27 | 1.3% |
| oneindia_boom | 19.0 | 17 | 31 | 1.5% |
| movie_reviews | 20.3 | 16 | 33 | 1.9% |
| hdtb_treebank | 19.5 | 18 | 32 | 0.2% |
| **All** | **15.6** | **13** | **28** | **5.5%** |

![sentence length](img/sentence_length_hist.png)
![by source](img/sentence_length_by_source.png)

## Word length

Running words average 2.20 aksharas (3.84 code points); distinct words 3.89 aksharas (7.30 code points).
The 9 most frequent words average 1.1 aksharas, words ranked beyond 100,000 average 4.2.

![word length](img/word_length.png)
![by rank](img/word_length_by_rank.png)

## Spelling variation

14,662 types (6.4%, an upper bound) collapse with another spelling of the same word: nukta 7,284
(फिल्म / फ़िल्म), nasal consonant vs anusvara 3,432 (हिंदी / हिन्दी), chandrabindu vs anusvara 3,298
(यहां / यहाँ), य-श्रुति 899 (गई / गयी). The split follows publishers' style: BBC uses the nukta, Bhaskar does not.

## Segmenter evaluation (HDTB gold sentences)

| Method | Precision | Recall | F1 |
| --- | --- | --- | --- |
| Naive split on `। ? ! .` | 0.877 | 0.946 | 0.910 |
| `hindi_corpus.segment` | 0.993 | 0.988 | 0.990 |
