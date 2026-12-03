"""Type-token, coverage, Zipf, Heaps and length statistics."""
from __future__ import annotations

import collections
import math
import random
import statistics
from dataclasses import dataclass, field
from typing import Iterable

from .tokenize import aksharas

COVERAGE_POINTS = (10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 95, 98, 99, 100)


def coverage_table(counts: collections.Counter, points=COVERAGE_POINTS) -> list[dict]:
    """How many of the most frequent types are needed to cover p% of all tokens."""
    total = sum(counts.values())
    ranked = sorted(counts.values(), reverse=True)
    rows, cum, targets = [], 0, list(points)
    for rank, c in enumerate(ranked, 1):
        cum += c
        while targets and cum * 100.0 >= targets[0] * total - 1e-9:
            rows.append({"coverage_pct": targets[0], "types_needed": rank,
                         "pct_of_vocabulary": round(100.0 * rank / len(ranked), 4)})
            targets.pop(0)
        if not targets:
            break
    return rows


def _fit(xs, ys):
    n = len(xs)
    if n < 2:
        return float("nan"), float("nan")
    mx, my = sum(xs) / n, sum(ys) / n
    den = sum((x - mx) ** 2 for x in xs)
    if den == 0:
        return float("nan"), float("nan")
    b = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den
    return b, my - b * mx


def zipf_slope(counts: collections.Counter, lo: int = 10, hi: int = 10000) -> float:
    ranked = sorted(counts.values(), reverse=True)[:hi]
    pts = [(math.log10(r), math.log10(c)) for r, c in enumerate(ranked, 1) if r >= lo]
    return _fit([p[0] for p in pts], [p[1] for p in pts])[0]


def heaps_curve(docs_tokens: list[list[str]], seed: int = 42, step: float = 1.25):
    """(tokens_read, types_seen) points with documents in a fixed random order, plus fitted K, beta."""
    order = list(range(len(docs_tokens)))
    random.Random(seed).shuffle(order)
    seen, n, pts, nxt = set(), 0, [], 100
    for i in order:
        for t in docs_tokens[i]:
            n += 1
            seen.add(t)
            if n >= nxt:
                pts.append((n, len(seen)))
                nxt = int(nxt * step) + 1
    if n and (not pts or pts[-1][0] != n):
        pts.append((n, len(seen)))
    fit_pts = [(a, b) for a, b in pts if a >= min(10000, max(100, n // 100))]
    beta, a = _fit([math.log10(a) for a, _ in fit_pts], [math.log10(b) for _, b in fit_pts])
    return pts, (10 ** a if a == a else float("nan")), beta


@dataclass
class TypeTokenReport:
    tokens: int
    types: int
    ttr: float
    hapax: int
    dis_legomena: int
    coverage: list[dict]
    zipf_slope: float
    top: list[tuple[str, int]] = field(default_factory=list)

    def as_dict(self):
        return self.__dict__.copy()


def type_token(counts: collections.Counter, top_n: int = 100) -> TypeTokenReport:
    N, V = sum(counts.values()), len(counts)
    fof = collections.Counter(counts.values())
    return TypeTokenReport(
        tokens=N, types=V, ttr=round(V / N, 6) if N else 0.0,
        hapax=fof[1], dis_legomena=fof[2], coverage=coverage_table(counts) if N else [],
        zipf_slope=round(zipf_slope(counts), 4) if V > 20 else float("nan"),
        top=counts.most_common(top_n),
    )


def describe(xs: Iterable[int]) -> dict:
    xs = sorted(xs)
    n = len(xs)
    if not n:
        return {"n": 0}
    q = lambda p: xs[min(n - 1, int(p * n))]  # noqa: E731
    return {"n": n, "mean": round(statistics.fmean(xs), 2), "median": q(0.5),
            "sd": round(statistics.pstdev(xs), 2), "p10": q(0.1), "p90": q(0.9), "p99": q(0.99),
            "max": xs[-1], "mode": collections.Counter(xs).most_common(1)[0][0]}


def word_length_distribution(counts: collections.Counter) -> dict:
    """Length histograms by tokens and by types, in aksharas and in Unicode code points."""
    out = {k: collections.Counter() for k in ("tokens_aksharas", "types_aksharas", "tokens_codepoints", "types_codepoints")}
    for w, c in counts.items():
        a, n = aksharas(w), len(w)
        out["tokens_aksharas"][a] += c
        out["types_aksharas"][a] += 1
        out["tokens_codepoints"][n] += c
        out["types_codepoints"][n] += 1
    return out


def mean_of_hist(h: collections.Counter) -> float:
    t = sum(h.values())
    return round(sum(k * v for k, v in h.items()) / t, 2) if t else float("nan")
