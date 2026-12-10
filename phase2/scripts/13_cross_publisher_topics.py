"""Part 2b - The fix in action: train a topic classifier on BBC Hindi, test it on Dainik Bhaskar.
BBC writes फ़िल्म / ख़बर, Bhaskar writes फिल्म / खबर: a word model trained on one house style
meets unfamiliar spellings in the other. Does orthographic normalisation close the transfer gap?"""
import json
import numpy as np, pandas as pd
from gensim.models import FastText
from sklearn.model_selection import train_test_split
from hindi_corpus import words
from common import DATA, MODELS, RESULTS, SEED, EN
from nn_models import fasttext_avg_lr, scores, tfidf_char_lr, tfidf_word_lr, train_cnn
from ortho import mask_publisher, normalize_orthography

df = pd.read_csv(f"{DATA}/topics.tsv", sep="\t")
bbc_tr = df[(df.publisher == "bbc") & (df.split == "train")]
bbc_tr, bbc_dev = train_test_split(bbc_tr, test_size=0.1, stratify=bbc_tr.topic, random_state=SEED)
bbc_te = df[(df.publisher == "bbc") & (df.split == "val")]          # in-publisher test (never used for tuning)
bh_te = df[df.publisher == "bhaskar"]                               # cross-publisher test
wv = FastText.load(f"{MODELS}/fasttext_clean.model").wv
LEVELS = {"L0_raw": lambda t: mask_publisher(t), "L1_destyled": lambda t: normalize_orthography(mask_publisher(t))}
res = {"sizes": {"bbc_train": len(bbc_tr), "bbc_dev": len(bbc_dev), "bbc_test": len(bbc_te), "bhaskar_test": len(bh_te)},
       "labels": {k: EN[k] for k in sorted(df.topic.unique())}}
for lv, fn in LEVELS.items():
    a, d = bbc_tr.text.map(fn).tolist(), bbc_dev.text.map(fn).tolist()
    tin, tout = bbc_te.text.map(fn).tolist(), bh_te.text.map(fn).tolist()
    vocab = set(w for t in a for w in words(t))
    toks = [w for t in tout for w in words(t)]
    res.setdefault("bhaskar_oov_rate", {})[lv] = round(sum(w not in vocab for w in toks) / len(toks), 4)
    out = {}
    for name, (pred, _) in (("tfidf_word_lr", tfidf_word_lr(a, bbc_tr.topic)), ("tfidf_char_lr", tfidf_char_lr(a, bbc_tr.topic)),
                            ("fasttext_avg_lr", fasttext_avg_lr(a, bbc_tr.topic, wv))):
        out[name] = {"bbc": scores(bbc_te.topic, pred(tin)), "bhaskar": scores(bh_te.topic, pred(tout))}
    pred, _ = train_cnn(a, bbc_tr.topic.tolist(), d, bbc_dev.topic.tolist(), wv, epochs=10)
    out["cnn_fasttext"] = {"bbc": scores(bbc_te.topic, pred(tin)), "bhaskar": scores(bh_te.topic, pred(tout))}
    for m in out:
        out[m]["transfer_gap_macro_f1"] = round(out[m]["bbc"]["macro_f1"] - out[m]["bhaskar"]["macro_f1"], 4)
    res[lv] = out
    print(lv, res["bhaskar_oov_rate"][lv], json.dumps({m: (o["bbc"]["macro_f1"], o["bhaskar"]["macro_f1"]) for m, o in out.items()}), flush=True)
# spelling mismatch on the words that matter most for this task
bt = " ".join(bbc_tr.text); ht = " ".join(bh_te.text)
pairs = [("फ़िल्म", "फिल्म"), ("ख़बर", "खबर"), ("ज़्यादा", "ज्यादा"), ("फ़ैसला", "फैसला"), ("हिन्दी", "हिंदी"), ("गये", "गए"), ("लिये", "लिए")]
import unicodedata as u
res["variant_counts"] = {f"{a}/{b}": {"bbc_train": [bt.count(u.normalize("NFC", a)), bt.count(b)],
                                       "bhaskar_test": [ht.count(u.normalize("NFC", a)), ht.count(b)]} for a, b in pairs}
json.dump(res, open(f"{RESULTS}/part2b_cross_publisher.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
