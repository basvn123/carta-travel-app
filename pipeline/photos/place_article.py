"""Is this Wikipedia article about the place itself? (D17)

Until 2026-12-26 the photo harvest took the article that carries the bare name
of a place, and the reader count took the photo's article as the place's own.
So Lagos in Portugal showed a square in Nigeria, Windsor a badge of the royal
house, Sandwich the food, and Morley had the readers of "United Kingdom": 111 of
3,174 places had the article of something else.

An article counts for a place only when its Wikidata item
  1. lies near the place: 25 km, 60 km for an area (a coast, a valley, a lake);
  2. carries the place's name, in any language;
  3. is a settlement, a municipality or a region. A lake or a mountain counts
     where the article's own title is the place's name, a river only for an area
     (Nonette is a village and the river through it), and a castle, an abbey or
     a bridge only where it stands at the place's own point: then the catalogue
     lists that very thing. A constituency, a station or a wine never counts.
What a person decided stands in place_articles.json and wins over the rule: the
right article of a place, and for a repaired place its hero photo (null: there
is no right photo, the app shows its own empty state). Every write of the master
or the served wire puts those photos in place (pipeline_io.py), so no harvest or
audit can bring a refused photo back. With "on" false nothing is decided, and a
place that carries a decided photo gets the one it had before (`was`).

Pure and stdlib, but for `facts`, which asks Wikipedia and Wikidata politely:
one question at a time, `PAUSE_S` apart. A refusal ends the asking (`Refused`);
what was not asked is not judged.
"""
from __future__ import annotations

import http.client
import json
import math
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
REGISTRY = HERE / "place_articles.json"
KINDS = HERE / "place_article_kinds.json"

KM, AREA_KM, SIGHT_KM = 25.0, 60.0, 3.0
PAUSE_S = 5.0
UA = "place-article-check/1.0"
_PLAIN = str.maketrans({"ø": "o", "ł": "l", "đ": "d", "ð": "d", "ı": "i", "æ": "ae", "œ": "oe", "ß": "ss", "þ": "th"})


# Words that say what a thing is and not what it is called: "Lake Mývatn" is Mývatn.
_WHAT = re.compile(r"\b(the|lake|cape|islands?|valley|canyon|peninsula|national park|np|area|coast)\b", re.I)


class Refused(Exception):
    """The other side said no (429, 403) or did not answer. Ask nothing more in this run."""


# ── the rule ────────────────────────────────────────────────────────────────

def fold(s):
    """Letters and digits only, no accents, any script."""
    s = unicodedata.normalize("NFKD", (s or "").lower().translate(_PLAIN))
    return "".join(c for c in s if c.isalnum())


def names(city):
    """Every name a title holds: "Kea (Tzia)" is Kea and Tzia, "Siena & Val d'Orcia" both, "Lake Mývatn" also Mývatn."""
    bare = re.sub(r"\s*\(.*?\)", "", city or "")
    parts = [city or "", bare, *re.findall(r"\((.*?)\)", city or ""), *re.split(r"\s*[/&]\s*", bare)]
    parts += [_WHAT.sub(" ", p) for p in parts]
    return {fold(p) for p in parts if len(fold(p)) > 1}


def km_between(lat1, lon1, lat2, lon2):
    p, q = math.radians(lat1), math.radians(lat2)
    x = math.sin(p) * math.sin(q) + math.cos(p) * math.cos(q) * math.cos(math.radians(lon1 - lon2))
    return 6371 * math.acos(min(1.0, max(-1.0, x)))


def km_from(dest, art):
    """Km from the place to the article; an airport place counts from its city as well."""
    if art.get("lat") is None or art.get("lon") is None:
        return None
    points = [(dest.get("city_lat"), dest.get("city_lon")), (dest.get("lat"), dest.get("lon"))]
    far = [km_between(a, b, art["lat"], art["lon"]) for a, b in points if a is not None and b is not None]
    return min(far) if far else None


_kinds = None


def kind(types):
    """settlement | nature | river | sight | none, from the item's Wikidata types; unknown when none is in the list."""
    global _kinds
    if _kinds is None:
        _kinds = json.loads(KINDS.read_text(encoding="utf-8"))["kinds"]
    found = {_kinds.get(t) for t in types or []}
    known = next((k for k in ("settlement", "nature", "river", "sight", "none") if k in found), None)
    return known or ("unknown" if found else "none")


def why_not(dest, art):
    """None when the article is about the place, else the reason in one word."""
    if not art or art.get("missing"):
        return "no_article"
    away = km_from(dest, art)
    if away is None:
        return "no_coordinate"
    area = (dest.get("place") or {}).get("class") == "area"
    if away > (AREA_KM if area else KM):
        return "far"
    ours, k = names(dest.get("city")), kind(art.get("types"))
    title = names(re.sub(r"\s*\(.*?\)|,.*", "", art.get("title") or ""))
    if not ours & (title | {fold(n) for n in art.get("names") or []}):
        return "other_name"
    if k == "unknown":
        return "unknown_kind"
    itself = bool(ours & title)
    fits = {"settlement": True, "nature": area or itself, "river": area, "sight": itself and away <= SIGHT_KM}
    return None if fits.get(k) else "not_a_place"


# ── what a person decided ───────────────────────────────────────────────────

def registry(path=REGISTRY):
    """{"on": bool, "places": {id: {"article": url, "hero": {...} or null, "was": {...}}}}: article and hero only
    where decided, was (the photo before) only with a hero, and not where that photo may never be shown again."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return {"on": data.get("on") is True, "places": data.get("places") or {}}


def decided(did, reg):
    """The row of a place that counts now, or None."""
    return reg["places"].get(did) if reg["on"] else None


def hero_decided(did, reg):
    """A person chose this place's photo, or that it has none: no harvest and no audit looks for another."""
    return "hero" in (decided(did, reg) or {})


def pair_of(url):
    """("en", "Lagos, Portugal") of an article url; None for a Commons page or anything else."""
    m = re.match(r"https?://([a-z\-]+)\.(?:m\.)?wikipedia\.org/wiki/([^#?]+)", url or "")
    if not m or m[1] == "commons":
        return None
    return m[1], urllib.parse.unquote(m[2]).replace("_", " ")


# ── asking ──────────────────────────────────────────────────────────────────

def ask(url, params):
    """One question, then a pause. Raises Refused on any refusal."""
    req = urllib.request.Request(url, urllib.parse.urlencode(params).encode(),
                                 {"User-Agent": UA, "Accept": "application/sparql-results+json, application/json"})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            out = json.loads(r.read().decode("utf-8"))
    except (urllib.error.URLError, http.client.HTTPException, ValueError, OSError) as exc:
        raise Refused(f"{urllib.parse.urlparse(url).netloc}: {exc}") from exc
    if not ("query" in out or "results" in out):     # an error can come with status 200
        raise Refused(f"{urllib.parse.urlparse(url).netloc}: {(out.get('error') or {}).get('code') or 'no answer in it'}")
    time.sleep(PAUSE_S)
    return out


def _pages(wiki, titles, ask):
    q = ask(f"https://{wiki}.wikipedia.org/w/api.php", {
        "action": "query", "format": "json", "formatversion": 2, "redirects": 1, "prop": "coordinates|pageprops",
        "colimit": "max", "ppprop": "wikibase_item|disambiguation", "titles": "|".join(titles)})["query"]
    to = {x["from"]: x["to"] for x in (q.get("normalized") or []) + (q.get("redirects") or [])}
    pages = {p["title"]: p for p in q.get("pages") or []}
    out = {}
    for t in titles:
        end = t
        for _ in range(4):
            end = to.get(end, end)
        p = pages.get(end) or {}
        at = (p.get("coordinates") or [{}])[0]
        props = p.get("pageprops") or {}
        out[t] = {"title": end, "lat": at.get("lat"), "lon": at.get("lon"), "q": props.get("wikibase_item"),
                  "missing": not p or bool(p.get("missing")) or "disambiguation" in props, "types": [], "names": []}
    return out


def _sparql(query, ask):
    rows = ask("https://query.wikidata.org/sparql", {"query": query, "format": "json"})["results"]["bindings"]
    return [{k: v["value"] for k, v in row.items()} for row in rows]


def facts(pairs, ask=ask):
    """{(wiki, title): article} for many articles at once: title, place on the map, types and names."""
    out, by_wiki = {}, {}
    for w, t in dict.fromkeys(pairs):
        by_wiki.setdefault(w, []).append(t)
    for w, titles in by_wiki.items():
        for i in range(0, len(titles), 50):
            out.update({(w, t): a for t, a in _pages(w, titles[i:i + 50], ask).items()})
    items = {}
    for a in out.values():
        if a["q"]:
            items.setdefault(a["q"], []).append(a)
    ids = sorted(items)
    for i in range(0, len(ids), 200):
        values = " ".join("wd:" + q for q in ids[i:i + 200])
        for row in _sparql(f"SELECT ?i ?t ?c WHERE {{ VALUES ?i {{ {values} }} OPTIONAL {{ ?i wdt:P31 ?t }} "
                           f"OPTIONAL {{ ?i wdt:P625 ?c }} }}", ask):
            at = re.match(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)", row.get("c", ""))
            for a in items[row["i"].rsplit("/", 1)[-1]]:
                if "t" in row and row["t"].rsplit("/", 1)[-1] not in a["types"]:
                    a["types"].append(row["t"].rsplit("/", 1)[-1])
                if at and a["lat"] is None:
                    a["lat"], a["lon"] = float(at[2]), float(at[1])
    return out


def add_names(arts, ask=ask):
    """The labels and other names of these articles' items, in every language."""
    items = {}
    for a in arts:
        if a.get("q") and not a["names"]:
            items.setdefault(a["q"], []).append(a)
    ids = sorted(items)
    for i in range(0, len(ids), 40):
        values = " ".join("wd:" + q for q in ids[i:i + 40])
        for row in _sparql(f"SELECT DISTINCT ?i (STR(?l) AS ?n) WHERE {{ VALUES ?i {{ {values} }} "
                           f"?i rdfs:label|skos:altLabel ?l }}", ask):
            for a in items[row["i"].rsplit("/", 1)[-1]]:
                a["names"].append(row["n"])


def about(dest, urls, ask=ask):
    """Those of these article urls that are about the place: a settlement first, else in the order given."""
    urls = [u for u in dict.fromkeys(urls) if pair_of(u)]
    arts = facts([pair_of(u) for u in urls], ask) if urls else {}
    add_names([a for a in arts.values() if why_not(dest, a) == "other_name"], ask)
    return sorted((u for u in urls if why_not(dest, arts[pair_of(u)]) is None),
                  key=lambda u: kind(arts[pair_of(u)]["types"]) != "settlement")


# ── the repaired heroes ─────────────────────────────────────────────────────

def _bare(image):
    """The photo without the stamp of the day it was written (provenance.py)."""
    return {k: v for k, v in image.items() if k not in ("_src", "_asof")} if image else None


def apply(dests, reg):
    """Put the decided hero on every place that has one, or take the photo away where the decision is "none".
    While the list is off: give a place that carries its decided photo the one from before.

    pipeline_io.atomic_write_json calls it on every write of the master and the served wire.
    -> (ids with another photo than before, ids without a photo now)"""
    changed, empty = [], []
    for did, row in reg["places"].items():
        dest = dests.get(did)
        if dest is None or "hero" not in row:
            continue
        has = _bare(dest.get("image")) == _bare(row["hero"])
        if has == reg["on"] or not (reg["on"] or "was" in row):
            continue
        new = row["hero"] if reg["on"] else row["was"]
        dest["image"] = dict(new) if new else None
        (changed if new else empty).append(did)
    return changed, empty
