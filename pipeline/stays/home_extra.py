"""A home for two where the scrape found neither a home nor a hotel (D10).

Each kind of outside price has one file and one entry in SOURCES, so one can go without the other:

  airbnb   airbnb_homes.json: another site's price for a home for two, from the measured prices the app
           already served (Inside Airbnb). Its name stands beside it, and it leaves cleaning and service
           out, so the app adds them. docs/decisions/0021
  model    home_estimates.json: worked out from towns that have a price (home_guess.py says how, how far
           off, and which countries get none)

These prices stand where kind_guess.py puts its estimates, in the record's `guess` and never in
`beds`, `month` or `src`: no gate, share, median, trip or ranking takes them for a price we found.
The build adds them after its gate. The first home or hotel the scrape finds ends them by itself.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import read_json  # noqa: E402
import kind_guess  # noqa: E402

FOUND = ("bnb_home", "hotel2", "hotel3", "hotel4", "hotel5")
# In order: the first source with a price for a place speaks. (name, file, what the guess carries)
SOURCES = (("airbnb", "airbnb_homes.json", {"from": "airbnb", "charges": "out"}),
           ("model", "home_estimates.json", {}))


def _empty(place):
    return {"id": place, "beds": {}, "month": {}, "src": {}, "single": {}, "weekend": None, "peak": {},
            "season_q": "f" * 12, "q": "modelled", "captured": None,
            "supply": {"hostel": False, "hotel": False, "hotel5": False, "bnb": True}}


def add(records, dests, cities=(), sources=None):
    """Give the places without a found home or hotel their outside price. Returns {source: [place]}.
    `cities`: groups of rows that are one town (a city with several airports), which share it."""
    known = {d["id"] for d in dests}
    group = {i: ids for ids in cities for i in ids}
    done = {}
    for name, prices, carries in load() if sources is None else sources:
        done[name] = []
        for first, eur in prices.items():
            for i in group.get(first, [first]):
                rec = records.get(i)
                if i not in known or (rec and (any(t in rec["beds"] for t in FOUND) or "bnb_home" in (rec.get("guess") or {}))):
                    continue
                rec = records.setdefault(i, _empty(i))
                # The season of the place's own beds; without any the same price all year.
                months = [round(eur * m) for m in kind_guess._shape(rec)]
                rec.setdefault("guess", {})["bnb_home"] = {"eur": eur, "month": months, **carries}
                rec["supply"] = {**rec["supply"], "bnb": True}
                done[name].append(i)
    return done


def load():
    """[(name, {place: EUR a night}, what the guess carries)] from the files that are there."""
    out = []
    for name, file, carries in SOURCES:
        data = read_json(Path(__file__).with_name(file))
        if not data:
            raise SystemExit(f"home_extra: {file} is missing or empty")
        out.append((name, data["places"], carries))
    return out
