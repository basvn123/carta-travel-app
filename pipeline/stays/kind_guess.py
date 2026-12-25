"""An estimate for a star class that stands in a place but has no price we trust (D10).

On since the owner's yes of 2026-12-25 (`stays.kind_guess` in continent-app/config/pricing.json).

Only two, three and four stars, and only where hotels of that class were seen in the place
and their price was thrown out (too few hotels, or a price that contradicts the other kinds).
A class nobody saw stays empty: a guess would say there is such a hotel.

The guess is the price of the place's other kinds, times what the class usually costs against
those kinds in the same country. A kind whose ratio varies little between towns weighs more. A
guess that contradicts a price we do trust is not given.

It stands apart, in the record's `guess`, never in `beds`, `month` or `src`: everything that
reads a bed price there (gates, coverage, medians, trips, pages) may take it for a price we
found. The app reads `guess` only when the traveller asks for that class, and says estimate.
"""

import math
from statistics import median, pstdev

from bed_rules import MIN_PROPS, OUTLIER_X, order_violations, under_floor

KINDS = ("hotel2", "hotel3", "hotel4")
FROM = ("dorm", "private", "hotel2", "hotel3", "hotel4", "hotel5", "bnb_home")
PEERS_MIN = 8           # towns of the country that have both kinds; fewer give no ratio
# Spread that stays even when the ratio is the same everywhere, and the noise of one property's price.
BASE, NOISE = 0.15, 0.3
# Median distance to our own price where 3 to 7 hotels of the class carry it and that price was
# hidden (446, 1,260 and 1,065 places, 2026-12-25). It says nothing about places whose own price
# was thrown out, and it is not an outside check.
ERR = {"hotel2": 0.13, "hotel3": 0.13, "hotel4": 0.15}


def _value(rec, tier):
    v = (rec.get("beds") or {}).get(tier)
    return v.get("2") if isinstance(v, dict) else v


def _known(rec):
    """{kind: (price, properties)} that may teach or carry a guess."""
    out = {}
    for t in FROM:
        s = (rec.get("src") or {}).get(t) or {}
        v = _value(rec, t)
        if v and (s.get("n") or 0) >= MIN_PROPS:
            out[t] = (v, s["n"])
    return out


def ratios(records, country_of):
    """{country: {(kind, other kind): [(place, price of kind / price of other)]}}"""
    out = {}
    for i, rec in records.items():
        known = _known(rec)
        for t in KINDS:
            for o in known:
                if t in known and o != t:
                    out.setdefault(country_of.get(i), {}).setdefault((t, o), []).append((i, known[t][0] / known[o][0]))
    return out


def guess(place, rec, kind, by_pair):
    """The price of `kind` from the other kinds of the place, or None. The place teaches itself nothing."""
    total = weight = 0.0
    for o, (price, n) in _known(rec).items():
        rs = [r for i, r in by_pair.get((kind, o), ()) if i != place]
        if o == kind or len(rs) < PEERS_MIN:
            continue
        w = 1 / (pstdev(map(math.log, rs)) ** 2 + BASE ** 2 + NOISE ** 2 / n)
        total += w * math.log(price * median(rs))
        weight += w
    return math.exp(total / weight) if weight else None


def fits(rec, new, medians):
    """True when these guesses contradict nothing: not each other, not a price we trust, not the country."""
    beds = {**rec["beds"], **new}
    before = set(order_violations(rec["beds"]))
    return not (set(order_violations(beds)) - before or under_floor(new)
                or any(medians.get(t) and v > OUTLIER_X * medians[t] for t, v in new.items()))


def add(records, seen, country_of, medians):
    """Give the records their guesses: rec["guess"][kind] = {eur, month: twelve prices, err}.
    `seen`: {place: kinds with a hotel seen there}. `medians`: the country medians of the
    trusted prices. Returns [(place, kind, price)]."""
    pairs = ratios(records, country_of)
    done = []
    for i, rec in records.items():
        cc = country_of.get(i)
        new = {}
        for t in KINDS:
            if t in seen.get(i, ()) and t not in rec["beds"]:
                g = guess(i, rec, t, pairs.get(cc, {}))
                if g and fits(rec, {t: round(g)}, medians.get(cc, {})):
                    new[t] = round(g)
        if not new or not fits(rec, new, medians.get(cc, {})):
            continue
        shape = _shape(rec)
        for t, v in new.items():
            rec.setdefault("guess", {})[t] = {"eur": v, "month": [round(v * m) for m in shape], "err": ERR[t]}
            done.append((i, t, v))
    return done


def _shape(rec):
    """The place's own season over its trusted kinds: twelve factors around the yearly price."""
    curves = [[m / _value(rec, t) for m in months] for t, months in rec["month"].items() if _value(rec, t)]
    return [median(c) for c in zip(*curves)] if curves else [1.0] * 12
