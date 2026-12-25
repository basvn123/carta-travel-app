"""Names Ask must know before it calls a word a misspelt town (ROADMAP E1): famous sights and famous people.

"Visit the Alhambra" was once answered with Altamura. A hand list never ends, so the names come from open data:

  sights  buildings, museums, ruins, squares, parks, peaks, lakes and falls that Wikipedia has in many
          languages: the covered place near it, if there is one, their names in the app's six languages
  others  people, characters, bands, series, films, games, clubs, brands, paintings and events that Wikipedia
          has in many languages. Only their names: Ask has nothing on them, and must not guess a town

Wikidata, CC0, through its query service. The questions hold class numbers and item numbers, nothing else.
Run it again when the catalogue grows. scripts/build_ask_names.py reads the result.

Usage:
    python scripts/fetch_ask_known.py --root "<checkout with continent-app/public/>"

Output: data/reference/ask_known_names.json
"""

import argparse
import json
import math
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
OUT = HERE / "data" / "reference" / "ask_known_names.json"
LANGS = ("en", "nl", "de", "fr", "es", "it")
AGENT = {"User-Agent": "names-list-builder/1.0", "Accept": "application/json"}
# Seconds between two questions: the service is free and shared.
PAUSE = 3
# A sight Wikipedia has in this many languages is asked for by name.
SIGHT_LANGS = 25
# Asked for in steps, so that no answer gets too long for the service.
STEPS = (SIGHT_LANGS, 26, 27, 28, 30, 32, 34, 37, 40, 44, 50, 60, 80, 1000)
# Farther than this the covered place is no place to see it from.
SIGHT_KM = 15
# Wikidata class of a sight, everything below it included.
SIGHTS = {
    "Q33506": "museum", "Q839954": "archaeological site", "Q570116": "tourist attraction", "Q4989906": "monument",
    "Q174782": "square", "Q79007": "street", "Q22698": "park", "Q194195": "amusement park", "Q46169": "national park",
    "Q8502": "mountain", "Q34038": "waterfall", "Q23397": "lake", "Q35509": "cave", "Q40080": "beach", "Q150784": "canyon",
    "Q23413": "castle", "Q16560": "palace", "Q12518": "tower", "Q24398318": "religious building", "Q12280": "bridge",
    "Q483110": "stadium", "Q24354": "theatre", "Q811979": "building",
}
# What is a town, a river or a school as well is no sight to go to.
NO_SIGHT = ("Q486972", "Q515", "Q3957", "Q532", "Q484170", "Q747074", "Q3918", "Q1248784", "Q55488", "Q18543139")
# Wikidata class -> in how many languages Wikipedia has it, at least.
KINDS = {
    "Q5": 70,           # people
    "Q95074": 30,       # characters
    "Q15632617": 30,    # characters that are people
    "Q3658341": 30,     # characters of books
    "Q22989102": 40,    # Greek gods
    "Q215380": 60,      # bands
    "Q5398426": 50,     # series
    "Q11424": 70,       # films
    "Q7889": 60,        # games
    "Q7725634": 60,     # books
    "Q476028": 60,      # football clubs
    "Q431289": 40,      # brands
    "Q4830453": 70,     # companies
    "Q3305213": 40,     # paintings
    "Q132241": 25,      # festivals
    "Q868557": 20,      # music festivals
    "Q18608583": 40,    # yearly sports events
}


def ask(query):
    """The rows of one question to the query service."""
    body = urllib.parse.urlencode({"query": query, "format": "json"}).encode()
    for wait in (15, 60, 180, None):
        try:
            with urllib.request.urlopen(urllib.request.Request("https://query.wikidata.org/sparql", data=body, headers=AGENT), timeout=90) as r:
                rows = json.loads(r.read().decode("utf-8"))["results"]["bindings"]
            time.sleep(PAUSE)
            return [{k: v["value"].rsplit("/", 1)[1] if k in ("p", "t") else v["value"] for k, v in r.items()} for r in rows]
        except (OSError, ValueError) as e:
            if wait is None:
                raise
            # "Too many requests" says itself how long to stay away.
            wait = max(wait, int((getattr(e, "headers", None) or {}).get("Retry-After") or 0))
            print("again in", wait, "s:", e, flush=True)
            time.sleep(wait)


def famous(cls, least):
    return {r["p"] for r in ask(f"SELECT DISTINCT ?p WHERE {{ ?p wikibase:sitelinks ?n. hint:Prior hint:rangeSafe true. FILTER(?n >= {least}) ?p wdt:P31 wd:{cls}. }}")}


def below(cls):
    """A class and everything under it."""
    return {r["p"] for r in ask(f"SELECT DISTINCT ?p WHERE {{ ?p wdt:P279* wd:{cls}. }}")}


def spots(least, most):
    """[{p, n, t, lat, lon}] of whatever stands somewhere, a row for each class it has."""
    return ask(f"""SELECT ?p ?n ?t ?lat ?lon WHERE {{ ?p wikibase:sitelinks ?n. hint:Prior hint:rangeSafe true. FILTER(?n >= {least} && ?n < {most})
      ?p p:P625/psv:P625 ?c. ?c wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lon. 
      ?p wdt:P31 ?t. }}""")


def names_of(qids):
    """{qid: {name: how many of the six languages use it}}, 250 at a time. No second names: those hold typing errors ("Copenhage Opera")."""
    out = {}
    langs = ",".join(f'"{x}"' for x in LANGS)
    for i in range(0, len(qids), 250):
        ids = " ".join(f"wd:{q}" for q in qids[i:i + 250])
        for r in ask(f"SELECT ?p ?l (LANG(?l) AS ?g) WHERE {{ VALUES ?p {{ {ids} }} ?p rdfs:label ?l. FILTER(LANG(?l) IN ({langs})) }}"):
            out.setdefault(r["p"], Counter())[r["l"]] += 1
    return {q: dict(sorted(ns.items())) for q, ns in out.items()}


def km(a, b):
    p = math.radians
    h = math.sin(p(b[0] - a[0]) / 2) ** 2 + math.cos(p(a[0])) * math.cos(p(b[0])) * math.sin(p(b[1] - a[1]) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(HERE), help="the checkout with continent-app/public/")
    root = Path(ap.parse_args().root)
    dests = json.loads((root / "continent-app/public/app_data.json").read_text(encoding="utf-8"))["destinations"]
    dests = list(dests.values()) if isinstance(dests, dict) else dests
    spot = {d["id"]: (d.get("city_lat") or d["lat"], d.get("city_lon") or d["lon"]) for d in dests}

    kinds, nots = set(), set(NO_SIGHT)
    for cls, what in SIGHTS.items():
        try:
            got = below(cls)
        except (OSError, ValueError) as e:
            # The widest class can take the service too long; the narrow ones beside it hold most.
            print(what, "left out:", e, flush=True)
            continue
        kinds |= got
        print(what, len(got), "classes", flush=True)
    for cls in NO_SIGHT:
        nots |= below(cls)
    strong = (below("Q839954") | below("Q33506")) - nots
    sights, towns = {}, set()
    for least, most in zip(STEPS, STEPS[1:]):
        rows = spots(least, most)
        for r in rows:
            if r["t"] in nots:
                towns.add(r["p"])
        # Delphi and the Acropolis are a town by their class as well.
        towns -= {r["p"] for r in rows if r["t"] in strong}
        for r in rows:
            if r["t"] not in kinds or r["p"] in sights or r["p"] in towns:
                continue
            at = (float(r["lat"]), float(r["lon"]))
            away, i = min((km(at, p), i) for i, p in spot.items())
            # One far from every covered place is kept without one: "Hagia Sophia" is Istanbul's, not Thessaloniki's.
            sights[r["p"]] = {"id": i, "km": round(away, 1), "links": int(r["n"])} if away <= SIGHT_KM else {"id": None, "links": int(r["n"])}
        print(least, "to", most, "languages:", len(rows), "rows,", len(sights), "sights,", sum(1 for x in sights.values() if x["id"]), "near a place", flush=True)
    for qid, ns in names_of(sorted(sights)).items():
        sights[qid]["names"] = ns

    others = set()
    for cls, least in KINDS.items():
        got = famous(cls, least)
        print(cls, len(got), flush=True)
        others |= got
    known = {n for ns in names_of(sorted(others - set(sights))).values() for n in ns}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    data = {"about": "Names of famous sights and people for Ask, from Wikidata (CC0), by scripts/fetch_ask_known.py.",
            "sights": [{"qid": q, **x} for q, x in sorted(sights.items()) if x.get("names")], "others": sorted(known)}
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=0) + "\n", encoding="utf-8", newline="\n")
    print(len(data["sights"]), "sights,", len(known), "other names,", OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
