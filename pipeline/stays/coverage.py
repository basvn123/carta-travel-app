"""What we know of every place and stay type: the coverage table (D10).

  python pipeline/stays/coverage.py --out table.json

One word per place and type:
  well       8 or more properties priced
  thin       1 to 7
  left out   places of that type were seen, but the build does not trust their price
             (bed_rules: too few hotels, a price that contradicts the other tiers)
  none       looked up, and it is not there
  not asked  nobody looked, or the pages could not show it

"none" needs proof: a search for that type that brought nothing, or a search for
everything that brought so few places that the page showed them all. A page holds
about 20, so a full one hides what comes after it.
"""

import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_stays as B  # noqa: E402
from common import JOURNAL_SCRAPE, journal, load_destinations, write_json  # noqa: E402

WELL = 8
FULL_PAGE = 18      # fewer than this on a page for everything: the page showed all there is
TYPES = ("dorm", "private", "hotel2", "hotel3", "hotel4", "hotel5", "bnb_home")
SEARCH_OF = {"hotel2": "class2", "hotel3": "class3", "hotel4": "class4", "hotel5": "class5", "bnb_home": "apartment"}


def searches(con):
    """{place: {what was searched}} from the done list and the gap pages."""
    out = defaultdict(set)
    for source, task in con.execute("select source, task from done"):
        parts = task.split("|")
        if source == "booking" and len(parts) == 4:
            out[parts[1]].add(parts[3])
        elif source == "hostelworld" and len(parts) >= 3:
            out[parts[1]].add("hostelworld")
    if con.execute("select 1 from sqlite_master where name='pages'").fetchone():
        for (qid,) in con.execute("select id from pages"):
            _, place, _, what = qid.split("|")[:4]
            out[place].add(what)
    return out


def word(tier, n, searched, most, seen=False):
    """seen: a price of this type was read. most: the most places one search for everything brought on one night (None: no such search)."""
    if n:
        return "well" if n >= WELL else "thin"
    if seen:
        return "left out"
    whole = "all" in searched and most is not None and most < FULL_PAGE
    if tier in ("dorm", "private"):
        return "none" if "hostelworld" in searched or "hostel" in searched or whole else "not asked"
    return "none" if SEARCH_OF[tier] in searched or whole else "not asked"


def table(dests, obs, records, searched, wrong):
    nights, seen = defaultdict(set), defaultdict(set)
    for o in B.one_city(dests, obs):
        k = B.bed_key(o)
        seen[o["dest"]].add(B.LEVEL_KEYS.get(k, k))
        if o["src"] == "booking" and o["adults"] == 2:
            nights[(o["dest"], o["day"])].add(o["key"])
    most = defaultdict(int)
    for (did, _), keys in nights.items():
        most[did] = max(most[did], len(keys))
    out = {}
    for d in dests:
        i = d["id"]
        src = (records.get(i) or {}).get("src") or {}
        # Pages of a list that belongs to another town prove nothing about this one, nor does a hostel
        # search under the same wrong name ("London (Heathrow)" found no hostel).
        asked = set() if i in wrong and i not in most else searched.get(i, set())
        out[i] = {t: word(t, (src.get(t) or {}).get("n") or 0, asked, most.get(i, 0 if "all" in asked else None),
                          t in seen[i])
                  for t in TYPES}
    return out


def shares(rows, ids):
    ids = [i for i in ids if i in rows]
    return {t: dict(Counter(rows[i][t] for i in ids)) for t in TYPES}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    dests = load_destinations()
    con = journal(JOURNAL_SCRAPE)
    obs = B.load_obs(con, {d["id"]: d["iso2"] for d in dests})
    proof = B.prove_lists(dests, obs)
    records = B.build(dests, obs, proof)
    # A list found wrong is as good as not asked: its rows prove nothing about this place.
    wrong = {i for i, p in proof.items() if p["word"] == B.lp.WRONG}
    obs = [o for o in obs if not (o["src"] == "booking" and o["dest"] in wrong)]
    rows = table(dests, obs, records, searches(con), wrong | set(B.wrong_lists()))
    write_json(a.out, rows)
    print(json.dumps(shares(rows, rows), indent=1))


if __name__ == "__main__":
    main()
