"""Does any place have two pages? A new pair fails the check (ROADMAP D15).

Tier: Tool (tests/test_duplicate_places.py runs it on the shipped wire in CI)

Reads the served wire alone, no gazetteer and no network, so it runs in CI.
Two rows within NEAR_KM of each other are a suspect pair when one of these holds:

    name      the same name once accents and a part in brackets are gone
    point     less than POINT_KM apart
    photo     the same photo
    sights    the same first sights (SIGHTS_SAME of them, SIGHTS_MIN at least)

A suspect is fine when it is in one of two lists: the alias map
(continent-app/config/place-aliases.json, one place, the second page retired)
or the judged pairs (data/catalogue/d15/judged-pairs.json, two places, or one
that waits for the owner, each with its reason). Anything else is new: look
at it and put it in one of the two. The airports of one city are one slot
(pipeline/city_slot.py), never a pair.

The slower review with GeoNames names is pipeline/catalogue_gaps.py.

    python -I pipeline/duplicate_places.py            exit 1 on a new pair
    python -I pipeline/duplicate_places.py --all      every suspect with its verdict
"""
import argparse
import json
import math
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))

import city_slot  # noqa: E402
import place_alias  # noqa: E402

WIRE = ROOT / "continent-app" / "public" / "app_data.json"
JUDGED = ROOT / "data" / "catalogue" / "d15" / "judged-pairs.json"
VERDICTS = ("two", "owner")
NEAR_KM = 15.0      # Rhodes town and its airport row stand 7 km apart, Sligo and Benbulbin 11
POINT_KM = 0.3
SIGHTS_KM = 5.0
SIGHTS_MIN = 5
SIGHTS_SAME = 0.99  # all of them: neighbours share a harvest box and often most of its sights
_PLAIN = str.maketrans({"\u0142": "l", "\u0141": "l", "\u00f8": "o", "\u00d8": "o", "\u00df": "ss"})


def fold(name):
    s = unicodedata.normalize("NFKD", city_slot.base_city(name).translate(_PLAIN))
    return re.sub(r"[^a-z0-9]+", "", "".join(c for c in s if not unicodedata.combining(c)))


def km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = (math.sin((la2 - la1) / 2) ** 2
         + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2)
    return 12742 * math.asin(math.sqrt(h))


def sights(d):
    a = d.get("activities") or {}
    return {x.get("name") for x in (a.get("items") or []) if x.get("name")}


def signals(a, b, dist):
    """Why two rows may be one place."""
    out = []
    if fold(a.get("city")) and fold(a.get("city")) == fold(b.get("city")):
        out.append("name")
    if dist <= POINT_KM:
        out.append("point")
    pa, pb = ((x.get("image") or {}).get("url") for x in (a, b))
    if pa and pa == pb:
        out.append("photo")
    sa, sb = sights(a), sights(b)
    small = min(len(sa), len(sb))
    if dist <= SIGHTS_KM and small >= SIGHTS_MIN and len(sa & sb) >= SIGHTS_SAME * max(len(sa), len(sb)):
        out.append("sights")
    return out


def suspects(dests):
    """[{ids, km, signals}], nearest first."""
    slot = city_slot.primary_of(dests)
    grid = defaultdict(list)
    at = {}
    for i, d in dests.items():
        p = city_slot.centre(d)
        if None in p:
            continue
        at[i] = p
        # A cell is a quarter degree: 27.8 km north to south, 8 km or more east to
        # west up to 73 N, so two cells each way always cover NEAR_KM.
        grid[(math.floor(p[0] * 4), math.floor(p[1] * 4))].append(i)
    out = []
    for i, p in at.items():
        gy, gx = math.floor(p[0] * 4), math.floor(p[1] * 4)
        for dy in (-1, 0, 1):
            for dx in (-2, -1, 0, 1, 2):
                for j in grid.get((gy + dy, gx + dx), ()):
                    if j <= i or slot.get(i, i) == slot.get(j, j):
                        continue
                    dist = km(p, at[j])
                    if dist > NEAR_KM:
                        continue
                    why = signals(dests[i], dests[j], dist)
                    if why:
                        out.append({"ids": sorted((i, j)), "km": round(dist, 2), "signals": why})
    return sorted(out, key=lambda r: (r["km"], r["ids"]))


def judged(path=JUDGED):
    return json.loads(path.read_text(encoding="utf-8"))["pairs"]


def verdict_of(pair, table):
    """"one" (in the alias map), "two", "owner", or None for a new pair."""
    a, b = pair
    if place_alias.resolve(a) == place_alias.resolve(b):
        return "one"
    return table.get((a, b))


def main(argv=None):
    ap = argparse.ArgumentParser(description="Places with two pages (ROADMAP D15)")
    ap.add_argument("--wire", default=str(WIRE))
    ap.add_argument("--all", action="store_true")
    args = ap.parse_args(argv)
    dests = json.loads(Path(args.wire).read_text(encoding="utf-8"))["destinations"]
    table = {tuple(sorted(r["ids"])): r["verdict"] for r in judged()}
    new = 0
    for r in suspects(dests):
        v = verdict_of(r["ids"], table)
        new += v is None
        if args.all or v is None:
            names = " | ".join(f"{i} {dests[i].get('city')}" for i in r["ids"])
            print(f"{v or 'NEW':5} {r['km']:6.2f} km  {names}  ({', '.join(r['signals'])})")
    print(f"{len(dests)} places, {new} new pairs")
    return 1 if new else 0


if __name__ == "__main__":
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    raise SystemExit(main())
