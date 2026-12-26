"""Export approved trailslab content into the app as produced works.

Tier: Scheduled (run_pipeline task trails_rate)

The lab (tools/trailslab, port 5433) is the content store; the app ships
static JSON like every other layer. This is the bridge, and the last gate in
the chain: a human approves in the review UI, the export promotes approved to
published and writes the wire files, regression.py polices what is out there.

    draft -> needs_review -> approved -> published        (rejected leaves)
             validate.py     review UI    THIS SCRIPT

Why the promotion happens here and not on the Approve button: approved means
"a person cleared this", published means "this is live in the app". Keeping
them apart is what lets the review queue run ahead of a release, and what
lets regression.py demote live content back to the queue without a curator's
decision being rewritten. Both ledger halves get a row per promotion, the
same convention regression.py uses in the other direction.

What ships, and why it is not a database:

  {country}.json   one file per country, published trips only, each with the
                   fields a list or a map overlay needs plus a Douglas-Peucker
                   simplified 2D line. Selected, scored, described and
                   human-approved: a produced work, not an extract.
  trip/{id}.json   full-resolution 3D geometry, the full description, the DEM
                   profile and the stop list, one file per trip, fetched on
                   demand when a trip is opened.
  index.json       which countries have content, with counts.

ODbL matters here. The trips table IS a derived database, so shipping it in
bulk would carry share-alike onto anything built from it. Publishing selected
finished items instead keeps this in produced-work territory, and every item
carries its own attribution_text and source so the credit travels with the
content rather than living only in the footer.

A country with nothing published still gets a file with an empty trips array.
That is deliberate: under public/ a missing JSON is served as the SPA index
with status 200, so "no file" reaches the app as HTML that parses as neither
JSON nor an error. An empty file says "nothing here yet" in one hop.

Usage, from the repo root (DB must be up):
    python pipeline/trails/export_wire.py
    python pipeline/trails/export_wire.py --dry-run --verbose
    python pipeline/trails/export_wire.py --countries CH --tolerance 10
    python pipeline/trails/export_wire.py --no-promote      # already-live only
"""

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))

from db import connect  # noqa: E402  (also puts pipeline/ on sys.path)
from validate import PILOT_COUNTRIES  # noqa: E402
import export_gate  # noqa: E402  (D7: refuses before anything is written)
import nature_tiers  # noqa: E402  (T761: v5, computed before the first file)
import route_schema  # noqa: E402  (ROUTES.md R1: the route-layer keys)
import names  # noqa: E402  (T1092: display names on the wire)
import way_back  # noqa: E402  (T1185: the way back, D24)
import treks  # noqa: E402  (T1184: multi-stage treks, D24)

# The lake layer's card-shape helpers, loaded by path as the beach, peak and
# trip layers load them. The frame here is the 9/4 .places-tcard strip.
import importlib.util  # noqa: E402

_LAKE_IMAGES = ROOT / "pipeline" / "lakes" / "lake_images.py"
if "carta_lake_images" in sys.modules:
    lake_images = sys.modules["carta_lake_images"]
else:
    _lake_spec = importlib.util.spec_from_file_location("carta_lake_images",
                                                        _LAKE_IMAGES)
    lake_images = importlib.util.module_from_spec(_lake_spec)
    sys.modules["carta_lake_images"] = lake_images
    _lake_spec.loader.exec_module(lake_images)

TRAIL_CARD_AR = 9 / 4

# Photographs the card must never lead with, from the audit in
# continent-app/scripts/audit-trail-photos.mjs. Every one is a real photograph
# taken at the trail of something that is not the trail: a trailhead sign, a
# waymark on a post, the car park, a locomotive passing the route, or a
# stitched panorama that arrives in a 9/4 card as a sliver of its middle.
#
# Keyed on the COMMONS FILE, not the trail id the audit also records. The same
# signboard is filed against several stages of the same long route, so an
# id-keyed drop would take it off one card and leave it on the next; a file
# that is not a view of a walk is not a view of any walk.
#
# Read at export time rather than applied to the wire by hand, because the
# wire is generated and a hand edit there is erased by the next export. A
# missing patch is not an error: the file is a refinement, and an export on a
# machine that has not run the audit should still produce a wire.
PHOTO_PATCH = ROOT / "data" / "reports" / "trail_photo_patch.json"


def _rejected_files():
    """Commons file names the audit rejected, unquoted for comparison."""
    try:
        with open(PHOTO_PATCH, encoding="utf-8") as fh:
            patch = json.load(fh)
    except FileNotFoundError:
        return set()
    except (OSError, ValueError) as err:
        print(f"  ! trail photo patch unreadable, keeping every photo: {err}")
        return set()
    return {unquote(row["file"]) for row in patch.get("drop", []) if row.get("file")}


REJECTED_PHOTOS = _rejected_files()


def _file_of(url):
    """The Commons file a URL points at, thumb or original alike.

    Thumb URLs repeat the name twice (.../thumb/5/56/N.jpg/960px-N.jpg); the
    stable identity is the segment before the px- variant. Mirrors
    file_title() in pipeline/images/checks.py and fileTitle() in the audit."""
    parts = [p for p in urlsplit(str(url or "")).path.split("/") if p]
    if not parts:
        return ""
    if "thumb" in parts:
        i = parts.index("thumb")
        if len(parts) >= i + 4:
            return unquote(parts[i + 3])
    return unquote(parts[-1])


def card_images(trip):
    """The trip's ranked photographs, with a card-shaped one leading.

    Rank order is preserved for everything else, and no picture is dropped:
    this only decides which of them the card crops.

    Rejected files are held back from the LEAD only. They stay in the gallery
    on the detail page, where a photograph of the waymark is a useful thing to
    have seen before you go looking for it, and where nothing is cropped. If
    every ranked photograph is rejected the trip leads with none, and
    TrailPicture in DestinationsTab.jsx draws the route's own geometry
    instead: a drawn line tells a walker the shape of the walk, which a
    picture of a signpost does not."""
    rows = list(trip.get("images") or [])
    if REJECTED_PHOTOS:
        keep = [i for i in rows if _file_of(i.get("u")) not in REJECTED_PHOTOS]
        rows = keep
    return lake_images.lead_by_fit(rows,
                                   lambda i: (i.get("w"), i.get("h")),
                                   frame_ar=TRAIL_CARD_AR)

OUT_DIR = ROOT / "continent-app" / "public" / "trails"
REVIEWS_DDL = ROOT / "tools" / "trailslab" / "initdb" / "04_trip_reviews.sql"

# Who the ledger says published this. Machine name on purpose, so a curator
# reading a trip's history can tell an export from their own Approve click.
REVIEWER = "pipeline:trails_export"

# Douglas-Peucker tolerance in metres, applied in EPSG:3035 so it means the
# same thing from Marseille to Tromso.
#
# 20 m was right when a country shipped 13 routes. At 150 it is not: France
# carried 44 routes in 692 KB, so the same tolerance over a full list would
# make the browser fetch well over 2 MB before it can draw a single card.
#
# The line in the country file is a PLACEHOLDER. It exists so the trail page
# can sketch the route in the moment between the card being tapped and
# trip/{id}.json arriving, after which the full-resolution geometry replaces
# it and is what the map, the GPX and the follow maths all use. 90 m is
# invisible at the zoom where a whole route fits the screen and cuts the
# country files by roughly four fifths.
SIMPLIFY_M = 90.0

# Wire coordinate precision. 5 decimals is about 1.1 m of longitude at the
# equator and less further north: below the simplification tolerance, so it
# costs nothing and roughly halves the file.
WIRE_DECIMALS = 5
FULL_DECIMALS = 6

# Elevation fields worth shipping. The rest of the jsonb (geom_md5, nodata
# fractions, coast fixes) is sampling bookkeeping the app has no use for.
ELEVATION_KEYS = ("profile", "step_m", "ele_min_m", "ele_max_m",
                  "max_grade_pct", "duration_rule", "source",
                  # ROUTES.md R4: where the line starts and ends, and how
                  # much of it is steep, measured over 90 m spans.
                  "ele_start_m", "ele_end_m", "steep10_pct", "steep15_pct")


# ---------------------------------------------------------------------------
# Reads
# ---------------------------------------------------------------------------

# Simplify in a metric CRS, then come back to WGS84 and drop Z for the wire:
# the list and the map overlay never use the third ordinate, and carrying it
# would add a third of the bytes. ST_SimplifyPreserveTopology is Douglas-
# Peucker with the guarantee that no line collapses to nothing, which plain
# ST_Simplify does not give on a switchback tighter than the tolerance.
# ST_Multi on both: simplifying a single-part route hands back a LineString,
# and a wire whose geometry type depends on how many parts a trail happens to
# have would make every consumer branch. Always MultiLineString.
# Publishes the REPAIRED geometry when there is a fresh accepted one, which is
# how a route whose relation had a seven metre break ships as the continuous
# line it is on the ground. `eff` resolves that once and every geometry
# expression below reads it, so the extent, the placeholder line, the
# full-resolution line and the point count can never disagree about which
# geometry this trip is.
TRIPS_SQL = """
    SELECT t.id, t.country, t.category::text, t.title, t.description_md,
           t.distance_m, t.ascent_m, t.descent_m, t.duration_min,
           t.difficulty, t.sac_scale, t.network,
           t.source, t.license, t.attribution_text,
           t.quality_score, t.status::text, t.updated_at,
           t.raw_tags, t.elevation,
           t.rating, t.rating_parts, t.is_loop, t.loop_source, t.highlights,
           t.tier, t.rg, t.nuts3, t.region_crosses, t.derived_route,
           t.member_way_ids,
           t.grade, t.grade_src, t.grade_parts,
           t.route_type, t.route_type_src,
           t.highlight_kinds, t.suitability, t.surface, t.season,
           t.waymark_ref, t.publisher, t.passes,
           t.portal_ok, t.portal_source,
           t.family_key, t.family_name, t.family_size,
           t.source_ref, t.way_tags, t.gap_info,
           t.hierarchy, t.hierarchy_src, t.parent_refs,
           t.stage_index, t.stage_count, t.co_located,
           t.stage_of, t.top_of,
           eff.info AS repair_info,
           {transit_col} AS transit,
           {transit_end_col} AS transit_end,
           ST_NPoints(eff.geom) AS n_full,
           ST_XMin(eff.geom), ST_YMin(eff.geom),
           ST_XMax(eff.geom), ST_YMax(eff.geom),
           ST_AsGeoJSON(
               ST_Multi(ST_Force2D(ST_Transform(ST_SimplifyPreserveTopology(
                   ST_Transform(eff.geom, 3035), %(tol)s), 4326))),
               %(wire_dp)s) AS wire_geom,
           ST_AsGeoJSON(ST_Multi(eff.geom), %(full_dp)s) AS full_geom
    FROM trips t
    CROSS JOIN LATERAL (
        SELECT COALESCE(r.geom, t.geom) AS geom, r.repair_info AS info
        FROM (SELECT 1) one
        LEFT JOIN trip_repairs r
          ON r.trip_id = t.id AND r.repaired
         AND r.repair_info->>'source_geom_md5'
             = md5(ST_AsBinary(ST_Force2D(t.geom)))
    ) eff
    WHERE t.status::text = ANY(%(statuses)s)
      AND (%(countries)s::text[] IS NULL OR t.country = ANY(%(countries)s))
    ORDER BY t.country, t.category, t.rating DESC NULLS LAST,
             t.quality_score DESC NULLS LAST, t.id
"""

TRIP_COLS = ("id", "country", "category", "title", "description",
             "distance_m", "ascent_m", "descent_m", "duration_min",
             "difficulty", "sac_scale", "network",
             "source", "license", "attribution_text",
             "quality", "status", "updated_at", "raw_tags", "elevation",
             "rating", "rating_parts", "is_loop", "loop_source", "highlights",
             "tier", "rg", "nuts3", "region_crosses", "derived_route",
             "member_way_ids",
             "grade", "grade_src", "grade_parts",
             "route_type", "route_type_src",
             "highlight_kinds", "suitability", "surface", "season",
             "waymark_ref", "publisher", "passes",
             "portal_ok", "portal_source",
             "family_key", "family_name", "family_size",
             "source_ref", "way_tags", "gap_info",
             "hierarchy", "hierarchy_src", "parent_refs",
             "stage_index", "stage_count", "co_located",
             "stage_of", "top_of",
             "repair_info", "transit", "transit_end",
             "n_full", "xmin", "ymin", "xmax", "ymax",
             "wire_geom", "full_geom")


# T641: can a walker reach the start by rail, bus or ferry. The flags come from
# transit_stops (transit_stops.py: station and bus_station as before, plus
# ferry terminals and bus stops) within TRANSIT_M of the start of the line.
# Written as a subquery so the table is only needed when it exists; a database
# without it (or an old one without the new kinds) yields NULL and the wire
# carries no `transit` key, as before.
TRANSIT_M = 500
# D24 (2026-12-05): the geography cast below cannot use the GiST index on
# transit_stops.geom, so each lookup compared the point with every stop in the
# country (4.45 million bus stops on the box): 2.6 s a trail end in Germany,
# a whole export over 11 hours. The bounding box on the plain geometry uses the
# index first; 0.02 degrees holds 500 m of longitude up to 76 N (Europe ends
# at 71 N), and the exact ST_DWithin still decides. Same flags, about 0.03 s.
TRANSIT_BOX_DEG = 0.02
TRANSIT_COL = """(
        SELECT jsonb_object_agg(q.k, true) FROM (
            SELECT DISTINCT CASE s.kind
                       WHEN 'station' THEN 'rail'
                       WHEN 'bus_station' THEN 'bus'
                       WHEN 'bus_stop' THEN 'bus'
                       WHEN 'ferry' THEN 'ferry' END AS k
            FROM transit_stops s
            WHERE s.country = t.country
              AND s.geom && ST_Expand(ST_StartPoint(ST_GeometryN(eff.geom, 1)),
                                      %(transit_box)s)
              AND ST_DWithin(s.geom::geography,
                             ST_StartPoint(ST_GeometryN(eff.geom, 1))::geography,
                             %(transit_m)s)
        ) q WHERE q.k IS NOT NULL)"""


# T1185: the same lookup at the END of the line, for the way back. An empty
# object means looked up and nothing found; NULL means no transit table.
TRANSIT_END_COL = "COALESCE(" + TRANSIT_COL.replace(
    "ST_StartPoint(ST_GeometryN(eff.geom, 1))",
    "ST_EndPoint(ST_GeometryN(eff.geom, ST_NumGeometries(eff.geom)))"
) + ", '{}'::jsonb)"


def fetch_trips(conn, statuses, countries, tolerance):
    with conn.cursor() as cur:
        cur.execute("SELECT to_regclass('transit_stops') IS NOT NULL")
        has_transit = bool(cur.fetchone()[0])
        sql = TRIPS_SQL.replace("{transit_col}", TRANSIT_COL if has_transit else "NULL::jsonb")
        sql = sql.replace("{transit_end_col}",
                          TRANSIT_END_COL if has_transit else "NULL::jsonb")
        cur.execute(sql, {
            "transit_m": TRANSIT_M,
            "transit_box": TRANSIT_BOX_DEG,
            "tol": tolerance,
            "wire_dp": WIRE_DECIMALS,
            "full_dp": FULL_DECIMALS,
            "statuses": list(statuses),
            "countries": list(countries) or None,
        })
        return [dict(zip(TRIP_COLS, r)) for r in cur.fetchall()]


def published_ids(conn):
    """Every published trip in the lab, whatever country this run covers."""
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM trips WHERE status = 'published'::trip_status")
        return {r[0] for r in cur.fetchall()}


COMMONS_CREDIT = ("Photographs from Wikimedia Commons, "
                  "per-file licences on record")

# Commons' Artist field is free-form wikitext, and a good number of uploads
# put the licence there instead of a name: "This file is available under the
# Creative Commons ...". Printed as an author under a photograph that reads
# as nonsense, and worse, it looks like we mangled the credit. When the field
# is not a name we ship no author and let the licence line stand alone, which
# is what the licence actually requires when no author is asserted.
NOT_A_NAME_RE = re.compile(
    r"^\s*(this file|the (copyright|original)|available under|licen[cs]ed?|"
    r"creative commons|public domain|unknown|no machine[- ]readable)", re.I)
LICENCE_BLURB_RE = re.compile(
    r"available under|creative commons attribution|gnu free documentation",
    re.I)


def clean_author(raw):
    """The photographer's name, or None when the field is not one."""
    text = " ".join(str(raw or "").split())
    if not text or len(text) > 120:
        return None
    if NOT_A_NAME_RE.match(text) or LICENCE_BLURB_RE.search(text):
        return None
    return text


# The MediaWiki imageinfo API appends its own campaign tracking to every
# thumbnail URL it hands back ("?utm_source=commons.wikimedia.org&
# utm_campaign=imageinfo&..."). It is theirs, not ours, it says nothing about
# the file, and shipping it puts a tracking query string in front of every
# reader. The bare thumbnail URL serves the identical image.
UTM_RE = re.compile(r"[?&]utm_[^&]*")


def clean_url(url):
    if not url:
        return url
    cleaned = UTM_RE.sub("", str(url))
    # Removing the first parameter can leave a dangling separator.
    return cleaned.replace("?&", "?").rstrip("?&")


def fetch_images(conn, ids):
    """Ranked photographs per trip, hero first.

    Only rows the photo pass ranked: the citytrip layer stores unranked
    candidates in the same table and those are borrowed city pictures, which
    is exactly what this layer exists to stop showing on a trail."""
    if not ids:
        return {}
    out = defaultdict(list)
    with conn.cursor() as cur:
        cur.execute("""
            SELECT subject_id, rank, url, title, author, license, license_url,
                   source_url, width, height, caption, along_m
            FROM images
            WHERE subject_type = 'trip' AND subject_id = ANY(%s)
              AND rank IS NOT NULL
            ORDER BY subject_id, rank""", (ids,))
        for (tid, rank, url, title, author, lic, lic_url, page, w, h,
             caption, along_m) in cur.fetchall():
            out[tid].append({
                "u": clean_url(url), "w": w, "h": h, "rank": rank,
                "title": (title or "").replace("File:", ""),
                "author": clean_author(author), "license": lic,
                "license_url": lic_url or None, "page": page,
                "caption": caption or None, "along_m": along_m,
            })
    return out


# The credit gate, the same one beaches, lakes, mountains and cycling apply
# (pipeline/photos/credit.owes_credit). A photograph whose licence owes a name
# and which carries none reaches neither the card nor the gallery: "CC BY-SA
# 3.0" printed with nobody named is the notice kept and the credit removed.
# The trails export shipped 102 such photographs before T280 (row T269-f).
#
# The author is tested AFTER clean_author(), so an Artist field that is only a
# licence blurb counts as no author, which is what a reader would have seen.
# It recovers by itself: a name that turns up on Commons later brings the
# photograph back at the next export. A trip that loses every photograph falls
# back to its drawn route (TrailPicture), as it does when every one is rejected.
sys.path.insert(0, str(ROOT / "pipeline" / "photos"))
from credit import owes_credit  # noqa: E402


from photo_licence import reusable  # noqa: E402
from takedown import is_taken_down  # noqa: E402
import grades  # noqa: E402


def credited(rows):
    """The photographs of one trip that we can lawfully credit, in order.

    Four gates, all must pass: the licence allows reuse with credit (CC0, CC BY,
    CC BY-SA, public domain: photo_licence.reusable, T1093), a licence that
    owes a name has one (credit.owes_credit, T280), the photo audit has not
    rejected the file (REJECTED_PHOTOS, 2.2a: the gallery loses a waymark
    photo too, which is the audit's call) and the takedown ledger does not
    name it (T449-a: a takedown must survive every re-export)."""
    return [r for r in rows
            if reusable(r.get("license")) and not owes_credit(r)
            and _file_of(r.get("u")) not in REJECTED_PHOTOS
            and not is_taken_down(r.get("u"))]


def card_img(hero):
    """The card's one picture, with the credit it owes riding along (T1093).

    Short keys like the beach and lake rows: by (photographer, absent on a
    public domain file), lic (the licence), licUrl, page (the Commons file
    page). The detail file keeps the long names; the app maps both."""
    out = {"u": hero["u"], "w": hero["w"], "h": hero["h"],
           "lic": hero.get("license")}
    if hero.get("author"):
        out["by"] = hero["author"]
    if hero.get("license_url"):
        out["licUrl"] = hero["license_url"]
    if hero.get("page"):
        out["page"] = hero["page"]
    return out


def fetch_stops(conn, ids):
    """Ordered stops per trip. poi_ref points at the app's own catalogue, so
    the app resolves names and images from data it already has; leg_* says how
    you reach this stop from the previous one."""
    if not ids:
        return {}
    out = defaultdict(list)
    with conn.cursor() as cur:
        cur.execute("""
            SELECT trip_id, seq, poi_ref, dwell_min, leg_mode, leg_duration_min
            FROM trip_stops WHERE trip_id = ANY(%s)
            ORDER BY trip_id, seq""", (ids,))
        for trip_id, seq, poi_ref, dwell, mode, leg_min in cur.fetchall():
            out[trip_id].append({"seq": seq, "poi_ref": poi_ref,
                                 "dwell_min": dwell, "leg_mode": mode,
                                 "leg_duration_min": leg_min})
    return out


# ---------------------------------------------------------------------------
# Promotion (approved -> published)
# ---------------------------------------------------------------------------

INSERT_CHECK_SQL = """
    INSERT INTO validation_runs
        (subject_type, subject_id, check_name, passed, score, details)
    VALUES ('trip', %s, 'published', true, %s, %s)
"""

INSERT_REVIEW_SQL = """
    INSERT INTO trip_reviews
        (trip_id, action, reviewer, note, prev_status, new_status, quality_score)
    VALUES (%s, 'publish', %s, %s, 'approved'::trip_status,
            'published'::trip_status, %s)
"""


def promote(conn, rows, tolerance):
    """Move approved trips to published and write both ledger halves. The
    UPDATE re-checks the status it read, so a curator who reopened the trip
    between the read and this write is never overwritten. The caller commits,
    once its last gate has let the new set through."""
    moved = []
    with conn.cursor() as cur:
        for r in rows:
            cur.execute("UPDATE trips SET status = 'published'::trip_status "
                        "WHERE id = %s AND status = 'approved'::trip_status",
                        (r["id"],))
            if not cur.rowcount:            # status changed under us
                r["skipped"] = "status changed during the run"
                continue
            r["status"] = "published"
            moved.append(r)
            note = (f"exported to continent-app/public/trails/{r['country']}.json "
                    f"({r['category']}, {r['n_wire']} of {r['n_full']} points "
                    f"at {tolerance:g} m)")
            cur.execute(INSERT_CHECK_SQL, (r["id"], r["quality"], Jsonb({
                "country": r["country"],
                "category": r["category"],
                "wire_file": f"{r['country']}.json",
                "detail_file": f"trip/{r['id']}.json",
                "simplify_m": tolerance,
                "points": {"full": r["n_full"], "wire": r["n_wire"]},
            })))
            cur.execute(INSERT_REVIEW_SQL, (r["id"], REVIEWER, note, r["quality"]))
    return moved


# ---------------------------------------------------------------------------
# Shaping
# ---------------------------------------------------------------------------

def summary_of(description):
    """The lead of a generated description: describe.py writes two summary
    sentences, then a blank line, then one paragraph of detail. The list and
    the map popup want the lead; the detail file carries the whole thing."""
    if not description:
        return None
    lead = description.strip().split("\n\n", 1)[0]
    return re.sub(r"\s+", " ", lead).strip() or None


# T1201 (T1179-f): the retired describe.py lead ("... is a walking route in
# GB. This easy path covers 7.2 km ...", "Based on its distance and ascent")
# says "easy" over 1,949 m of climb and is English in every language, so it
# no longer reaches a walk's card or the planner rail. The same marks as the
# app's looksTemplated (continent-app/src/lib/trailStory.js), which stays as
# the guard for wires exported before this. City days keep theirs: their lead
# comes from compose_citytrips.py and the app reads it as such.
RETIRED_LEAD = re.compile(
    r"DIN 33466|hiking time rule|waymarked hiking (?:route|network|path)"
    r"|derived from|based on (?:the|its) distance|from the distance and ascent"
    r"|covers a distance of|spanning [\d.]+ km|covering [\d.]+ km"
    r"|is an? (?:[\d.]+ km )?(?:walking|hiking) (?:route|path|trail)"
    r"|this (?:easy|moderate|difficult|hard|challenging) (?:path|trail|route|walk)"
    r"|features \d+ m of ascent|walking route measuring",
    re.I)


# The T1179 summaries of the top band (data/trails/summaries.json, built by
# pipeline/trails/summaries.py from the wire's own facts). Owner decision
# T1179-a (2026-11-12): ship the English `text` as the row's `summary`, so the
# trail page and the planner print it in every language until the app renders
# `parts` through t().
SUMMARIES = ROOT / "data" / "trails" / "summaries.json"
_t1179 = None


def t1179_summaries():
    """{trail id as str: (English text, lead part)}, read once; empty when the
    file is absent."""
    global _t1179
    if _t1179 is None:
        try:
            items = json.loads(SUMMARIES.read_text(encoding="utf-8")).get("items") or {}
        except (OSError, ValueError):
            items = {}
        _t1179 = {}
        for k, v in items.items():
            if isinstance(v, dict) and v.get("text"):
                lead = next((p for p in v.get("parts") or [] if p.get("c") == "lead"), {})
                _t1179[str(k)] = (v["text"], lead)
    return _t1179


def _km_text(distance_m):
    """The figure summaries.py prints: 16419 -> "16.4", 5000 -> "5"."""
    return f"{float(distance_m) / 1000:.1f}".removesuffix(".0")


def summary_still_true(t, lead):
    """Whether a T1179 summary's numbers still match the row being exported.
    The sidecar is built from the previous wire, so a trail whose length,
    climb or walking time moved since then must not ship the old figures
    (honest numbers): the export falls back to the lead instead."""
    if not lead or "km" not in lead:
        return False
    if not t.get("distance_m") or _km_text(t["distance_m"]) != str(lead["km"]):
        return False
    if lead.get("minutes") is not None:
        if not t.get("duration_min") or int(round(float(t["duration_min"]))) != int(lead["minutes"]):
            return False
    if lead.get("climb_m") is not None:
        up = t.get("ascent_m")
        if up is None or abs(float(up) - float(lead["climb_m"])) > max(10.0, 0.02 * float(lead["climb_m"])):
            return False
    return True


def wire_summary(t):
    """The `summary` a country row carries: the T1179 summary when the trail
    has one and its numbers still match the row, else the lead, except a
    retired describe.py lead on a walk, which ships as None (T1201)."""
    own = t1179_summaries().get(str(t.get("id")))
    if own and summary_still_true(t, own[1]):
        return own[0]
    lead = summary_of(t.get("description"))
    if lead and t.get("category") != "citytrip" and RETIRED_LEAD.search(lead):
        return None
    # 2.3: a lead that calls the walk easy beside a hard or worse grade is
    # dropped. Narrow on purpose (grades.lead_contradicts): "moderate" on a
    # hard row is a judgement, and true text is not worth losing.
    if lead and t.get("category") != "citytrip" \
            and grades.lead_contradicts(lead, wire_difficulty(t)):
        return None
    return lead


def difficulty_mismatches(items):
    """Ids of wire rows whose `difficulty` differs from their own `f.g`
    (2.3). Rows with no `f` (unrated) are skipped: there is no grade to differ
    from. wire_difficulty returns the grade, so a non-empty list means a code
    path set the two apart."""
    return [i["id"] for i in items
            if (i.get("f") or {}).get("g") and i.get("difficulty") != i["f"]["g"]]


def anchor_of(raw_tags):
    """Which catalogue destination a daytrip or citytrip hangs off, so the app
    can shelve it under that city without geocoding the line."""
    tags = raw_tags or {}
    dest, city = tags.get("anchor_dest"), tags.get("anchor_city")
    if not dest and not city:
        return None
    out = {"dest": dest, "city": city}
    centre = tags.get("anchor_centre") or {}
    if centre.get("lat") is not None and centre.get("lon") is not None:
        out["lat"], out["lon"] = centre["lat"], centre["lon"]
    return out


def elevation_of(raw):
    """The DEM profile, minus the sampling bookkeeping."""
    if not raw or raw.get("status") != "ok":
        return None
    return {k: raw[k] for k in ELEVATION_KEYS if raw.get(k) is not None}


# How many reasons a card carries. The list shows one or two; the page
# shows the lot, and it reads them from the detail file.
WIRE_REASONS = 3


def reasons_of(rating_parts, limit=None):
    """The reason codes rate.py wrote, trimmed for the wire.

    Codes and numbers only. The sentence is composed in the app through t(),
    so it lands in six languages instead of being frozen in English here."""
    reasons = (rating_parts or {}).get("reasons") or []
    return reasons[:limit] if limit else reasons


def bridges_of(repair_info):
    """How much of a published line was joined rather than mapped.

    straight-splice (splice.py): straight connectors. routed-bridge
    (route_bridge.py, T1201 from T1183-b): breaks routed on mapped foot
    paths, with `routed` saying how many of them; the rest are straight."""
    info = repair_info or {}
    method = info.get("method")
    if method == "straight-splice" and info.get("bridges"):
        return {
            "n": int(info["bridges"]),
            "max_m": info.get("max_bridge_m"),
            "total_m": info.get("total_bridge_m"),
        }
    if method == "routed-bridge" and info.get("bridges"):
        listed = info.get("bridge_list") or []
        max_m = info.get("max_bridge_m")
        if max_m is None and listed:
            max_m = max(b.get("bridge_m") or 0 for b in listed)
        return {
            "n": int(info["bridges"]),
            "max_m": max_m,
            "total_m": info.get("bridged_m"),
            "routed": int(info.get("routed") or 0),
        }
    return None


def highlights_of(raw):
    """The named things on the line, in walking order, for the detail file."""
    features = (raw or {}).get("features") or []
    if not features:
        return None
    return [{
        "kind": f.get("kind"),
        "name": f.get("name"),
        "ele_m": f.get("ele_m"),
        "along_m": f.get("along_m"),
        "lat": f.get("lat"),
        "lon": f.get("lon"),
    } for f in features]


def _regions_assign():
    """pipeline/regions/assign.py under a neutral name, loaded on first use.
    The trails store is the lab database, so this layer's assignment happens
    at export where the geometry is in hand; a clone without the region
    spine still exports, its rows just ship without rg until the spine is
    built."""
    mod = sys.modules.get("carta_regions_assign")
    if mod is None:
        path = ROOT / "pipeline" / "regions" / "assign.py"
        try:
            spec = importlib.util.spec_from_file_location("carta_regions_assign",
                                                          path)
            mod = importlib.util.module_from_spec(spec)
            sys.modules["carta_regions_assign"] = mod
            spec.loader.exec_module(mod)
        except Exception:
            return None
    return mod


_RG_WARNED = [False]


def rg_of(t):
    """The region block for one route: midpoint of its length owns it, per
    the assignment contract for lines.

    Read from the column regionize.py stamped, exactly like every other
    layer's export reads what its enrich stored: assignment is STORED, not
    recomputed, so the wire never depends on this module being loadable and
    the gate that spent a region's quota and the file that ships the row
    cannot disagree about which region it is in.

    The live computation below is the fallback for a lab regionize.py has not
    reached yet, and only that. Falls back to nothing, never to a guess."""
    stored = t.get("rg")
    if stored:
        return stored
    mod = _regions_assign()
    if mod is None:
        return None
    wire = t.get("wire") or []
    if isinstance(wire, dict):  # a GeoJSON geometry rather than bare arrays
        wire = wire.get("coordinates") or []
    coords = [(pt[1], pt[0]) for part in wire for pt in part]
    if len(coords) < 2:
        return None
    try:
        line = mod.assign_line(coords, sample_km=8.0)
        return mod.wire_rg(line.ids)
    except Exception as exc:
        if not _RG_WARNED[0]:
            print(f"  rg unavailable ({type(exc).__name__}: {exc}), "
                  f"trails ship without region ids")
            _RG_WARNED[0] = True
        return None


# ---------------------------------------------------------------------------
# The filter block: the six things a walker narrows a list by
# ---------------------------------------------------------------------------

def wire_difficulty(t):
    """The one difficulty the wire ships: the published grade where
    attributes.py has set one, validate.py's three-value effort class only
    where it has not (T108-f, T286).

    The two used to ride side by side, `difficulty` beside `f.g`, and
    disagreed on 11,629 of the 17,670 published rows (Mount Korab (9/1):
    moderate beside very_hard). Every reader that has no `f` (the dossier's
    around and nearby rows, the region cards, the GPX line) printed the
    wrong one. The column itself is not touched: validate.py reads it as the
    tagged grade it checks its own effort class against, and overwriting it
    in the lab would trip tagged_difficulty_mismatch. Only the wire changes.
    """
    if t.get("grade"):
        return t["grade"]
    # T642-j: no published grade. The old effort class (`difficulty`) used to
    # ship as it stood, so a 6.9 km route with 1,220 m of climb could read
    # "easy". It now never sits below the distance/ascent ladder or the SAC
    # grade the row carries (the same two floors attributes.py applies).
    import attributes  # noqa: E402  (psycopg, db: already imported above)
    old = t.get("difficulty")
    # T1092: the effort floor reads one day of the walk, uphill, so a flat
    # multi-day path is not floored at very_hard by its length.
    floors = [old if old in attributes.GRADE_RANK else None,
              attributes.effort_grade(attributes.oriented(t))
              if t.get("distance_m") else None,
              attributes.SAC_GRADE.get(sac_scale_of(t))]
    return attributes._max_grade(*floors) or old


def sac_scale_of(t):
    """T630: the SAC grade a route carries, as the OSM word, for the country
    row. The relation's own tag when it has one, else the hardest member way
    grade that cleared way_tags.py's noise floor (grade_parts.sac_worst, from
    the same pass). None when neither says anything; the app shows a
    placeholder then, never a guessed T1."""
    if t.get("sac_scale"):
        return t["sac_scale"]
    parts = t.get("grade_parts") or {}
    tags = t.get("way_tags") or {}
    return parts.get("sac_worst") or tags.get("sac_worst") or None


def transit_of(t):
    """T630: can a walker reach the start by public transport or ferry.

    {"rail": bool, "bus": bool, "ferry": bool} from t["transit"], which TRIPS_SQL
    now computes (T641) from transit_stops within 500 m of the start of the
    line: rail for a station, bus for a coach station or a bus stop, ferry for a
    ferry terminal. A mode that is absent was not found near the start (the
    flags only ever say yes); the key is omitted when none was found."""
    tr = t.get("transit")
    if not isinstance(tr, dict):
        return None
    out = {k: bool(tr[k]) for k in ("rail", "bus", "ferry") if k in tr}
    return out or None


def way_extras_of(t):
    """T630: the detail keys that come from the member way pass
    (way_tags.py): exposure and technique apart from the SAC grade, the SAC
    grade along the line, and the transit flag. Each key is absent, not null,
    when nothing said anything, so the app tests for the key."""
    tags = t.get("way_tags") or {}
    out = {}
    if tags.get("technique_worst"):
        out["technique"] = {"worst": tags["technique_worst"],
                            "share": tags.get("technique_worst_share")}
    if tags.get("exposure_worst"):
        out["exposure"] = {"worst": tags["exposure_worst"],
                           "share": tags.get("exposure_worst_share")}
    if tags.get("sac_segments"):
        out["sac_segments"] = tags["sac_segments"]
    return out


def filters_of(t):
    """Everything a chip reads, as codes, on both the card and the page.

    One nested object rather than eight top level keys, so a consumer can
    tell "this route has not been through attributes.py yet" (no `f` at all)
    from "this route has no highlights" (`f` with no `hl`). The distinction
    matters to the harness, which counts how much of the wire each filter can
    actually answer for.

    Derived and tagged never merge. `gs` says which decided the grade and the
    suitability object keeps two lists, because a chip that promises a
    wheelchair route on the strength of a gradient reading is the one claim
    in this layer that could put somebody in trouble."""
    out = {}
    if t.get("grade"):
        out["g"] = t["grade"]
        out["gs"] = t.get("grade_src")
    if t.get("route_type"):
        out["rt"] = t["route_type"]
    kinds = t.get("highlight_kinds")
    if kinds:
        out["hl"] = list(kinds)
    suit = t.get("suitability") or {}
    tagged, derived = suit.get("tagged") or [], suit.get("derived") or []
    if tagged:
        out["su"] = tagged
    if derived:
        out["sd"] = derived
    if t.get("waymark_ref"):
        out["ref"] = t["waymark_ref"]
    # osmc:symbol is the painted waymark itself. Its presence is the claim
    # ("this route is signed on the ground"); the symbol string is not
    # something the app can draw, so only the fact ships.
    if (t.get("raw_tags") or {}).get("osmc:symbol"):
        out["way"] = True
    if t.get("season"):
        out["se"] = t["season"]
    if t.get("portal_ok"):
        out["pv"] = t.get("portal_source") or True
    if t.get("derived_route"):
        out["dr"] = True
    surface = t.get("surface") or {}
    if surface.get("road_share"):
        out["road"] = surface["road_share"]
    # T1092: the days the walk takes (difficulty.py, DIN 33466 hours in
    # 6 h stages), only when it is a multi-day walk and only beside a grade.
    # The app reads it to print "Long" where the grade would otherwise make
    # a flat 286 km path read "very hard".
    days = days_of_trip(t)
    if out and days:
        out["d"] = days
    return out or None


def days_of_trip(t):
    """The days a trip takes when that is two or more, else None."""
    if not t.get("distance_m"):
        return None
    import attributes
    import difficulty
    days = difficulty.day_effort(attributes.oriented(t))["days"]
    return days if difficulty.is_long(days) else None


def facet_counts(items):
    """How many rows in this country can answer each filter value.

    Shipped with the file so a chip can carry its own number and grey itself
    out before the app has read a single row, and so the harness can hold the
    counts against the rows rather than trusting them."""
    counts = defaultdict(Counter)
    for i in items:
        f = i.get("f") or {}
        if f.get("g"):
            counts["grade"][f["g"]] += 1
        if f.get("rt"):
            counts["route_type"][f["rt"]] += 1
        for code in f.get("hl") or []:
            counts["highlights"][code] += 1
        for code in f.get("su") or []:
            counts["suitability"][code] += 1
        for code in f.get("sd") or []:
            counts["suitability"][f"{code}:derived"] += 1
        if f.get("pv"):
            counts["verified"]["portal"] += 1
        if f.get("dr"):
            counts["derived"]["route"] += 1
        band = ascent_band(i.get("ascent_m"))
        if band:
            counts["ascent"][band] += 1
    return {k: dict(v) for k, v in counts.items() if v}


# Ascent bands, the brief's own cut points, in metres. Counted here so the
# file can offer the chip; the app computes the same bands from ascent_m so a
# slider and a chip can never disagree (continent-app/src/lib/trailCards.js
# ASCENT_BANDS holds the same five rows).
ASCENT_BANDS = [("flat", 0, 150), ("rolling", 150, 500), ("hilly", 500, 1000),
                ("steep", 1000, 1800), ("serious", 1800, None)]

# The distance bands curate.py fills its quota with, so a chip a traveller
# taps maps onto a slice the selection is actually built to contain.
DISTANCE_BANDS = [("short", 0, 5_000), ("half", 5_000, 10_000),
                  ("day", 10_000, 20_000), ("long", 20_000, 40_000),
                  ("trek", 40_000, None)]

FILTER_MODEL_VERSION = "trail_filters_v1"


def ascent_band(ascent_m):
    if ascent_m is None:
        return None
    for key, low, high in ASCENT_BANDS:
        if ascent_m >= low and (high is None or ascent_m < high):
            return key
    return None


def filter_model():
    """The six filters, their values and where each one comes from.

    Ships in index.json for the same reason the region quota block ships with
    the region wire: the model travels with the data. The app renders chips
    from this rather than from a list of its own, so a value added here cannot
    go missing in the UI and a value removed cannot leave a dead chip behind,
    and verify_trails_export.mjs holds the app's copy against this one."""
    return {
        "version": FILTER_MODEL_VERSION,
        "difficulty": {
            "key": "f.g", "src": "f.gs",
            "values": ["easy", "moderate", "hard", "very_hard", "alpine"],
            "sources": ["tagged", "derived"],
            "from": "worst member way sac_scale / trail_visibility / "
                    "via_ferrata_scale, else DEM sustained gradient and "
                    "ascent per km; raised by the hours and climb of one "
                    "day (DIN 33466, multi-day walks in 6 h stages)",
            "days_key": "f.d",
        },
        "distance": {
            "key": "distance_m",
            "bands": [{"k": k, "min": lo, "max": hi}
                      for k, lo, hi in DISTANCE_BANDS],
        },
        "ascent": {
            "key": "ascent_m",
            "bands": [{"k": k, "min": lo, "max": hi}
                      for k, lo, hi in ASCENT_BANDS],
            "from": "Copernicus GLO-30, 3 sample moving average, 5 m "
                    "hysteresis before a climb commits",
        },
        "route_type": {
            "key": "f.rt",
            "values": ["loop", "out_back", "point", "figure8"],
            "from": "geometry: retrace overlap first, then the endpoint gap",
        },
        "highlights": {
            "key": "f.hl",
            "values": ["waterfall", "lake", "summit", "viewpoint", "castle",
                       "hut", "gorge", "coast", "forest", "village"],
            "from": "OSM features within 250 m of the line (scenic.py)",
        },
        "suitability": {
            "key": "f.su", "derived_key": "f.sd",
            "values": ["family", "dog", "stroller", "wheelchair", "winter",
                       "allYear", "beginner"],
            "note": "f.su is tagged in OSM, f.sd is derived by us. "
                    "wheelchair is never derived. allYear is what winter "
                    "always meant (walkable 11+ months); both ship for one "
                    "release, then winter goes.",
        },
        "extras": {
            "designation": "network",
            "waymarked": "f.way",
            "season": "f.se",
            "portal_verified": "f.pv",
            "derived_route": "f.dr",
        },
    }


class Hierarchy:
    """ROUTES.md R1 context for the added keys: the route_relations rows
    behind this run's trips and their parents, plus the two resolvers that
    turn a relation id into something the wire can name. Empty until R2 has
    scanned and R3 has classified, which is what makes the keys null."""

    def __init__(self, conn, trips):
        self.by_osm = {}
        for t in trips:
            oid = route_schema.osm_id_of(t)
            if oid is not None:
                self.by_osm[oid] = t
        wanted = set(self.by_osm)
        for t in trips:
            wanted.update(int(p) for p in (t.get("parent_refs") or []))
            for k in ("stage_of", "top_of"):
                if t.get(k):
                    wanted.add(int(t[k]))
        self.relations = route_schema.fetch_relations(conn, "hiking", wanted)

    def resolve_route(self, osm_id):
        """A child relation as a wire id, when it is in this run."""
        t = self.by_osm.get(osm_id)
        return t["id"] if t else None

    def resolve_parent(self, osm_id):
        """A parent as a wire id when it is published here, else its name
        when the relation graph knows it, else None."""
        t = self.by_osm.get(osm_id)
        if t:
            return t["id"]
        rel = self.relations.get(osm_id)
        return (rel.get("tags_all") or {}).get("name") if rel else None

    def relation_of(self, t):
        oid = route_schema.osm_id_of(t)
        return self.relations.get(oid) if oid is not None else None


def wire_item(t, n_stops, hier=None):
    """One trip as the country file carries it: enough to list it, filter it,
    draw it and credit it, and a pointer to the rest."""
    item = {
        "id": t["id"],
        "name": names.wire_name(t["title"], t["country"]),
        "category": t["category"],
        "country": t["country"],
        "summary": wire_summary(t),
        "distance_m": t["distance_m"],
        "ascent_m": t["ascent_m"],
        "duration_min": t["duration_min"],
        "difficulty": wire_difficulty(t),
        "bbox": [round(t["xmin"], WIRE_DECIMALS), round(t["ymin"], WIRE_DECIMALS),
                 round(t["xmax"], WIRE_DECIMALS), round(t["ymax"], WIRE_DECIMALS)],
        "geometry": t["wire"],
        "source": t["source"],
        "license": t["license"],
        "attribution_text": t["attribution_text"],
        "detail": f"/trails/trip/{t['id']}.json",
    }
    rg = rg_of(t)
    if rg:
        item["rg"] = rg
    # T1092: the source name, when it differs from the display name, so a
    # search for "European long distance path E7" still finds "E7, Andorra".
    src_name = names.source_label(t.get("raw_tags"), t["title"], item["name"])
    if src_name:
        item["src_name"] = src_name
    # The tier, on every row, and the rating ONLY on a rated one. Absent, not
    # null: the app tests for the key, and a null would render as a number
    # nobody earned the moment somebody wrote `row.rating ?? 0`.
    item["t"] = t.get("tier") or "r"
    if item["t"] == "l":
        # The same `why` shape the beach, lake and mountain layers put on a
        # listed row. lib/*Story.js maps the code to one sentence in all six
        # UI languages ("we list it so this area is not empty"), so emitting
        # it is what makes a listed trail card read like a listed peak card
        # on a region page instead of rendering an empty reason list.
        item["why"] = [{"k": "unrated_coverage"}]
    if item["t"] != "l" and t.get("rating") is not None:
        item["rating"] = float(t["rating"])
    if t.get("is_loop") is not None:
        item["is_loop"] = bool(t["is_loop"])
    # T630: the SAC grade on the country row too, so a card and the SAC
    # filter can read it without opening the detail file.
    sac = sac_scale_of(t)
    if sac:
        item["sac_scale"] = sac
    transit = transit_of(t)
    if transit:
        item["transit"] = transit
    filters = filters_of(t)
    if filters:
        item["f"] = filters
    if t.get("family_key"):
        item["fam"] = {"k": t["family_key"], "n": t.get("family_name"),
                       "size": t.get("family_size") or 1}
    if item["t"] != "l":
        reasons = reasons_of(t.get("rating_parts"), WIRE_REASONS)
        if reasons:
            item["reasons"] = reasons
    # The hero, and only the hero. A card shows one picture; the gallery is
    # part of the detail file, which is fetched when the trail is opened.
    #
    # The rank the photo pass assigned is a judgement about the photograph and
    # says nothing about the shape of the card it lands in (.places-tcard, a
    # 9/4 strip). Where the best-ranked shot is a tall or a panoramic frame
    # and another ranked shot of the same walk fills the card, that one leads:
    # the gallery keeps every picture, and the reader is not shown a sliver.
    hero = (card_images(t) or [None])[0]
    if hero:
        item["img"] = card_img(hero)
    if n_stops:
        item["n_stops"] = n_stops
    anchor = anchor_of(t["raw_tags"])
    if anchor:
        item["anchor"] = anchor
    # ROUTES.md R1: the route-layer keys, appended after everything the app
    # reads today so a diff of the wire shows additions only. Each is null
    # until the pass that fills it has run (route_schema.py says which).
    summary = route_schema.summary_from_row(
        t, "hiking", hier.resolve_parent if hier else None)
    item.update(route_schema.wire_keys(summary))
    return item


def detail_item(t, stops, generated_at, hier=None, name=None):
    """One trip in full: the on-demand half. Full-resolution 3D geometry lives
    here and only here, one file per trip, so nothing serves the lab's
    geometry in bulk. `name` is the country file's name when dedupe_names
    changed it, so the list and the page agree."""
    if "full" not in t:   # parsed here, one trip at a time (see main)
        t["full"] = json.loads(t["full_geom"])
    shown = name or names.wire_name(t["title"], t["country"])
    out = {
        "id": t["id"],
        "name": shown,
        "category": t["category"],
        "country": t["country"],
        "generated_at": generated_at,
        "description_md": t["description"],
        "distance_m": t["distance_m"],
        "ascent_m": t["ascent_m"],
        "descent_m": t["descent_m"],
        "duration_min": t["duration_min"],
        "difficulty": wire_difficulty(t),
        "sac_scale": t["sac_scale"],
        "network": t["network"],
        "bbox": [round(t["xmin"], FULL_DECIMALS), round(t["ymin"], FULL_DECIMALS),
                 round(t["xmax"], FULL_DECIMALS), round(t["ymax"], FULL_DECIMALS)],
        "geometry": t["full"],
        "source": t["source"],
        "license": t["license"],
        "attribution_text": t["attribution_text"],
    }
    elevation = elevation_of(t["elevation"])
    if elevation:
        out["elevation"] = elevation
    out["t"] = t.get("tier") or "r"
    if out["t"] != "l" and t.get("rating") is not None:
        parts = t.get("rating_parts") or {}
        out["rating"] = float(t["rating"])
        out["rating_model"] = parts.get("model")
        out["rating_parts"] = parts.get("components")
        # What the components were ranked against, and how many rows were in
        # that field. "8.4 out of what" is a fair question and this answers it.
        if parts.get("scored_within"):
            out["rated_within"] = {"id": parts["scored_within"],
                                   "n": parts.get("scored_against")}
    if t.get("is_loop") is not None:
        out["is_loop"] = bool(t["is_loop"])
        out["loop_source"] = t.get("loop_source")
    filters = filters_of(t)
    if filters:
        out["f"] = filters
    # The grade's own evidence, on the page and not on the card: which member
    # way grade decided it, how much of the line carried it, and the DEM terms
    # where no tag did. A reader who wants to know why a walk is called alpine
    # gets the reason rather than the label.
    if t.get("grade_parts"):
        out["grade_parts"] = t["grade_parts"]
    # T630: exposure, technique and the SAC grade along the line.
    out.update(way_extras_of(t))
    if t.get("suitability"):
        out["suitability"] = t["suitability"]
    if t.get("surface"):
        out["surface"] = t["surface"]
    if t.get("passes"):
        out["passes"] = t["passes"]
    if t.get("publisher"):
        out["publisher"] = t["publisher"]
    if t.get("waymark_ref"):
        out["waymark_ref"] = t["waymark_ref"]
    # T1092: the name as the source wrote it, in its own field, only when it
    # differs from `name` ("European long distance path E7, Andorra" beside
    # "E7, Andorra"; the Cyrillic original beside its transliteration).
    src_name = names.source_label(t.get("raw_tags"), t["title"], shown)
    if src_name:
        out["src_name"] = src_name
    if t.get("family_key"):
        out["family"] = {"k": t["family_key"], "n": t.get("family_name"),
                         "size": t.get("family_size") or 1}
    if t.get("region_crosses"):
        out["region_crosses"] = list(t["region_crosses"])
    if t.get("derived_route"):
        out["derived_route"] = True
        out["derived_join"] = (t.get("raw_tags") or {}).get("derived_join")
    if out["t"] != "l":
        reasons = reasons_of(t.get("rating_parts"))
        if reasons:
            out["reasons"] = reasons
    highlights = highlights_of(t.get("highlights"))
    if highlights:
        out["highlights"] = highlights
    # A straight connector is a claim about ground nobody checked, so it is
    # said out loud rather than smoothed over (pipeline/trails/splice.py).
    bridges = bridges_of(t.get("repair_info"))
    if bridges:
        out["bridges"] = bridges
    images = t.get("images") or []
    if images:
        out["images"] = images
        out["image_credit"] = COMMONS_CREDIT
    if stops:
        out["stops"] = stops
    # ROUTES.md R1, same rule as wire_item: additions only, null until filled.
    detail = route_schema.detail_from_row(
        t, hier.relation_of(t) if hier else None, "hiking",
        hier.resolve_parent if hier else None,
        hier.resolve_route if hier else None)
    out.update(route_schema.detail_keys(detail))
    return out


def validate_listed(rows):
    """A listed row's own bar: a real name, a real line, and no rating of any
    spelling. The mountain layer makes the same assertion for the same reason,
    and it is the only reliable way to guarantee the app cannot render a
    number nobody earned."""
    bad = []
    for row in rows:
        where = f"{row.get('country')}/{row.get('id')}"
        for key in ("rating", "reasons", "score"):
            if key in row:
                bad.append(f"{where}: listed row carries {key}")
        if not str(row.get("name") or "").strip():
            bad.append(f"{where}: no name")
        geom = row.get("geometry") or {}
        if not (geom.get("coordinates") or []):
            bad.append(f"{where}: no geometry")
    return bad


# T1094 (D7): the one cross-border case that is a mistake of the extract, not
# a judgement about a long walk. Geofabrik cuts Northern Ireland into the
# "ireland-and-northern-ireland" extract, so every walk there is staged as IE
# (ingest_osm_routes.COUNTRIES). T456's rule refiles a walk whose midpoint
# lies in another country only under 30 km, because a long cross-border path
# belongs where its owner decided; but the Mourne Wall Challenge (31 km), the
# Antrim Hills Way and the Newcastle Way are not cross-border at all, they
# are wholly in the UK, and stayed under Ireland. A row filed by its extract
# under one of these countries whose owning region (rg.n2, the midpoint) lies
# in the named other country is refiled there, whatever its length.
EXTRACT_QUIRKS = {("IE", "GB")}


def extract_quirk_country(rg, filed, known):
    """The country a row belongs to when its extract filed it wrongly."""
    import place_truth
    there = place_truth.nuts_country((rg or {}).get("n2"))
    if (filed, there) in EXTRACT_QUIRKS and there in known:
        return there
    return filed


def parent_osm_of(trips):
    """{row id: parent relation id} for the trek grouping (T1184): the
    parent the classify step chose, else the first parent the graph knows."""
    out = {}
    for t in trips:
        parent = t.get("stage_of") or next(iter(t.get("parent_refs") or []), None)
        if parent is not None:
            out[t["id"]] = int(parent)
    return out


def country_file(country, rated, listed, generated_at, tolerance, trek_list=None):
    items = rated + listed
    counts = Counter(i["category"] for i in rated)
    credits = {i["attribution_text"] for i in items if i["attribution_text"]}
    if any(i.get("img") for i in items):
        credits.add(COMMONS_CREDIT)
    n_loops = sum(1 for i in rated if i.get("is_loop"))
    # The families a country's rated list stands for, so a long path whose
    # stages collapsed to one slot still has a page. The E paths (E1..E12) are
    # the case that forces this: they are OSM route=hiking network=iwn
    # relations mapped as national stages, so a family of forty ships as one
    # row and the family it belongs to would otherwise be nameless.
    # Keyed on the NAME where there is one, not on the internal family key.
    # Two rows can be stages of the same path and still carry different family
    # keys (the key is derived from a title, and E4's stages are named after
    # the towns they run between), which would list one path several times and
    # defeat the point of naming it. The key is the fallback for a family with
    # no display name.
    families = {}
    for i in rated:
        fam = i.get("fam")
        if not fam or not fam.get("k"):
            continue
        key = fam.get("n") or fam["k"]
        rec = families.setdefault(key, {"k": fam["k"], "n": fam.get("n"),
                                        "size": 0, "trips": []})
        rec["size"] += fam.get("size") or 1
        rec["trips"].append(i["id"])
    doc = {
        "country": country,
        "generated_at": generated_at,
        "simplify_m": tolerance,
        "n_trips": len(rated),
        "n_listed": len(listed),
        "counts": dict(sorted(counts.items())),
        # What a filter can offer before the file is read: the app uses these
        # to decide whether a chip is worth showing for this country, and to
        # put a number on it without walking every row first.
        "n_loops": n_loops,
        "facets": facet_counts(rated),
        "regions": sorted({(i.get("rg") or {}).get("n3") for i in rated
                           if (i.get("rg") or {}).get("n3")}),
        "families": sorted(families.values(),
                           key=lambda f: (-f["size"], f["k"]))[:FAMILY_MAX],
        "attribution": sorted(credits),
        "trips": rated,
    }
    # Absent rather than empty for a country with nothing listed: an empty
    # array reads as "we looked and there is nothing", which is true, and a
    # missing key reads the same to every consumer here. Present only when it
    # carries something keeps the files honest about which countries needed it.
    if listed:
        doc["listed"] = listed
    # T1184: the treks whose first stage is filed here, absent when none.
    if trek_list:
        doc["treks"] = trek_list
    return doc


# How many families one country file names. The list exists so a family page
# can be reached, not as a second catalogue.
FAMILY_MAX = 60


# ---------------------------------------------------------------------------
# Writes
# ---------------------------------------------------------------------------

def write_json(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    # Compact on purpose: these are fetched by the browser, not read by hand.
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text, encoding="utf-8")
    return len(text.encode("utf-8"))


def previous_countries(out_dir, wanted):
    """Country files this run does not touch, read back so the index keeps
    describing every file on disk. Without this, `--countries CH` would
    rewrite index.json into a one-country index while FR.json still sits
    there, and the app would stop seeing content that is still published."""
    kept = []
    for path in sorted(out_dir.glob("*.json")):
        code = path.stem
        if code == "index" or code in wanted or not re.fullmatch(r"[A-Z]{2}", code):
            continue
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        kept.append({
            "country": code,
            "n_trips": len(doc.get("trips") or []),
            "n_listed": len(doc.get("listed") or []),
            "counts": doc.get("counts") or {},
            "facets": doc.get("facets") or {},
            "file": f"/trails/{code}.json",
            "_attribution": doc.get("attribution") or [],
        })
    return kept


def prune_details(detail_dir, keep_ids):
    """Delete detail files for trips that are no longer published, so a
    demoted trip stops being served the moment the country file drops it.

    keep_ids is the whole live set, not this run's slice: exporting one
    country must not delete another country's details."""
    if not detail_dir.exists():
        return 0
    dropped = 0
    for path in detail_dir.glob("*.json"):
        if path.stem.isdigit() and int(path.stem) in keep_ids:
            continue
        path.unlink()
        dropped += 1
    return dropped


# ---------------------------------------------------------------------------
# Driver
# ---------------------------------------------------------------------------

def main():
    sys.stdout.reconfigure(errors="replace")
    parser = argparse.ArgumentParser(
        description="Publish approved trailslab trips into "
                    "continent-app/public/trails as static JSON.")
    parser.add_argument("--countries", default=PILOT_COUNTRIES,
                        help=f"comma-separated ISO codes, empty for every "
                             f"country in the lab (default: {PILOT_COUNTRIES})")
    parser.add_argument("--out", default=str(OUT_DIR),
                        help="output directory (default: continent-app/public/trails)")
    parser.add_argument("--tolerance", type=float, default=SIMPLIFY_M,
                        help=f"Douglas-Peucker tolerance in metres "
                             f"(default {SIMPLIFY_M:g})")
    parser.add_argument("--no-promote", action="store_true",
                        help="export what is already published; approve "
                             "nothing new into the live set")
    parser.add_argument("--require-summary", action="store_true",
                        help="hold back trips with no generated description "
                             "(describe.py has not reached them yet)")
    parser.add_argument("--dry-run", action="store_true",
                        help="report only: no promotion, no files written")
    parser.add_argument("--verbose", action="store_true",
                        help="one line per exported trip")
    args = parser.parse_args()

    countries = [c.strip().upper() for c in args.countries.split(",") if c.strip()]
    out_dir = Path(args.out)
    generated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    # The gate in front of every write (export_gate.py): what is live now, read
    # before the lab is asked anything.
    try:
        # A trial into another folder says nothing about the files that are live.
        report = export_gate.REPORT if out_dir.resolve() == OUT_DIR.resolve() else None
        live_all = export_gate.read_live(out_dir)
        live = {k: old for k, old in live_all.items() if not countries or old["cc"] in countries}
        reasons = export_gate.load_reasons()
    except (export_gate.LiveUnreadable, OSError, ValueError, KeyError, TypeError) as exc:
        return export_gate.refuse_plain(exc, report)

    # Until this run has written its files the lab may be ahead of them, also
    # when it dies on the way.
    if not args.dry_run:
        export_gate.stand("the last trail export has not finished", report)
    conn = connect()
    with conn.cursor() as cur:      # labs created before the review app exists
        cur.execute(REVIEWS_DDL.read_text(encoding="utf-8"))
    conn.commit()
    # The hierarchy columns the SELECT below reads (09_hierarchy.sql), through
    # the guard: a lab that already has them takes no lock.
    route_schema.ensure_schema(conn, verbose=args.verbose)

    statuses = ["published"] if args.no_promote else ["approved", "published"]
    trips = fetch_trips(conn, statuses, countries, args.tolerance)
    conn.commit()

    # D24 (2026-12-05): the full-resolution line stays the GeoJSON text the
    # lab sent until detail_item writes that trip's file, and is dropped
    # after. Parsed up front, 18,800 lines of Python floats took the 4 GB box
    # past its memory and the OOM killer stopped the chain (2026-12-07); the
    # text is about a tenth of that. Only detail_item reads it.
    for t in trips:
        t["wire"] = json.loads(t.pop("wire_geom"))
        t["n_wire"] = sum(len(part) for part in t["wire"]["coordinates"]) \
            if t["wire"]["type"].startswith("Multi") else len(t["wire"]["coordinates"])
        t["quality"] = float(t["quality"]) if t["quality"] is not None else None

    hier = Hierarchy(conn, trips)
    conn.commit()

    no_summary = [t for t in trips if not summary_of(t["description"])]
    if args.require_summary and no_summary:
        held = {t["id"] for t in no_summary}
        trips = [t for t in trips if t["id"] not in held]

    fresh = [t for t in trips if t["status"] == "approved"]
    already = [t for t in trips if t["status"] == "published"]
    print(f"{len(trips)} trip(s) to export"
          f"{' (' + ', '.join(countries) + ')' if countries else ''}: "
          f"{len(already)} already published, {len(fresh)} newly approved")
    if no_summary:
        # Not a warning any more. describe.py is retired (archive/execution-2026-11-11:archive/docs-2026-11/TRAILS.md,
        # "Two debts, closed"): the page composes from structured fields, and
        # the three things the prose knew are wire fields now. A trip with no
        # description_md is the normal case, and pointing at a retired script
        # would send the next reader to run it.
        verb = "held back" if args.require_summary else "exported without one"
        print(f"  {len(no_summary)} trip(s) carry no lab description, {verb}. "
              f"That is expected: the page composes its copy from the "
              f"structured fields (lib/trailStory.js)")

    refused, line, lost = export_gate.rows_lost(live, [t["id"] for t in trips], reasons)
    if refused:
        conn.close()
        return export_gate.refuse(line, live, lost, len(trips), report)
    print(f"  {line}")

    if args.dry_run:
        for t in trips:
            print(f"  would publish [{t['id']}] {t['country']} {t['category']}: "
                  f"{t['title'][:52]} ({t['n_wire']} of {t['n_full']} points)")
        fill = route_schema.fill_report(
            [route_schema.wire_keys(route_schema.summary_from_row(
                t, "hiking", hier.resolve_parent)) for t in trips],
            route_schema.WIRE_KEYS)
        print("  route keys (ROUTES.md R1), rows carrying a value: "
              + ", ".join(f"{k} {n}/{tot}" for k, (n, tot) in fill.items()))
        countries_with = sorted({t["country"] for t in trips})
        print(f"dry run: nothing promoted, nothing written. Would write "
              f"{len(countries or countries_with)} country file(s) plus "
              f"{len(trips)} detail file(s) under {out_dir}")
        return 0

    # What v5 is made of, read while the lab is open and before anything in it
    # changes. SystemExit is how nature_tiers says it cannot.
    try:
        v5_read = nature_tiers.read_raw(conn, "trails", [t["id"] for t in trips])
    except (Exception, SystemExit) as exc:
        conn.close()
        return export_gate.refuse_plain(f"v5: its parts cannot be read ({type(exc).__name__}: {exc})", report)

    moved = []
    if fresh and not args.no_promote:
        moved = promote(conn, fresh, args.tolerance)    # committed below, after the last check
        blocked = [t for t in fresh if t.get("skipped")]
        for t in blocked:
            print(f"  SKIPPED [{t['id']}] {t['title'][:48]}: {t['skipped']}")
        trips = [t for t in trips if not t.get("skipped")]

    trip_ids = [t["id"] for t in trips]
    stops = fetch_stops(conn, trip_ids)
    images = fetch_images(conn, trip_ids)
    n_owing = 0
    for t in trips:
        rows = images.get(t["id"], [])
        t["images"] = credited(rows)
        n_owing += len(rows) - len(t["images"])
    print(f"  {n_owing} photograph(s) held back: the licence owes a credit "
          f"and no author is on record")
    n_shot = sum(1 for t in trips if t["images"])
    print(f"  {n_shot} of {len(trips)} trip(s) carry a photograph of the route")
    live_ids = published_ids(conn)

    # T456: a short walk whose midpoint lies in another catalogue country is
    # filed there (walks round Mützenich, a German village, sat under BE).
    sys.path.insert(0, str(ROOT / "pipeline" / "regions"))
    import place_truth
    known = {t["country"] for t in trips}
    for t in trips:
        t["country"] = place_truth.trail_country(t.get("rg"), t["country"], t.get("distance_m"), known)
        t["country"] = extract_quirk_country(t.get("rg"), t["country"], known)
    by_country = defaultdict(list)
    for t in trips:
        # D7 (data4): titled from the row's own tags here as well, so the
        # quarterly trails_fields export ships the current name rules even
        # when trails_attributes has not rewritten trips.title since.
        t["title"] = names.export_title(t.get("raw_tags"), t["title"], t["country"])
        t["waymark_ref"] = names.export_ref(t.get("raw_tags"), t.get("waymark_ref"), t["country"])
        by_country[t["country"]].append(t)

    # Every requested country gets a file even when it has nothing published,
    # so the app reads an empty list instead of the SPA fallback HTML.
    wanted = sorted(set(countries) | set(by_country)) if countries \
        else sorted(by_country)

    # T1184 (D24): every row of the run first, so a trek whose stages are
    # filed under two countries is grouped once, then the files.
    items_of = {country: [wire_item(t, len(stops.get(t["id"], [])), hier)
                          for t in by_country.get(country, [])]
                for country in wanted}
    all_items = [i for items in items_of.values() for i in items]
    try:
        n_v5 = nature_tiers.stamp_rows("trails", all_items, v5_read)
    except (Exception, SystemExit) as exc:
        conn.close()                # not committed: nothing was promoted
        return export_gate.refuse_plain(f"v5: it cannot be computed ({type(exc).__name__}: {exc})", report)
    refused, line, lost = export_gate.v5_lost(live, all_items, reasons)
    if refused:
        conn.close()
        return export_gate.refuse(line, live, lost, len(all_items), report)
    conn.commit()
    conn.close()
    if moved:
        print(f"  promoted {len(moved)} of {len(fresh)} approved trip(s) to published")
    print(f"  {line}; v5 computed for {n_v5:,} row(s)")
    bad = difficulty_mismatches(all_items)
    if bad:
        # Loud, not fatal: the row is still shippable, but the traveller reads
        # a grade the score did not use.
        print(f"  WARNING difficulty != f.g on {len(bad)} row(s): {bad[:8]}")
    # D7 (wave 1, 0.4): two walks of one country never ship the same name;
    # before the treks, so a trek lists its stages by their shipped names.
    renamed = names.dedupe_names([i for items in items_of.values() for i in items],
                                 {t["id"]: names.source_name(t.get("raw_tags") if isinstance(t.get("raw_tags"), dict) else {},
                                                             t["title"], t["country"]) for t in trips},
                                 facts={t["id"]: t.get("raw_tags") for t in trips})
    if renamed:
        print(f"  names: {len(renamed)} same-name row(s) told apart")
    trek_list, trek_refs, trek_report = treks.build(
        [i for items in items_of.values() for i in items],
        parent_osm=parent_osm_of(trips),
        registry=treks.Registry.load(),
        asof=generated_at[:10], lengths=treks.WholeLengths.load())
    treks.apply({c: {"trips": items} for c, items in items_of.items()},
                trek_list, trek_refs)
    # T1185 (D24): the way back, after the treks so a stage knows its trek.
    wb_counts = way_back.apply(
        items_of, trek_list,
        {t["id"]: t.get("transit_end") for t in trips}, generated_at[:10])
    print(f"  way back: {wb_counts['rows']} one-way row(s), "
          f"{wb_counts['treks']} trek(s), {wb_counts['pt_unknown']} "
          f"without transit data")
    treks_by_cc = defaultdict(list)
    for trek in trek_list:
        treks_by_cc[trek["cc"]].append(trek)
    trek_report["countries"] = sorted(wanted)
    treks.REPORT.parent.mkdir(parents=True, exist_ok=True)
    treks.REPORT.write_text(json.dumps(trek_report, indent=1, ensure_ascii=False),
                            encoding="utf-8")
    print(f"  treks: {trek_report['treks']} built from "
          f"{trek_report['stages_in_treks']} stage(s); refused "
          + ", ".join(f"{k} {v}" for k, v in trek_report["refused"].items()))

    total_bytes, index_countries, credits = 0, [], set()
    listed_total, written = 0, set()
    for country in wanted:
        rows = by_country.get(country, [])
        items = items_of[country]
        rated = [i for i in items if i.get("t") != "l"]
        listed = [i for i in items if i.get("t") == "l"]
        bad = validate_listed(listed)
        if bad:
            # The same rule the other layers' exports live by: a failure
            # leaves the previous wire standing rather than writing a file
            # that breaks the promise the tier is for.
            print(f"  {country}.json NOT written, the listed tier failed its "
                  f"own gate:")
            for line in bad[:8]:
                print(f"    {line}")
            continue
        listed_total += len(listed)
        payload = country_file(country, rated, listed, generated_at,
                               args.tolerance, treks_by_cc.get(country))
        size = write_json(out_dir / f"{country}.json", payload)
        written.add(country)
        total_bytes += size
        credits.update(payload["attribution"])
        index_countries.append({"country": country, "n_trips": len(rated),
                                "n_listed": len(listed),
                                "counts": payload["counts"],
                                "facets": payload["facets"],
                                "file": f"/trails/{country}.json"})
        if args.verbose:
            for t in rows:
                print(f"  [{t['id']}] {country} {t['category']}: "
                      f"{t['title'][:48]} {t['n_wire']}/{t['n_full']} points")
        print(f"  {country}.json: {len(rated)} rated + {len(listed)} listed, "
              f"{size / 1024:.1f} KB")

    # Countries this run did not cover keep their files and their index entry.
    for entry in previous_countries(out_dir, set(wanted)):
        credits.update(entry.pop("_attribution"))
        index_countries.append(entry)
    index_countries.sort(key=lambda e: e["country"])

    detail_dir = out_dir / "trip"
    for t in trips:
        total_bytes += write_json(detail_dir / f"{t['id']}.json",
                                  detail_item(t, stops.get(t["id"], []),
                                              generated_at, hier, renamed.get(t["id"])))
        t.pop("full", None)       # one trip's full line in memory at a time
        t.pop("full_geom", None)
    # A held-back trip is published but deliberately absent from the wire, so
    # its detail file goes too: nothing is served that no country file lists.
    held_back = {t["id"] for t in no_summary} if args.require_summary else set()
    # A country whose file this run did not write still lists its old walks.
    old_files = {int(k) for k, old in live_all.items() if old["cc"] not in written}
    dropped = prune_details(detail_dir, (live_ids - held_back) | old_files)

    # The quota model ships with the data (invariant 2), the same block the
    # beach, lake and mountain indexes carry; trails was the one quota-bearing
    # layer whose wire did not say what its quota was.
    quota_model = None
    try:
        import importlib.util as _ilu
        _qp = ROOT / "pipeline" / "regions" / "quotas.py"
        _spec = _ilu.spec_from_file_location("carta_region_quotas", _qp)
        _qmod = _ilu.module_from_spec(_spec)
        _spec.loader.exec_module(_qmod)
        quota_model = _qmod.model_block()
    except Exception as exc:  # quota model missing is a note, not a failure
        print(f"  (region quota model unavailable: {exc})")

    total_bytes += write_json(out_dir / "index.json", {
        "generated_at": generated_at,
        "simplify_m": args.tolerance,
        "n_trips": sum(e["n_trips"] for e in index_countries),
        "n_listed": sum(e.get("n_listed") or 0 for e in index_countries),
        # The filter model ships WITH the data, the same rule the region quota
        # block follows: the app renders chips from this rather than from a
        # list of its own, so a value added in the pipeline cannot go missing
        # in the UI and a value removed cannot leave a dead chip behind.
        "filter_model": filter_model(),
        "model": ({"region_quota": quota_model} if quota_model else {}),
        # The TR/UA asymmetry is a decision, not an accident: recorded in
        # docs/tos/data_licenses.md section 13 and stated here so a consumer
        # counting files reads the empty shells the way they are meant.
        "scope": {
            "TR": "out of catalogue this cycle; staged in the lab only",
            "UA": "staged in the lab; empty wire shell ships so nothing "
                  "404s into SPA HTML; wartime advisory applies",
        },
        "countries": index_countries,
        "attribution": sorted(credits),
    })

    print(f"wrote {len(wanted)} country file(s) + {len(trips)} detail file(s) "
          f"+ index.json to {out_dir} ({total_bytes / 1024:.1f} KB total)"
          + (f", pruned {dropped} stale detail file(s)" if dropped else ""))
    print(f"  {sum(e['n_trips'] for e in index_countries):,} rated and "
          f"{listed_total:,} listed row(s) across "
          f"{len(index_countries)} country file(s)")
    # The Europe-wide list the Trails section opens on (T453), read back from
    # the country files just written, so it can never disagree with them.
    import export_top
    export_top.build(out_dir)
    export_gate.went_through(live_all, written, report, generated_at)
    return 0


if __name__ == "__main__":
    sys.exit(main())
