"""Trains the small word model of the "can't search for that yet" note (ROADMAP E1, E7; docs/logic/ask.md ASK-049).

    python scripts/train_ask_things.py eval     five-fold on the lists, share taken by threshold
    python scripts/train_ask_things.py fit      writes continent-app/src/data/ask-things.js

scripts/data/ask-things/ holds words that name a thing a traveller could look for (waterfall, sushi, parking),
scripts/data/ask-fillers/ words that do not (now, destination, my daughter, to learn), six languages. A word on
both counts as a filler. One linear model over the hashed word and its runs of 2 to 6 letters, idf weighted, four
bits a weight. The feature code has a twin in continent-app/src/lib/ask/things.js; change both. Needs numpy, scipy
and scikit-learn.
"""
import base64
import glob
import os
import re
import sys
import unicodedata

import numpy as np
from scipy.sparse import csr_matrix, diags
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = 65536
C = 30


def bare(s):
    s = unicodedata.normalize("NFD", s.replace("ß", "ss").replace("œ", "oe").replace("æ", "ae"))
    s = "".join(c for c in s if not unicodedata.category(c).startswith("M")).lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def listed(folder):
    out = set()
    for path in glob.glob(os.path.join(ROOT, "scripts", "data", folder, "*.txt")):
        with open(path, encoding="utf-8") as f:
            out |= {w for line in f for w in bare(line).split() if len(w) > 2}
    return out


def fnv(s):
    x = 2166136261
    for c in s.encode():
        x = ((x ^ c) * 16777619) & 0xFFFFFFFF
    return x


def runs_of(word):
    p = f"<{word}>"
    return {fnv(f"w {word}")} | {fnv(f"c {p[i:i + n]}") for n in (2, 3, 4, 5, 6) for i in range(len(p) - n + 1)}


def matrix(words):
    cols, ptr, vals = [], [0], []
    for w in words:
        f = sorted({x % SIZE for x in runs_of(w)})
        cols += f
        vals += [1 / np.sqrt(len(f))] * len(f)
        ptr.append(len(cols))
    return csr_matrix((vals, cols, ptr), shape=(len(words), SIZE))


def fitted(x, y):
    """Whole weights of four bits, the step between them and the base."""
    idf = np.log(1 + x.shape[0] / (1 + np.asarray((x > 0).sum(0)).ravel())) / 3
    m = LogisticRegression(C=C, solver="liblinear", max_iter=300).fit(x @ diags(idf), y)
    w = m.coef_[0] * idf
    cut = np.quantile(np.abs(w[w != 0]), 0.995)
    return np.clip(np.round(w / cut * 7), -7, 7).astype(int), cut / 7, float(m.intercept_[0])


def main(argv):
    fillers = listed("ask-fillers")
    things = listed("ask-things") - fillers
    words = sorted(things) + sorted(fillers)
    y = np.array([True] * len(things) + [False] * len(fillers))
    x = matrix(words)
    print(f"{len(things)} things, {len(fillers)} fillers")
    if argv[:1] == ["eval"]:
        z = np.zeros(len(y))
        for tr, te in StratifiedKFold(5, shuffle=True, random_state=1).split(x, y):
            k, step, base = fitted(x[tr], y[tr])
            z[te] = x[te] @ (k * step) + base
        p = 1 / (1 + np.exp(-z))
        for t in (0.5, 0.7, 0.8, 0.9, 0.95):
            print(f"from {t}: things {np.mean(p[y] >= t):.3f}, fillers {np.mean(p[~y] >= t):.3f}")
        return
    k, step, base = fitted(x, y)
    k = (k + 8).astype(np.uint8)
    bits = base64.b64encode(bytes(k[0::2] | (k[1::2] << 4))).decode()
    with open(os.path.join(ROOT, "continent-app", "src", "data", "ask-things.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// Made by scripts/train_ask_things.py (docs/logic/ask.md ASK-049), not to be edited: how much each run of letters says that a word names a thing somebody could look for.\n")
        f.write(f"export const THINGS = {{ size: {SIZE}, step: {step:.6f}, base: {base:.6f}, bits: '{bits}' }};\n")


if __name__ == "__main__":
    main(sys.argv[1:])
