"""Shared models: TF-IDF + logistic regression, averaged FastText + logistic regression,
and a text CNN (Kim, 2014) on frozen FastText embeddings, in PyTorch."""
import numpy as np, torch, torch.nn as nn
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import accuracy_score, f1_score
from hindi_corpus import words
from common import SEED, logistic_regression

torch.set_num_threads(2)


def tfidf_word_lr(train_texts, y, C=10.0):
    v = TfidfVectorizer(tokenizer=words, lowercase=False, token_pattern=None, min_df=2, sublinear_tf=True,
                        ngram_range=(1, 2), max_features=100000)
    m = logistic_regression(C, max_iter=4000, class_weight="balanced").fit(v.fit_transform(train_texts), y)
    return lambda texts: m.predict(v.transform(texts)), (v, m)


def tfidf_char_lr(train_texts, y, C=10.0):
    v = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), min_df=3, sublinear_tf=True, max_features=150000)
    m = logistic_regression(C, max_iter=4000, class_weight="balanced").fit(v.fit_transform(train_texts), y)
    return lambda texts: m.predict(v.transform(texts)), (v, m)


def doc_vectors(texts, wv):
    out = np.zeros((len(texts), wv.vector_size), dtype=np.float32)
    for i, t in enumerate(texts):
        ws = words(t)
        if ws:
            out[i] = np.mean([wv[w] for w in ws], axis=0)
    return out


def fasttext_avg_lr(train_texts, y, wv, C=10.0):
    m = logistic_regression(C, max_iter=4000, class_weight="balanced").fit(doc_vectors(train_texts, wv), y)
    return lambda texts: m.predict(doc_vectors(texts, wv)), m


class TextCNN(nn.Module):
    def __init__(self, emb, n_classes, n_filters=64, sizes=(3, 4, 5), dropout=0.5):
        super().__init__()
        self.emb = nn.Embedding.from_pretrained(torch.tensor(emb), freeze=True, padding_idx=0)
        self.convs = nn.ModuleList(nn.Conv1d(emb.shape[1], n_filters, k) for k in sizes)
        self.drop = nn.Dropout(dropout)
        self.fc = nn.Linear(n_filters * len(sizes), n_classes)

    def forward(self, x):
        e = self.emb(x).transpose(1, 2)
        h = torch.cat([torch.relu(c(e)).max(dim=2).values for c in self.convs], dim=1)
        return self.fc(self.drop(h))


def train_cnn(train_texts, y_train, val_texts, y_val, wv, max_len=300, epochs=10, seed=SEED, log=None):
    """FastText vectors give every word (even unseen ones) a vector from its character n-grams,
    so the vocabulary covers train, validation and test words without using any labels."""
    torch.manual_seed(seed); np.random.seed(seed)
    classes = sorted(set(y_train)); cid = {c: i for i, c in enumerate(classes)}
    vocab = {"<pad>": 0}
    def encode(texts):
        X = np.zeros((len(texts), max_len), dtype=np.int64)
        for i, t in enumerate(texts):
            for j, w in enumerate(words(t)[:max_len]):
                X[i, j] = vocab.setdefault(w, len(vocab))
        return X
    Xtr, Xva = encode(train_texts), encode(val_texts)
    emb = np.zeros((200000, wv.vector_size), dtype=np.float32)   # room for test words added later
    model_state = {"vocab": vocab, "emb": emb, "classes": classes}
    def fill():
        for w, i in vocab.items():
            if i and not emb[i].any():
                emb[i] = wv[w]
    fill()
    net = TextCNN(emb, len(classes))
    opt = torch.optim.Adam([p for p in net.parameters() if p.requires_grad], lr=1e-3, weight_decay=1e-4)
    ytr = torch.tensor([cid[c] for c in y_train]); counts = torch.bincount(ytr, minlength=len(classes)).float()
    lossf = nn.CrossEntropyLoss(weight=(counts.sum() / counts) / len(classes))
    best, best_state = -1, None
    for ep in range(epochs):
        net.train(); perm = torch.randperm(len(Xtr))
        for b in range(0, len(perm), 64):
            idx = perm[b:b + 64]; opt.zero_grad()
            loss = lossf(net(torch.tensor(Xtr[idx])), ytr[idx]); loss.backward(); opt.step()
        net.eval()
        with torch.no_grad():
            pv = net(torch.tensor(Xva)).argmax(1).numpy()
        f1 = f1_score([cid[c] for c in y_val], pv, average="macro")
        if log is not None: log.append({"epoch": ep + 1, "val_macro_f1": round(f1, 4)})
        if f1 > best:
            best, best_state = f1, {k: v.clone() for k, v in net.state_dict().items()}
    net.load_state_dict(best_state); net.eval()
    def predict(texts):
        X = encode(texts); fill()
        with torch.no_grad():
            net.emb.weight.data = torch.tensor(emb)
            return np.array([classes[i] for i in net(torch.tensor(X)).argmax(1).numpy()])
    return predict, best


def scores(y_true, y_pred, pos=None):
    out = {"accuracy": round(accuracy_score(y_true, y_pred), 4), "macro_f1": round(f1_score(y_true, y_pred, average="macro"), 4)}
    if pos is not None:
        out[f"f1_{pos}"] = round(f1_score(y_true, y_pred, pos_label=pos, average="binary"), 4)
    return out
