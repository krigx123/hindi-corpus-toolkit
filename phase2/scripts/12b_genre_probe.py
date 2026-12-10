"""Part 2c - What does the 'fake' label really mean? Apply the fake-news detectors (trained on the
fake-news dataset) to two publishers they never saw, whose articles are ALL real news: BBC Hindi and
Dainik Bhaskar. If the detectors had learned falsehood, they would flag few of these. If they learned
'this reads like a fact-check / viral-post story', they will flag BBC's social-media stories most."""
import json, os, re
import numpy as np, pandas as pd
from gensim.models import FastText
from hindi_corpus import words
from common import DATA, MODELS, RESULTS, EN
from nn_models import tfidf_char_lr, tfidf_word_lr, train_cnn
from ortho import mask_publisher

fn = pd.read_csv(f"{DATA}/fakenews.tsv", sep="\t")
tr, va = fn[fn.split == "train"], fn[fn.split == "val"]
L0 = lambda t: mask_publisher(t)  # noqa: E731
raw = os.environ.get("RAW_SOURCES", "/home/claude/raw") + "/AadiSrivastava05_BBC-Hindi-News-Dataset-with-web-scraping-script/bbc_hindi_articles_with_categories_cleaned.csv"
bbc = pd.read_csv(raw).dropna(subset=["Content"])
bbc["text"] = bbc.Headline.fillna("") + "\n" + bbc.Content.astype(str)
bbc = bbc.drop_duplicates("text")
bbc = bbc[bbc.text.map(lambda t: len(words(t))) >= 30]
bh = pd.read_csv(f"{DATA}/publishers.tsv", sep="\t").query("publisher == 'bhaskar'")
wv = FastText.load(f"{MODELS}/fasttext_clean.model").wv
models = {"tfidf_word_lr": tfidf_word_lr(tr.text.map(L0).tolist(), tr.label)[0],
          "tfidf_char_lr": tfidf_char_lr(tr.text.map(L0).tolist(), tr.label)[0],
          "cnn_fasttext": train_cnn(tr.text.map(L0).tolist(), tr.label.tolist(), va.text.map(L0).tolist(), va.label.tolist(), wv, epochs=8)[0]}
res = {"bbc_articles": len(bbc), "bhaskar_articles": len(bh), "flagged_fake_share": {}}
for m, pred in models.items():
    pb = pred(bbc.text.map(L0).tolist()); ph = pred(bh.text.map(L0).tolist())
    bbc[m] = pb
    res["flagged_fake_share"][m] = {
        "bhaskar_all": round(float((ph == "fake").mean()), 4), "bbc_all": round(float((pb == "fake").mean()), 4),
        "bbc_by_category": {EN.get(c, c): round(float((bbc[bbc.Category == c][m] == "fake").mean()), 4)
                            for c in bbc.Category.unique()}}
# share of BBC articles that talk about viral posts / claims (genre words), by category
gw = re.compile("वायरल|दावा|दावे|फ़ेक|फेक|फ़र्ज़ी|फर्जी|अफ़वाह|अफवाह|सोशल मीडिया")
res["bbc_genre_word_share_by_category"] = {EN.get(c, c): round(float(bbc[bbc.Category == c].text.str.contains(gw).mean()), 4)
                                           for c in bbc.Category.unique()}
ex = bbc[(bbc.tfidf_word_lr == "fake") & (bbc.cnn_fasttext == "fake")].Headline.head(8).tolist()
res["examples_bbc_flagged_fake_by_both"] = ex
json.dump(res, open(f"{RESULTS}/part2c_genre_probe.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(res, ensure_ascii=False, indent=1))
