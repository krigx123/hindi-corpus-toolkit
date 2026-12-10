"""Sanity checks of the FastText embeddings used by the neural models (trained only on literature,
film reviews and the treebank): nearest neighbours, spelling-variant similarity, a small analogy set."""
import json, random, unicodedata as u
import numpy as np
from gensim.models import FastText
from common import MODELS, RESULTS, SEED
m = FastText.load(f"{MODELS}/fasttext_clean.model"); wv = m.wv
log = json.load(open(f"{MODELS}/embedding_clean_log.json", encoding="utf-8"))
N = lambda w: u.normalize("NFC", w)  # noqa: E731
res = {"training": log, "neighbours": {}}
for w in ["फिल्म", "क्रिकेट", "सरकार", "डॉक्टर", "प्यार", "दिल्ली", "पानी", "गाँव"]:
    res["neighbours"][w] = [x for x, _ in wv.most_similar(N(w), topn=6)]
pairs = [("फ़िल्म", "फिल्म"), ("ख़बर", "खबर"), ("ज़िंदगी", "जिंदगी"), ("ज़्यादा", "ज्यादा"), ("हिन्दी", "हिंदी"), ("सम्बन्ध", "संबंध"),
         ("गये", "गए"), ("लिये", "लिए"), ("यहाँ", "यहां"), ("पहुँच", "पहुंच"), ("फ़ैसला", "फैसला"), ("बाज़ार", "बाजार")]
res["variant_cosine"] = {f"{a}/{b}": round(float(wv.similarity(N(a), N(b))), 3) for a, b in pairs}
vocab = [w for w in wv.index_to_key[:20000]]
rng = random.Random(SEED); rand = [float(wv.similarity(*rng.sample(vocab, 2))) for _ in range(2000)]
res["random_pair_cosine_mean"] = round(float(np.mean(rand)), 3); res["random_pair_cosine_p95"] = round(float(np.percentile(rand, 95)), 3)
an = [("राजा", "रानी", "लड़का", "लड़की"), ("राजा", "रानी", "पिता", "माता"), ("भाई", "बहन", "पति", "पत्नी"), ("बेटा", "बेटी", "भाई", "बहन"),
      ("अच्छा", "अच्छी", "बड़ा", "बड़ी"), ("गया", "गई", "आया", "आई"), ("लड़का", "लड़के", "कमरा", "कमरे"), ("किताब", "किताबें", "बात", "बातें"),
      ("जाता", "जाती", "करता", "करती"), ("दिन", "रात", "सुबह", "शाम"), ("आदमी", "औरत", "पुरुष", "स्त्री"), ("ठंडा", "गरम", "छोटा", "बड़ा")]
hits = []
for a, b, c, d in an:
    pred = [x for x, _ in wv.most_similar(positive=[N(b), N(c)], negative=[N(a)], topn=5)]
    hits.append({"analogy": f"{a}:{b} :: {c}:?", "expected": d, "top5": pred, "top1": pred[0] == N(d), "in_top5": N(d) in pred})
res["analogies"] = hits
res["analogy_top1"] = round(float(np.mean([h["top1"] for h in hits])), 3); res["analogy_top5"] = round(float(np.mean([h["in_top5"] for h in hits])), 3)
json.dump(res, open(f"{RESULTS}/embedding_checks.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps({k: v for k, v in res.items() if k != "analogies"}, ensure_ascii=False, indent=0)[:2500]); print([(h["analogy"], h["top5"][:3]) for h in hits])
