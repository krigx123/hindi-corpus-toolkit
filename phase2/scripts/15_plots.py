"""Figures for Part 2 (Part 1 figures are drawn by 11_fingerprint.py)."""
import json
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
import numpy as np
from common import PLOTS, RESULTS
plt.rcParams.update({"figure.dpi": 130, "axes.spines.top": False, "axes.spines.right": False, "font.size": 9})
GREY, ACC, LIGHT = "#9aa0a8", "#1f6fd1", "#cfd3d8"
a = json.load(open(f"{RESULTS}/part2_shortcut_audit.json", encoding="utf-8"))
rows = [("Majority class", a["probe_majority"]["accuracy"], LIGHT),
        ("Length only", a["probe_length_only"]["all"]["accuracy"], LIGHT),
        ("Publisher only (never reads text)", a["probe_publisher_prior"]["all"]["accuracy"], GREY),
        ("Orthography only, after normalising", a["probe_orthography_only_after_L1"]["all"]["accuracy"], GREY),
        ("Orthography only (no words at all)", a["probe_orthography_only"]["all"]["accuracy"], ACC),
        ("Word TF-IDF detector (reads everything)", a["levels"]["L0_raw"]["tfidf_word_lr"]["all"]["accuracy"], "#333")]
fig, ax = plt.subplots(figsize=(7.6, 3.2))
ax.barh(range(len(rows)), [r[1] for r in rows], color=[r[2] for r in rows])
for i, r in enumerate(rows): ax.text(r[1] + .005, i, f"{r[1]:.1%}", va="center")
ax.set_yticks(range(len(rows))); ax.set_yticklabels([r[0] for r in rows]); ax.set_xlim(0, 1.08)
ax.set_xlabel("test accuracy, fake vs real")
ax.set_title("Spelling and punctuation alone separate fake from real: 92% accuracy", fontsize=10)
fig.tight_layout(); fig.savefig(f"{PLOTS}/p2_probes.png"); plt.close(fig)

c = json.load(open(f"{RESULTS}/part2c_genre_probe.json", encoding="utf-8"))
cats = ["India", "Sports", "Entertainment", "World", "Science", "Social"]
ms = [("tfidf_word_lr", "word TF-IDF", GREY), ("cnn_fasttext", "CNN + FastText", ACC), ("tfidf_char_lr", "char TF-IDF", "#6b7280")]
fig, ax = plt.subplots(figsize=(7, 3.4)); x = np.arange(len(cats))
for i, (m, lab, col) in enumerate(ms):
    v = [c["flagged_fake_share"][m]["bbc_by_category"][k] for k in cats]
    ax.bar(x + (i - 1) * .27, v, .27, color=col, label=lab)
ax.set_xticks(x); ax.set_xticklabels([f"{k}" for k in cats]); ax.set_ylabel("share flagged 'fake'")
ax.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0)); ax.legend(frameon=False)
ax.set_title("Real BBC Hindi articles flagged as fake, by BBC section\n(the 'Social' section covers viral posts and social-media stories)", fontsize=10)
fig.tight_layout(); fig.savefig(f"{PLOTS}/p2c_bbc_flagged.png"); plt.close(fig)

t = json.load(open(f"{RESULTS}/part2b_cross_publisher.json", encoding="utf-8"))
ms = [("tfidf_word_lr", "word TF-IDF"), ("tfidf_char_lr", "char TF-IDF"), ("fasttext_avg_lr", "FastText avg"), ("cnn_fasttext", "CNN + FastText")]
fig, ax = plt.subplots(figsize=(7, 3.4)); x = np.arange(len(ms))
ax.bar(x - .3, [t["L0_raw"][m]["bbc"]["macro_f1"] for m, _ in ms], .2, color=LIGHT, label="BBC test (same publisher)")
ax.bar(x - .1, [t["L0_raw"][m]["bhaskar"]["macro_f1"] for m, _ in ms], .2, color=GREY, label="Bhaskar, raw text")
ax.bar(x + .1, [t["L1_destyled"][m]["bhaskar"]["macro_f1"] for m, _ in ms], .2, color=ACC, label="Bhaskar, normalised text")
for i, (m, _) in enumerate(ms):
    d = t["L1_destyled"][m]["bhaskar"]["macro_f1"] - t["L0_raw"][m]["bhaskar"]["macro_f1"]
    ax.text(i + .1, t["L1_destyled"][m]["bhaskar"]["macro_f1"] + .015, f"{d:+.3f}", ha="center", fontsize=8, color=ACC)
ax.set_xticks(x); ax.set_xticklabels([l for _, l in ms]); ax.set_ylabel("macro-F1"); ax.set_ylim(0, 1.05)
ax.legend(frameon=False, fontsize=8, ncol=3, loc="upper center", bbox_to_anchor=(.5, -.12))
ax.set_title("Topic classifier trained on BBC, tested on Dainik Bhaskar", fontsize=10)
fig.tight_layout(); fig.savefig(f"{PLOTS}/p2b_transfer.png"); plt.close(fig)
print("ok")
