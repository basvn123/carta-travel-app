"""What a home for two probably costs where nothing was found (D10). Run by hand after a build, never by the box.

  python pipeline/stays/home_guess.py --stays <dir>          writes home_estimates.json beside this file
  python pipeline/stays/home_guess.py --stays <dir> --check  how far off it is, on towns whose price is hidden

<dir> holds the country files of a build. home_extra.py puts the estimates into the next build, only where
that build has no home, no hotel and no Airbnb price.

It learns from the towns with a home price of their own on 8 or more homes: where the town lies, how big,
known and visited it is, what a meal costs, its kind and climate, what homes around it cost and what is
usual for its kind of place in the country. The older price the live app served is not among them.

Given only where it was good enough. The bar stood before the first number: on towns hidden with their
whole region, median error at most 20% and at most 5% more than twice off (upper side of the 95%
interval), on 30 or more towns. On the hidden half, 1,407 towns, with that older price as one more input:
median error 13.5%, 80% within a quarter, 0.8% more than twice off. That half was read twice, so it is
spent: --check reads the other half only, where the model without that input scores the same (13.1% and
13.2%). Left out though it passed: Spain, France, Portugal and Switzerland, whose own home prices stand
above Airbnb's (bed_model.HOME_UNSURE), and areas, which are no town to sleep in. The Nordics, Greece,
the Balkans and the Baltics did not pass.
"""

import argparse
import glob
import hashlib
import json
import math
import statistics as st
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import SERVED, read_json, write_json  # noqa: E402
import bed_model  # noqa: E402
from home_extra import FOUND  # noqa: E402

OUT = Path(__file__).with_name("home_estimates.json")
KNOWN_FROM = 8        # homes behind a price that teaches
NEAR_KM = 60
PASSED = {"Britain and Ireland": "GB IE", "Benelux": "NL BE LU", "Germany and Austria": "DE AT LI CH",
          "Italy and Malta": "IT SM MT", "Central Europe": "PL CZ SK HU SI", "France": "FR MC", "Spain and Portugal": "ES PT AD"}
GIVEN = {cc for ccs in PASSED.values() for cc in ccs.split()} - set(bed_model.HOME_UNSURE) - {"MC", "AD"}
CLASSES = ("metro", "city", "town", "village", "area")
CATS = ("beach", "coast", "island", "mountain", "ski", "lake", "unesco", "medieval", "nature", "national_park", "wine", "spa")
LIKES = ("beach", "hiking", "skiing", "nightlife", "food", "culture", "nature", "wellness")


def region(d):
    """The place's NUTS 2 region, else a block of about 110 by 100 km (Great Britain, Bosnia, Moldova, Kosovo)."""
    code = (d.get("crowding") or {}).get("nuts3") or ""
    return code[:4] if len(code) >= 4 else f"{d['iso2']}{math.floor(d['lat'])}_{math.floor(d['lon'] / 1.5)}"


def _parcel(d, n, salt=""):
    return int(hashlib.md5((salt + region(d)).encode()).hexdigest(), 16) % n


def _cls(d):
    return (d.get("place") or {}).get("class")


def features(d):
    rating, months = d.get("rating") or {}, (d.get("climate") or {}).get("m") or []
    likes, crowd, costs = (d.get("taste") or {}).get("likes") or {}, d.get("crowding") or {}, d.get("costs") or {}
    comp = rating.get("components") or {}
    words = " ".join(map(str, (d.get("categories") or []) + (d.get("tags") or []))).lower()
    return ([d["lat"], d["lon"], math.log1p((d.get("geonames") or {}).get("population") or 0), math.log1p(rating.get("fame") or 0),
             rating.get("score") or 5, comp.get("beauty") or 0, comp.get("recognition") or 0,
             math.log1p(crowd.get("nights_per_km2") or 0), crowd.get("tier") or 0,
             costs.get("meal_mid_eur") or 20, costs.get("coffee_eur") or 2, (d.get("airports") or [{}])[0].get("road_km") or 80]
            + [(likes.get(x) or [0])[0] or 0 for x in LIKES] + [float(x in words) for x in CATS]
            + [float(_cls(d) == x) for x in CLASSES] + ([months[6][0], months[0][0]] if len(months) == 12 else [25, 5]))


def _xyz(d):
    la, lo = math.radians(d["lat"]), math.radians(d["lon"])
    return math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la)


def around(ds, ids, know, price):
    """Mean log price of the known towns, nearer ones heavier, the own country three times."""
    import numpy as np
    points, logs = np.array([_xyz(ds[k]) for k in know]), np.log([price[k] for k in know])
    country = np.array([ds[k]["iso2"] for k in know])
    out = []
    for i in ids:
        km = 12742 * np.arcsin(np.clip(np.linalg.norm(points - np.array(_xyz(ds[i])), axis=1) / 2, 0, 1))
        w = np.exp(-km / NEAR_KM) * np.where(country == ds[i]["iso2"], 3.0, 1.0) + 1e-9
        out.append(float((w * logs).sum() / w.sum()))
    return np.array(out)


def usual(ds, ids, know, price):
    """Log of the middle price of the country's towns of that class, pulled to the country's and to all."""
    import numpy as np
    by_class, by_country = {}, {}
    for k in know:
        by_class.setdefault((ds[k]["iso2"], _cls(ds[k])), []).append(price[k])
        by_country.setdefault(ds[k]["iso2"], []).append(price[k])
    everywhere = st.median(price[k] for k in know)
    out = []
    for i in ids:
        c, v = by_country.get(ds[i]["iso2"], []), by_class.get((ds[i]["iso2"], _cls(ds[i])), [])
        base = (len(c) * st.median(c) + 5 * everywhere) / (len(c) + 5) if c else everywhere
        out.append(math.log((len(v) * st.median(v) + 8 * base) / (len(v) + 8) if v else base))
    return np.array(out)


def estimate(ds, ids, know, price):
    """{place: EUR a night for two}, learned from the places in `know`."""
    import numpy as np
    from sklearn.ensemble import HistGradientBoostingRegressor
    # What a known town hears from its surroundings leaves its own region out too, as for a town with no price near.
    regions = {k: region(ds[k]) for k in know}
    near = np.zeros(len(know))
    for r in set(regions.values()):
        at = [n for n, k in enumerate(know) if regions[k] == r]
        near[at] = around(ds, [know[n] for n in at], [k for k in know if regions[k] != r], price)
    x = np.column_stack([np.array([features(ds[k]) for k in know]), near, usual(ds, know, know, price)])
    q = np.column_stack([np.array([features(ds[i]) for i in ids]), around(ds, ids, know, price), usual(ds, ids, know, price)])
    y = np.log([price[k] for k in know])
    runs = [HistGradientBoostingRegressor(loss="absolute_error", max_iter=250, learning_rate=0.04, max_leaf_nodes=12, min_samples_leaf=15,
                                          l2_regularization=2.0, random_state=s, max_features=0.5).fit(x, y).predict(q) for s in range(2)]
    return dict(zip(ids, np.exp(np.mean(runs, axis=0)).tolist()))


def wanted(ds, recs):
    """The places that get one: nothing found, no other site's price, in a country that passed, and a town."""
    def bare(rec):
        return not any(t in rec.get("beds", {}) for t in FOUND) and not ((rec.get("guess") or {}).get("bnb_home") or {}).get("from")
    return sorted(i for i, d in ds.items() if d["iso2"] in GIVEN and _cls(d) != "area" and bare(recs.get(i) or {}))


def learn_from(ds, recs):
    """{place: its own price of a home for two} on enough homes."""
    out = {}
    for i, r in recs.items():
        homes = (r.get("beds") or {}).get("bnb_home") or {}
        if i in ds and "2" in homes and (((r.get("src") or {}).get("bnb_home") or {}).get("n") or 0) >= KNOWN_FROM:
            out[i] = homes["2"]
    return out


def upper(x, n):
    """Upper side of the 95% Wilson interval of x in n."""
    p, z = x / n, 1.96
    return (p + z * z / (2 * n) + z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / (1 + z * z / n)


def check(ds, price):
    """Each region hidden once, 12 parcels; only the half that was open to choices is scored."""
    know, got = sorted(price), {}
    ids = [k for k in know if _parcel(ds[k], 2) == 0]
    for f in range(12):
        hidden = [k for k in ids if _parcel(ds[k], 12, "f") == f]
        if hidden:
            got.update(estimate(ds, hidden, [k for k in know if _parcel(ds[k], 12, "f") != f], price))
    for name, ks in [("all", ids)] + [(name, [k for k in ids if ds[k]["iso2"] in ccs.split()]) for name, ccs in PASSED.items()]:
        r = [got[k] / price[k] for k in ks]
        if not r:
            continue
        off = sum(v > 2 or v < 0.5 for v in r)
        print(f"{name:22} n {len(r):5}  median error {st.median(abs(v - 1) for v in r):5.1%}  within 25% {sum(abs(v - 1) <= .25 for v in r) / len(r):4.0%}"
              f"  over 2x off {off / len(r):5.1%} (at most {upper(off, len(r)):.1%})  middle ratio {st.median(r):.2f}")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--stays", required=True, help="the country files of a build")
    ap.add_argument("--app", default=str(SERVED), help="the app's place file")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args(argv)
    data = read_json(a.app) or {}
    ds = {i: d for i, d in data.get("destinations", {}).items() if not d.get("gateway_of")}
    recs = {}
    for f in glob.glob(str(Path(a.stays) / "??.json")):
        recs.update(json.loads(Path(f).read_text(encoding="utf-8"))["dests"])
    price = learn_from(ds, recs)
    if len(price) < 1000:
        raise SystemExit(f"only {len(price)} towns to learn from: is {a.stays} a whole build?")
    if a.check:
        return check(ds, price)
    ids = wanted(ds, recs)
    made = estimate(ds, ids, sorted(price), price)
    write_json(OUT, {"about": "A home for two for the places where nothing was found, EUR a night, worked out by home_guess.py. Never a price we found.",
                     "learned_from": len(price), "places": {i: round(made[i]) for i in ids}})
    print(f"{len(ids)} places estimated from {len(price)} towns -> {OUT}")


if __name__ == "__main__":
    main()
