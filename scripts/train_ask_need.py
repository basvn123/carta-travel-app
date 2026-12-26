"""Trains the small classifier of the need answer (ROADMAP E1, E7; docs/logic/ask.md ASK-051).

    python scripts/train_ask_need.py eval          five-fold on the training lines, share taken by threshold
    python scripts/train_ask_need.py fit [out]     writes continent-app/src/data/ask-need.js

evals/need/train.tsv: label, language, text. s self, a afraid, d an emergency with nobody behind it, o sad with a
trip, t anything else. Linear models over hashed words, pairs, triples and runs of 3 to 5 letters, idf weighted,
four bits a weight: NEED (s, a and d against the rest), and one for each kind against the other two (KINDS). The
feature code has a twin in continent-app/src/lib/ask/need.js; change both. Needs numpy, scipy and scikit-learn.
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
SIZE = {"NEED": 32768, "KIND": 16384}
C = {"NEED": 3, "KIND": 1}


KINDS = (("self", "s"), ("afraid", "a"), ("danger", "d"))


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


def fitted(x, y, c=C["NEED"]):
    """Whole weights of four bits, the step between them and the base."""
    idf = np.log(1 + x.shape[0] / (1 + np.asarray((x > 0).sum(0)).ravel())) / 3
    m = LogisticRegression(C=c, solver="liblinear", max_iter=200).fit(x @ diags(idf), y)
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
    need = np.isin(label, ["s", "a", "d"])
    x = matrix([r[2] for r in rows], SIZE["NEED"])
    kind = label[need]
    xk = matrix([r[2] for r in rows if r[0] in "sad"], SIZE["KIND"])
    if argv[:1] == ["eval"]:
        z = np.zeros(len(rows))
        for tr, te in StratifiedKFold(5, shuffle=True, random_state=1).split(x, label):
            k, step, base = fitted(x[tr], need[tr])
            z[te] = x[te] @ (k * step) + base
        p = 1 / (1 + np.exp(-z))
        for t in (0.22, 0.35, 0.6, 0.9):
            print(t, " ".join(f"{g} {np.mean(p[label == g] > t):.3f}" for g in "sadot"))
        z = np.zeros((len(kind), 3))
        for tr, te in StratifiedKFold(5, shuffle=True, random_state=1).split(xk, kind):
            for i, (_, g) in enumerate(KINDS):
                k, step, base = fitted(xk[tr], kind[tr] == g, C["KIND"])
                z[te, i] = xk[te] @ (k * step) + base
        p = np.exp(z) / np.exp(z).sum(1, keepdims=True)
        right = np.array(["sad"[i] for i in p.argmax(1)]) == kind
        for t in (0.5, 0.6, 0.7, 0.8):
            on = p.max(1) >= t
            print(f"kind from {t}: said of {on.mean():.3f}, right {right[on].mean():.3f}")
        return
    k, step, base = fitted(x, need)
    out = argv[1] if len(argv) > 1 else os.path.join(ROOT, "continent-app", "src", "data", "ask-need.js")
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write("// Made by scripts/train_ask_need.py (docs/logic/ask.md ASK-051), not to be edited: how much each run of letters and words says that a line is no travel question.\n")
        f.write(f"export const NEED = {{ size: {SIZE['NEED']}, step: {step:.6f}, base: {base:.6f}, bits: '{packed(k)}' }};\n")
        f.write("export const KINDS = {\n")
        for name, g in KINDS:
            k, step, base = fitted(xk, kind == g, C["KIND"])
            f.write(f"  {name}: {{ size: {SIZE['KIND']}, step: {step:.6f}, base: {base:.6f}, bits: '{packed(k)}' }},\n")
        f.write("};\n")


if __name__ == "__main__":
    main(sys.argv[1:])
