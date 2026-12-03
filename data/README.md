# Sample data

| File | What it is | Source and licence |
| --- | --- | --- |
| `sample_web_news.txt` | ~35 raw, uncleaned Hindi web news / fact-check articles (one paragraph per line, blank line between articles). Deliberately noisy: zero-width characters, URLs, English boilerplate, missing spaces after `।`. | [BSAkash/Hindi-Fake-News-Detection-Dataset](https://github.com/BSAkash/Hindi-Fake-News-Detection-Dataset), MIT |
| `sample_treebank.txt` | First 600 sentences of the Hindi Dependency Treebank (one sentence per line). | [UD_Hindi-HDTB](https://github.com/UniversalDependencies/UD_Hindi-HDTB), CC BY-NC-SA 4.0 |

The full corpus (1.1 M sentences, 18.4 M words) is not stored in the repo; rebuild it with `hindi-corpus build`.
