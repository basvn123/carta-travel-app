"""Trains the small classifier of the need answer (ROADMAP E1, E7; docs/logic/ask.md ASK-051).

    python scripts/train_ask_need.py eval          five-fold on the training lines, share taken by threshold
    python scripts/train_ask_need.py fit [out]     writes continent-app/src/data/ask-need.js

evals/need/train.tsv: label, language, text. s self, a afraid, o sad with a trip, t anything else.
Two linear models over hashed words, pairs, triples and runs of 3 to 5 letters, idf weighted, four bits
a weight: NEED (s and a against the rest) and WHO (s against a). The feature code has a twin in
continent-app/src/lib/ask/need.js; change both. Needs numpy, scipy and scikit-learn.
"""
import base64
import os
import re
import sys
import unicodedata

import numpy as np
from scipy.sparse import csr_matrix, diags
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = {"NEED": 32768, "WHO": 8192}
C = 3


def bare(s):
    s = unicodedata.normalize("NFD", s.replace("ß", "ss").replace("œ", "oe").replace("Œ", "oe"))
    s = "".join(c for c in s if not unicodedata.category(c).startswith("M")).lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def fnv(s):
    x = 2166136261
    for c in s.encode("ascii", "ignore"):
        x = ((x ^ c) * 16777619) & 0xFFFFFFFF
    return x


def runs_of(text):
    w = bare(text).split()
    out = {f"w {a}" for a in w}
    out |= {f"b {a} {b}" for a, b in zip(w, w[1:])}
    out |= {" ".join(("t", *w[i:i + 3])) for i in range(len(w) - 2)}
    for a in w:
        p = f"<{a}>"
        out |= {f"c {p[i:i + n]}" for n in (3, 4, 5) for i in range(len(p) - n + 1)}
    return [fnv(x) for x in out]


def matrix(texts, size):
    cols, ptr, vals = [], [0], []
    for t in texts:
        f = sorted({x % size for x in runs_of(t)})
        cols += f
        vals += [1 / np.sqrt(len(f) or 1)] * len(f)
        ptr.append(len(cols))
    return csr_matrix((vals, cols, ptr), shape=(len(texts), size))


def fitted(x, y):
    """Whole weights of four bits, the step between them and the base."""
    idf = np.log(1 + x.shape[0] / (1 + np.asarray((x > 0).sum(0)).ravel())) / 3
    m = LogisticRegression(C=C, solver="liblinear", max_iter=200).fit(x @ diags(idf), y)
    w = m.coef_[0] * idf
    cut = np.quantile(np.abs(w[w != 0]), 0.995)
    return np.clip(np.round(w / cut * 7), -7, 7).astype(int), cut / 7, float(m.intercept_[0])


def packed(k):
    k = (k + 8).astype(np.uint8)
    return base64.b64encode(bytes(k[0::2] | (k[1::2] << 4))).decode()


def main(argv):
    with open(os.path.join(ROOT, "evals", "need", "train.tsv"), encoding="utf-8") as f:
        rows = [line.rstrip("\n").split("\t", 2) for line in f]
    label = np.array([r[0] for r in rows])
    need = np.isin(label, ["s", "a"])
    x = matrix([r[2] for r in rows], SIZE["NEED"])
    if argv[:1] == ["eval"]:
        z = np.zeros(len(rows))
        for tr, te in StratifiedKFold(5, shuffle=True, random_state=1).split(x, label):
            k, step, base = fitted(x[tr], need[tr])
            z[te] = x[te] @ (k * step) + base
        p = 1 / (1 + np.exp(-z))
        for t in (0.22, 0.35, 0.6, 0.9):
            print(t, " ".join(f"{g} {np.mean(p[label == g] > t):.3f}" for g in "saot"))
        return
    k, step, base = fitted(x, need)
    k2, step2, base2 = fitted(matrix([r[2] for r in rows if r[0] in "sa"], SIZE["WHO"]), label[need] == "s")
    out = argv[1] if len(argv) > 1 else os.path.join(ROOT, "continent-app", "src", "data", "ask-need.js")
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write("// Made by scripts/train_ask_need.py (docs/logic/ask.md ASK-051), not to be edited: how much each run of letters and words says that a line is no travel question.\n")
        for name, kk, s, b in (("NEED", k, step, base), ("WHO", k2, step2, base2)):
            f.write(f"export const {name} = {{ size: {SIZE[name]}, step: {s:.6f}, base: {b:.6f}, bits: '{packed(kk)}' }};\n")


if __name__ == "__main__":
    main(sys.argv[1:])
