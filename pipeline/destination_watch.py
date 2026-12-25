"""Which famous places does Viantra not have? The watch list (ROADMAP D15).

Tier: Tool (tests/test_destination_watch.py runs the check on the shipped wire in CI)

A traveller notices one missing famous town more than a hundred small ones that are there.
The list is not ours: it holds the places that the editors of Wikivoyage put on the page of
a country, most often up to nine cities and nine other destinations (for the United Kingdom
also the pages of its four countries). Every row keeps its page as the source, its Wikidata
id and its point.

    python -I pipeline/destination_watch.py             the check: exit 1 when a listed place went missing
    python -I pipeline/destination_watch.py --all       every row with what stands for it
    python -I pipeline/destination_watch.py --accept    what stands for each place now is right: write it down
    python -I pipeline/destination_watch.py --harvest   read the pages again (needs the network)

What stands for a listed place, first match wins:

    here      a row with the same name, up to NAME_KM away; a row that carries only a part of
              the name ("York" for the North York Moors) up to NEAR_KM
    other     a row within SAME_KM of a town or AREA_SAME_KM of an area: most often the same place under another name,
              sometimes a neighbour; worth a look, since a traveller searches by the listed name
    near      a row within NEAR_KM of a town, or AREA_KM of an area (a coast, an island, a park)
              in the same country. This state hides places we lack: a town with a neighbour
              (Bangor in Wales, 5 km from Llanfairpwllgwyngyll), or a town the pages list with
              the areas (Davos). The check prints every town that is near, and every area whose
              row is over NEAR_KM away; a nearer one (Međugorje) shows only with --all
    missing   none of these

It reports and adds nothing. A missing place that is known stands in `known_missing` with the
reason, and `stands` on every other place says which row stood for it when a person last
looked. So the check fails only on news: a place that is missing now, or one we had whose
row went and left a neighbour in its place (Nice gone, Villefranche 3 km on still there). How
many people read about a missing place (English Wikipedia, twelve months) says which to add
first.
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
NAME_KM = 65.0      # the point of an area and the row with its name stand apart (Lofoten 45 km, Kiruna 61 km)
SAME_KM = 3.0
AREA_SAME_KM = 1.2  # an area under another name: Gorges du Verdon, Theth
NEAR_KM = 10.0
COMMON = frozenset("national natural nature park reserve island islands municipality the and".split())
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
NO_TOWNS = {"MC", "SM"}     # a country that is one town: its page lists quarters and sights, or nothing


def words(name):
    """The words that tell a place apart: "Vatnajökull National Park" is vatnajokull."""
    s = (name or "").translate(str.maketrans({"\u0142": "l", "\u0141": "l", "\u00f8": "o", "\u00d8": "o", "\u00df": "ss", "\u00f0": "d", "\u00fe": "th", "\u00de": "th", "\u00e6": "ae", "\u00c6": "ae", "\u0111": "d", "\u0110": "d"}))
    s = "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).lower()
    return frozenset(w for w in re.findall(r"[a-z0-9]+", s) if len(w) > 2 and w not in COMMON)


def same_name(listed_name, city, dist=0.0):
    """One name holds the other: "Bled" and "Lake Bled", "Bath (Somerset)" and "Bath". A name
    in brackets is a name too: "Dublin (Swords)" stands for both. A row with only a part of the
    listed name has to stand close: York is not the North York Moors."""
    a, b = words(re.sub(r"\([^)]*\)", " ", listed_name)), words(city)
    return bool(a and b) and (a <= b or (b < a and dist <= NEAR_KM))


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
        if abs(there[0] - at[0]) > 0.6:      # over 65 km, and quick to see
            continue
        dist = km(at, there)
        if dist > NAME_KM:
            continue
        # Over a border the next place is not the same coast or park (Ruhnu and Cape Kolka, a sea between).
        reach = AREA_KM if row["kind"] == "area" and d.get("iso2") == row["iso2"] else NEAR_KM
        state = ("here" if same_name(row["name"], d.get("city"), dist) else
                 "other" if dist <= (SAME_KM if row["kind"] == "town" else AREA_SAME_KM) else
                 "near" if dist <= reach else None)
        if state and (state not in best or dist < best[state][1]):
            best[state] = (i, dist)
    for state in STATES[:3]:
        if state in best:
            return state, best[state][0], round(best[state][1], 1)
    return "missing", None, None


def lost(row, state, dist):
    """Did the row that stood for this place go? The state fell, or another row took over from
    farther off (Turku gone, Nagu 35 km on carries its name too). A twin next to it is no loss."""
    was = row.get("stands")
    if not was or was[0] not in ("here", "other"):
        return False
    return STATES.index(state) > STATES.index(was[0]) or dist > was[2] + SAME_KM


def check(watch, dests):
    """[(row, state, id, km)] and what is new: rows missing without a known reason, and rows lost."""
    out = [(r, *stands_for(r, dests)) for r in watch["places"]]
    known = watch.get("known_missing", {})
    return out, [r for r, state, _, dist in out
                 if (r["wd"] not in known if state == "missing" else lost(r, state, dist))]


def back(watch, rows):
    """The places in `known_missing` that have a row now, or left the list."""
    missing = {r["wd"] for r, state, _, _ in rows if state == "missing"}
    names = {r["wd"]: r["name"] for r, *_ in rows}
    return [names.get(wd, wd) for wd in watch.get("known_missing", {}) if wd not in missing]


def accept(watch, dests, only_new=False):
    """Write down what stands for each place now, once a person has looked at the news, and take
    the places that are back out of `known_missing`. After a harvest only for the rows that are
    new on the pages, so reading them again hides no loss."""
    rows = check(watch, dests)[0]
    if not only_new:
        missing = {r["wd"] for r, state, _, _ in rows if state == "missing"}
        watch["known_missing"] = {wd: why for wd, why in watch.get("known_missing", {}).items() if wd in missing}
    for r, state, i, dist in rows:
        if only_new and "stands" in r:
            continue
        r.pop("stands", None)
        if state != "missing":
            r["stands"] = [state, i, dist]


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
    """[(kind, page title, point or None, Wikidata id or None)] in the Cities and Other
    destinations sections of a country page. The point and the id are those in the marker: a
    page of its own can carry a wrong point (Siljansbygden stood in Norway)."""
    out, kind, level = [], None, 0
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)       # Poland has one behind its heading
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
                at = [re.search(rf"\|\s*{k}\s*=\s*(-?\d+(?:\.\d+)?)\s*(?=[|}}])", marker[1]) if marker else None for k in ("lat", "long")]
                wd = re.search(r"\|\s*wikidata\s*=\s*(Q\d+)", marker[1]) if marker else None
                out.append((kind, link[1].strip(), tuple(float(x[1]) for x in at) if all(at) else None, wd and wd[1]))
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


def points(ids):
    """{Wikidata id: its point}"""
    out = {}
    for i in range(0, len(ids), 50):
        for wd, e in get(WIKIDATA, action="wbgetentities", ids="|".join(ids[i:i + 50]), props="claims")["entities"].items():
            for c in (e.get("claims") or {}).get("P625", []):
                v = (c["mainsnak"].get("datavalue") or {}).get("value")
                if v and c["rank"] != "deprecated":
                    out.setdefault(wd, (v["latitude"], v["longitude"]))
    return out


def harvest():
    texts = by_title([p for pages in PAGES.values() for p in pages], prop="revisions", rvprop="content", rvslots="main")
    found = {}
    for cc, pages in PAGES.items():
        towns = 0
        for page in pages:
            rows = listed(texts[page]["revisions"][0]["slots"]["main"]["*"])
            print(f"{page}: {len(rows)}")
            for kind, title, at, wd in rows:
                if any(title in p for p in PAGES.values()):
                    continue        # a sentence that points at a neighbour country
                towns += kind == "town"
                found.setdefault(title, (kind, cc, page, at, wd))
        if not towns and cc not in NO_TOWNS:
            sys.exit(f"{pages[0]}: no towns read. Its heading changed? See SECTIONS and listed()")
    places, rows = {}, []
    for title, p in by_title(list(found), prop="coordinates|pageprops", ppprop="wikibase_item", colimit="max").items():
        kind, cc, page, at, wd = found[title]
        name, own = p.get("title") or title, (p.get("coordinates") or [None])[0]
        if wd and not same_name(title, name):
            name = title            # a town whose page is folded into its region: Esch-sur-Alzette
        else:
            kind = kind if same_name(title, name) else "area"       # only the region has an id: Eysturoy
            wd = (p.get("pageprops") or {}).get("wikibase_item") or wd
        rows.append((title, name, kind, cc, page, wd, at, own and (own["lat"], own["lon"])))
    known = points([r[5] for r in rows if r[5] and not r[6]])
    for title, name, kind, cc, page, wd, at, own in rows:
        at = at or known.get(wd) or own
        if not wd or not at:
            print(f"  left out, no id or point: {title}")
            continue
        places.setdefault(wd, {"wd": wd, "name": name, "iso2": cc, "kind": kind,
                               "lat": round(at[0], 4), "lon": round(at[1], 4),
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
    ap.add_argument("--accept", action="store_true")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--wire", default=str(WIRE))
    a = ap.parse_args()
    dests = json.loads(Path(a.wire).read_text(encoding="utf-8"))["destinations"]
    watch = json.loads(LIST.read_text(encoding="utf-8")) if LIST.exists() else {"known_missing": {}}
    if a.harvest:
        before = {r["wd"]: r for r in watch.get("places", [])}
        watch["places"] = [{**r, "stands": before[r["wd"]]["stands"]} if "stands" in before.get(r["wd"], {}) else r for r in harvest()]
        for wd in before.keys() - {r["wd"] for r in watch["places"]}:
            print(f"  no longer on the pages: {before[wd]['name']}")
        watch["read"] = time.strftime("%Y-%m-%d", time.gmtime())
        LIST.write_text(json.dumps(watch, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")   # the views take minutes
        gone = [r for r, state, _, _ in check(watch, dests)[0] if state == "missing"]
        for wd, n in views_of(gone).items():
            next(r for r in gone if r["wd"] == wd)["views"] = n
    if a.harvest or a.accept:
        accept(watch, dests, only_new=not a.accept)
        LIST.write_text(json.dumps(watch, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    rows, new = check(watch, dests)
    for r, state, i, dist in rows:
        if any(r is x for x in new):
            print(f"NEWS     {r['iso2']} {r['name']}: was {r.get('stands', 'not looked at')}")
        if a.all or state in ("missing", "other") or (state == "near" and (r["kind"] == "town" or dist > NEAR_KM)):
            print(f"{state:8} {r['iso2']} {r['name']} ({r['kind']})", f"{i} {dist} km" if i else f"{r.get('views', 'no')} views",
                  watch.get("known_missing", {}).get(r["wd"], "") if state == "missing" else "")
    n = {s: sum(x[1] == s for x in rows) for s in STATES}
    print(f"{len(rows)} famous places: " + ", ".join(f"{n[s]} {s}" for s in STATES) + f"; {len(new)} lost or new on the missing list")
    again = back(watch, rows)
    if again:
        print(f"no longer missing, run --accept: {', '.join(again)}")
    return 1 if new or again else 0


if __name__ == "__main__":
    sys.exit(main())
