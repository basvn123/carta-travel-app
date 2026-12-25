"""

Tier: Scheduled (run_pipeline task dossier)

Build the per-destination dossier contract: continent-app/public/dossier/{base}.json.

One file per destination, rendered by BOTH the full-screen destination page and
the PDF export, so the two can never drift apart. Sections are independently
absent: a destination with no bathing water has no "water" key, and both
renderers skip it rather than printing an empty shell.

Stages (all offline; network fills live in sibling scripts):
  S1 resolve_highlights  dedupe + type + rank activities_full items
  S2 compose_gallery     5+ images from hero + highlight + nearby-feature photos,
                         TASL resolved from the existing licence caches
  S3 compose_intro       lead (blurb) + body (Wikivoyage extract, attributed)
  S4 compose_do          things to do from trails/events/listings/active POIs,
                         plus web evidence from cache/dossier/research/{base}.json
  S5 join_nearby         spatial join onto beaches/lakes/mountains/trails wires
  S6 compose_trips       best day trips: catalogue neighbours, features, composed
                         trips, Wikivoyage go-next; travel time from trip_model
  S7 parking             re-rank cache/parking_osm.json spots + nav deeplinks
  S8 compose_tips        rule codes + args, rendered through t() in the app
  S9 assemble + gate     licence gate refuses unprintable images, writes wire
  S10 place page (T911)  derive_place_page.py: essentials (country table, the
                         harvested emergency number wins), eat (per place from
                         cache/dossier/eat_place.json, else eat_country.json),
                         walk (top sights within 2.5 km in walking order),
                         similar (same or adjacent class, 100 km plus away),
                         access (cache/dossier/access.json) and
                         sleep.neighbourhoods[].suits
                         (cache/dossier/neighbourhood_suits.json)

Usage (from repo root):
  python pipeline/dossier/build_dossier.py --cc AL          one country
  python pipeline/dossier/build_dossier.py --only gem:valbona
  python pipeline/dossier/build_dossier.py --all            everything

Idempotent; unchanged input produces the same content_hash (built_at excluded).
ASCII clean, no em dashes, per project convention.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
import os
import re
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))  # pipeline/: festival_filter
from festival_filter import is_festival_ok  # noqa: E402
from common import (  # noqa: E402
    PUB, CACHE, DCACHE, REPORTS, GridIndex, TaslStore, atomic_write_json,
    bearing8, commons_filename, dossier_file_base, file_page_url,
    direct_commons_url, filepath_thumb, haversine_km, image_ok,
    is_self_reference, licence_verdict, load_activities_full, load_json,
    name_matches, name_tokens,
    nav_links, norm_name, usable_desc, sanitize_strings, slugify, thumb_at,
)
from derive_do import derive  # noqa: E402
import derive_practical  # noqa: E402  (T641: emergency, transit, swim bans)
import derive_place_page  # noqa: E402  (T911: essentials, eat, walk, similar)
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import outdoor_row  # noqa: E402  (D7: one outdoor row for every kind)
import place_text  # noqa: E402  (D15: a text about something else is no text)


def _load_place_gallery():
    """pipeline/photos/place_gallery.py by path (T1096): that folder holds
    modules named like ours (derive, credit), so it never joins sys.path."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..",
                        "photos", "place_gallery.py")
    spec = importlib.util.spec_from_file_location("place_gallery", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


place_gallery = _load_place_gallery()

SCHEMA = "dossier_v2"
OUT_DIR = os.path.join(PUB, "dossier")

# ---------------------------------------------------------------- trip model


def _load_trip_model():
    trips_dir = os.path.join(os.path.dirname(__file__), "..", "trips")
    if trips_dir not in sys.path:
        sys.path.insert(0, trips_dir)  # trip_model does `from trip_sources import ...`
    path = os.path.join(trips_dir, "trip_model.py")
    spec = importlib.util.spec_from_file_location("carta_trip_model", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# ---------------------------------------------------------------- S1 highlights

# Items typed "Square" are the leaky OpenTripMap "interesting_places" bucket
# (45,817 of 124,940). Retype from name + description before display.
KIND_PATTERNS = [
    ("Cathedral", r"cathedral|duomo|catedral|dom\b|kathedrale"),
    ("Basilica", r"basilica|basilika"),
    ("Church", r"\bchurch\b|kirche|iglesia|chiesa|eglise|kerk|crkva|kisha|biserica"),
    ("Monastery", r"monastery|abbey|kloster|monasterio|abbaye|manastir"),
    ("Mosque", r"mosque|xhamia|dzamija|camii"),
    ("Synagogue", r"synagog"),
    ("Castle", r"\bcastle\b|kalaja|castillo|castello|chateau|burg\b|hrad|zamek|kasteel|fortress|citadel|fort\b|fortifi"),
    ("Palace", r"palace|palazzo|palacio|palais|schloss"),
    ("Museum", r"museum|museo|musee|muzeu|galerie|gallery"),
    ("Bridge", r"bridge|ponte|puente|pont\b|brucke|most\b"),
    ("Tower", r"tower|torre|tour\b|turm|kula"),
    ("Lighthouse", r"lighthouse|faro\b|phare"),
    ("Theatre", r"theatre|theater|teatro|amphitheatre|amphitheater|arena"),
    ("Ruins", r"ruin|archaeolog|ancient|roman site"),
    ("Monument", r"monument|memorial|statue|obelisk"),
    ("Old town", r"old town|historic cent|altstadt|centro storico|stari grad"),
    ("Market", r"market|mercado|mercato|bazaar|bazar"),
    ("Square", r"square|plaza|piazza|platz|place\b|trg\b|sheshi"),
    ("Park", r"\bpark\b|garden|jardin|giardino|botanic"),
    ("Waterfall", r"waterfall|cascade|cascata|ujevara|vodopad"),
    ("Cave", r"\bcave\b|grotto|grotte|cueva|shpella|jama\b|pecina|pećina|pestera|hohle|höhle"),
    ("Lake", r"\blake\b|lago\b|lac\b|liqeni|jezero"),
    ("Beach", r"beach|playa|plage|spiaggia|plazh|strand"),
    ("Viewpoint", r"viewpoint|lookout|belvedere|panorama|mirador"),
    ("Gate", r"\bgate\b|porta\b|puerta|porte\b|tor\b"),
    ("National park", r"national park|parku komb|parc national|nationalpark"),
    ("Peak", r"\bmount\b|\bpeak\b|\bmaja\b|\bmont\b|\bmonte\b|summit"),
]
KIND_RES = [(k, re.compile(p, re.I)) for k, p in KIND_PATTERNS]

# A highlight is a place to go, not a date, a crowd disaster or a ground. The
# 2026-11-17 research found 320 Landmark highlights that were disasters,
# stadiums, cemeteries or prisons (Brussels led with King Baudouin Stadium, the
# Heysel disaster and Lotto Park). One predicate, read in the gate loop of
# resolve_highlights; it reads the row's name, desc and the Wikidata P31 types
# a landmark keeps in `_types`.
HL_EVENT_RE = re.compile(
    r"\b(disaster|massacre|bombing|shooting|crash|stampede|riot|uprising)\b"
    r"|^(?:the\s+)?(?:battle|siege|raid|treaty|sack|capture)\s+(?:of|for|at)\b", re.I)
HL_CEMETERY_RE = re.compile(r"\b(cemetery|graveyard|burial ground|cimeti[e\u00e8]re|friedhof)\b", re.I)
HL_PRISON_RE = re.compile(r"\b(prison|jail|gaol|penitentiary|detention centre|detention center)\b", re.I)
HL_GROUND_RE = re.compile(r"\b(stadium|stadion|stade|estadio|stadio|arena|velodrome|racecourse|ballpark)\b", re.I)
HL_SITE_RE = re.compile(r"\b(museum|memorial|monument|battlefield|mound|site)\b", re.I)
# An old ground or burial place is a sight, not a venue: Verona Arena, the
# necropolis of Pantalica. The look-aheads keep a Roman Catholic cemetery, the
# Viking Stadion and Barrow-in-Furness out of it.
HL_OLD_RE = re.compile(
    r"\b(amphitheat(?:re|er)|roman[oa]?(?!\s+catholic)|ancient|pre-?historic|iron[- ]age|bronze[- ]age|neolithic"
    r"|etruscan|viking(?!\s+(?:stadi|fk))|barrow(?!-in)|burial mound|archaeolog\w*|early christian|necropol\w*)\b", re.I)
# A bridge or square named after an event is still a bridge or a square.
HL_NAMED_AFTER_RE = re.compile(r"^(?:the\s+)?(bridge|square|monument|museum|memorial|gate|park)\b", re.I)
# A burial place or ground that is also something to see: Sedlec Ossuary, a
# cathedral with a churchyard, the opera arena of Macerata, a listed cemetery.
HL_BUILT_RE = re.compile(
    r"\b(cathedral|church|abbey|ossuary|castle|palace|theat(?:er|re)|museum|sphaeristerium|architectural ensemble"
    r"|heritage monument|national monument|cultural property)\b", re.I)
# Wikipedia languages that make a cemetery a sight in itself (Merry Cemetery 26,
# Skogskyrkogarden 44, Worms 16; a town cemetery has fewer than 15).
HL_FAMOUS_CEMETERY = 15
# A castle that once held prisoners (Konigstein Fortress, the Tower of London).
HL_KEEP_RE = re.compile(r"\b(castle|chateau|fort|fortress|fortification|citadel|palace|tower|museum)\b", re.I)


def is_highlight_ok(it):
    """False for a highlight that is an event, a cemetery, a prison or a
    stadium. Heritage keeps a cemetery or a stadium (Pere Lachaise); a
    memorial or museum word keeps an event's site or a prison museum; an old
    site stays whatever it is called. `fact` is not read: a prison or a
    stadium mentioned in a fact line says nothing about what the place is."""
    name = it.get("name") or ""
    types = str(it.get("_types") or "")
    what = f"{name} | {types}"
    text = f"{name} | {it.get('desc') or ''} | {types}"
    site = bool(HL_SITE_RE.search(name))
    if HL_EVENT_RE.search(name):
        return site or bool(HL_NAMED_AFTER_RE.search(name))
    if it.get("heritage"):
        return True
    if re.search(r"\bdisaster\b", types, re.I):
        return site
    if HL_PRISON_RE.search(what) and not HL_KEEP_RE.search(what):
        return site
    if HL_CEMETERY_RE.search(text) and (it.get("_sitelinks") or 0) >= HL_FAMOUS_CEMETERY:
        return True
    if HL_CEMETERY_RE.search(text) or HL_GROUND_RE.search(text):
        return site or bool(HL_OLD_RE.search(text)) or bool(HL_BUILT_RE.search(types or name))
    return True



def infer_kind(name, desc):
    hay = f"{name} {desc or ''}"
    for kind, rx in KIND_RES:
        if rx.search(hay):
            return kind
    return "Landmark"


class UnionFind:
    def __init__(self, n):
        self.p = list(range(n))

    def find(self, i):
        while self.p[i] != i:
            self.p[i] = self.p[self.p[i]]
            i = self.p[i]
        return i

    def union(self, a, b):
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.p[rb] = ra


def landmarks_as_items(landmarks):
    """Wikidata landmarks in the same shape as an activities_full row, so one
    dedupe and one ranking cover both sources.

    These carry the two things the OpenTripMap layer lacks: a real P31 type
    (rather than the 'Square' bucket) and a sitelink count that is a true fame
    measure. They are the reason Paris can show the Eiffel Tower at all.
    """
    out = []
    for lm in landmarks or []:
        out.append({
            "name": lm["name"],
            "kind": lm.get("kind") or "Landmark",
            "lat": lm["lat"], "lon": lm["lon"],
            "rate": 3 if lm.get("sitelinks", 0) >= 25 else 2,
            "img": filepath_thumb(lm["img"], 960) if lm.get("img") else None,
            "wiki": None,
            "_qid": lm.get("qid"),
            "_types": lm.get("types") or "",  # P31 labels, read by is_highlight_ok
            "_sitelinks": lm.get("sitelinks", 0),
            "_from": "wikidata",
        })
    return out


def base_slug(dest):
    """country/city, the address a reader and a search engine see."""
    return (slugify(dest.get("country", "")) + "/"
            + slugify(dest.get("city", "")))


def resolve_slugs(dests):
    """dest id -> a slug unique across the whole catalogue.

    country/city is not unique and eleven slugs collided, which is both a
    correctness bug (two files answering to one URL, so one of them is
    unreachable) and the thing blocking real path routing.

    Four of the eleven are genuinely different places that share a name:
    two Rothwells (Leeds and Northamptonshire), two Montreals (Yonne and
    Gers), two Charroux (Vienne and Allier) and Castel del Monte (the
    Abruzzo village and the Apulian castle). Deleting either member of
    those pairs would drop a real destination, so the slug has to carry
    the difference instead.

    The rule, in this order, so it is stable across runs:
      1. the better dossier keeps the clean slug (higher score, then more
         gallery images, then the lexically smaller id, all deterministic)
      2. every other claimant gets a suffix from its own id

    A slug that does not collide is never touched, so every URL that
    already works keeps working.
    """
    by_slug = {}
    for did, d in dests.items():
        by_slug.setdefault(base_slug(d), []).append(did)

    out = {}
    for slug, ids in by_slug.items():
        if len(ids) == 1:
            out[ids[0]] = slug
            continue

        def rank(did):
            d = dests[did]
            return (-(d.get("score") or 0),
                    -len(d.get("images") or ()),
                    did)

        ordered = sorted(ids, key=rank)
        out[ordered[0]] = slug
        for did in ordered[1:]:
            # The id already carries the distinguishing token the catalogue
            # gave it ("gem:rothwell-gb" against "gem:rothwell"), so the
            # suffix is derived rather than invented.
            tail = slugify(did.split(":")[-1])
            head = slugify(dests[did].get("city", ""))
            if tail.startswith(head):
                # "gem:rothwell-gb" over the city "rothwell" leaves "gb";
                # "gem:lampedusa" over "lampedusa" leaves nothing, and
                # repeating the name ("lampedusa-lampedusa") is worse than
                # numbering it.
                suffix = tail[len(head):].strip("-")
            else:
                suffix = tail
            out[did] = f"{slug}-{suffix}" if suffix else f"{slug}-2"
    return out


# The far bound on a highlight. See the gate in resolve_highlights for why it
# is this loose: regional features legitimately sit far from the town.
HIGHLIGHT_MAX_KM = 200


def resolve_highlights(dest, items, poi_wd, cap=12, listed=()):
    """Dedupe, retype, rank. Returns (highlights, n_merged).

    `listed` are normalised names a Wikivoyage editor put in the article's See
    or Do section. That signal carries real weight here because sitelinks
    measure ENCYCLOPEDIC notability, not tourist draw: the College de France
    (71 sitelinks) and the Arc de Triomphe (85) are neck and neck on fame, and
    only one of them is what a visitor came for. A human editor shortlisting
    it is the closest thing to that judgement in open data.
    """
    if not items:
        return [], 0
    rows = []
    # The town itself turns up in its own POI list ("Paris", 365 sitelinks)
    # and would win the ranking outright. A place is not its own highlight.
    self_name = PAREN_TAIL_RE.sub("", dest.get("city") or "")
    for it in items:
        if not isinstance(it.get("lat"), (int, float)) or not isinstance(
                it.get("lon"), (int, float)):
            continue  # gate: an item with no coordinate cannot be mapped
        if is_self_reference(it.get("name") or "", self_name):
            continue
        if not is_highlight_ok(it):
            continue
        # A highlight of a town has to BE near the town. Distance was computed
        # and published as dist_km but never bounded, so a name that resolved
        # to the wrong place stayed on the page wearing its own error: Gouwsluis
        # shipped the Temple of Taffeh 3,970 km away (the temple stands in
        # Leiden, but the record keeps its original Egyptian coordinates) and
        # Levoca shipped a "Prielom Hornadu" 1,274 km away in Ukraine.
        #
        # The bound is generous on purpose. A genuine highlight can sit well
        # outside the 20 km `around` radius when it is a range or a canal that
        # the town sits on (the Massif Central, 87 km from Clermont-Ferrand, is
        # correct), so this cuts only the resolutions that are wrong by an
        # order of magnitude rather than trimming the legitimate long tail.
        if haversine_km(dest.get("city_lat", dest["lat"]),
                        dest.get("city_lon", dest["lon"]),
                        it["lat"], it["lon"]) > HIGHLIGHT_MAX_KM:
            continue
        rows.append(it)
    norms = [norm_name(it.get("name", "")) for it in rows]
    qids = []
    for it in rows:
        if it.get("_qid"):
            qids.append(it["_qid"])
            continue
        wd = poi_wd.get(it.get("wiki") or "")
        qids.append(wd.get("qid") if isinstance(wd, dict) else None)

    uf = UnionFind(len(rows))
    by_norm = {}
    by_qid = {}
    for i, n in enumerate(norms):
        if n:
            if n in by_norm:
                uf.union(by_norm[n], i)
            else:
                by_norm[n] = i
        q = qids[i]
        if q:
            if q in by_qid:
                uf.union(by_qid[q], i)
            else:
                by_qid[q] = i
    # containment + centroids within 300 m
    for i in range(len(rows)):
        ni = norms[i]
        if not ni:
            continue
        for j in range(i + 1, len(rows)):
            nj = norms[j]
            if not nj or ni == nj:
                continue
            if ni in nj or nj in ni:
                km = haversine_km(rows[i]["lat"], rows[i]["lon"],
                                  rows[j]["lat"], rows[j]["lon"])
                if km <= 0.3:
                    uf.union(i, j)

    clusters = {}
    for i in range(len(rows)):
        clusters.setdefault(uf.find(i), []).append(i)
    n_merged = sum(len(v) - 1 for v in clusters.values())

    clat = dest.get("city_lat", dest["lat"])
    clon = dest.get("city_lon", dest["lon"])
    out = []
    for members in clusters.values():
        def info_score(i):
            it = rows[i]
            sl = it.get("_sitelinks") or 0
            if not sl:
                wd = poi_wd.get(it.get("wiki") or "")
                sl = wd.get("sitelinks", 0) if isinstance(wd, dict) else 0
            return (
                (2 if it.get("img") else 0) + (1 if it.get("desc") else 0)
                + (1 if it.get("wiki") else 0) + (it.get("rate") or 0)
                + min(sl, 40) / 20.0
                # A Wikidata row wins the tie: its P31 type is real, where the
                # catalogue's would be the "Square" bucket.
                + (1.5 if it.get("_from") == "wikidata" else 0)
            )
        best = max(members, key=info_score)
        it = rows[best]
        kind = it.get("kind") or "Square"
        resolved_by = "catalogue"
        if kind == "Square":
            kind = infer_kind(it.get("name"), it.get("desc"))
            resolved_by = "retyped"
        sitelinks = it.get("_sitelinks") or 0
        if not sitelinks:
            wd = poi_wd.get(it.get("wiki") or "")
            sitelinks = wd.get("sitelinks", 0) if isinstance(wd, dict) else 0
        # A cluster inherits the best evidence any of its members carried: the
        # Wikidata row usually has the photo and the fame, the catalogue row
        # the description, and the survivor should keep both.
        for m in members:
            other = rows[m]
            sitelinks = max(sitelinks, other.get("_sitelinks") or 0)
            if not it.get("img") and other.get("img"):
                it = dict(it, img=other["img"])
            if not it.get("desc") and other.get("desc"):
                it = dict(it, desc=other["desc"])
            if not it.get("wiki") and other.get("wiki"):
                it = dict(it, wiki=other["wiki"])
        merged = sorted({rows[m]["name"] for m in members} - {it["name"]})
        hl = {
            "id": "hl-" + slugify(it["name"]),
            "name": it["name"],
            "kind": kind,
            "lat": round(it["lat"], 5),
            "lon": round(it["lon"], 5),
            "dist_km": round(haversine_km(clat, clon, it["lat"], it["lon"]), 1),
            # D5: the absolute significance (score_significance.py, 0-3)
            # rides along so the renderer can mark WHY the ordering is what
            # it is, not just apply it.
            **({"sig": it["sig"]} if isinstance(it.get("sig"), (int, float)) else {}),
            # Fame dominates, curation breaks the ties fame cannot. The old
            # term was min(sitelinks, 60)/20, which SATURATED at 60: every
            # famous thing scored an identical 3.0 and the ranking fell
            # through to the heritage flag, so Paris shipped College de France
            # and dropped the Louvre (169 sitelinks, no heritage flag). Log
            # scaling separates the top; the Wikivoyage term then decides
            # between two things of equal encyclopedic weight where only one
            # is a sight. Heritage and photo stay as small tie-breakers, well
            # below the fame spread they used to swamp.
            "rank_score": round(
                math.log10(1 + sitelinks) / math.log10(400) * 10
                + (it.get("rate") or 0) * 1.2
                # A tie-breaker, deliberately smaller than the fame spread it
                # sits inside. At 3.0 it stopped breaking ties and started
                # deciding: Barcelona put the Palau Sant Jordi arena above the
                # Sagrada Familia purely because an editor had listed it.
                + (1.5 if name_matches(it.get("name", ""), listed) else 0)
                + (0.4 if it.get("heritage") else 0)
                + (0.3 if it.get("img") else 0), 2),
            "resolved_by": resolved_by,
        }
        fact = usable_desc(it.get("desc"))
        if fact:
            hl["fact"] = fact
        if it.get("img"):
            hl["image"] = {"url": it["img"]}
        if it.get("wiki"):
            hl["wikipedia"] = it["wiki"]
        if it.get("heritage"):
            hl["heritage"] = True
        if merged:
            hl["merged_from"] = merged[:4]
        out.append(hl)

    out.sort(key=lambda h: -h["rank_score"])
    # kind diversity: a valley must not ship a wall of peaks (HL-4 says 60
    # percent max; we cut earlier, at a third, because twelve rows of the
    # same kind reads like a list even when it technically passes the gate)
    max_per_kind = max(2, int(cap * 0.34))
    picked, per_kind = [], Counter()
    for h in out:
        if per_kind[h["kind"]] >= max_per_kind:
            continue
        picked.append(h)
        per_kind[h["kind"]] += 1
        if len(picked) >= cap:
            break
    seen_ids = set()
    final = []
    for h in picked:
        if h["id"] in seen_ids:
            h = dict(h, id=h["id"] + "-" + str(len(final)))
        seen_ids.add(h["id"])
        final.append(h)
    return final, n_merged


# ---------------------------------------------------------------- S2 gallery


def attach_tasl(img, tasl, refusals):
    """Mutates an {url: ...} image dict with TASL + ok_print flag."""
    rec = tasl.lookup(img["url"])
    if rec:
        for k in ("author", "licence", "licence_url", "page", "w", "h"):
            if rec.get(k):
                img[k] = rec[k]
    name = commons_filename(img["url"])
    if name and "page" not in img:
        img["page"] = file_page_url(name)
    verdict = licence_verdict(img.get("licence"), img.get("author"))
    img["ok_print"] = verdict == "ok"
    if verdict != "ok":
        refusals.append({"url": img["url"], "why": "licence"})
    return img


def compose_gallery(dest, highlights, nearby, tasl, refusals, target=8,
                    landmarks=(), extras=()):
    cands = []
    hero = (dest.get("image") or {}).get("url")
    if hero:
        cands.append({"url": hero, "caption": dest.get("city"), "role": "hero"})
    for h in sorted(highlights, key=lambda x: -(x.get("rank_score") or 0)):
        u = (h.get("image") or {}).get("url")
        if u:
            cands.append({"url": u, "caption": h["name"], "role": "highlight"})
    for layer in ("beaches", "lakes", "mountains", "trails"):
        for f in (nearby or {}).get(layer, []):
            if f.get("thumb") and (f.get("tier") or 0) >= 2:
                cands.append({"url": f["thumb"], "caption": f["name"], "role": layer})
    # Top-ups, in descending order of how well they represent the place. Only
    # reached when the good candidates ran out, which is why the tier bar and
    # the highlight cap are relaxed here and nowhere else: a five-photo
    # gallery of real nearby places beats a two-photo one that was stricter.
    for lm in sorted(landmarks or [], key=lambda x: -(x.get("sitelinks") or 0)):
        if lm.get("img"):
            cands.append({"url": filepath_thumb(lm["img"], 960),
                          "caption": lm["name"], "role": "landmark"})
    for layer in ("beaches", "lakes", "mountains", "trails"):
        for f in (nearby or {}).get(layer, []):
            if f.get("thumb") and (f.get("tier") or 0) < 2:
                cands.append({"url": f["thumb"], "caption": f["name"], "role": layer})
    # Last of all: the Commons gallery pass (T1096, pipeline/photos/
    # place_gallery.py). Records carry their own author and licence; they go
    # through the same TASL, licence and not-a-photograph gates below.
    cands.extend(extras or ())

    out, seen, per_author = [], set(), Counter()
    for c in cands:
        name = commons_filename(c["url"]) or c["url"]
        if name in seen:
            continue
        seen.add(name)
        img = {"url": thumb_at(c["url"], 960), "thumb": thumb_at(c["url"], 500)}
        if c.get("caption"):
            img["caption"] = c["caption"]
        img.update(c.get("meta") or {})
        attach_tasl(img, tasl, refusals)
        # And ACT on that verdict. attach_tasl has always computed ok_print and
        # recorded a refusal, but nothing ever dropped the image, so a file with
        # no licence at all, or an attribution-required licence naming nobody,
        # still reached the gallery: 16,194 of the former and about 900 of the
        # latter on the 2026-09-16 wire. Neither the page nor the PDF reads
        # ok_print, so the flag protected nothing.
        #
        # This is the rule the photo and cycling layers already gate on
        # (photos/credit.owes_credit, and the same framing): a missing credit
        # should cost US a picture, never a reader a false notice. A dossier
        # that loses photographs here still publishes; compose_gallery is
        # already allowed to return fewer than `target`.
        if not img.get("ok_print"):
            continue
        # Commons answers 400 to a thumbnail wider than the original, so the
        # address is settled only once TASL has told us how wide that is.
        img["url"] = direct_commons_url(c["url"], 960, img.get("w"))
        img["thumb"] = direct_commons_url(c["url"], 500, img.get("w"))
        # A crest or a locator map is a correct illustration and a useless
        # photograph; judged after TASL so the size is known.
        if not image_ok(c["url"], img.get("w"), img.get("h")):
            refusals.append({"url": c["url"], "why": "not_a_photograph"})
            continue
        author = img.get("author") or ""
        if author and per_author[author] >= 2 and c.get("role") != "hero":
            continue  # one prolific uploader must not become the gallery
        if author:
            per_author[author] += 1
        out.append(img)
        if len(out) >= target + 2:
            break
    return out[:target]


# ---------------------------------------------------------------- S3 intro

TEMPLATE_BLURB_RE = re.compile(r"known for its|worth a look for", re.I)
PART_NAMES = {"highlights": "depth", "acclaim": "recognition"}


def part_names(components):
    """The score's parts under their v5 names. A part already there wins, as in sync-data.mjs."""
    out = {k: v for k, v in components.items() if k not in PART_NAMES}
    for old, new in PART_NAMES.items():
        if old in components and new not in out:
            out[new] = components[old]
    return out


PAREN_TAIL_RE = re.compile(r"\s*\([^)]*\)\s*$")
SENT_RE = re.compile(r"(?<=[.!?])\s+")


def trim_sentences(text, max_chars):
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) <= max_chars:
        return text
    parts = SENT_RE.split(text)
    out = ""
    for p in parts:
        if len(out) + len(p) + 1 > max_chars:
            break
        out = (out + " " + p).strip()
    return out or text[:max_chars].rsplit(" ", 1)[0]


AIRPORTY_RE = re.compile(r"\bairport\b|\baerodrome\b|\bairfield\b", re.I)


MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July",
               "August", "September", "October", "November", "December"]
CLASS_WORD = {"metro": "major city", "city": "city", "town": "town",
              "village": "village", "area": "region"}
PAREN_ANY_RE = re.compile(r"\s*\([^)]*\)")


def _join_names(names):
    names = [n for n in names if n]
    if not names:
        return ""
    if len(names) == 1:
        return names[0]
    return ", ".join(names[:-1]) + " and " + names[-1]


def _month_phrase(best):
    """[4, 5] -> "April or May"; [5, 6, 7] -> "May to July"; [] -> ""."""
    ms = sorted({m for m in best or [] if 1 <= m <= 12})
    if not ms:
        return ""
    if len(ms) == 1:
        return MONTH_NAMES[ms[0] - 1]
    if len(ms) == 2 and ms[1] - ms[0] == 1:
        return f"{MONTH_NAMES[ms[0] - 1]} or {MONTH_NAMES[ms[1] - 1]}"
    if ms == list(range(ms[0], ms[-1] + 1)):
        return f"{MONTH_NAMES[ms[0] - 1]} to {MONTH_NAMES[ms[-1] - 1]}"
    return _join_names([MONTH_NAMES[m - 1] for m in ms[:3]])


def _time_phrase(visit_h):
    if not visit_h or visit_h <= 0:
        return ""
    if visit_h < 6:
        return "Half a day covers it"
    if visit_h < 14:
        return "A full day covers it"
    days = max(2, round(visit_h / 9))
    words = {2: "two", 3: "three", 4: "four", 5: "five"}
    return f"Plan {words.get(days, str(days))} days"


def first_sentence(text, max_chars=190):
    """The opening sentence of an extract, minus the bracketed name variants
    and language notes that make an encyclopaedia lead read like a form."""
    text = re.sub(r"\s+", " ", text or "").strip()
    text = PAREN_ANY_RE.sub("", text)
    text = re.sub(r"\s+,", ",", text)
    parts = SENT_RE.split(text)
    out = parts[0].strip() if parts else ""
    if len(out) > max_chars:
        cut = out[:max_chars].rsplit(",", 1)[0].rstrip(" ,;")
        out = cut + "." if len(cut) > 40 else out[:max_chars].rsplit(" ", 1)[0] + "."
    if out and out[-1] not in ".!?":
        out += "."
    return out


def compose_short(dest, extract, facts, llm_intros=None):
    """Two or three sentences a reader can act on: what the place is, what
    its best sights are, how long it takes and when to come.

    The Wikivoyage lead used to be printed whole (700 characters of "the
    Eternal City ... Three Coins in the Fountain"). The page now shows one
    distilled opening line and then speaks from our own measurements, so the
    paragraph is specific to what Carta knows rather than a copied article.
    A rewrite from cache/dossier/intros_llm.json (rewrite_intros.py, grounded
    on the same facts and checked against the source text) replaces the
    composed version where one exists."""
    did = dest["id"]
    rec = (llm_intros or {}).get(did)
    if isinstance(rec, dict) and rec.get("text"):
        return rec["text"], "rewrite"
    city = PAREN_TAIL_RE.sub("", dest.get("city") or "").strip()
    country = dest.get("country") or ""
    cls = (dest.get("place") or {}).get("class", "town")
    lead = ""
    if extract and not AIRPORTY_RE.search(extract[:220]):
        lead = first_sentence(extract)
        # A lead that does not name the place is a fragment of something else.
        if city and norm_name(city.split()[0]) not in norm_name(lead):
            lead = ""
    if not lead:
        lead = f"{city} is a {CLASS_WORD.get(cls, 'place')} in {country}."
    sents = [lead]
    sights = facts.get("sights") or []
    n_sights = facts.get("n_sights") or 0
    if len(sights) >= 2 and n_sights > len(sights):
        sents.append(f"{_join_names(sights)} lead its {n_sights} sights.")
    elif len(sights) >= 2:
        sents.append(f"The sights to see are {_join_names(sights)}.")
    elif sights:
        sents.append(f"Its best-known sight is {sights[0]}.")
    when = _month_phrase(facts.get("best_months"))
    time = _time_phrase(facts.get("visit_h"))
    if time and when:
        sents.append(f"{time}, ideally in {when}.")
    elif time:
        sents.append(f"{time}.")
    elif when:
        sents.append(f"The best months are {when}.")
    if facts.get("unesco") and len(" ".join(sents)) < 250:
        sents.append("The historic centre is on the World Heritage list.")
    return " ".join(x for x in sents if x), "composed"


def compose_intro(dest, wv, city_intros=None, facts=None, llm_intros=None,
                  place_intros=None):
    """What this PLACE is, never what its airport is.

    A gateway record carries the airport's article, so CDG opened with the
    hub's passenger numbers on a page about Paris. harvest_city_intros.py
    resolves the base city's own article for those 260 records, and an
    airport-sounding first line is dropped even when nothing replaces it: a
    missing description is better than a confidently wrong one. The same goes
    for a text that names neither the place nor its country (place_text.py):
    Maratea opened with the Marathi phrasebook.
    """
    def ours(text):
        return place_text.is_about(text, dest.get("city"), dest.get("country"))

    lead = (dest.get("blurb") or "").strip()
    body = ""
    grounding = []
    rec = wv.get(dest["id"]) if isinstance(wv, dict) else None
    city_rec = (city_intros or {}).get(dest["id"])
    if isinstance(city_rec, dict) and city_rec.get("extract"):
        rec = city_rec
    if isinstance(rec, dict) and rec.get("extract") and not ours(rec["extract"]):
        rec = None
    if isinstance(rec, dict) and rec.get("extract"):
        text = rec["extract"]
        if not AIRPORTY_RE.search(text[:220]):
            body = trim_sentences(text, 700)
            grounding.append({
                "source": rec.get("source") or "wikivoyage",
                "title": rec.get("title"), "url": rec.get("url"),
                "licence": "CC BY-SA 4.0",
            })
    # T1095 (D9): a grounded, checked Wikivoyage + Wikipedia intro from
    # harvest_place_intros.py replaces the body when it is longer. It is whole
    # source sentences, so it is not trimmed to 700 characters.
    pi = (place_intros or {}).get(dest["id"])
    if (isinstance(pi, dict) and pi.get("status") == "ok" and pi.get("body")
            and pi.get("grounding") and ours(pi["body"])
            and len(pi["body"].split()) > len(body.split())):
        body = pi["body"]
        grounding = [dict(g) for g in pi["grounding"]]
    if not lead or (TEMPLATE_BLURB_RE.search(lead) and body):
        lead = ""
    intro = {}
    if lead:
        intro["lead"] = lead
    if body:
        intro["body"] = body
        intro["grounding"] = grounding
    extract = rec.get("extract") if isinstance(rec, dict) else ""
    short, short_src = compose_short(dest, extract, facts or {}, llm_intros)
    if short:
        intro["short"] = short
        intro["short_src"] = short_src
    facts = {}
    pop = (dest.get("geonames") or {}).get("population")
    if pop:
        facts["population"] = pop
    vh = (dest.get("place") or {}).get("visit_h")
    if vh:
        facts["visit_h"] = vh
    if facts:
        intro["facts"] = facts
    return intro or None


# ---------------------------------------------------------------- S4 do


def compose_do(dest, items, highlights, nearby, listings, events, poi_wd,
               research, landmarks=(), cap=10):
    """Web-swept items first, then the open-data derivation fills the rest.

    Two tiers with two different evidence models, and both say which they are:
    a web item carries evidence.method "web" and a count of publishers, a
    derived item carries "open" and a count of institutions. Every destination
    gets the second tier; the famous ones also get the first. See
    derive_do.py for why the open sources count as corroboration.
    """
    out, taken = [], []

    for r in (research or {}).get("do", []):
        e = {k: r[k] for k in ("name", "type", "detail", "season", "link")
             if r.get(k)}
        ev = dict(r.get("evidence") or {})
        ev["method"] = "web"
        e["evidence"] = ev
        e["sources"] = r.get("sources") or ["web"]
        out.append(e)
        taken.append(r["name"])

    room = cap - len(out)
    derived = []
    if room > 0:
        derived = derive(dest, items, highlights, nearby, listings, events,
                         poi_wd, taken=taken, landmarks=landmarks)[:room]

    # A web item outranks a derived one because more publishers is stronger
    # evidence, but only when the pool it was drawn from was real. Where the
    # search budget ran out and a place was worked from six fetched pages,
    # "named by 3 of 6" is not better evidence than three independent
    # institutions, and it should not push them off the list.
    def strength(e):
        ev = e.get("evidence") or {}
        n = ev.get("n_sources") or 0
        if ev.get("method") != "web":
            return n + 0.5           # institutions, ranked just under a real sweep
        pool = ev.get("of") or 0
        return n + (2.0 if pool >= 12 else 0.0)

    out.extend(derived)
    out.sort(key=lambda e: -strength(e))
    return [{k: v for k, v in e.items() if v is not None} for e in out][:cap]


# ---------------------------------------------------------------- S5 nearby

# metres of radius by feature layer and place class; cap per layer (spec table)
#
# TRAILS ARE NOT HERE ANY MORE (ROUTES.md R6). Every layer in this table is
# placed by a point: a beach, a lake, a summit. A route is a LINE, and the
# point this join used was the centre of its bounding box, which for a long
# path can sit a hundred kilometres from where it actually passes the town.
# Rome's page showed the Campagnano variant of the Via Francigena at "9.3 km"
# on that reading; measured to the line it is 28.5 km away and does not
# qualify at all. pipeline/trails/attach.py measures to the line in the lab,
# where the geometry is, and this file reads its result into `routes`.
NEARBY_RULES = {
    "beaches": ({"village": 15, "town": 15, "city": 25, "metro": 35, "area": 35}, 6),
    "lakes": ({"village": 20, "town": 20, "city": 30, "metro": 40, "area": 40}, 4),
    "mountains": ({"village": 25, "town": 25, "city": 40, "metro": 60, "area": 60}, 5),
}

# What attach.py wrote, keyed by destination id. Absent on a clone that has
# never run it, which is a missing block rather than an error: the page omits
# the card and says nothing it cannot support.
# REPORTS is <repo>/data/reports; the attach writes to <repo>/data/derived.
ROUTES_ATTACH = os.path.join(os.path.dirname(REPORTS), "derived",
                             "routes_attach.json")


ROUTES_LINE_KM = os.path.join(os.path.dirname(REPORTS), "derived",
                              "routes_line_km.json")


def load_routes_line_km():
    """{dest id: {"hiking"|"cycling": {route id: km to the line}}} (D-14),
    written by pipeline/trails/attach.py. Absent: Around falls back to the
    bbox centre and says so per row."""
    try:
        with open(ROUTES_LINE_KM, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        print("  no data/derived/routes_line_km.json: Around distances are "
              "measured to the bbox centre (run pipeline/trails/attach.py)")
        return {}


def load_routes_attach():
    try:
        with open(ROUTES_ATTACH, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        print("  no data/derived/routes_attach.json: the routes block will be "
              "absent (run pipeline/trails/attach.py)")
        return {}
INSIDE_KM = 0.8  # a feature this close is a highlight, not a neighbour


def join_nearby(dest, layer_index):
    clat = dest.get("city_lat", dest["lat"])
    clon = dest.get("city_lon", dest["lon"])
    cls = (dest.get("place") or {}).get("class", "town")
    out = {}
    for layer, (radii, cap) in NEARBY_RULES.items():
        idx = layer_index.get(layer)
        if not idx:
            continue
        radius = radii.get(cls, radii["town"])
        rows = []
        for km, f in idx.near(clat, clon, radius):
            if km < INSIDE_KM or f.get("listed"):
                continue
            rows.append((km, f))
        # tier first, then a photograph, then score, then distance: never
        # distance alone. The photograph ranks because the page shows one
        # per row and a row without one is a name in a list.
        rows.sort(key=lambda t: (-(t[1].get("tier") or 0),
                                 0 if t[1].get("thumb") else 1,
                                 -(t[1].get("score") or 0), t[0]))
        picked = []
        # OSM ships the same route under several relations ("GRP Bois de
        # Vincennes" and "GRP Bois de Vincennes (boucle)"), and a list that
        # prints both looks broken. Fold on the name minus any bracketed
        # qualifier, keeping the best-ranked of each group.
        name_seen = set()
        for km, f in rows[: cap * 4]:
            key = norm_name(PAREN_TAIL_RE.sub("", f.get("name") or ""))
            if not key or key in name_seen:
                continue
            name_seen.add(key)
            entry = {
                "layer": layer, "cc": f["cc"], "id": f["id"], "name": f["name"],
                "km": round(km, 1),
                "bearing": bearing8(clat, clon, f["lat"], f["lon"]),
                "lat": round(f["lat"], 5), "lon": round(f["lon"], 5),
            }
            for k in outdoor_row.ROW_COPY_KEYS:
                if f.get(k) is not None:
                    entry[k] = f[k]
            picked.append(entry)
            if len(picked) >= cap:
                break
        if picked:
            out[layer] = picked
    return out or None


# ---------------------------------------------------------------- S5b around

AROUND_KM = 20
AROUND_CAP = 24
AROUND_LAYERS = ("trails", "cycling", "mountains", "lakes", "beaches")


def row_score(f):
    """The score a row ranks on: the v5 score in `o`, else the legacy one."""
    v5 = (f.get("o") or {}).get("v5") or {}
    return v5.get("score") if v5.get("score") is not None else f.get("score")


LINE_ACTIVITY = {"trails": "hiking", "cycling": "cycling"}


def compose_around(dest, layer_index, line_km=None):
    """Everything the Destinations tab knows within 20 km, per layer.

    `nearby` is the shortlist (a radius by place class, capped small, tier
    first). This is the inventory: every published trail, cycling route,
    peak, lake and beach inside a fixed 20 km circle, best first, with the
    full count so the page can say "34 trails, showing 24". Listed rows
    (coverage without a rating) sit after the rated ones.
    """
    clat = dest.get("city_lat", dest["lat"])
    clon = dest.get("city_lon", dest["lon"])
    out = {"radius_km": AROUND_KM, "counts": {}}
    total = 0
    for layer in AROUND_LAYERS:
        idx = layer_index.get(layer)
        if not idx:
            continue
        rows = [(km, f) for km, f in idx.near(clat, clon, AROUND_KM)
                if f.get("name")]
        if not rows:
            continue
        rows.sort(key=lambda t: (0 if row_score(t[1]) else 1,
                                 -(row_score(t[1]) or 0), t[0]))
        picked, name_seen = [], set()
        for km, f in rows:
            key = norm_name(PAREN_TAIL_RE.sub("", f.get("name") or ""))
            if not key or key in name_seen:
                continue
            name_seen.add(key)
            entry = {
                "cc": f["cc"], "id": f["id"], "name": f["name"],
                "km": round(km, 1),
                "bearing": bearing8(clat, clon, f["lat"], f["lon"]),
                "lat": round(f["lat"], 5), "lon": round(f["lon"], 5),
            }
            # A route is a line: its distance is to the line when attach
            # measured it, else to the bbox centre, and the row says which.
            if layer in LINE_ACTIVITY:
                line = ((line_km or {}).get(LINE_ACTIVITY[layer]) or {}).get(
                    str(f["id"]))
                entry["km"] = line if line is not None else entry["km"]
                entry["km_from"] = "line" if line is not None else "centre"
            for k in outdoor_row.ROW_COPY_KEYS + ("listed",):
                if f.get(k) is not None:
                    entry[k] = f[k]
            picked.append(entry)
        if picked:
            out["counts"][layer] = len(picked)
            out[layer] = picked[:AROUND_CAP]
            total += len(picked)
    return out if total else None


# ---------------------------------------------------------------- S6 trips

TRIP_RADIUS_KM = 110
TRIP_CAP = 8


def compose_trips(dest, ctx):
    clat = dest.get("city_lat", dest["lat"])
    clon = dest.get("city_lon", dest["lon"])
    my_score = (dest.get("rating") or {}).get("score") or 0
    gonext = {norm_name(n) for n in ctx["gonext"].get(dest["id"], [])}
    cands = []
    for km, other in ctx["dest_index"].near(clat, clon, TRIP_RADIUS_KM):
        if other["id"] == dest["id"] or km < 3:
            continue
        r = other.get("rating") or {}
        score = r.get("score") or 0
        is_gonext = norm_name(other.get("city", "")) in gonext
        if (r.get("tier") or 0) < 1 and score < 6.5 and not is_gonext:
            continue
        leg = ctx["trip_model"].leg(
            {"lat": clat, "lon": clon, "iso2": dest.get("iso2")},
            {"lat": other["lat"], "lon": other["lon"], "iso2": other.get("iso2")},
        )
        if not leg.get("ok"):
            continue  # no trip without a travel time
        options = [(v["hours"] * 60, mode) for mode, v in leg["modes"].items()
                   if v.get("hours")]
        if not options:
            continue
        minutes, mode = min(options)
        if minutes > 210:
            continue
        why = []
        if is_gonext:
            why.append("editorialRoute")
        if score > my_score + 0.4:
            why.append("higherRated")
        cats = set(other.get("categories") or [])
        if cats & {"beaches", "coast", "islands"} and \
                set(dest.get("categories") or []) & {"beaches", "coast", "islands"}:
            why.append("coastHop")
        rank = score * (0.5 ** (minutes / 70.0)) * (1.6 if is_gonext else 1.0)
        entry = {
            "kind": "destination", "id": other["id"],
            "name": PAREN_TAIL_RE.sub("", other.get("city") or "").strip(),
            "country": other.get("country"),
            "dist_km": round(km),
            "travel": {"minutes": round(minutes), "mode": mode,
                       "source": "trip_model"},
            "why": why or ["worthTheRide"],
            "lat": round(other["lat"], 5), "lon": round(other["lon"], 5),
        }
        # A day trip card that says only "58 min by train" asks the reader to
        # take the suggestion on faith. The score, its label and the one line
        # the catalogue already holds are what make it a recommendation.
        if score:
            entry["rating"] = {"score": round(score, 1)}
            if r.get("label"):
                entry["rating"]["label"] = r["label"]
            if r.get("hidden_gem"):
                entry["rating"]["hidden_gem"] = True
        blurb = (other.get("blurb") or "").strip()
        if blurb and not TEMPLATE_BLURB_RE.search(blurb):
            entry["blurb"] = trim_sentences(blurb, 160)
        else:
            # No hand-written line: name what is actually there instead. Two
            # POI names is a weaker sentence than an editor's, and a truer one
            # than "known for its historical building".
            sights = [i["name"] for i in (ctx["acts"].get(other["id"]) or [])
                      if (i.get("rate") or 0) >= 3 and i.get("name")][:2]
            if len(sights) == 2:
                entry["blurb"] = f"{sights[0]} and {sights[1]}."
            elif sights:
                entry["blurb"] = f"{sights[0]}."
        if other.get("place", {}).get("visit_h"):
            entry["visit_h"] = other["place"]["visit_h"]
        img = (other.get("image") or {}).get("url")
        if img:
            entry["image"] = {"url": direct_commons_url(img, 500)}
        cands.append((rank, cats, entry))

    cands.sort(key=lambda t: -t[0])
    # An adaptive quality floor. Paris has dozens of candidates, so shipping a
    # 6.5-rated village alongside Versailles and Chartres wastes a slot that a
    # better place wanted. Where enough strong options exist, the weak ones go;
    # where they do not, a 6.5 is the best honest answer and it stays.
    strong = [c for c in cands if (c[2].get("rating") or {}).get("score", 0) >= 7.0]
    if len(strong) >= TRIP_CAP - 1:
        cands = strong

    picked, cat_seen = [], Counter()
    for rank, cats, entry in cands:
        main = next(iter(cats), "other")
        if cat_seen[main] >= 3:
            continue
        cat_seen[main] += 1
        picked.append(entry)
        if len(picked) >= TRIP_CAP - 1:
            break

    # one composed multi-day trip that passes through here, if any
    best_trip = None
    for tr in ctx["trips_by_cc"].get(dest.get("iso2"), []):
        km = haversine_km(clat, clon, tr.get("lat") or 0, tr.get("lon") or 0)
        if km <= 30 and (best_trip is None or (tr.get("score") or 0) > (best_trip.get("score") or 0)):
            best_trip = tr
    if best_trip:
        # Summary rows carry no display name; compose one from the cities.
        cities = [c.get("city") for c in best_trip.get("cities", []) if c.get("city")]
        name = best_trip.get("name") or ", ".join(cities[:3]) or dest.get("city")
        entry = {
            "kind": "composed_trip", "id": best_trip["id"],
            "name": name,
            "days": best_trip.get("days"),
            "why": ["editorialRoute"],
        }
        if len(cities) > 1:
            entry["blurb"] = ", ".join(cities[:-1]) + " and " + cities[-1] + "."
        elif best_trip.get("outs"):
            outs = [o.get("city") for o in best_trip["outs"][:2] if o.get("city")]
            if outs:
                entry["blurb"] = "Based here, out to " + " and ".join(outs) + "."
        if best_trip.get("score"):
            entry["rating"] = {"score": round(best_trip["score"], 1)}
        img = ((best_trip.get("img") or {}).get("url"))
        if img:
            entry["image"] = {"url": thumb_at(img, 500)}
        picked.append(entry)
    return picked or None


# ---------------------------------------------------------------- S7 parking

PARK_RADIUS_M = {"metro": 1500, "city": 1500, "town": 3000,
                 "village": 8000, "area": 8000}


def spot_score(s):
    sc = 0.0
    if s.get("name"):
        sc += 1.8
    cap = s.get("cap")
    if cap:
        sc += min(math.log10(max(cap, 1)) * 0.9, 2.2)
    fee = s.get("fee")
    sc += 1.2 if fee == "no" else (0.4 if fee is None else 0.0)
    sc -= (s.get("dist_m") or 0) / 1000.0 * 1.5
    return sc


def compose_parking(dest, spots):
    if not spots:
        return None
    cls = (dest.get("place") or {}).get("class", "town")
    radius = PARK_RADIUS_M.get(cls, 3000)
    usable = [s for s in spots if (s.get("dist_m") or 0) <= radius
              and isinstance(s.get("lat"), (int, float))]
    if not usable:
        return None
    regular = [s for s in usable if not s.get("pr")]
    prs = [s for s in usable if s.get("pr")]
    regular.sort(key=spot_score, reverse=True)
    prs.sort(key=spot_score, reverse=True)

    def emit(s):
        row = {
            "name": s.get("name") or None,
            "lat": round(s["lat"], 5), "lon": round(s["lon"], 5),
            "dist_m": s.get("dist_m"),
            "walk_min": max(1, round((s.get("dist_m") or 0) * 1.3 / 80)),
            "fee": s.get("fee"), "type": s.get("type"),
            "capacity": s.get("cap"),
            "nav": nav_links(s["lat"], s["lon"]),
        }
        return {k: v for k, v in row.items() if v is not None}

    out = {"spots": [emit(s) for s in regular[:3]]}
    if prs:
        out["park_ride"] = emit(prs[0])
    if not (out.get("spots") or out.get("park_ride")):
        return None
    out["source"] = "osm"
    return out


_PARKING_WEB = None


def parking_web_overlay(dest):
    """Web-checked parking facts from parking_check.py (Gemini with Google
    Search grounding): the official car parks and park-and-rides a city
    itself names, whether the centre is a restricted zone, the operator's
    page. OSM contributors tag what they walked past; the city's own page
    says what is true. Absent until the check has run for this place."""
    global _PARKING_WEB
    if _PARKING_WEB is None:
        _PARKING_WEB = load_json(os.path.join(DCACHE, "parking_web.json"), {}) or {}
    rec = _PARKING_WEB.get(dest["id"])
    if not isinstance(rec, dict) or not rec.get("checked"):
        return None
    keep = {k: rec[k] for k in ("checked", "official_url", "restricted",
                                "restricted_note", "advice", "sources",
                                "park_ride_names", "car_parks")
            if rec.get(k) not in (None, "", [], {})}
    return keep or None


# ---------------------------------------------------------------- S8 tips


def month_span(best):
    if not best:
        return None
    return max(best) - min(best) + 1


def compose_tips(dest, sections):
    tips = []

    def add(code, **args):
        tip = {"code": code}
        if args:
            tip["args"] = args
        tips.append(tip)

    lt = dest.get("local_transport") or {}
    if lt.get("car_needed"):
        add("carNeeded", rental_eur=round(lt.get("rental_eur_per_day") or 30))
    elif lt.get("transit_quality") in ("good", "excellent"):
        add("transitEasy")

    # Pair it with the neighbour: the single most useful planning fact a
    # destination page can hand over, and it is already computed above.
    for tr in (sections.get("trips") or []):
        if tr.get("kind") != "destination":
            continue
        mins = (tr.get("travel") or {}).get("minutes")
        if mins and mins <= 75 and ("higherRated" in (tr.get("why") or [])
                                    or "editorialRoute" in (tr.get("why") or [])):
            add("pairWith", name=tr["name"], minutes=int(mins))
            break

    # Time it with a festival the research sweep or Wikidata actually found.
    for item in (sections.get("do") or []):
        if item.get("type") == "festival" and item.get("season"):
            add("timeItWith", name=item["name"],
                month=int(item["season"][0]))
            break

    if any(g.get("kind") == "unesco_whc"
           for g in (dest.get("designations") or [])):
        add("wholeCentreListed")

    beaches = (sections.get("nearby") or {}).get("beaches") or []
    if len(beaches) >= 3:
        add("beachDays", n=len(beaches), km=int(round(beaches[0]["km"])))

    visit_h = (dest.get("place") or {}).get("visit_h")
    if visit_h and visit_h >= 14:
        add("worthTwoDays")
    elif visit_h and visit_h <= 2.5:
        add("halfDayEnough")

    toll = dest.get("driving_toll") or {}
    if lt.get("car_needed") and toll.get("vignettes"):
        add("vignetteNeeded")

    cl = dest.get("climate") or {}
    if cl.get("m") and len(cl["m"]) == 12 and (cl["m"][0][0] or 0) >= 18:
        add("warmWinter", t=int(round(cl["m"][0][0])))
    best = (dest.get("climate") or {}).get("best") or []
    span = month_span(best)
    if span and span <= 4 and len(best) >= 2:
        add("seasonWindow", from_m=min(best), to_m=max(best))
    crowd = dest.get("crowding") or {}
    if crowd.get("tier") == 3 and (7 in best or 8 in best):
        add("crowdWarning")
    if crowd.get("tier", 9) <= 1 and 9 in best:
        add("shoulderBeatsPeak", month=9)
    bw = dest.get("bathing_water") or {}
    if bw.get("rating") == "Excellent" and bw.get("n_sites"):
        add("bathingExcellent", n=bw["n_sites"])
    tr = dest.get("transfer") or {}
    if (tr.get("transfer_minutes_one_way") or 0) > 90:
        add("transferPain", minutes=tr["transfer_minutes_one_way"])
    nearby = sections.get("nearby") or {}
    place_score = (dest.get("rating") or {}).get("score") or 0
    for layer in ("trails", "mountains", "beaches"):
        for f in nearby.get(layer, []):
            if (f.get("tier") or 0) >= 3 and f["km"] <= 15 and place_score < 8.5:
                add("gatewayFor", name=f["name"])
                break
        else:
            continue
        break
    if (dest.get("rating") or {}).get("hidden_gem"):
        add("hiddenGem")
    park = sections.get("parking") or {}
    if any(s.get("fee") == "no" for s in park.get("spots", [])):
        add("freeParking")

    # Ordered by what a reader deciding a trip actually needs, not by the
    # order the rules happened to fire. Six survive the cut, so a place with
    # a lot to say leads with why you come and what to pair it with, and
    # loses the free-parking footnote rather than the other way round.
    RANK = {
        "gatewayFor": 0, "pairWith": 1, "timeItWith": 2, "seasonWindow": 3,
        "crowdWarning": 4, "shoulderBeatsPeak": 5, "carNeeded": 6,
        "transitEasy": 7, "worthTwoDays": 8, "halfDayEnough": 9,
        "warmWinter": 10, "beachDays": 11, "bathingExcellent": 12,
        "wholeCentreListed": 13, "hiddenGem": 14, "transferPain": 15,
        "vignetteNeeded": 16, "freeParking": 17,
    }
    tips.sort(key=lambda t: RANK.get(t["code"], 99))
    return tips[:6] or None


# ---------------------------------------------------------------- practical


def compose_practical(dest):
    city = dest.get("city") or ""
    country = dest.get("country") or ""
    q = f"{city}, {country}"
    iata = dest.get("anchor_airport") or (dest.get("iata") if dest.get("tier") == "airport" else None)
    lat = dest.get("city_lat", dest["lat"])
    lon = dest.get("city_lon", dest["lon"])
    links = {
        "flights_google": "https://www.google.com/travel/flights?q=" +
            ("Flights%20to%20" + iata if iata else "Flights%20to%20" + slugify(city)),
        "skyscanner": "https://www.skyscanner.net/transport/flights-to/" +
            (iata.lower() if iata else slugify(city)) + "/",
        "booking": f"https://www.booking.com/searchresults.html?ss={q.replace(' ', '+')}",
        "airbnb": f"https://www.airbnb.com/s/{slugify(city)}--{slugify(country)}/homes",
        "getyourguide": f"https://www.getyourguide.com/s/?q={q.replace(' ', '+')}",
        "viator": f"https://www.viator.com/searchResults/all?text={q.replace(' ', '+')}",
    }
    practical = {"links": links}
    tr = dest.get("transfer") or {}
    lt = dest.get("local_transport") or {}
    # D3: the fields travellers decide on, all in one block - 1,344 places
    # are rated poor transit and the reader must be told, not left to infer.
    getting = {}
    if iata:
        getting["airport"] = iata
        if tr.get("transfer_minutes_one_way") is not None:
            getting["transfer_min"] = tr.get("transfer_minutes_one_way")
        if tr.get("transfer_mode"):
            getting["transfer_mode"] = tr.get("transfer_mode")
    # T642: every airport within reach with its time per mode (airport_access.py).
    ap_list = [a for a in (dest.get("airports") or []) if a.get("iata")]
    if ap_list:
        getting["airports"] = [
            {"iata": a["iata"], "km": round(a.get("straight_km") or 0),
             "transfer_min": a.get("transfer_min"), "transfer_mode": a.get("transfer_mode"),
             "options": [{"mode": o["mode"], "minutes": o["minutes"], "source": o["source"]}
                         for o in a.get("options") or []]}
            for a in ap_list]
        if iata and "transfer_min" not in getting:
            own = next((a for a in ap_list if a["iata"] == iata), None)
            if own and own.get("transfer_min") is not None:
                getting["transfer_min"] = own["transfer_min"]
                getting["transfer_mode"] = own.get("transfer_mode")
    for src_key, out_key in (("transit_quality", "transit"),
                             ("car_needed", "car_needed"),
                             ("reason", "why"),
                             ("rental_eur_per_day", "rental_eur_day")):
        if lt.get(src_key) is not None:
            getting[out_key] = lt[src_key]
    if getting:
        practical["getting_there"] = getting
    # D4: the practical layer's fields, merged where practical_layer.py
    # computed them - book-ahead sights, the country's opening rhythm, and
    # the places this one pairs well with. Regional food is absent until
    # its source is honestly harvestable (Wikidata models a fraction of the
    # PDO/PGI register: 238 entities measured 2026-09).
    extra = _practical_extra().get(dest.get("id")) or {}
    for key in ("book_ahead", "rhythm", "pairs", "eat"):
        if extra.get(key):
            practical[key] = extra[key]
    # T641: emergency numbers and transit lines from the open harvests.
    practical.update(derive_practical.practical_extras(dest.get("id")))
    return practical


_PRACTICAL = None


def _practical_extra():
    global _PRACTICAL
    if _PRACTICAL is None:
        path = os.path.join(CACHE, "practical.json")
        _PRACTICAL = (load_json(path) or {}).get("dests", {}) if os.path.exists(path) else {}
    return _PRACTICAL


# ---------------------------------------------------------------- credits

CREDIT_DEFS = {
    "osm": {"name": "OpenStreetMap contributors", "licence": "ODbL 1.0",
            "url": "https://www.openstreetmap.org/copyright"},
    "wikidata": {"name": "Wikidata", "licence": "CC0",
                 "url": "https://www.wikidata.org"},
    "wikivoyage": {"name": "Wikivoyage", "licence": "CC BY-SA 4.0",
                   "url": "https://www.wikivoyage.org"},
    "commons": {"name": "Wikimedia Commons photographers",
                "licence": "per image", "url": "https://commons.wikimedia.org"},
    "opentripmap": {"name": "OpenTripMap", "licence": "CC BY-SA 4.0",
                    "url": "https://opentripmap.io"},
    "eea": {"name": "European Environment Agency", "licence": "CC BY 4.0",
            "url": "https://www.eea.europa.eu"},
    "eurostat": {"name": "JRC / Eurostat", "licence": "CC BY 4.0",
                 "url": "https://ec.europa.eu/eurostat"},
    "carto": {"name": "CARTO basemap, OpenStreetMap data", "licence": "see site",
              "url": "https://carto.com/attributions"},
    "unesco": {"name": "UNESCO World Heritage Centre", "licence": "WHC terms of use",
               "url": "https://whc.unesco.org/en/list/"},
    "power": {"name": "NASA POWER project (climate normals)",
              "licence": "US Government work",
              "url": "https://power.larc.nasa.gov"},
}


def compose_credits(sections, designations=None):
    used = {"carto": "map"}
    if any(d.get("kind", "").startswith("unesco") for d in designations or []):
        used["unesco"] = "designations"
    if (sections.get("when") or {}).get("normals"):
        used["power"] = "climate normals"
    if sections.get("parking") or (sections.get("nearby") or {}).get("trails") \
            or sections.get("around"):
        used["osm"] = "parking, trails, cycling routes"
    if sections.get("highlights"):
        used["opentripmap"] = "highlights"
        used["wikidata"] = "facts"
    if (sections.get("intro") or {}).get("body"):
        used["wikivoyage"] = "description"
    if sections.get("gallery"):
        used["commons"] = "photographs"
    if sections.get("water"):
        used["eea"] = "bathing water"
    if (sections.get("when") or {}).get("crowding"):
        used["eurostat"] = "crowding"
    if sections.get("festivals"):
        used["wikidata"] = "highlights, festivals"
    out = []
    for key, used_for in used.items():
        d = dict(CREDIT_DEFS[key])
        d["key"] = key
        d["used_for"] = used_for
        out.append(d)
    return out


# ---------------------------------------------------------------- context


O_MISSING = Counter()


def o_of(layer, raw):
    """The `o` block of a wire row: copied verbatim from the file when the
    stamp pass wrote it, else (an older file) built by the same function from
    the raw wire row, and counted so the build says so."""
    o = raw.get("o")
    if isinstance(o, dict):
        return o
    O_MISSING[layer] += 1
    return outdoor_row.outdoor_row(layer, raw) or None


def load_layer_index():
    """One GridIndex per feature layer across every country file."""
    index = {}
    O_MISSING.clear()

    def add(layer, cc, rows):
        idx = index.setdefault(layer, GridIndex())
        for r in rows:
            if isinstance(r.get("lat"), (int, float)) and isinstance(
                    r.get("lon"), (int, float)):
                idx.add(r["lat"], r["lon"], r)

    for layer, list_key in (("beaches", "beaches"), ("lakes", "lakes"),
                            ("mountains", "mountains")):
        folder = os.path.join(PUB, layer)
        if not os.path.isdir(folder):
            continue
        for fn in os.listdir(folder):
            if not re.fullmatch(r"[A-Z]{2}\.json", fn):
                continue
            data = load_json(os.path.join(folder, fn), {})
            rows = []
            for f in data.get(list_key, []):
                img = (f.get("images") or [{}])[0]
                # The beaches wire gives `water` as a string ("Excellent");
                # the lakes wire gives a dict. Normalise here so nothing
                # downstream can interpolate a Python repr into a sentence.
                water = f.get("water")
                if isinstance(water, dict):
                    water = water.get("class") or water.get("rating")
                rows.append({
                    "cc": fn[:2], "id": f.get("id"), "name": f.get("name"),
                    "lat": f.get("lat"), "lon": f.get("lon"),
                    "tier": f.get("tier"), "score": f.get("score"),
                    "thumb": direct_commons_url(img.get("u"), 500) if img.get("u") else None,
                    "elev_m": f.get("elev_m") or f.get("ele"),
                    "water": water if isinstance(water, str) else None,
                    "o": o_of(layer, f),
                })
            add(layer, fn[:2], rows)

    folder = os.path.join(PUB, "trails")
    if os.path.isdir(folder):
        for fn in os.listdir(folder):
            if not re.fullmatch(r"[A-Z]{2}\.json", fn):
                continue
            data = load_json(os.path.join(folder, fn), {})
            rows = []
            for t in data.get("trips", []):
                bbox = t.get("bbox") or []
                if len(bbox) != 4:
                    continue
                # A bare route number ("747") is a ref, not a name a reader
                # can do anything with; it has no place in a guide.
                if re.fullmatch(r"[\d\s./-]+", str(t.get("name") or "")):
                    continue
                lat = (bbox[1] + bbox[3]) / 2
                lon = (bbox[0] + bbox[2]) / 2
                img = t.get("img") or {}
                score = t.get("score") if t.get("score") is not None else t.get("rating")
                o = o_of("trails", t)
                rows.append({
                    "cc": fn[:2], "id": str(t.get("id")), "name": t.get("name"),
                    "lat": lat, "lon": lon,
                    "tier": t.get("tier") or (3 if (score or 0) >= 8 else 2),
                    "score": score,
                    "thumb": direct_commons_url(img.get("u"), 500) if img.get("u") else None,
                    "km_len": round((t.get("distance_m") or 0) / 1000, 1) or None,
                    "duration_min": t.get("duration_min"),
                    # The grade the score used (f.g, in `o`); an old wire's
                    # `difficulty` is a different, older ladder (D-1).
                    "difficulty": (o or {}).get("g") or t.get("difficulty"),
                    # T640 (T630-h): the Around strip's four slots.
                    "ascent_m": t.get("ascent_m"),
                    "descent_m": t.get("descent_m"),
                    "sac_scale": t.get("sac_scale"),
                    "o": o,
                })
            for t in data.get("listed", []) or []:
                bbox = t.get("bbox") or []
                name = str(t.get("name") or "").strip()
                if len(bbox) != 4 or not name or re.fullmatch(r"[\d\s./-]+", name):
                    continue
                rows.append({
                    "cc": fn[:2], "id": str(t.get("id")), "name": name,
                    "lat": (bbox[1] + bbox[3]) / 2, "lon": (bbox[0] + bbox[2]) / 2,
                    "tier": 0, "score": None, "thumb": None, "listed": True,
                    "km_len": round((t.get("distance_m") or 0) / 1000, 1) or None,
                    "duration_min": t.get("duration_min"),
                    "difficulty": t.get("difficulty"),
                    "ascent_m": t.get("ascent_m"),
                    "descent_m": t.get("descent_m"),
                    "sac_scale": t.get("sac_scale"),
                    "o": o_of("trails", t),
                })
            add("trails", fn[:2], rows)

    # Cycling: rated routes and the listed coverage, one row each. The wire
    # gives img as a bare URL string from the Commons API (thumb host with
    # tracking params); it is normalised here like every other photograph.
    folder = os.path.join(PUB, "cycling")
    if os.path.isdir(folder):
        for fn in os.listdir(folder):
            if not re.fullmatch(r"[A-Z]{2}\.json", fn):
                continue
            data = load_json(os.path.join(folder, fn), {})
            rows = []
            for listed, key in ((False, "routes"), (True, "listed")):
                for t in data.get(key, []) or []:
                    bbox = t.get("bbox") or []
                    name = str(t.get("name") or "").strip()
                    if len(bbox) != 4 or not name:
                        continue
                    if re.fullmatch(r"[\d\s./-]+", name) or name.startswith("(Projet)"):
                        continue
                    img = t.get("img")
                    if isinstance(img, dict):
                        img = img.get("u")
                    score = t.get("score")
                    row = {
                        "cc": fn[:2], "id": str(t.get("id")), "name": name,
                        "lat": (bbox[1] + bbox[3]) / 2,
                        "lon": (bbox[0] + bbox[2]) / 2,
                        "score": score,
                        "tier": (3 if (score or 0) >= 8 else 2 if (score or 0) >= 6.5
                                 else 1) if score else 0,
                        "thumb": direct_commons_url(img, 500) if img else None,
                        "km_len": t.get("km"),
                        "ascent_m": t.get("asc"),
                        # T640 (T630-h): riding time, the wire's dur.min.
                        "duration_min": (t.get("dur") or {}).get("min"),
                        "o": o_of("cycling", t),
                    }
                    if listed:
                        row["listed"] = True
                    rows.append(row)
            add("cycling", fn[:2], rows)
    if O_MISSING:
        # Loud on purpose: these rows come from an older export, so their `o`
        # was built here from the raw row, and the next export stamps it.
        print(f"WARNING: {sum(O_MISSING.values())} wire rows carry no `o` "
              f"(built in memory): {dict(O_MISSING)}")
    return index


def load_context():
    print("loading wires...")
    app = load_json(os.path.join(PUB, "app_data.json"))
    dests = app["destinations"]
    acts = load_activities_full()  # T1219: from the master, see common.py
    wv = load_json(os.path.join(CACHE, "wikivoyage.json"), {})
    city_intros = load_json(os.path.join(DCACHE, "city_intros.json"), {}) or {}
    llm_intros = load_json(os.path.join(DCACHE, "intros_llm.json"), {}) or {}
    place_intros = load_json(os.path.join(DCACHE, "place_intros.json"), {}) or {}
    place_gallery_store = load_json(
        os.path.join(DCACHE, "place_gallery.json"), {}) or {}
    landmarks = load_json(os.path.join(DCACHE, "landmarks.json"), {}) or {}
    listings = load_json(os.path.join(CACHE, "wikivoyage_listings.json"), {})
    poi_wd = load_json(os.path.join(CACHE, "poi_wikidata.json"), {})
    parking = (load_json(os.path.join(CACHE, "parking_osm.json"), {}) or {}).get(
        "dests", {})
    routes = load_json(os.path.join(CACHE, "trips", "routes.json"), {})
    gonext = routes.get("gonext", {}) if isinstance(routes, dict) else {}

    destinfo = {}
    di_dir = os.path.join(PUB, "destinfo")
    if os.path.isdir(di_dir):
        for fn in os.listdir(di_dir):
            if re.fullmatch(r"[A-Z]{2}\.json", fn):
                d = load_json(os.path.join(di_dir, fn), {})
                destinfo[fn[:2]] = d.get("dests", {})

    trips_by_cc = {}
    tr_dir = os.path.join(PUB, "trips")
    if os.path.isdir(tr_dir):
        for fn in os.listdir(tr_dir):
            if re.fullmatch(r"[A-Z]{2}\.json", fn):
                d = load_json(os.path.join(tr_dir, fn), {})
                trips_by_cc[fn[:2]] = d.get("trips", [])

    dest_index = GridIndex()
    for d in dests.values():
        lat = d.get("city_lat", d.get("lat"))
        lon = d.get("city_lon", d.get("lon"))
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
            dest_index.add(lat, lon, d)

    print("indexing feature layers...")
    layer_index = load_layer_index()

    return {
        "dests": dests, "acts": acts, "wv": wv, "city_intros": city_intros,
        "llm_intros": llm_intros, "place_intros": place_intros,
        "place_gallery": place_gallery_store,
        "landmarks": landmarks, "listings": listings,
        "poi_wd": poi_wd, "parking": parking, "gonext": gonext,
        "destinfo": destinfo, "trips_by_cc": trips_by_cc,
        "dest_index": dest_index, "layer_index": layer_index,
        "routes_attach": load_routes_attach(),
        "routes_line_km": load_routes_line_km(),
        "similar": derive_place_page.Similar(dests),
        "trip_model": _load_trip_model(), "tasl": TaslStore(),
        "meta": app.get("meta", {}),
    }


# ---------------------------------------------------------------- assemble


_IMG_KEYS = {"url", "thumb", "img", "big"}


def fix_image_urls(obj, key=None):
    """Last pass over the assembled body: every Commons address that is a
    redirect (Special:FilePath), on the thumb host, or carrying tracking
    params becomes the one direct upload.wikimedia.org form. Nothing else is
    touched, so a booking link stays a booking link."""
    if isinstance(obj, list):
        return [fix_image_urls(x, key) for x in obj]
    if isinstance(obj, dict):
        return {k: fix_image_urls(v, k) for k, v in obj.items()}
    if isinstance(obj, str) and key in _IMG_KEYS and "wikimedia.org" in obj:
        if ("Special:FilePath" in obj or "thumb.wikimedia.org" in obj
                or "utm_" in obj):
            width = 500 if key == "thumb" else 960
            m = re.search(r"/(\d+)px-", obj)
            if m:
                width = int(m.group(1))
            return direct_commons_url(obj, width)
    return obj


def canonical_hash(body):
    blob = json.dumps(body, sort_keys=True, ensure_ascii=False,
                      separators=(",", ":")).encode("utf-8")
    return "sha256:" + hashlib.sha256(blob).hexdigest()[:24]


def build_one(dest, ctx, refusal_log):
    did = dest["id"]
    items = ctx["acts"].get(did) or []
    refusals = []

    landmarks = ctx["landmarks"].get(did) or []
    wv_rec = ctx["listings"].get(did) if isinstance(ctx["listings"], dict) else None
    listed = {name_tokens(li["name"]) for li in (wv_rec or {}).get("listings", [])
              if li.get("name")}
    highlights, n_merged = resolve_highlights(
        dest, items + landmarks_as_items(landmarks), ctx["poi_wd"],
        listed=listed)
    nearby = join_nearby(dest, ctx["layer_index"])
    for h in highlights:
        if h.get("image"):
            attach_tasl(h["image"], ctx["tasl"], refusals)
            # The same licence gate the gallery now applies. A highlight that
            # loses its picture keeps its name, coordinates and fact, so it
            # still earns its place on the page; an uncredited photograph on it
            # would be the false notice the rule exists to prevent.
            if not h["image"].get("ok_print"):
                h.pop("image")
            elif not image_ok(h["image"]["url"], h["image"].get("w"),
                              h["image"].get("h")):
                h.pop("image")
            else:
                h["image"]["url"] = direct_commons_url(
                    h["image"]["url"], 960, h["image"].get("w"))
    if nearby:
        for rows in nearby.values():
            for f in rows:
                if f.get("thumb"):
                    rec = ctx["tasl"].lookup(f["thumb"])
                    f["thumb_ok_print"] = bool(rec) and licence_verdict(
                        rec.get("licence"), rec.get("author")) == "ok"

    gallery = compose_gallery(
        dest, highlights, nearby, ctx["tasl"], refusals, landmarks=landmarks,
        extras=place_gallery.extras_for(ctx["place_gallery"], dest.get("id")))
    around = compose_around(dest, ctx["layer_index"],
                            (ctx.get("routes_line_km") or {}).get(did))
    cl0 = dest.get("climate") or {}
    intro_facts = {
        "sights": [h["name"] for h in sorted(
            highlights, key=lambda x: -(x.get("rank_score") or 0))[:3]],
        "n_sights": len(highlights),
        "visit_h": (dest.get("place") or {}).get("visit_h"),
        "best_months": cl0.get("best") or [],
        "unesco": any((g.get("kind") or "") == "unesco_whc"
                      for g in dest.get("designations") or []),
    }
    intro = compose_intro(dest, ctx["wv"], ctx["city_intros"], intro_facts,
                          ctx.get("llm_intros"), ctx.get("place_intros"))
    events = (ctx["destinfo"].get(dest.get("iso2"), {}).get(did) or {}).get(
        "events") or []
    research = load_json(os.path.join(
        DCACHE, "research", dossier_file_base(did) + ".json"))
    do = compose_do(dest, items, highlights, nearby, ctx["listings"], events,
                    ctx["poi_wd"], research, landmarks=landmarks)
    trips = compose_trips(dest, ctx)
    parking = compose_parking(dest, ctx["parking"].get(did))
    web_park = parking_web_overlay(dest)
    if web_park:
        parking = parking or {"spots": [], "source": "osm"}
        parking["web"] = web_park

    # Festivals get a section of their own rather than a footnote under the
    # climate strip: "when is it" is the whole reason a reader cares, and a
    # list with no month answers nothing. Undated events are kept but sorted
    # last, and the renderers say "date varies" instead of implying one.
    festivals = []
    for e in sorted((e for e in events or [] if is_festival_ok(e)), key=lambda x: (
            0 if x.get("months") else 1, -(x.get("links") or 0)))[:8]:
        if not e.get("name"):
            continue
        row = {"name": e["name"]}
        if e.get("months"):
            row["months"] = e["months"]
        if e.get("desc"):
            row["what"] = e["desc"]
        if e.get("km") is not None:
            row["km"] = e["km"]
        url = e.get("web") or e.get("wp")
        if url:
            row["url"] = url
        if e.get("links"):
            row["fame"] = e["links"]
        festivals.append(row)

    when = {}
    cl = dest.get("climate") or {}
    if cl.get("m"):
        when["normals"] = cl["m"]
    if cl.get("best"):
        when["best"] = cl["best"]
    crowd = dest.get("crowding") or {}
    if crowd.get("tier") is not None:
        when["crowding"] = {k: crowd[k] for k in ("tier", "label", "year")
                            if crowd.get(k) is not None}
    water = None
    bw = dest.get("bathing_water") or {}
    if bw.get("rating"):
        water = {k: bw[k] for k in ("rating", "excellent_pct", "n_sites",
                                    "nearest", "year") if bw.get(k) is not None}
    bans = derive_practical.water_bans(did)       # T641: OSM swimming=no near the destination
    if bans:
        water = {**(water or {}), "bans": bans}

    # D2: the verdict, shown honestly - the score, its parts, its
    # confidence, and where the place stands in its country. The earlier
    # brief hid the rating from this page; PLAN.md D2 reverses that call.
    r = dest.get("rating") or {}
    verdict = None
    if r.get("score") is not None:
        verdict = {k: r[k] for k in
                   ("score", "tier", "label", "hidden_gem", "confidence",
                    "inputs_present", "components") if r.get(k) is not None}
        # The rating writer puts its own names on the served copy; the wire and
        # these pages say depth and recognition (T763, sync-data.mjs renames too).
        if verdict.get("components"):
            verdict["components"] = part_names(verdict["components"])
        for k in ("country_rank", "country_n", "country_top_pct",
                  "country_tied", "country_badge",
                  "country_percentile", "class_percentile"):
            if dest.get(k) is not None:
                verdict[k] = dest[k]

    # D3: where to sleep - the neighbourhood prices, cheapest first, plus the
    # annual bed prices per tier (schema v18, T534). The 12-month curve lives
    # in the stays wire, which the app fetches per country.
    ac = dest.get("accommodation") or {}
    sleep = {}
    if ac.get("neighbourhoods"):
        sleep["neighbourhoods"] = sorted(
            ac["neighbourhoods"],
            key=lambda n: n.get("night_eur") if n.get("night_eur") is not None else 1e9,
        )[:8]
        # T911: what each one suits, from the placeholder harvest file.
        sleep["neighbourhoods"] = derive_place_page.neighbourhood_suits(
            did, sleep["neighbourhoods"])
    for k in ("beds", "q", "captured"):
        if ac.get(k):
            sleep[k] = ac[k]

    # D7: the members B1 attached, passed through for the parent page.
    members = [{k: m[k] for k in ("name", "lat", "lon", "desc", "wiki",
                                  "visit_h") if m.get(k) is not None}
               for m in dest.get("members") or []] or None

    sections = {
        "verdict": verdict,
        "sleep": sleep or None,
        "members": members,
        "gallery": gallery or None,
        "intro": intro,
        "highlights": highlights or None,
        "do": do or None,
        "nearby": nearby,
        "around": around,
        # ROUTES.md R6: measured in the lab to the nearest point on the line,
        # and named for the path rather than the stage.
        "routes": (ctx.get("routes_attach") or {}).get(did),
        "trips": trips,
        "when": when or None,
        "festivals": festivals or None,
        "water": water,
        "parking": parking,
        "practical": compose_practical(dest),
    }
    # T911: the redesigned place page's blocks, each absent without data.
    sections["essentials"] = derive_place_page.essentials(
        dest, (sections["practical"] or {}).get("emergency"))
    sections["eat"] = derive_place_page.eat(dest)
    sections["walk"] = derive_place_page.walk(dest, highlights)
    sections["similar"] = ctx["similar"].of(dest) if ctx.get("similar") else None
    sections["access"] = derive_place_page.access(did)
    tips = compose_tips(dest, sections)
    if tips:
        sections["tips"] = tips
    sections = {k: v for k, v in sections.items() if v}
    # Designations, ordered by weight: a World Heritage listing is a reason to
    # come, a market-town charter is a footnote. Capped so the place block
    # stays a header, not a trophy cabinet.
    DESIG_RANK = {"unesco_whc": 0, "national_park": 1, "beautiful_village": 2,
                  "heritage_town": 3, "capital_of_culture": 4,
                  "unesco_tentative": 5, "spa_town": 6, "market_town": 7}
    desigs = sorted((dest.get("designations") or []),
                    key=lambda g: DESIG_RANK.get(g.get("kind"), 9))[:3]
    desigs = [{"kind": g.get("kind"), "name": g.get("name")}
              for g in desigs if g.get("kind")]
    sections["credits"] = compose_credits(sections, desigs)

    body = {
        "id": did,
        "slug": (ctx.get("slugs") or {}).get(did) or base_slug(dest),
        "schema": SCHEMA,
        "place": {
            "name": dest.get("city"), "country": dest.get("country"),
            "iso2": dest.get("iso2"),
            "class": (dest.get("place") or {}).get("class"),
            "lat": dest.get("city_lat", dest["lat"]),
            "lon": dest.get("city_lon", dest["lon"]),
            "visit_h": (dest.get("place") or {}).get("visit_h"),
            "categories": dest.get("categories") or [],
            **({"designations": desigs} if desigs else {}),
        },
        **sections,
    }
    body = sanitize_strings(fix_image_urls(body))
    body["content_hash"] = canonical_hash(
        {k: v for k, v in body.items() if k != "content_hash"})
    if refusals:
        refusal_log[did] = refusals
    stats = {
        "gallery": len(gallery or []),
        "gallery_print": sum(1 for g in gallery or [] if g.get("ok_print")),
        "highlights": len(highlights or []),
        "merged": n_merged,
        "do": len(do or []),
        "trips": len(trips or []) if trips else 0,
        "nearby": sum(len(v) for v in (nearby or {}).values()),
        "essentials": int("essentials" in body),
        "eat": int("eat" in body),
        "walk": int("walk" in body),
        "similar": int("similar" in body),
        "access": int("access" in body),
    }
    return body, stats


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cc")
    ap.add_argument("--only")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--limit", type=int)
    args = ap.parse_args()
    if not (args.cc or args.only or args.all):
        ap.error("pass --cc, --only or --all")

    ctx = load_context()
    dests = ctx["dests"]
    ctx["slugs"] = resolve_slugs(dests)
    todo = []
    for did, d in dests.items():
        if args.only and did != args.only:
            continue
        if args.cc and d.get("iso2") != args.cc.upper():
            continue
        todo.append(d)
    if args.limit:
        todo = todo[: args.limit]
    print(f"building {len(todo)} dossiers...")

    os.makedirs(OUT_DIR, exist_ok=True)
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    refusal_log = {}
    index_path = os.path.join(OUT_DIR, "index.json")
    index = load_json(index_path, {}) or {}
    entries = index.get("dests", {})
    agg = Counter()
    for i, d in enumerate(todo):
        body, stats = build_one(d, ctx, refusal_log)
        base = dossier_file_base(d["id"])
        prev = entries.get(d["id"])
        if not prev or prev.get("h") != body["content_hash"]:
            body["built_at"] = now
            atomic_write_json(os.path.join(OUT_DIR, base + ".json"), body)
            entries[d["id"]] = {"f": base, "h": body["content_hash"]}
            agg["written"] += 1
        for k, v in stats.items():
            agg[k] += v
        agg["n"] += 1
        if (i + 1) % 200 == 0:
            print(f"  {i + 1}/{len(todo)}")

    atomic_write_json(index_path, {
        "generated_at": now, "schema": SCHEMA, "n": len(entries),
        "dests": entries,
    }, indent=0)
    os.makedirs(REPORTS, exist_ok=True)
    atomic_write_json(os.path.join(REPORTS, "dossier_build.json"), {
        "generated_at": now,
        "built": agg["n"], "written": agg["written"],
        "avg_gallery": round(agg["gallery"] / max(agg["n"], 1), 2),
        "avg_gallery_print": round(agg["gallery_print"] / max(agg["n"], 1), 2),
        "avg_highlights": round(agg["highlights"] / max(agg["n"], 1), 2),
        "merged_duplicates": agg["merged"],
        "avg_do": round(agg["do"] / max(agg["n"], 1), 2),
        "n_with_licence_refusals": len(refusal_log),
        "n_place_page": {k: agg[k] for k in ("essentials", "eat", "walk",
                                             "similar", "access")},
        "refusals_sample": dict(list(refusal_log.items())[:20]),
    }, indent=1)
    print(f"done: {agg['n']} built, {agg['written']} written, "
          f"{agg['merged']} duplicate highlights merged, "
          f"avg gallery {agg['gallery'] / max(agg['n'], 1):.1f} "
          f"(print-clean {agg['gallery_print'] / max(agg['n'], 1):.1f})")


if __name__ == "__main__":
    main()
