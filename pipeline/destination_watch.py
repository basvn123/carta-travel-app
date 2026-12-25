"""Which famous places does Viantra not have? The watch list (ROADMAP D15).

Tier: Tool (tests/test_destination_watch.py runs the check on the shipped wire in CI)

A traveller notices one missing famous town more than a hundred small ones that are there.
The list is not ours: it holds the places that the editors of Wikivoyage put on the page of
a country, up to nine cities and nine other destinations each (for the United Kingdom also
the pages of its four countries). Every row keeps its page as the source, its Wikidata id
and its point.

    python -I pipeline/destination_watch.py             the check: exit 1 when a listed place went missing
    python -I pipeline/destination_watch.py --all       every row with what stands for it
    python -I pipeline/destination_watch.py --harvest   read the pages again (needs the network)

What stands for a listed place, first match wins:

    here      a row with the same name, up to NAME_KM away
    other     for a town, a row within SAME_KM: most often the same place under another name,
              sometimes a neighbour; worth a look, since a traveller searches by the listed name
    near      a row within NEAR_KM of a town, or AREA_KM of an area (a coast, an island, a park):
              someone who looks for it finds a place to stay or go right there
    missing   none of these

It reports and adds nothing. A missing place that is known stands in `known_missing` with the
reason, so the check fails only on news: a place we had and lost. How many people read about a
missing place (English Wikipedia, twelve months) says which to add first.
"""
import argparse
import json
import math
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WIRE = ROOT / "continent-app" / "public" / "app_data.json"
LIST = ROOT / "data" / "catalogue" / "d15" / "watch.json"
STATES = ("here", "other", "near", "missing")
NAME_KM = 60.0      # the point of an area and the row with its name stand apart (Lofoten, 45 km)
SAME_KM = 3.0
NEAR_KM = 10.0
COMMON = frozenset("national natural nature park reserve island islands the and".split())
AREA_KM = 40.0      # the point of a coast, an island or a park is its middle

VOYAGE = "https://en.wikivoyage.org/w/api.php"
WIKIDATA = "https://www.wikidata.org/w/api.php"
VIEWS = "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user"
HEADERS = {"User-Agent": "destination-watch/1.0 (read-only list check)"}
PACE_S = 5.0        # the wikis answer 429 to an unnamed reader that goes faster
# The country pages, by the iso2 of our rows. Georgia, Turkey, Ukraine: they are not in the catalogue.
PAGES = {
    "AD": ["Andorra"], "AL": ["Albania"], "AT": ["Austria"], "BA": ["Bosnia and Herzegovina"], "BE": ["Belgium"],
    "BG": ["Bulgaria"], "CH": ["Switzerland"], "CY": ["Cyprus"], "CZ": ["Czech Republic"], "DE": ["Germany"],
    "DK": ["Denmark"], "EE": ["Estonia"], "ES": ["Spain"], "FI": ["Finland"], "FO": ["Faroe Islands"], "FR": ["France"],
    "GB": ["United Kingdom", "England", "Scotland", "Wales", "Northern Ireland"], "GR": ["Greece"], "HR": ["Croatia"],
    "HU": ["Hungary"], "IE": ["Ireland"], "IS": ["Iceland"], "IT": ["Italy"], "LI": ["Liechtenstein"], "LT": ["Lithuania"],
    "LU": ["Luxembourg"], "LV": ["Latvia"], "MC": ["Monaco"], "MD": ["Moldova"], "ME": ["Montenegro"],
    "MK": ["North Macedonia"], "MT": ["Malta"], "NL": ["Netherlands"], "NO": ["Norway"], "PL": ["Poland"],
    "PT": ["Portugal"], "RO": ["Romania"], "RS": ["Serbia"], "SE": ["Sweden"], "SI": ["Slovenia"], "SK": ["Slovakia"],
    "SM": ["San Marino"], "XK": ["Kosovo"],
}
SECTIONS = {"cities": "town", "cities and towns": "town", "towns": "town", "towns and villages": "town", "cities and villages": "town",
            "settlements": "town", "parishes": "town", "other destinations": "area"}


def words(name):
    """The words that tell a place apart: "Vatnajökull National Park" is vatnajokull."""
    s = (name or "").translate(str.maketrans({"\u0142": "l", "\u0141": "l", "\u00f8": "o", "\u00d8": "o", "\u00df": "ss", "\u00f0": "d", "\u00fe": "th"}))
    s = "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).lower()
    return frozenset(w for w in re.findall(r"[a-z0-9]+", s) if len(w) > 2 and w not in COMMON)


def same_name(listed_name, city):
    """One name holds the other: "Bled" and "Lake Bled", "Bath (Somerset)" and "Bath". A name
    in brackets is a name too: "Dublin (Swords)" stands for both."""
    a, b = words(re.sub(r"\([^)]*\)", " ", listed_name)), words(city)
    return bool(a and b) and (a <= b or b <= a)


def km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def stands_for(row, dests):
    """(state, id of the row that stands for it, km)"""
    at = (row["lat"], row["lon"])
    best = {}
    for i, d in dests.items():
        if d.get("lat") is None:
            continue
        # An airport row's point is the runway; its town has a point of its own.
        there = (d.get("city_lat") or d["lat"], d.get("city_lon") or d["lon"])
        if abs(there[0] - at[0]) > 0.55:     # over 60 km, and quick to see
            continue
        dist = km(at, there)
        if dist > NAME_KM:
            continue
        state = ("here" if same_name(row["name"], d.get("city")) else
                 "other" if dist <= SAME_KM and row["kind"] == "town" else
                 "near" if dist <= (AREA_KM if row["kind"] == "area" else NEAR_KM) else None)
        if state and (state not in best or dist < best[state][1]):
            best[state] = (i, dist)
    for state in STATES[:3]:
        if state in best:
            return state, best[state][0], round(best[state][1], 1)
    return "missing", None, None


def check(watch, dests):
    """[(row, state, id, km)] and what is new: rows missing without a known reason."""
    out = [(r, *stands_for(r, dests)) for r in watch["places"]]
    known = watch.get("known_missing", {})
    return out, [r for r, state, _, _ in out if state == "missing" and r["wd"] not in known]


# ---------------------------------------------------------------- the harvest -- #

def get(url, **params):
    time.sleep(PACE_S)
    q = urllib.request.Request(f"{url}?{urllib.parse.urlencode({**params, 'format': 'json'})}" if params else url, headers=HEADERS)
    for wait in (60, 180, None):
        try:
            with urllib.request.urlopen(q, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429 or wait is None:
                raise
            wait = max(wait, int(e.headers.get("Retry-After") or 0))
            print(f"  asked to wait {wait} s: {url}")
            time.sleep(wait)


def listed(text):
    """[(kind, page title)] in the Cities and Other destinations sections of a country page."""
    out, kind, level = [], None, 0
    for line in re.sub(r"\n(?=\s*\|)", " ", text).splitlines():      # a listing can run over many lines
        head = re.match(r"^(=+)\s*(.*?)\s*=+\s*$", line)
        if head:
            if head[2].lower() in SECTIONS:
                kind, level = SECTIONS[head[2].lower()], len(head[1])
            elif len(head[1]) <= level:
                kind = None
            continue
        if kind and re.match(r"^\s*\*", line):
            # The marker names the place; only a line without one is read by its first link.
            marker = re.search(r"\{\{(?:marker|listing|city|vicinity|other)\b(.*)", line, re.I)
            link = (re.search(r"\bname\s*=\s*[^|}]*?\[\[([^\]|#]+)", marker[1]) if marker
                    else re.search(r"\[\[(?!File:|Image:)([^\]|#]+)", line))
            if link:
                out.append((kind, link[1].strip()))
    return out


def by_title(titles, **params):
    """{title as asked: page} for up to any number of titles, 50 a request, redirects followed."""
    out = {}
    for i in range(0, len(titles), 50):
        part = titles[i:i + 50]
        q = get(VOYAGE, action="query", titles="|".join(part), redirects=1, **params)["query"]
        to = {r["from"]: r["to"] for r in q.get("normalized", []) + q.get("redirects", [])}
        pages = {p["title"]: p for p in q["pages"].values()}
        for t in part:
            end = t
            while end in to:
                end = to[end]
            out[t] = pages.get(end) or {}
    return out


def harvest():
    texts = by_title([p for pages in PAGES.values() for p in pages], prop="revisions", rvprop="content", rvslots="main")
    found = {}
    for cc, pages in PAGES.items():
        for page in pages:
            rows = listed(texts[page]["revisions"][0]["slots"]["main"]["*"])
            print(f"{page}: {len(rows)}")
            for kind, title in rows:
                if any(title in p for p in PAGES.values()):
                    continue        # a sentence that points at a neighbour country
                found.setdefault(title, (kind, cc, page))
    places = {}
    for title, p in by_title(list(found), prop="coordinates|pageprops", ppprop="wikibase_item", colimit="max").items():
        kind, cc, page = found[title]
        wd, at = (p.get("pageprops") or {}).get("wikibase_item"), (p.get("coordinates") or [None])[0]
        if not wd or not at:
            print(f"  left out, no id or point: {title}")
            continue
        places.setdefault(wd, {"wd": wd, "name": p["title"], "iso2": cc, "kind": kind,
                               "lat": round(at["lat"], 4), "lon": round(at["lon"], 4),
                               "source": f"https://en.wikivoyage.org/wiki/{page.replace(' ', '_')}"})
    return sorted(places.values(), key=lambda r: (r["iso2"], r["name"]))


def views_of(rows):
    """{wd: readers of the English Wikipedia page in the last twelve full months}"""
    title = {}
    ids = [r["wd"] for r in rows]
    for i in range(0, len(ids), 50):
        got = get(WIKIDATA, action="wbgetentities", ids="|".join(ids[i:i + 50]), props="sitelinks", sitefilter="enwiki")
        for wd, e in got["entities"].items():
            t = ((e.get("sitelinks") or {}).get("enwiki") or {}).get("title")
            if t:
                title[wd] = t
    now = time.gmtime()
    end, start = f"{now.tm_year}{now.tm_mon:02d}0100", f"{now.tm_year - 1}{now.tm_mon:02d}0100"
    out = {}
    for wd, t in title.items():
        try:
            got = get(f"{VIEWS}/{urllib.parse.quote(t.replace(' ', '_'), safe='')}/monthly/{start}/{end}")
        except urllib.error.HTTPError as e:
            print(f"  no views for {t}: {e.code}")
            continue
        out[wd] = sum(x["views"] for x in got["items"][:12])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--harvest", action="store_true")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--wire", default=str(WIRE))
    a = ap.parse_args()
    dests = json.loads(Path(a.wire).read_text(encoding="utf-8"))["destinations"]
    watch = json.loads(LIST.read_text(encoding="utf-8")) if LIST.exists() else {"known_missing": {}}
    if a.harvest:
        watch["places"] = harvest()
        watch["read"] = time.strftime("%Y-%m-%d", time.gmtime())
        LIST.write_text(json.dumps(watch, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")   # the views take minutes
        gone = [r for r, state, _, _ in check(watch, dests)[0] if state == "missing"]
        for wd, n in views_of(gone).items():
            next(r for r in gone if r["wd"] == wd)["views"] = n
        LIST.write_text(json.dumps(watch, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    rows, new = check(watch, dests)
    for r, state, i, dist in rows:
        if a.all or state in ("missing", "other"):
            print(f"{state:8} {r['iso2']} {r['name']} ({r['kind']})", f"{i} {dist} km" if i else f"{r.get('views', 'no')} views",
                  watch.get("known_missing", {}).get(r["wd"], "") if state == "missing" else "")
    n = {s: sum(x[1] == s for x in rows) for s in STATES}
    print(f"{len(rows)} famous places: " + ", ".join(f"{n[s]} {s}" for s in STATES) + f"; {len(new)} new on the missing list")
    return 1 if new else 0


if __name__ == "__main__":
    sys.exit(main())
