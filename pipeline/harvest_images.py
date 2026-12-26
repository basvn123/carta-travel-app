"""

Tier: Scheduled (run_pipeline task images)

harvest_images.py - the destination image layer (schema v10).

For every destination, fetch the canonical Wikipedia lead image (the postcard
skyline/landmark photo at the top of the city's article) and store it in
`dest.image`. Free, no API key, license-clean source - same ethos as the rest of
the app (Numbeo / UNESCO / Inside Airbnb / Ryanair / Eurostat).

One Wikipedia action-API call per destination resolves the best-matching article
AND returns a sized thumbnail + the full-res original + the canonical page URL
(used as the attribution/credit link), in a single request:

    action=query & generator=search (gsrsearch="{city} {country}")
      & prop=pageimages|info & piprop=thumbnail|original & pithumbsize=900

Two phases (idempotent, resumable - mirrors reharvest_flights.py):
  harvest()  -> fills cache/wiki_images.json (one entry per dest id)
  patch()    -> writes dest.image into both app_data.json files

Run:  python harvest_images.py            # harvest then patch (resumes cache)
      python harvest_images.py harvest    # harvest only
      python harvest_images.py patch      # patch only (from existing cache)
      python harvest_images.py refresh    # re-fetch all (audited heroes kept), patch

Everything ASCII-clean (no emoji/dingbats) per project convention.
"""
import http.client
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path

from pipeline_io import atomic_write_json

# The Windows console is cp1252; city names (Krakow, Malmo...) carry accents.
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ROOT = Path(__file__).resolve().parents[1]


def _by_path(name):
    # By file path: `photos` is not a package on the box's sys.path (D17).
    import importlib.util
    spec = importlib.util.spec_from_file_location("carta_" + name, ROOT / "pipeline" / "photos" / (name + ".py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


HERO_BANS = _by_path("hero_bans")
ART = _by_path("place_article")
CACHE =ROOT / "cache" / "wiki_images.json"
TARGETS = [
    ROOT / "app_data" / "app_data.json",                  # real dataset
    ROOT / "continent-app" / "public" / "app_data.json",  # what the dev app serves
]
PRIMARY = TARGETS[0]

API = "https://en.wikipedia.org/w/api.php"
THUMB_PX = 900
DELAY_S = 0.3
BACKOFFS = [5, 15, 30]
IMAGE_MODEL = "wikipedia_pageimage_v1"

HEADERS = {
    "User-Agent": "CartaTravelApp/1.0 (open-data destination catalogue)",
    "Accept": "application/json",
}


def load_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def fetch(params):
    """One question to Wikipedia. No answer raises ART.Refused and is never a miss: a 429, a 403 or an
    error with status 200 at once, a slow or broken line after the tries in BACKOFFS (D17)."""
    url = API + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=HEADERS)
    for i, back in enumerate([0] + BACKOFFS):
        if back:
            time.sleep(back)
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                data = json.loads(r.read().decode("utf-8"))
        except (OSError, http.client.HTTPException, ValueError) as e:
            if i == len(BACKOFFS) or getattr(e, "code", None) in (403, 429):
                raise ART.Refused(f"en.wikipedia.org: {e}") from e
            continue
        if data.get("error"):
            raise ART.Refused(f"en.wikipedia.org: {data['error'].get('code') or 'error'}")
        return data


def _page_image(p):
    thumb = (p.get("thumbnail") or {}).get("source")
    original = (p.get("original") or {}).get("source")
    if not (thumb or original):
        return None
    return {
        "title": p.get("title"),
        "url": p.get("fullurl") or p.get("canonicalurl"),
        "thumb": thumb,
        "original": original,
        "source": "wikipedia",
    }


def by_exact_title(title):
    """Resolve an EXACT article (following redirects) and return its image.
    Preferred: 'Warsaw' -> the city article, not 'Warsaw Chopin Airport'."""
    data = fetch({
        "action": "query", "format": "json", "formatversion": "2",
        "titles": title, "redirects": "1",
        "prop": "pageimages|info|pageprops", "inprop": "url",
        "piprop": "thumbnail|original", "pithumbsize": str(THUMB_PX),
    })
    pages = (data.get("query") or {}).get("pages") or []
    if not pages:
        return None
    p = pages[0]
    if p.get("missing"):
        return None
    # Skip disambiguation pages (no real lead image of the place).
    if (p.get("pageprops") or {}).get("disambiguation") is not None:
        return None
    return _page_image(p)


def by_rest_summary(title):
    """Fallback for pages where `pageimages` assigns no lead image (e.g. Alghero,
    Spis Castle): the REST summary endpoint derives the lead image differently and
    often returns the infobox photo. Returns the same shape as the others."""
    t = urllib.parse.quote(title.replace(" ", "_"), safe="")
    url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{t}"
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            data = json.loads(r.read().decode("utf-8"))
    except (OSError, http.client.HTTPException, ValueError) as e:
        if getattr(e, "code", None) == 404:       # there is no such page
            return None
        raise ART.Refused(f"en.wikipedia.org: {e}") from e
    if data.get("type") == "disambiguation":
        return None
    thumb = (data.get("thumbnail") or {}).get("source")
    original = (data.get("originalimage") or {}).get("source")
    if not (thumb or original):
        return None
    return {
        "title": data.get("title"),
        "url": (data.get("content_urls") or {}).get("desktop", {}).get("page"),
        "thumb": thumb,
        "original": original,
        "source": "wikipedia",
    }


def by_search(query):
    """Fallback: the best five articles with a picture for a free-text query, best first."""
    data = fetch({
        "action": "query", "format": "json", "formatversion": "2",
        "generator": "search", "gsrsearch": query, "gsrlimit": "5",
        "gsrnamespace": "0",
        "prop": "pageimages|info", "inprop": "url",
        "piprop": "thumbnail|original", "pithumbsize": str(THUMB_PX),
        "redirects": "1",
    })
    pages = (data.get("query") or {}).get("pages") or []
    return [hit for hit in map(_page_image, sorted(pages, key=lambda p: p.get("index") or 0)) if hit]


# Ambiguous / compound names where the plain city string resolves to a
# disambiguation page or the wrong place. Maps city -> the exact Wikipedia title
# to try first; it passes the same rule as any other. An article that is not
# about the place itself needs a row in photos/place_articles.json (D17).
TITLE_OVERRIDES = {
    "Newcastle": "Newcastle upon Tyne",
    "St Ives": "St Ives, Cornwall",
    "Spis Castle & Levoca": "Levoca",
    "Spiš Castle & Levoča": "Levoča",
    # Nordic / parenthetical names whose plain string hits a disambiguation page
    # or an article with no API-exposed lead image; point at the real one.
    "Roros": "Røros (town)",
    "Glen Coe": "Glencoe, Highland",
}


def clean_city(dest):
    """City name without airport qualifiers: 'Warsaw (Chopin)' -> 'Warsaw'."""
    city = (dest.get("city") or "").strip()
    return re.sub(r"\s*\(.*?\)\s*", "", city).strip() or city


def _wrong_picture(dest, hit):
    """A flag, a coat of arms, a map, a portrait: never a hero, also not for a place without one (D17)."""
    return HERO_BANS.is_banned(hit.get("original") or hit.get("thumb") or hit.get("title") or "",
                               dest.get("city") or dest.get("name") or "")


def best_page(dest, row=None):
    """The lead image of the first article that is about this place, or None.

    The bare name is tried first, then the name with its country, then a search.
    Every article passes the rule in photos/place_article.py before its picture
    counts: "Lagos" is a city in Nigeria (D17). `row` is what a person decided.
    Raises ART.Refused when the articles could not be asked."""
    chosen = ART.pair_of((row or {}).get("article"))
    if chosen and chosen[0] == "en":
        hit = by_exact_title(chosen[1]) or by_rest_summary(chosen[1])
        return hit if hit and not _wrong_picture(dest, hit) else None
    raw_city = (dest.get("city") or "").strip()
    city = clean_city(dest)
    country = (dest.get("country") or "").strip()
    override = TITLE_OVERRIDES.get(raw_city) or TITLE_OVERRIDES.get(city)
    # Compound names ("Auschwitz / Wieliczka") - try the leading part too.
    head = re.split(r"\s*[\/&]\s*|\s+and\s+", city)[0].strip()
    steps = [lambda: [by_exact_title(city)],
             lambda: [by_rest_summary(city)],      # pages with no pageimages lead
             lambda: [by_exact_title(f"{city}, {country}")],
             lambda: by_search(f"{city} {country}")]
    if override:
        steps = [lambda: [by_exact_title(override)], lambda: [by_rest_summary(override)], *steps]
    if head != city:
        steps += [lambda: [by_exact_title(head)], lambda: [by_rest_summary(head)],
                  lambda: by_search(f"{head} {country}")]
    asked = set()
    for step in steps:
        hits = [h for h in step() if h and h.get("url") and h["url"] not in asked and not _wrong_picture(dest, h)]
        asked |= {h["url"] for h in hits}
        right = ART.about(dest, [h["url"] for h in hits])
        if right:
            return next(h for h in hits if h["url"] == right[0])
    return None


def harvest(dests, refresh=False):
    """Ask for the places without a photo. `refresh` asks for the others again
    too, but not for the picks of audit_hero_images.py (no harvest can find
    those again). An old record stands until its place was asked: then the new
    answer takes its place, also when no article about the place has a photo.
    A refusal ends the run and changes nothing for the places not asked yet."""
    cache = load_json(CACHE) if CACHE.exists() else {}
    todo = [(i, d) for i, d in dests.items()
            if not cache.get(i) or (refresh and cache[i].get("source") != "commons_audit")]
    print(f"Harvesting Wikipedia images: {len(todo)} to fetch, {len(cache)} cached")
    reg = ART.registry()
    for n, (did, d) in enumerate(todo, 1):
        if ART.hero_decided(did, reg):
            continue
        try:
            res = best_page(d, ART.decided(did, reg))
        except ART.Refused as exc:
            print(f"  STOPPED at {n} of {len(todo)}: {exc}. The rest is asked in a next run.")
            break
        cache[did] = res
        tag = "ok " if res else "MISS"
        print(f"  [{n}/{len(todo)}] {tag} {d.get('city')}, {d.get('country')}"
              + (f" -> {res['title']}" if res else ""))
        if n % 25 == 0:
            # atomic_write_json, not write_text: write_text truncates the file
            # and THEN streams, so a failure mid-write destroys what was there.
            # On 2026-08-17 this checkpoint ran the disk to zero bytes free and
            # took a 24,803-entry cache with it, which had to be recovered from
            # git. The atomic writer builds a temp file beside the target and
            # renames it, so a full disk costs you the new data, never the old.
            atomic_write_json(CACHE, cache)
        time.sleep(DELAY_S)
    CACHE.parent.mkdir(exist_ok=True)
    atomic_write_json(CACHE, cache)
    hits = sum(1 for v in cache.values() if v)
    print(f"Harvest done: {hits}/{len(cache)} have an image. Cache: {CACHE}")
    return cache


def patch(cache=None):
    if cache is None:
        cache = load_json(CACHE) if CACHE.exists() else {}
    for path in TARGETS:
        if not path.exists():
            print(f"  skip (missing): {path}")
            continue
        data = load_json(path)
        dests = data.get("destinations", {})
        n_img = banned_kept = 0
        for did, d in dests.items():
            rec = cache.get(did)
            if rec and _wrong_picture(d, rec):     # the hero audit looks for a photograph
                banned_kept += 1
                rec = None
            if rec:
                d["image"] = {
                    "url": rec.get("thumb") or rec.get("original"),
                    "hires": rec.get("original"),
                    "credit": rec.get("title"),
                    "page": rec.get("url"),
                    # audit_hero_images.py writes "commons_audit" here when it
                    # replaces a map or a coat of arms; keep that provenance
                    # rather than relabelling every record "wikipedia".
                    "source": rec.get("source") or "wikipedia",
                }
                n_img += 1
            # else: not in this cache run (e.g. a partial/resumed harvest).
            # Leave any existing image untouched - wiping it to None here would
            # destroy images for every dest a partial cache doesn't cover.
        reg = ART.registry()
        changed, empty = ART.apply(dests, reg)
        data.setdefault("meta", {})["image_model"] = {
            "source": IMAGE_MODEL,
            "provider": "Wikipedia REST/action API (pageimages)",
            "license": "per-image (Wikimedia Commons); page linked for attribution",
            "thumb_px": THUMB_PX,
            "coverage": f"{n_img}/{len(dests)}",
        }
        data["meta"]["schema_version"] = max(10, data["meta"].get("schema_version", 0))
        atomic_write_json(path, data)
        if banned_kept:
            print(f"  {path.name}: {banned_kept} banned harvested heroes not applied (the place stays as it was)")
        print(f"  {path.name}: decided photos {'on' if reg['on'] else 'off'}, {len(changed)} put in place, "
              f"{len(empty)} place(s) without a photo by decision")
        print(f"  {path.name}: {n_img}/{len(dests)} dests have an image "
              f"({path.stat().st_size / 1024 / 1024:.2f} MB)")


def put_decided():
    """Only the photos of place_articles.json: no network, no other hero. The write would
    put them in place by itself (pipeline_io.py); this one says how many."""
    reg = ART.registry()
    for path in filter(Path.exists, TARGETS):
        data = load_json(path)
        changed, empty = ART.apply(data["destinations"], reg)
        atomic_write_json(path, data)
        print(f"  {path.name}: decided photos {'on' if reg['on'] else 'off'}, {len(changed)} put in place, "
              f"{len(empty)} place(s) without a photo now")


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    if cmd == "decided":
        return put_decided()
    data = load_json(PRIMARY)
    dests = data.get("destinations", {})
    if cmd in ("all", "harvest", "refresh"):
        cache = harvest(dests, refresh=cmd == "refresh")
    else:
        cache = None
    if cmd in ("all", "patch", "refresh"):
        patch(cache)


if __name__ == "__main__":
    main()
