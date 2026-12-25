"""Stage 3: score the enriched summits and publish the ones worth showing.

Tier: Scheduled (run_pipeline task mountains)

This is the gate. Everything upstream collects; this decides what a traveller
sees, and it is deliberately strict, because the promise on the tab is "the
best mountains in Europe" and a list padded with 700 m forest bumps breaks
that promise on the first screen.

A mountain is published when all of these hold:

  it has photographs        two freely licensed pictures that passed the
                            relevance filter, or one that is provably of this
                            mountain (a Wikidata P18). A mountain we cannot
                            show is a row of text, and this tab is not a
                            gazetteer.
  it has a real name        something beyond the local word for "hill".
  it clears the floor       MIN_SCORE on the index, so the tail of unnamed
                            ridges never reaches the wire.
  there is something to say at least one reason code.
  it is not a duplicate     of a better scoring entry on the same mountain.

Then two things happen that a plain ranking would not do, both of them
straight out of the research this layer was built from.

  every country gets an answer.  A pure score cut publishes forty Alpine
        summits and nothing for the Netherlands, Denmark or Malta, which is a
        true ranking and a useless product. So after the ranked cut, any
        country holding fewer than COUNTRY_FLOOR entries has its own best
        relaxed in, down to FLOOR_MIN_SCORE, and a CURATED entry can fill the
        floor at any score. The wire records which countries were filled that
        way. Nothing is invented: a country with four publishable mountains
        publishes four.
  the hidden gems are found.  Ranking by attention returns the mountains
        already on every itinerary. Quality is regressed on acclaim across
        everything published, and each mountain's residual becomes its gem
        score. It does not move the ranking. It is published so the app can
        offer the other list.

The output is a produced work, not a database extract: selected, scored,
described through reason codes, and cut to a few dozen rows a country.

Writes:
  continent-app/public/mountains/index.json    which countries have mountains
  continent-app/public/mountains/{CC}.json     the published mountains of one
  continent-app/public/mountains/top.json      the Europe wide opening page

Usage, from the repo root:
    python pipeline/mountains/export_peaks.py
    python pipeline/mountains/export_peaks.py --dry-run --verbose
    python pipeline/mountains/export_peaks.py --countries SI,HR

ASCII clean, no em dashes, per project convention.
"""

import argparse
import importlib.util
import json
import re
import statistics
import sys
import unicodedata
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from peak_sources import haversine_km, load_cache  # noqa: E402
from harvest_peaks import (COUNTRIES, COUNTRY_QID, fold,  # noqa: E402
                           name_tokens)
import peak_index as pi  # noqa: E402
import seed_peaks  # noqa: E402
import nature_tiers  # noqa: E402  (v5 parts, T761)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import explore_overlay as xov  # noqa: E402  (T641: lift hours)

if sys.platform == "win32":
    # A Bosnian summit name stops an export dead on a cp1252
    # console otherwise, which is a silly way to lose a build.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = HERE.parents[1]


def terrain_mod_version():
    """terrain.py's model string, read without importing it: the module
    configures GDAL and pulls rasterio in, and an export on a box with no
    rasterio must still ship."""
    try:
        path = HERE / "terrain.py"
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.startswith("MODEL_VERSION"):
                return line.split("=", 1)[1].strip().strip('"')
    except OSError:
        pass
    return "terrain_v1"


def photo_rank_block():
    """The photo engine's ranking model (pipeline/photos/selection.py),
    loaded by path like every cross-layer module. The gallery order in
    this wire was produced by it, so it ships with the data."""
    try:
        if "carta_photo_selection" not in sys.modules:
            spec = importlib.util.spec_from_file_location(
                "carta_photo_selection",
                ROOT / "pipeline" / "photos" / "selection.py")
            mod = importlib.util.module_from_spec(spec)
            sys.modules["carta_photo_selection"] = mod
            spec.loader.exec_module(mod)
        return sys.modules["carta_photo_selection"].MODEL
    except Exception:
        return None

# The lake layer's card-shape helpers, loaded by path exactly as
# enrich_peaks.py loads them: peaks, lakes and beaches all feed the same 25/12
# card, so the frame thresholds live in one file rather than three.
_LAKE_IMAGES = ROOT / "pipeline" / "lakes" / "lake_images.py"
if "carta_lake_images" in sys.modules:
    lake_images = sys.modules["carta_lake_images"]
else:
    _lake_spec = importlib.util.spec_from_file_location("carta_lake_images",
                                                        _LAKE_IMAGES)
    lake_images = importlib.util.module_from_spec(_lake_spec)
    sys.modules["carta_lake_images"] = lake_images
    _lake_spec.loader.exec_module(lake_images)
OUT_DIR = ROOT / "continent-app" / "public" / "mountains"

# How many photographs a RATED mountain needs. Four, up from two, which is
# the programme wide bar (master spec section 8) and is affordable now for
# one reason: a row that misses it is no longer deleted. It becomes a listed
# row, keeps its name and its place on the map, and stops claiming a score.
#
# A listed row needs one photograph, or none at all: with none it ships the
# photo engine's map card code and the app draws the mountain on a map
# instead of showing somebody else's view under its name.
MIN_IMAGES = 4
MIN_IMAGES_LISTED = 0

# 5.0 rather than 5.5, which is roughly a third more mountains published.
#
# The tier cutoffs are what carry quality to the reader (6.2, 7.4, 8.5, and a
# band word on every card), so a 5.0 arrives labelled "worth a stop" rather
# than dressed up as one of Europe's best. Everything at this score still
# cleared every other gate: two photographs, a real name, measurements and at
# least one thing to say. Below it the rows stop being mountains anybody would
# travel for and start being the next bump along the ridge.
MIN_SCORE = 5.0
# A sanity ceiling far above the quota sum, per master spec section 4, and no
# longer the thing that decides how many mountains a country publishes: the
# region quota does that now. 60 was a country cap, and a country is the
# wrong unit (Spain published exactly 120 beaches for the same reason).
PUBLISH_MAX = 300
DUPLICATE_KM = 1.0

# The floor, and the reason it exists: without it the Netherlands publishes
# nothing, Denmark publishes nothing, and the tab quietly becomes "the Alps".
#
# In v2 the floor is filled with LISTED rows rather than with rated rows
# whose score was relaxed to 3.6. That is the honest version of the same
# promise: a country with four mountains worth a score publishes four scores
# and lists the rest, instead of dressing a 3.6 up as a recommendation.
COUNTRY_FLOOR = 8
# Every European GMBA range gets at least this many rows of any tier
# (brief 05 section 6). Ranges are the browse surface behind "peaks in the
# Dolomites", and a range page with one row is not a page.
RANGE_FLOOR = 2

# Why a country could not reach its floor. Codes, never prose: the wire
# carries the code and src/lib/mountainStory.js writes the sentence, in six
# languages, the same arrangement every other explanation in this layer uses.
#   poolExhausted   every named candidate in the country is already published
#   noCandidates    the harvest found nothing else inside the country at all
FLOOR_REASONS = ("poolExhausted", "noCandidates")

TOP_N = 240
TOP_PER_COUNTRY = 6

ATTRIBUTION = {
    "wikidata": "Mountain names, locations, elevations and prominence from "
                "Wikidata (CC0)",
    # Prescribed by the programme, word for word, and it travels with every
    # row that carries a computed prominence, isolation or view.
    "glo30": "Elevation, prominence, isolation and viewsheds computed from "
             "the Copernicus DEM: (c) DLR e.V. 2010-2014 and (c) Airbus "
             "Defence and Space GmbH 2014-2018, provided under COPERNICUS by "
             "the European Union and ESA",
    "climate": "Monthly climate normals from NASA POWER (MERRA-2), US "
               "government open data",
    "osm": "Lifts, huts, paths and summit detail (c) OpenStreetMap "
           "contributors, ODbL",
    "commons": "Photographs from Wikimedia Commons, each under the licence "
               "shown on the picture",
    "wikipedia": "Facts drawn from Wikipedia articles (CC BY-SA), never their "
                 "wording",
}


def clean_url(url):
    """Strip the Commons API's own tracking parameters.

    imageinfo hands back thumbnails with ?utm_source=commons.wikimedia.org
    stapled on. They are harmless in a browser and poison anywhere the URL is
    treated as a path: splicing a width into one of these produces a 404."""
    return str(url or "").split("?", 1)[0]


# Card width. NOT a free choice: upload.wikimedia.org serves only a fixed list
# of thumbnail widths and answers anything else with a 400 and "Use thumbnail
# sizes listed on https://w.wiki/GHai". 640, 800 and 320 are refused; 500 and
# 960 are not, and 500 is what the rest of this repo ships.
CARD_PX = 500

# How many pictures in one gallery may rest on category filing alone, and how
# short the gallery has to be for them to be worth having at all.
#
# Left at 3 when MIN_IMAGES moved to 4, deliberately: it costs 85 rows of the
# 1,497 that have four cached photographs, and every one of those 85 is a
# gallery that is mostly category filing. Raising it to 4 would buy those rows
# a rated tier by filling the fourth slot with a picture nothing says is of
# this mountain, which is the trade the evidence gate exists to refuse. They
# publish as listed rows instead, and the photo backlog in index.json names
# their countries.
WEAK_SLOTS = 2
WEAK_UNTIL = 3


def small_url(url):
    if not url or "/thumb/" not in url:
        return url
    return re.sub(r"/\d+px-", f"/{CARD_PX}px-", url, count=1)


# Which of the photographs already chosen should be the HERO.
#
# The enrich stage decides which six files are of this mountain. This decides
# which of them leads, and it is a separate question: a photograph taken FROM
# the summit is a real picture of the mountain's view and a poor picture of
# the mountain, and a picture of the cable car cabin is a picture of a machine.
BACKDROP_RE = re.compile(
    r"in the background|hintergrund|from the summit|vom gipfel|view from|"
    r"blick vom|panorama from|seen from the", re.I)
# The machinery, in the languages these files are actually named in. Czechia's
# card led with "Snezka-stanice-lanovky-a-vyhled", a photograph of a cable car
# station with the mountain underneath it, and an English-only pattern had no
# way to know that.
MACHINE_RE = re.compile(
    r"cabin|kabine|chairlift|sessellift|piste|ski slope|skilift|"
    r"station building|talstation|bergstation|\bstation\b|stanice|"
    r"lanovk|seilbahn|funivia|funicolare|telepherique|teleferic|telecabine|"
    r"telesiege|kolejka|wyciag|zubacka|zahnradbahn|cremagliera|pylon|"
    r"\bmast\b|\bcable\b|drahtseil|gondola|gondel", re.I)
# Things that STAND on the mountain. Every one of these is a real photograph
# of the right place and a poor first picture of a mountain: Spain's card led
# with "At Teide Observatory 2019 054" until this line existed.
ON_IT_RE = re.compile(
    r"observator|telescope|museum|refuge|refugio|rifugio|h[uü]tte|\bhut\b|"
    r"bouda|chata|schronisko|koca|menedekhaz|"
    r"chapel|kapelle|church|kostel|\bcross\b|kreuz|kriz|croce|monument|"
    r"antenna|vysilac|transmitter|restaurant|restaurace|\bsign\b|schild|"
    r"marker|plaque|terrace|terasa", re.I)


# Commons' own verdict on a photograph, which is the closest thing this
# pipeline has to a human saying "that one is beautiful".
STAR_VALUE = {"featured": 3.0, "quality": 2.0, "valued": 1.2}


def lead_score(img, peak):
    """How well this file works as the one picture on a card.

    Reads the evidence the enrich stage recorded (why it was picked, whether
    it names the mountain, what Commons thinks of it) before falling back to
    the file name, because by the time a file reaches here the question is no
    longer "is this the right mountain" but "is this the best picture of it"."""
    title = str(img.get("file") or "")
    if title.startswith("File:"):
        title = title[5:]
    folded = re.sub(r"[^a-z0-9 ]+", " ",
                    unicodedata.normalize("NFKD", title.lower()))
    tokens = name_tokens(peak.get("name")) | name_tokens(peak.get("name_local"))
    score = 0.0
    for word in str(img.get("stars") or "").split("|"):
        score += STAR_VALUE.get(word.strip().lower(), 0.0)
    if img.get("why") == "article":
        score += 1.0                    # an editor chose it to illustrate this
    head = " ".join(folded.split()[:3])
    if tokens and any(t in head for t in tokens):
        score += 2.0                    # the file is NAMED after the mountain
    elif img.get("named") or (tokens and any(t in folded for t in tokens)):
        score += 0.6
    if img.get("pinned"):
        score += 2.5                    # Wikidata says this depicts it
    if BACKDROP_RE.search(folded):
        score -= 2.0
    if MACHINE_RE.search(folded):
        score -= 1.4
    if ON_IT_RE.search(folded):
        score -= 1.1
    width, height = img.get("w") or 0, img.get("h") or 0
    if width and height and width > height:
        score += 0.5                    # a card is a landscape crop
    if width >= 1200:
        score += 0.3
    return score


# The evidence vocabulary, the same key the beach wire ships as "ev". These
# are the claims a file can make about its mountain; "unk" is what a legacy
# cache row degrades to when nothing recorded or derivable supports one.
REAL_EVIDENCE = ("p18", "name", "article", "cat", "geo")

# Rows where a re-enriched cache (one that records evidence) still produced a
# gallery with none. Collected during wiring, merged into the validation
# failures in main for the rows that actually publish: that is the beaches'
# strictness, applied only where the cache can honestly answer the question.
EV_FAILURES = []


def image_evidence(img, tokens):
    """(evidence, recorded) for one cached image.

    The enrich stage now records `evidence` at pick time. Every cache enriched
    before that records none, and re-photographing 43 countries to add a tag
    would be absurd, so a missing tag is derived from what those caches DID
    keep: the Wikidata pin, the named flag, the source that found the file,
    and finally the mountain's own tokens in the Commons file name (folded
    through harvest_peaks.fold, whose table covers the letters NFKD leaves
    alone: o-slash, ae, l-stroke, eth, thorn). A file that supports nothing is
    tagged "unk" and counted, never dropped: a legacy cache is a cache, not a
    bug."""
    recorded = img.get("evidence")
    if recorded in REAL_EVIDENCE:
        return recorded, True
    if img.get("pinned"):
        return "p18", False
    if img.get("named"):
        return "name", False
    if img.get("why") == "article":
        return "article", False
    if img.get("why") == "category":
        return "cat", False
    title = str(img.get("file") or "")
    if title.startswith("File:"):
        title = title[5:]
    if tokens and any(t in fold(title) for t in tokens):
        return "name", False
    return "unk", False


def wire_images(peak):
    tokens = name_tokens(peak.get("name")) | name_tokens(peak.get("name_local"))
    source_imgs = peak.get("images") or []
    # Whether the cache this row came from records evidence at all. Legacy
    # caches do not, and they are tolerated: derived below, warned about in
    # the export summary, never fatal.
    re_enriched = any("evidence" in img for img in source_imgs)
    out = []
    for img in source_imgs:
        url = clean_url(img.get("url"))
        if not url:
            continue
        ev, ev_recorded = image_evidence(img, tokens)
        out.append({
            "u": small_url(url),
            "big": url,
            "w": img.get("w"),
            "h": img.get("h"),
            # Commons Artist fields arrive with trailing commas and with
            # non-breaking spaces that str.strip(" ,;") does not touch, and the
            # result is a credit line reading "Sharon Hahn Darlin , CC BY 2.0".
            # A licence notice is the last thing that should look careless.
            "by": re.sub(r"^[\s,;]+|[\s,;]+$", "",
                         img.get("author") or "", flags=re.UNICODE),
            "lic": (img.get("license") or "").strip(),
            "licUrl": img.get("license_url") or "",
            "page": img.get("page") or "",
            # WHY this picture is on this mountain, same key as the beach
            # wire, so the claim can be audited from the outside rather than
            # trusted. "unk" marks a legacy cache row nothing supports.
            "ev": ev,
            "_rec": ev_recorded,
            "_lead": lead_score(img, peak),
            # Strong means somebody said this file is OF this mountain: it
            # names it, or the mountain's own article uses it, or Wikidata
            # pinned it and it names the mountain too.
            "_strong": bool(img.get("named") or img.get("why") == "article"
                            or (img.get("pinned") and img.get("named"))),
        })
    # Stable: equal scores keep the enrich stage's own order. A rescored
    # row (pipeline/photos/rescore.py) already encodes the whole ranking in
    # its cache order: beauty hero first, vetoed files last, one image per
    # dedupe cluster ahead of its twins, the P18 bonus applied. That is
    # strictly more than lead_score can see, so the cache order stands
    # wherever the beauty engine has spoken.
    if not any(img.get("beauty") is not None for img in source_imgs):
        out.sort(key=lambda i: -i["_lead"])

    # A gallery is allowed at most WEAK_SLOTS pictures that never name the
    # mountain, and only while it is still short.
    #
    # Those come in on category filing alone, which on Commons is as true of
    # "the mountain is the subject" as of "the mountain is on the skyline", so
    # they are worth one or two slots on a mountain with nothing else and
    # worth none at all on a mountain with six photographs of its own. Filtered
    # here rather than in the enrich stage because the cache already holds the
    # evidence, so tightening this costs no Commons request.
    kept, weak = [], 0
    for img in out:
        strong = img.pop("_strong")
        if not strong:
            if len(kept) >= WEAK_UNTIL or weak >= WEAK_SLOTS:
                continue
            weak += 1
        kept.append(img)
    for img in kept:
        img.pop("_lead")
    # Full strictness only where the cache can honestly answer: a re-enriched
    # cache that records evidence and still hands over a gallery where nothing
    # carries any is the beaches' abort case. A legacy cache, which records
    # nothing, only ever warns.
    if re_enriched and kept and not any(i["ev"] in REAL_EVIDENCE for i in kept):
        EV_FAILURES.append((peak_id(peak),
                            f"{peak['cc']}/{peak_id(peak)}: cache records "
                            f"image evidence and no kept image carries any"))
    # Last, inside the leading evidence tier only, prefer a lead that survives
    # the card crop: the card shows kept[0] cropped to 25:12, and a summit
    # panorama that wins on merit still reaches the reader as a thin ridge.
    return lake_images.lead_by_fit(kept, lambda i: (i.get("w"), i.get("h")),
                                   tier=lambda i: i.get("ev"))


# ---------------------------------------------------------------------------
# The gate, v2
# ---------------------------------------------------------------------------
#
# Order matters, and the order is the whole fix. In v1 the photo gate ran
# first and deleted the pool, so COUNTRY_FLOOR=8 relaxed a score over an
# empty list and Lithuania published four mountains. Brief 05 reorders it:
#
#     score gate   -> rated candidate
#     photo gate   -> rated candidate, and REJECTS FALL THROUGH to listed
#     country      -> Wikidata P17 must match the file it is going into
#     dedupe       -> no better peak within a kilometre
#     region quota -> per GMBA range, opportunity sized
#     floor fill   -> country 8, every applicable NUTS3 1, every range 2,
#                     satisfiable by listed rows because a listed row needs
#                     one photograph or none at all
#     report       -> which floors were filled, and which could not be, with
#                     a reason code
#
# Three tiers reach the wire, and the master spec's rule is absolute: only a
# rated row carries a score, and it carries it as a KEY THAT EXISTS. Listed
# and editorial rows have no score key at all, because the app cannot render
# what is not there and that is the only guarantee worth having.


def carried_by_strong(images):
    """Whether a gallery is carried by a picture that NAMES the mountain or
    that its own Wikipedia article uses.

    Commons filing is loose enough that a photograph of the town of Andorra
    la Vella sits in Category:Tossal de la Llosada, because the ridge is on
    the skyline. Four such pictures are still four pictures of somewhere
    else."""
    return any(img.get("ev") in ("name", "article", "p18") for img in images)


def photo_gate(images):
    """Brief 05: four photographs, and the gallery carried by a named or
    article picture.

    Four rather than v1's two is the programme wide bar (master spec section
    8): two is a floor for existence and this layer publishes a gallery. A
    row that misses it is not dropped any more, it is listed."""
    return len(images) >= MIN_IMAGES and carried_by_strong(images)


def view_bands(scored):
    """Percentile bands for the view, WITHIN THE COUNTRY (invariant 5).

    A Dutch summit that sees 40 km2 of the Netherlands is not "fine" against
    the Alps and is remarkable against the rest of the Netherlands, and the
    filter has to mean the same thing on every country's page. Five bands,
    quintiles, computed over every row of the country that has a viewshed."""
    values = sorted(v for v in
                    (pi.terrain_of(p).get("view_km2") for p, _c, _s in scored)
                    if v is not None)
    if len(values) < 5:
        return None
    cuts = [values[int(len(values) * q)] for q in (0.2, 0.4, 0.6, 0.8)]
    return cuts


def view_band_of(peak, cuts):
    """1..5, or None where nothing was measured."""
    if not cuts:
        return None
    value = pi.terrain_of(peak).get("view_km2")
    if value is None:
        return None
    band = 1
    for cut in cuts:
        if value >= cut:
            band += 1
    return min(5, band)

def peak_id(peak):
    """Stable, readable, and unique even when two summits share a name.

    The Wikidata id is the tail for exactly that reason: Rysy is published
    under Poland and under Slovakia, and Mount Olympus is a summit in Greece
    and another one in Cyprus."""
    slug = re.sub(r"[^a-z0-9]+", "-", fold(peak.get("name") or "")).strip("-")
    # The tail is the Wikidata id, or the OSM element id where there is no
    # Wikidata item. v1 wrote "x" for the second case, which was fine while
    # every row came from Wikidata and becomes forty rows called
    # "no-something-x" the moment the OSM spine lands.
    tail = peak.get("wd") or (f"osm{peak['oid']}" if peak.get("oid") else "x")
    return f"{peak['cc'].lower()}-{slug[:38] or 'peak'}-{tail}"


def wiki_ref(peak, cc):
    """The article link, as a URL rather than a "lang:Title" pair, because
    that is what the page puts in an href."""
    if peak.get("wiki_en"):
        return ("https://en.wikipedia.org/wiki/"
                + urllib.parse.quote(peak["wiki_en"].replace(" ", "_")))
    if peak.get("wiki_local"):
        from harvest_peaks import LOCAL_LANG
        lang = LOCAL_LANG.get(cc, "en")
        return (f"https://{lang}.wikipedia.org/wiki/"
                + urllib.parse.quote(peak["wiki_local"].replace(" ", "_")))
    return ""


def credits_of(peak):
    """The attribution sentences this row owes, which the page prints under
    the sources block and the index collects for the credits screen."""
    keys = {"wikidata", "commons"}
    if peak.get("osm"):
        keys.add("osm")
    if peak.get("facts"):
        keys.add("wikipedia")
    if peak.get("terrain"):
        keys.add("glo30")
    if (peak.get("season") or {}).get("src"):
        keys.add("climate")
    return [ATTRIBUTION[k] for k in sorted(keys)]


def display_name(peak):
    """The name to publish, which is not always Wikidata's English label.

    The label is right almost always ("Matterhorn", "Mount Etna", "Snowdon")
    and occasionally a translation nobody uses: Velika Planina is labelled
    "Big Pasture Plateau", which is what a dictionary would say and not what
    is on the signpost, the bus timetable or the cable car.

    The rule is narrow on purpose. A SEEDED row where a human wrote a name
    that folds differently from the English label is a case where the label
    lost, so the LOCAL label wins. The seed's own spelling is not used: it is
    ASCII by file convention, and shipping "Mons Klint" for Moens Klint would
    trade one wrong name for another."""
    name = peak.get("name") or ""
    seeded = (peak.get("seed") or {}).get("name")
    local = peak.get("name_local") or ""
    if seeded and local and fold(seeded) != fold(name) and fold(seeded) == fold(local):
        return local
    return name


HUTS_MAX = 6


def huts_of(peak):
    """The huts list for the wire: named first, nearest first, capped. A
    list of dicts as enrich_peaks.hut_record wrote them, or None."""
    huts = (pi._osm(peak).get("huts") or [])
    huts = [h for h in huts if isinstance(h, dict) and h.get("name")]
    huts.sort(key=lambda h: h.get("m", 10 ** 9))
    seen, out = set(), []
    for h in huts:
        key = fold(h["name"])
        if key in seen:
            continue
        seen.add(key)
        out.append(h)
    return out[:HUTS_MAX] or None


def attach_range_ranks(rows, ranks):
    """T630: put the cross-country range rank on every row that has one, as
    rangeRank {n, h, p}. Applied after the rows are built because the rank
    needs every country's peaks, which no single country's pass has."""
    for row in rows:
        rk = ranks.get(row.get("id"))
        if rk and row.get("range"):
            row["rangeRank"] = rk


def wire_peak(peak, comps, score10, tier, reasons, expected, view_band=None,
              images=None):
    kind = pi.kind_of(peak)
    lift = pi.lift_of(peak)
    images = wire_images(peak) if images is None else images
    row = {
        "id": peak_id(peak),
        "wd": peak.get("wd") or "",
        "name": display_name(peak),
        "cc": peak["cc"],
        "kind": kind,
        "lat": round(peak["lat"], 6),
        "lon": round(peak["lon"], 6),
        "score": score10,
        "tier": tier,
        # The three headline figures. Access and experience rest almost
        # entirely on the Overpass sweep, so where that has not run they are
        # dropped rather than published as an invented neutral value: a
        # figure a traveller reads is held to a higher bar than a term inside
        # a weighted sum.
        # Only the components this row actually had evidence for. A figure a
        # traveller reads is held to a higher bar than a term inside a
        # weighted sum: peak_index drops a component rather than scoring it
        # zero when nothing was asked, and the page shows two tiles instead of
        # three rather than printing an invented 0 out of 10.
        "sub": {k: round(comps[k], 3) for k in pi.SUB_SCORES if k in comps},
        "comp": {k: round(v, 3) for k, v in comps.items()},
        "measured": bool(pi.measured(peak)),
        "gem": pi.gem_score(comps, expected),
        "why": reasons,
        "tags": pi.tags_for(reasons),
        "bestFor": pi.best_for(comps, reasons),
        "hazards": pi.hazard_codes(peak),
        "images": images,
        "credit": credits_of(peak),
    }
    row["t"] = "r"
    # Stored by enrich (assign.stamp_rows), read back here: the export never
    # recomputes an assignment, so it never needs the spine loadable.
    if peak.get("rg"):
        row["rg"] = peak["rg"]
    # The other name, when there is one. Never a repeat of what was just
    # published, and never Wikidata's English label when that is what the row
    # is already called.
    other = (peak.get("name_local") if row["name"] != peak.get("name_local")
             else peak.get("name"))
    if other and fold(other) != fold(row["name"]):
        row["nameLocal"] = other
    if peak.get("ele") is not None:
        row["ele"] = int(round(peak["ele"]))
    elif pi.terrain_of(peak).get("ele_dem") is not None:
        # A row whose sources never carried an elevation still has one: the
        # DEM was asked at its coordinate. Marked, because a measured summit
        # and a sampled cell are not the same claim.
        row["ele"] = int(round(pi.terrain_of(peak)["ele_dem"]))
        row["eleSrc"] = "dem"
    # The elevation cross-check, shipped rather than silently applied: a gap
    # over 30 m between the source and GLO-30 at this coordinate. It is
    # usually the DEM smoothing a spire and occasionally a coordinate that
    # misses the summit, and either way a reader auditing this layer should
    # be able to see it. See terrain.summit_elevation.
    if pi.terrain_of(peak).get("ele_gap") is not None:
        row["eleGap"] = int(round(pi.terrain_of(peak)["ele_gap"]))

    # Filter 4: difficulty, which never moves the ranking (brief 05 section 3).
    diff = pi.difficulty_of(peak)
    if diff:
        row["diff"] = {k: v for k, v in diff.items() if k != "derived"}
        if diff.get("derived"):
            row["diff"]["est"] = True
    # Filter 5: how you get to it, as a list rather than a rung.
    acc = pi.access_codes(peak)
    if acc:
        row["acc"] = acc
    # Filter 3: the view, banded by percentile within its own country.
    if view_band is not None:
        row["vb"] = view_band
    terrain = pi.terrain_of(peak)
    if terrain.get("view_km2") is not None:
        row["view"] = {"km2": int(round(terrain["view_km2"])),
                       "peaks": int(terrain.get("view_peaks") or 0),
                       "water": bool(terrain.get("view_water"))}
    # Prominence, unless the source contradicts itself. Wikidata gives
    # Kopsenni in the Faroes 698 m of elevation and 789 m of prominence, and a
    # summit cannot rise further above its own connecting pass than it rises
    # above the sea. Elevation is the better attested of the two, so the
    # prominence is simply not published: no figure beats a wrong figure, and
    # one bad row should not stop 634 good ones from reaching the wire.
    prom, prom_src = pi.prominence_of(peak)
    if prom is not None:
        row["prom"] = int(round(prom))
        if prom_src.startswith("dem") or prom_src == "insular":
            # dem: computed from GLO-30. dem_min: computed, and the search
            # window could only bound it from below, so it is a floor rather
            # than a figure. Filter 2 bands both; the page labels the second.
            # insular: DERIVED, not measured. An island high point falls to
            # the sea on every side, so its prominence is its elevation. It
            # carries a source for the same reason the dem values do: a
            # reader is entitled to know which figures were measured.
            row["promSrc"] = prom_src
    iso, iso_src = pi.isolation_of(peak)
    if iso is not None:
        row["isoKm"] = round(iso, 2)
        if iso_src == "dem":
            row["isoSrc"] = "dem"
    if peak.get("range"):
        row["range"] = peak["range"][:60]
    if peak.get("highpoint_of"):
        row["highpointOf"] = peak["highpoint_of"][:60]
    if lift:
        row["lift"] = lift
        # T641: opening hours (and a fare record the app does not show) of the
        # lift, from OpenStreetMap (harvest_lift_hours.py).
        lh = xov.load_rows("peak_lift_hours").get(row["id"])
        if lh:
            row["lift"] = {**lift, "hours": lh["hours"], **({"fare": lh["fare"]} if lh.get("fare") else {})}
    # T630: the steepest stretch of the gentlest side, in degrees, the number
    # terrain.easiest_slope already computes and only fed `diff` with. The app
    # warns over 30. A proxy, not a route: it is labelled so on the page.
    slope = terrain.get("slope_deg")
    if slope is not None:
        row["slopeDeg"] = round(float(slope), 1)
    # T630: mountain huts within the context radius, nearest first, with the
    # beds, opening and contact OSM carries (enrich_peaks.hut_record).
    huts = huts_of(peak)
    if huts:
        row["huts"] = huts
    if peak.get("season"):
        row["season"] = peak["season"]
    if peak.get("near"):
        row["near"] = peak["near"]
    if wiki_ref(peak, peak["cc"]):
        row["wiki"] = wiki_ref(peak, peak["cc"])
    # v5 (T761): the Europe-wide parts, for pipeline/nature_tiers.py.
    nature_tiers.record("mountains", row["id"], row.get("cc"), peak.get("_v5_parts"))
    return row


def evidenced_image(peak):
    """One photograph is enough when it is EVIDENCE that it shows this
    mountain: Wikidata's P18, or a file named after it."""
    tokens = name_tokens(peak.get("name")) | name_tokens(peak.get("name_local"))
    for img in peak.get("images") or []:
        if img.get("pinned"):
            return True
        title = str(img.get("file") or "")
        if tokens and any(t in fold(title) for t in tokens):
            return True
    return False


def in_country(peak, cc):
    """Whether Wikidata says this mountain is in the country it arrived under.

    The spine is tiled by bounding box for the big countries, so Switzerland's
    tile contains Mont Blanc and Italy's contains Triglav. Both are true
    statements about a rectangle and wrong answers on a country page, and a
    reader spots "Mont Blanc, Switzerland" instantly.

    A border mountain keeps every country P17 gives it, which is the point:
    the Matterhorn is published under Switzerland AND Italy, because each side
    has its own approach and its own base town. A row with no P17 at all is
    kept rather than dropped: the check is here to catch a wrong country, not
    to punish a thin item."""
    countries = peak.get("countries")
    if not countries:
        return True
    return COUNTRY_QID.get(cc) in countries


# ---------------------------------------------------------------------------
# What the two v2 measurement passes add to a row
# ---------------------------------------------------------------------------
#
# Both are keyed by COORDINATE rather than by Wikidata id, because both
# measure a place rather than an item: terrain.py asks the DEM what the
# ground does there, season.py asks a climatology what the weather does. A
# row that changes its Q number, or that arrives from the OSM spine instead
# of from Wikidata, gets the same answer without paying for it again.
#
# Missing is normal and never fatal. A country the sweeps have not reached
# scores on the components it does have and renormalises, which is invariant
# 6 and is the same rule that lets the layer publish without Overpass.

MONTH_WORDS = ["jan", "feb", "mar", "apr", "may", "jun",
               "jul", "aug", "sep", "oct", "nov", "dec"]


def load_measurements():
    """(terrain, seasons), both possibly empty."""
    out = []
    for name in ("terrain.json", "season.json"):
        path = ROOT / "cache" / "mountains" / name
        try:
            out.append(json.loads(path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            out.append({})
    return out[0], out[1]


def season_from_climate(profile):
    """The wire's season block, built from a monthly climatology.

    Keeps the v1 shape (`from`, `to`, `n`, `est`) so every screen that
    already reads it keeps working, and adds what the climatology knows: the
    month numbers themselves, the twelve temperatures, the twelve snow
    probabilities, and which source answered.

    `snowbound` is the honest half of this: on a summit where no month clears
    the snow bar, the months named are the warmest rather than the walkable,
    and the page has to say so rather than read as an invitation."""
    months = profile.get("best") or []
    if not months:
        return None
    block = {
        "from": MONTH_WORDS[months[0] - 1],
        "to": MONTH_WORDS[months[-1] - 1],
        "n": len(months),
        "months": months,
        "t": profile.get("t"),
        "snow": profile.get("snow"),
        "src": profile.get("src", "power"),
        "est": True,
    }
    if profile.get("snowbound"):
        block["snowbound"] = True
    return block


def hydrate(peaks, terrain, seasons):
    """Attach the measured blocks to every row of a country, in place."""
    for peak in peaks:
        key = f"{peak['lat']:.5f},{peak['lon']:.5f}"
        got = terrain.get(key)
        if got:
            peak["terrain"] = got
        profile = seasons.get(key)
        if profile:
            block = season_from_climate(profile)
            if block:
                peak["season"] = block
    return peaks


def eligible(peak, cc=None):
    """Whether this row may appear in the wire AT ALL, in any tier.

    This is what is left of v1's `publishable` after the photo gate moved out
    of it, and moving it out is the standing COUNTRY_FLOOR bug's fix: a row
    short of photographs is now a listed row rather than a deleted one, so
    the floor has a pool to reach into.

    What remains is what a catalogue entry has to have whatever tier it
    lands in: a real name, a country that agrees with the file it is going
    into, and a measurement of some kind. A row with nothing but a name and
    a coordinate is a gazetteer entry, and this is not a gazetteer; a row
    the DEM has measured is not one, which is how an OSM spine summit with
    no Wikidata elevation still publishes."""
    if not name_tokens(peak.get("name")):
        return False
    if (peak.get("ele") is None and not peak.get("seed")
            and pi.terrain_of(peak).get("ele_dem") is None):
        return False
    if cc and not in_country(peak, cc):
        return False
    return True


def score_country(cc, global_max, terrain=None, seasons=None):
    rich = load_cache("rich", cc)
    if not rich or not rich.get("peaks"):
        return []
    peaks = hydrate(rich["peaks"], terrain or {}, seasons or {})
    fames = [pi.fame_raw(p) for p in peaks] or [1.0]
    country_max = max(fames) or 1.0
    # The tallest thing in THIS country, which is what relative height is
    # measured against. Denmark's mountains are measured against Denmark.
    ele_max = max([p.get("ele") or 0 for p in peaks] or [1]) or 1
    scored = []
    for peak in peaks:
        comps, score10 = pi.score_peak(peak, country_max, global_max, ele_max)
        scored.append((peak, comps, score10))
    return scored


def fit_expectation(rows):
    """Least squares fit of quality on acclaim over everything scored.

    Returns f(acclaim) -> expected quality. Below 40 points the fit is refused
    and every mountain's expectation becomes the mean quality, which makes the
    gem score the plain "better than average" it degrades to rather than a
    fiction."""
    points = [(c["acclaim"], pi.quality_of(c)) for _p, c, _s in rows]
    if len(points) < 40:
        mean = statistics.fmean(q for _a, q in points) if points else 0.5
        return lambda acclaim: mean
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    mean_x, mean_y = statistics.fmean(xs), statistics.fmean(ys)
    var = sum((x - mean_x) ** 2 for x in xs)
    if var <= 1e-9:
        return lambda acclaim: mean_y
    slope = sum((x - mean_x) * (y - mean_y) for x, y in points) / var
    intercept = mean_y - slope * mean_x
    return lambda acclaim: intercept + slope * acclaim


def provenance(countries):
    """Which snapshot of each source this build stands on."""
    out = {"harvested": {}, "enriched": {}}
    for cc in countries:
        raw = load_cache("raw", cc)
        rich = load_cache("rich", cc)
        if raw and raw.get("harvested_at"):
            out["harvested"][cc] = raw["harvested_at"]
        if rich and rich.get("enriched_at"):
            out["enriched"][cc] = rich["enriched_at"]
    return out


def _region_quotas():
    """pipeline/regions/quotas.py under a neutral name. Loaded lazily and
    tolerated missing: an export on a clone without the region spine skips
    the quota step rather than refusing to ship."""
    mod = sys.modules.get("carta_region_quotas")
    if mod is None:
        path = HERE.parents[1] / "pipeline" / "regions" / "quotas.py"
        try:
            spec = importlib.util.spec_from_file_location("carta_region_quotas",
                                                          path)
            mod = importlib.util.module_from_spec(spec)
            sys.modules["carta_region_quotas"] = mod
            spec.loader.exec_module(mod)
        except Exception:
            return None
    return mod


def region_key(row):
    """The unit a mountain is budgeted in: its GMBA range, its NUTS3 region
    where no range contains it (a lone hill on a plain), the country as a
    last resort."""
    rg = row.get("rg") or {}
    return rg.get("ra") or rg.get("n3") or row["cc"]


def quota_ordered(rows, qmod):
    """Step 3 of the gate: the region quota. Rows are grouped per range,
    ranked within their group, quota picks first and overflow behind, so
    every range's first pick outranks any range's second. The country cap
    that follows trims the Alps' fortieth peak before the Jura's third."""
    if qmod is None or not qmod.has_data():
        print("  region quotas unavailable, quota step skipped")
        return rows
    groups = {}
    for row in rows:
        groups.setdefault(region_key(row), []).append(row)
    ranked = []
    for key, group in groups.items():
        try:
            target = qmod.published_target(key, "mountain")
        except KeyError:
            target = len(group)
        if target <= 0:
            # Not applicable is a statement about quotas, never a ban.
            target = len(group)
        for rank, row in enumerate(sorted(group, key=lambda r: -r["score"])):
            # A row past its region's quota is DEPRIORITISED, never dropped.
            # Cutting here made the quota a hard ceiling, and in a country
            # that is a single region of this layer's unit that ceiling is
            # national: the trails layer found Cyprus, one NUTS3 region,
            # falling from 103 publishable routes to a quota of 12. The
            # contract is that the quota decides WHICH rows fill a country's
            # budget and the country cap decides HOW MANY, so overflow sorts
            # behind every region's allocation and the cap trims it, which
            # is what the interleave was for in the first place.
            over = 1 if rank >= target else 0
            ranked.append((over, rank, -row["score"], row["id"], row))
    ranked.sort(key=lambda t: t[:4])
    return [row for _, _, _, _, row in ranked]


def wire_unrated(peak, tier, images=None):
    """A card for a row that carries no score: `l` listed, or `e` editorial.

    Verified to exist, named, deduped, in region, and NOT scored. The score
    key is ABSENT rather than null, which is the only reliable way to
    guarantee the app cannot render a number nobody earned: it cannot render
    what is not there.

    A listed row is allowed no photograph at all. That is the line that makes
    the country floor reachable: Monaco and San Marino have a handful of
    named hills between them and none of them has four pictures on Commons,
    so a floor that demanded a gallery could never be met and a floor that
    demands a name and a coordinate can."""
    images = (wire_images(peak) if images is None else images)[:2]
    for img in images:
        img.pop("_rec", None)      # the private marker never reaches the wire
        img.pop("_lead", None)
    row = {
        "id": peak_id(peak),
        "name": display_name(peak),
        "cc": peak["cc"],
        "kind": pi.kind_of(peak),
        "lat": round(peak["lat"], 6),
        "lon": round(peak["lon"], 6),
        "t": tier,
        "why": [{"k": "unrated_coverage"}] if tier == "l"
               else [{"k": "editorial_pick"}],
        "images": images,
        "credit": credits_of(peak),
    }
    if not images:
        # The photo engine's own code for "draw the map instead", which is
        # what a row with nothing publishable gets everywhere in this repo.
        row["why"].append({"k": "no_photo_map_card"})
    if peak.get("rg"):
        row["rg"] = peak["rg"]
    if peak.get("wd"):
        row["wd"] = peak["wd"]
    if peak.get("ele") is not None:
        row["ele"] = int(round(peak["ele"]))
    elif pi.terrain_of(peak).get("ele_dem") is not None:
        row["ele"] = int(round(pi.terrain_of(peak)["ele_dem"]))
        row["eleSrc"] = "dem"
    prom, prom_src = pi.prominence_of(peak)
    if prom is not None:
        # Prominence is a measurement of the ground, not a judgement of the
        # mountain, so it may ride on an unscored row: it is what filter 2
        # reads and it is the difference between a listed molehill and a
        # listed 1,200 m peak nobody has photographed.
        row["prom"] = int(round(prom))
        if prom_src.startswith("dem"):
            row["promSrc"] = prom_src
    if peak.get("range"):
        row["range"] = peak["range"][:60]
    return row


WIKIDATA_ID = re.compile(r"-Q\d+$")


def published_wikidata_ids(out_dir, countries):
    """The ids the current wire already publishes (rated or listed) that carry
    a Wikidata id. Owner call, 2026-12-01: the D25 re-ranking cut 183
    published peaks (the Dent d'Herens, the Bluemlisalp), so a peak the app
    already shows and Wikidata knows is kept the way a famous seed is: rated
    beyond the quota when it passes the gates, listed when it does not.
    Read before the export overwrites the files; no file, no protection."""
    ids = set()
    for cc in countries:
        try:
            doc = json.loads((Path(out_dir) / f"{cc}.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        for key in ("mountains", "listed"):
            for row in doc.get(key) or []:
                rid = row.get("id") or ""
                if WIKIDATA_ID.search(rid):
                    ids.add(rid)
    return ids


def keep_famous(rows, kept, famous_ids):
    """The rows the quota and the country ceiling kept, plus every famous
    row (D25) they cut: a famous item that passed every gate ships rated,
    beyond the cap. Order: the kept rows first, then the famous extras."""
    have = {r["id"] for r in kept}
    return kept + [r for r in rows if r["id"] in famous_ids
                   and r["id"] not in have]


def vouched(peak):
    """An editorial row is one a person put on the list (the hand seed). A
    famous seed (D25) came from the famous coverage report, so it ships as
    listed coverage, never as an editorial pick."""
    seed = peak.get("seed") or {}
    return bool(seed) and seed.get("why") != "famous"


def floor_fill(cc, have, pool, want, seen_ids):
    """Top a country up to `want` rows of any tier, best candidates first.

    Returns (rows added, reason code or None). The reason is the point of
    this function as much as the rows are: brief 05's lead is that the layer
    should be honest about the floor internally and invisible about it to a
    reader, so a country that cannot be filled says WHY in index.json rather
    than quietly publishing three mountains.

    Candidates are ranked by what a reader would want first: an editorial
    seed, then a photograph, then the score the row is not allowed to show.
    """
    room = want - len(have)
    if room <= 0:
        return [], None
    ranked = sorted(
        (t for t in pool if peak_id(t[0]) not in seen_ids),
        key=lambda t: (0 if (t[0].get("seed") or {}).get("why") == "brief" else
                       1 if t[0].get("seed") else 2,
                       0 if (t[0].get("images") or []) else 1,
                       -t[2]))
    added = []
    for peak, _comps, _score in ranked:
        if len(added) >= room:
            break
        rid = peak_id(peak)
        if rid in seen_ids:
            continue
        # The dedupe rule the rated rows live by, applied across tiers: two
        # entries for one mountain are worse than a short list.
        if any(haversine_km(peak["lat"], peak["lon"], row["lat"], row["lon"])
               <= DUPLICATE_KM for row in have + added):
            continue
        seen_ids.add(rid)
        added.append(wire_unrated(peak, "e" if vouched(peak) else "l"))
    if len(have) + len(added) >= want:
        return added, None
    return added, ("noCandidates" if not pool else "poolExhausted")


def region_floor_fill(rows, pool, qmod, seen_ids):
    """The REGION floors: one row in every applicable NUTS3, RANGE_FLOOR in
    every applicable GMBA range.

    A region page that is empty is the coverage hole brief 01 built the audit
    for; this is the step that fills it from the candidates the rated gate
    turned away, at tier `l`, with no score."""
    if qmod is None or not qmod.has_data():
        return []
    have_n3, have_range = {}, {}
    for row in rows:
        rg = row.get("rg") or {}
        if rg.get("n3"):
            have_n3[rg["n3"]] = have_n3.get(rg["n3"], 0) + 1
        if rg.get("ra"):
            have_range[rg["ra"]] = have_range.get(rg["ra"], 0) + 1

    wanted = []                      # (region id, level, how many short)
    pools = {"n3": {}, "ra": {}}
    for peak, comps, score10 in pool:
        rg = peak.get("rg") or {}
        if rg.get("n3"):
            pools["n3"].setdefault(rg["n3"], []).append((peak, score10))
        if rg.get("ra"):
            pools["ra"].setdefault(rg["ra"], []).append((peak, score10))
    for region_id, cands in pools["n3"].items():
        if not qmod.applicable(region_id, "mountain"):
            continue
        short = qmod.floor(region_id, "mountain") - have_n3.get(region_id, 0)
        if short > 0:
            wanted.append((region_id, cands, short))
    for region_id, cands in pools["ra"].items():
        if not qmod.applicable(region_id, "mountain"):
            continue
        short = RANGE_FLOOR - have_range.get(region_id, 0)
        if short > 0:
            wanted.append((region_id, cands, short))

    listed = []
    for _region_id, cands, short in wanted:
        # A photographed candidate first, then the best scoring: a region
        # page's first row should be one a reader can look at.
        cands = sorted(cands, key=lambda t: (0 if evidenced_image(t[0]) else 1,
                                             -t[1]))
        taken = 0
        for peak, _score in cands:
            if taken >= short:
                break
            rid = peak_id(peak)
            if rid in seen_ids:
                continue
            if any(haversine_km(peak["lat"], peak["lon"], row["lat"], row["lon"])
                   <= DUPLICATE_KM for row in rows + listed):
                continue
            seen_ids.add(rid)
            listed.append(wire_unrated(peak, "e" if vouched(peak) else "l"))
            taken += 1
    return listed


def validate_listed(rows):
    """Listed and editorial rows have their own bar: real name, real place,
    no score of any spelling, and any image still carries its licence."""
    bad = []
    for row in rows:
        where = f"{row['cc']}/{row['id']}"
        if row.get("t") not in ("l", "e"):
            bad.append(f"{where}: unrated row with t={row.get('t')!r}")
        if "score" in row or "tier" in row or "comp" in row or "sub" in row:
            bad.append(f"{where}: listed row carries a score key")
        if not row.get("images") and not any(
                w.get("k") == "no_photo_map_card" for w in row.get("why") or []):
            bad.append(f"{where}: no photograph and no map card code")
        if not row["name"].strip():
            bad.append(f"{where}: no name")
        if not (-90 <= row["lat"] <= 90) or not (-180 <= row["lon"] <= 180):
            bad.append(f"{where}: coordinates off the earth")
        for img in row.get("images") or []:
            if not img.get("lic"):
                bad.append(f"{where}: an image carries no licence")
            if "_rec" in img:
                bad.append(f"{where}: a private image marker reached the wire")
    return bad


def validate(rows):
    """The gate's own self-check, run over what is about to be written.

    A non-empty list stops the export, because a mountain with no credit, a
    broken image URL or an elevation off the scale is worse than no mountain."""
    bad = []
    seen = set()
    for row in rows:
        where = f"{row['cc']}/{row['id']}"
        if row["id"] in seen:
            bad.append(f"{where}: duplicate id")
        seen.add(row["id"])
        if not row["name"].strip():
            bad.append(f"{where}: no name")
        if not (0 <= row["score"] <= 10):
            bad.append(f"{where}: score {row['score']} is off the scale")
        if not row["images"]:
            bad.append(f"{where}: no images")
        for img in row["images"]:
            if not str(img.get("u", "")).startswith("https://"):
                bad.append(f"{where}: image is not https")
            if not img.get("lic"):
                bad.append(f"{where}: an image carries no licence")
        if not row["credit"]:
            bad.append(f"{where}: no attribution")
        if not row["why"]:
            bad.append(f"{where}: nothing to say about it (gate leak)")
        if not (-90 <= row["lat"] <= 90) or not (-180 <= row["lon"] <= 180):
            bad.append(f"{where}: coordinates off the earth")
        # Europe's highest is 5,642 m and its deepest published summit here
        # should never be below sea level: an elevation outside that is a unit
        # that was read as metres and was not.
        ele = row.get("ele")
        if ele is not None and not (-20 <= ele <= 5700):
            bad.append(f"{where}: elevation {ele} is not a European summit")
        prom = row.get("prom")
        if prom is not None and ele is not None and prom > ele + 50:
            bad.append(f"{where}: prominence {prom} exceeds elevation {ele}")
        # The safety invariant. Hazards are codes, never sentences, and a
        # glaciated summit that claims a cable car to the top with no source
        # would be the one thing here that could send somebody somewhere.
        lift = row.get("lift")
        if lift and lift.get("src") not in ("osm", "curated", "wiki"):
            bad.append(f"{where}: lift with no source")
        # A Wikipedia mention is evidence that lifts exist on the mountain and
        # no evidence that one reaches this summit, so it may only ever carry
        # the weakest claim. Anything stronger from that source is a bug.
        if lift and lift.get("src") == "wiki" and lift.get("kind") != "liftsNearby":
            bad.append(f"{where}: {lift.get('kind')} claimed from an article mention")
        if row.get("t") != "r":
            bad.append(f"{where}: rated row without t='r'")
        # Four photographs, carried by one that names the mountain. The gate
        # decides this; the validator is what makes it true of the FILE.
        if len(row["images"]) < MIN_IMAGES:
            bad.append(f"{where}: {len(row['images'])} photographs, "
                       f"{MIN_IMAGES} required for a rated row")
        if not any(img.get("ev") in ("name", "article", "p18")
                   for img in row["images"]):
            bad.append(f"{where}: no photograph names this mountain")
        # The v2 facets, held to the same rule as the lift: a claim carries
        # its source, and an inferred difficulty says it is inferred.
        diff = row.get("diff")
        if diff:
            if diff.get("k") not in pi.DIFFICULTY:
                bad.append(f"{where}: unknown difficulty {diff.get('k')!r}")
            if diff.get("src") not in ("osm", "dem", "wiki"):
                bad.append(f"{where}: difficulty with no source")
            if diff.get("src") == "dem" and not diff.get("est"):
                bad.append(f"{where}: DEM difficulty not marked estimated")
        for code in row.get("acc") or []:
            if code not in pi.ACCESS_CODES:
                bad.append(f"{where}: unknown access code {code!r}")
        if row.get("vb") is not None and not 1 <= row["vb"] <= 5:
            bad.append(f"{where}: view band {row['vb']} off the scale")
        season = row.get("season")
        if season and not season.get("est"):
            # Every season figure in this layer is modelled, never a
            # forecast and never a lift operator's calendar.
            bad.append(f"{where}: season not marked estimated")
        # Every published row carries its region block. A row whose rg has
        # no n3 is the documented handful outside the admin spine (the h4
        # cell still places it); a row with no rg at all was never stamped.
        if not row.get("rg"):
            bad.append(f"{where}: no region assignment (run "
                       f"pipeline/oneoff/backfill_regions.py)")
    return bad


def dedupe(rows):
    """One row per mountain, and one lead photograph per row.

    Two things get dropped here, both of which show up as the same mountain
    twice in a list. The first is a Wikidata item for a summit that also has
    an item for the massif under it, 400 m apart under names that share a
    token. The second comes from the photograph fallback: a minor top with no
    file named after it borrows a Commons photograph taken nearby, which is
    right for a lone hill and wrong for a ridge of five, where all five end up
    under the same picture."""
    kept, leads = [], set()
    for row in rows:
        # A summit with photographs of its own keeps its place on the next one
        # nobody else is leading with; only a summit whose every picture is
        # already somebody else's is dropped as a borrowed view.
        images = lake_images.reseat_lead(row.get("images") or [], leads,
                                         tier=lambda i: i.get("ev"))
        if images is None:
            continue
        row["images"] = images
        lead = images[0]["u"] if images else None
        if any(haversine_km(row["lat"], row["lon"], other["lat"], other["lon"])
               <= DUPLICATE_KM for other in kept):
            continue
        if lead:
            leads.add(lead)
        kept.append(row)
    return kept


def wire_ladder():
    """pipeline/photos/wire_ladder.py, loaded by path like every cross-layer
    module (T052): joins the image ladder's ih, d and hero placeholder into
    the wire when --img-manifest is given, and does nothing otherwise."""
    if "carta_wire_ladder" not in sys.modules:
        spec = importlib.util.spec_from_file_location(
            "carta_wire_ladder",
            Path(__file__).resolve().parents[1] / "photos" / "wire_ladder.py")
        mod = importlib.util.module_from_spec(spec)
        sys.modules["carta_wire_ladder"] = mod
        spec.loader.exec_module(mod)
    return sys.modules["carta_wire_ladder"]


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--countries", default="")
    parser.add_argument("--out", default=str(OUT_DIR))
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--verbose", action="store_true")
    parser.add_argument("--min-score", type=float, default=MIN_SCORE)
    parser.add_argument("--max-per-country", type=int, default=PUBLISH_MAX)
    parser.add_argument("--floor", type=int, default=COUNTRY_FLOOR)
    wire_ladder().add_arguments(parser)
    args = parser.parse_args()

    wanted = [c.strip().upper() for c in args.countries.split(",") if c.strip()]
    countries = wanted or COUNTRIES

    # The Europe wide fame ceiling has to be known before any country can be
    # scored, so fame is read once over everything enriched.
    global_max = 1.0
    pools = {}
    for cc in countries:
        rich = load_cache("rich", cc)
        if not rich or not rich.get("peaks"):
            continue
        pools[cc] = rich["peaks"]
        for peak in rich["peaks"]:
            global_max = max(global_max, pi.fame_raw(peak))

    # Score everything first, fit the fame expectation on all of it, and only
    # then build rows: the gem score is a residual against the whole field, so
    # it cannot be computed one country at a time.
    terrain, seasons = load_measurements()
    print(f"[mountains] measured terrain for {len(terrain)} coordinates, "
          f"climatology for {len(seasons)}")
    all_pool = [p for peaks in pools.values() for p in peaks]
    range_rank = pi.range_ranks(all_pool, peak_id, fold)
    scored_by_cc = {cc: score_country(cc, global_max, terrain, seasons)
                    for cc in countries if cc in pools}
    expectation = fit_expectation(
        [t for rows in scored_by_cc.values() for t in rows])

    out_dir = Path(args.out)
    kept_before = published_wikidata_ids(out_dir, countries)
    print(f"[mountains] {len(kept_before)} published Wikidata peaks protected")
    generated = datetime.now(timezone.utc).isoformat(timespec="seconds")
    qmod = _region_quotas()
    index = []
    published = []
    listed_all = []
    by_country = {}
    listed_by_country = {}
    filled = {}
    # Which countries could not reach the floor, and why. This is brief 05's
    # lead, done properly: the layer is honest about the floor internally and
    # invisible about it to a reader, who just sees four Lithuanian
    # mountains and one sentence composed from the code.
    unreachable = {}
    # How many rows cleared the score gate and missed the photo gate. The
    # coverage backlog in one number per country: it is the queue the photo
    # engine's re-harvest works through.
    photo_shortfall = {}
    total = 0
    credits = set()

    for cc in countries:
        scored = scored_by_cc.get(cc) or []
        if not scored:
            continue
        cuts = view_bands(scored)
        rows, unrated_pool = [], []
        photo_short = 0
        for peak, comps, score10 in sorted(scored,
                                           key=lambda t: (-t[2], t[0]["name"])):
            # STEP 0: is this a catalogue entry at all. A real name, the
            # right country, something measured.
            if not eligible(peak, cc):
                continue
            images = wire_images(peak)
            reasons = pi.reasons_for(peak, comps)
            # STEP 1: the score gate. A mountain the research brief names is
            # rated whatever it scores, provided it clears every other gate:
            # Kirkjufell is the most photographed mountain in Iceland and
            # scores 4.8, because it is 463 m high, has almost no prominence
            # and shares a country with Eyjafjallajokull, which owns the fame
            # scale. A "best mountains in Europe" list without it is wrong in
            # the way a reader notices in five seconds.
            brief_seed = (peak.get("seed") or {}).get("why") == "brief"
            scored_ok = (score10 >= args.min_score or brief_seed) and reasons
            # STEP 2: the photo gate. Four photographs, carried by one that
            # names the mountain. A row that misses it FALLS THROUGH: this is
            # the line that fixes the floor, and it is the only change in
            # this file that moves a number on every country page.
            photo_ok = photo_gate(images)
            if scored_ok and photo_ok:
                rows.append(wire_peak(peak, comps, score10,
                                      pi.tier_for(score10), reasons,
                                      expectation(comps["acclaim"]),
                                      view_band=view_band_of(peak, cuts),
                                      images=images))
                continue
            if scored_ok and not photo_ok:
                photo_short += 1
            unrated_pool.append((peak, comps, score10))

        # STEP 3: dedupe, then STEP 4: the region quota, then the country's
        # sanity ceiling.
        famous = {peak_id(p) for p, _c, _s in scored
                  if seed_peaks.is_famous(p)}
        # The famous one wins over a better scoring needle next door: Torre
        # Lavaredo stands 900 m from the Tre Cime it belongs to.
        rows = dedupe(sorted(rows, key=lambda r: r["id"] not in famous))
        rows.sort(key=lambda r: -r["score"])
        kept = quota_ordered(rows, qmod)[:args.max_per_country]
        # D25: a famous mountain that passed every gate is not cut by the
        # region quota or the country ceiling; it ships rated, beyond them.
        rows = keep_famous(rows, kept, famous | kept_before)
        rows.sort(key=lambda r: -r["score"])

        # STEP 5: the floors. Country first, then every applicable region.
        # Both are satisfied by rows of ANY tier, which is what makes
        # COUNTRY_FLOOR reachable at last.
        seen_ids = {r["id"] for r in rows}
        extra, reason = floor_fill(cc, rows, unrated_pool, args.floor, seen_ids)
        listed = list(extra)
        listed += region_floor_fill(rows + extra, unrated_pool, qmod, seen_ids)
        # STEP 6: famous mountains (D25). A famous seed that missed the score
        # or photo gate and found no room under the floors still ships, as a
        # LISTED row (unrated coverage), not an editorial one: no person put
        # it on the list, the famous coverage report did.
        for peak, _comps, _score in unrated_pool:
            rid = peak_id(peak)
            if not seed_peaks.is_famous(peak) and rid not in kept_before:
                continue
            if rid in seen_ids or any(
                    haversine_km(peak["lat"], peak["lon"], r["lat"], r["lon"])
                    <= DUPLICATE_KM for r in rows + listed):
                continue
            seen_ids.add(rid)
            listed.append(wire_unrated(peak, "l"))
        if extra:
            filled[cc] = len(extra)
        if reason:
            unreachable[cc] = {"k": reason, "have": len(rows) + len(extra),
                               "want": args.floor}
        if photo_short:
            photo_shortfall[cc] = photo_short

        if not rows and not listed:
            if args.verbose:
                print(f"  {cc}: nothing clears the gate")
            continue
        attach_range_ranks(rows, range_rank)
        attach_range_ranks(listed, range_rank)
        for row in rows:
            credits.update(row["credit"])
        for row in listed:
            credits.update(row["credit"])
        if listed:
            listed_by_country[cc] = listed
            listed_all.extend(listed)
        by_country[cc] = rows
        if not rows:
            continue
        published.extend(rows)
        total += len(rows)
        cover = next((r["images"][0]["u"] for r in rows if r["images"]), "")
        index.append({
            "cc": cc,
            "n": len(rows),
            "best": rows[0]["score"],
            "cover": cover,
            "top": [r["name"] for r in rows[:3]],
            "lifted": sum(1 for r in rows if r.get("lift")
                          and r["lift"]["kind"] != "liftsNearby"),
        })
        if filled.get(cc):
            index[-1]["filled"] = filled[cc]
        if listed:
            index[-1]["listed"] = len(listed)
        if unreachable.get(cc):
            index[-1]["floorMissed"] = unreachable[cc]["k"]
        if args.dry_run or args.verbose:
            note = f" [+{len(listed)} listed]" if listed else ""
            miss = (f" [floor {unreachable[cc]['have']}/{args.floor}: "
                    f"{unreachable[cc]['k']}]") if unreachable.get(cc) else ""
            print(f"  {cc}: {len(rows)} rated, best {rows[0]['score']} "
                  f"({rows[0]['name']}){note}{miss}")

    # Validate BEFORE anything is written. Scoring every country first and
    # writing afterwards is the whole point: a gate that fires after half the
    # files are on disk has not gated anything.
    failures = validate(published) + validate_listed(listed_all)
    # The evidence gate's own failures, filtered to the rows that actually
    # publish: a spare that never reached the wire cannot stop the export.
    pub_ids = {r["id"] for r in published}
    failures += [msg for rid, msg in EV_FAILURES if rid in pub_ids]
    if failures:
        for line in failures[:20]:
            print(f"  FAIL {line}")
        print(f"[mountains] {len(failures)} validation failures, nothing written")
        raise SystemExit(1)

    # The evidence ledger over what is about to ship, and the point where the
    # private recorded/derived marker leaves the rows. Derived evidence is
    # normal for a legacy cache; "unk" is counted and warned about, and goes
    # away for a country the day its cache is re-enriched.
    ev_stats = {"recorded": 0, "derived": 0, "unk": 0}
    ev_kinds = {}
    for row in published:
        for img in row["images"]:
            recorded = img.pop("_rec", False)
            ev_kinds[img["ev"]] = ev_kinds.get(img["ev"], 0) + 1
            if recorded:
                ev_stats["recorded"] += 1
            elif img["ev"] == "unk":
                ev_stats["unk"] += 1
            else:
                ev_stats["derived"] += 1
    kinds = ", ".join(f"{k} {v}" for k, v in sorted(ev_kinds.items()))
    print(f"[mountains] image evidence: {ev_stats['recorded']} recorded, "
          f"{ev_stats['derived']} derived, {ev_stats['unk']} unknown "
          f"({kinds})")
    if ev_stats["unk"]:
        print(f"[mountains] WARNING: {ev_stats['unk']} published images carry "
              f"no derivable evidence (ev=unk); re-enrich those countries to "
              f"record it")

    # The Europe wide opening page, taken from what was just published so it
    # can never disagree with the country files. One row per MOUNTAIN: a
    # border summit is deliberately published under each of its countries,
    # because each side has its own approach and its own base town, but on the
    # Europe wide page that is two identical cards under one photograph, so
    # the higher scoring side wins.
    top = []
    per_country = {}
    seen_peak, seen_lead = set(), set()
    for row in sorted(published, key=lambda r: (-r["score"], r["id"])):
        wd = row.get("wd") or ""
        lead = row["images"][0]["u"] if row["images"] else ""
        if (wd and wd in seen_peak) or (lead and lead in seen_lead):
            continue
        if per_country.get(row["cc"], 0) >= TOP_PER_COUNTRY:
            continue
        per_country[row["cc"]] = per_country.get(row["cc"], 0) + 1
        if wd:
            seen_peak.add(wd)
        if lead:
            seen_lead.add(lead)
        top.append(row)
        if len(top) >= TOP_N:
            break

    # A country with no RATED row is absent from the ranked tab even when it
    # has listed rows, and it has to say so: keyed off by_country alone,
    # Monaco vanished from index.json entirely the moment its two rows fell
    # to the listed tier, and a catalogue that silently forgets a country is
    # worse than one that says it has nothing scored yet. Codes, not prose
    # (invariant 3); the app reads the keys and mountainStory writes the line.
    absent = {cc: {"k": "noRated",
                   "listed": len(listed_by_country.get(cc) or [])}
              for cc in countries if not by_country.get(cc)}

    index.sort(key=lambda c: -c["n"])
    payload = {
        "generated_at": generated,
        "n_mountains": total,
        "model": {
            "version": pi.MODEL_VERSION,
            "weights": pi.WEIGHTS,
            "standout_bonus": pi.STANDOUT_BONUS,
            # The photo engine that ordered every gallery in this wire
            # (pipeline/photos/selection.py), shipped with the data so a
            # reader can see which weights picked each hero (invariant 2).
            "photo_rank": photo_rank_block(),
            "sub_scores": list(pi.SUB_SCORES),
            "tier_cutoffs": pi.TIER_CUTOFFS,
            "min_score": args.min_score,
            "min_images": MIN_IMAGES,
            "min_images_note": "four photographs, and the gallery carried by "
                               "one that names the mountain or that its own "
                               "Wikipedia article uses. A row short of that "
                               "is listed, not dropped.",
            "country_floor": args.floor,
            "range_floor": RANGE_FLOOR,
            "tiers": {
                "r": "rated: clears the score gate and the photo gate",
                "l": "listed: exists, named, deduped, in region, NOT scored. "
                     "No score key of any spelling.",
                "e": "editorial: a seed a person vouched for that missed a "
                     "gate. Also unscored.",
            },
            # The region quota model ships with the data (invariant 2).
            "region_quota": (qmod.model_block()
                             if qmod is not None and qmod.has_data() else None),
            # The two v2 measurement passes, versioned with the data they
            # produced (invariant 2).
            "terrain": {
                "version": terrain_mod_version(),
                "dem": "Copernicus GLO-30, windowed reads",
                "prominence": "flood to the key col, 12/40/120 km windows; "
                              "promSrc dem_min marks a value the window "
                              "could only bound from below",
                "views": "viewshed within 30 km, curvature and refraction "
                         "subtracted; bands are percentiles WITHIN the "
                         "country (invariant 5)",
                "difficulty": "easiest graded way to the top within 800 m; "
                              "where none is tagged, the gentlest radial "
                              "line's steepest sustained stretch, marked est",
            },
            "views_weight_note": "views moves the ranking by 0.06 and "
                                 "difficulty moves it by nothing at all: a "
                                 "hard mountain is not a better mountain.",
            "season_model": "Monthly climatology per summit, lapse corrected "
                            "to its own elevation; snow cover is modelled "
                            "from the monthly mean, not measured. Estimated, "
                            "and the wire says so.",
            "lift_note": "A lift is claimed only from OpenStreetMap geometry "
                         "within 700 m of the summit, or from the curated "
                         "seed. Opening seasons are not in this layer.",
        },
        "countries": index,
        # The floor, reported both ways round. Brief 05's lead 05: the layer
        # is honest about the floor internally and invisible about it to a
        # reader. `filled` is where the floor added rows, `unreachable` is
        # where it could not, with a code mountainStory turns into one line.
        "floor": {
            "target": args.floor,
            "filled": filled,
            "unreachable": unreachable,
            "reasons": {
                "poolExhausted": "every named candidate inside the country "
                                 "is already in the wire",
                "noCandidates": "the harvest found nothing else inside the "
                                "country at all",
            },
        },
        # The photo backlog, per country: rows that cleared the score gate
        # and missed the four photograph bar. This is the queue the photo
        # engine's wider funnel works through, and it is published rather
        # than logged so the coverage audit can read it.
        "photo_shortfall": photo_shortfall,
        "absent": absent,
        "attribution": sorted(credits),
        "sources": provenance(countries),
    }
    # The image ladder (T052): ih, d and the hero placeholder, joined
    # into the records about to be written. No --img-manifest, no change.
    wire_ladder().join_rows("mountains", args,
                            list(by_country.values())
                            + list(listed_by_country.values()))
    if args.dry_run:
        print(f"[mountains] {total} publishable across {len(index)} countries")
        return
    out_dir.mkdir(parents=True, exist_ok=True)
    for cc, rows in by_country.items():
        path = out_dir / f"{cc}.json"
        envelope = {"country": cc, "generated_at": generated, "n": len(rows),
                    "mountains": rows}
        # A separate array, not a flag inside the main one: a screen has to
        # opt in to showing unscored rows, and they can never interleave
        # into a ranked list by accident.
        if listed_by_country.get(cc):
            envelope["listed"] = listed_by_country[cc]
        path.write_text(json.dumps(envelope, ensure_ascii=False,
                                   separators=(",", ":")), encoding="utf-8")
        if args.verbose:
            print(f"  {cc}: -> {path.name} ({path.stat().st_size // 1024} KB)")
    (out_dir / "index.json").write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8")
    (out_dir / "top.json").write_text(
        json.dumps({"generated_at": generated, "n": len(top),
                    "per_country_cap": TOP_PER_COUNTRY, "mountains": top},
                   ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8")
    nature_tiers.save_parts("mountains")
    print(f"[mountains] published {total} summits across {len(index)} "
          f"countries into {out_dir} (top.json holds {len(top)})")
    if filled:
        print(f"[mountains] countries filled to the floor: "
              f"{', '.join(f'{k}+{v}' for k, v in sorted(filled.items()))}")
    # T456: where each place is, said from the NUTS spine, and the rows that
    # are not this layer's, applied to the files just written.
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "regions"))
    import repair_places_wire
    repair_places_wire.place_pass("mountains", out_dir)


if __name__ == "__main__":
    main()
