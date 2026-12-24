"""

Tier: Library

beauty_layer.py - the "Beauty Index" data layer (schema v9).

Mirrors car_layer.py: a self-contained module that, given a destination record,
returns a `beauty` block. A composite 0-10 beauty score (rendered 1-5 gems in the
app) built from REAL, citable, free, Europe-wide signals - matching the rest of
the app's ethos (Numbeo / Inside Airbnb / Ryanair / Eurostat):

  heritage  - UNESCO World Heritage Sites within ~60 km of the destination.
              Official UNESCO DataHub list (whc001), cached coords. 1247 sites.
              https://data.unesco.org/explore/dataset/whc001/
  beach     - Blue Flag awarded-beach density of the destination's country
              (FEE programme, 2024/25 counts) gated by the destination's own
              coast/beach/island tags. https://www.blueflag.global/
  nature    - weighted scenic tags already carried in each destination's
              `categories` (fjord / alps / national-park / lake / island ...).
  iconic    - fame / curated-beauty boost: the existing `iconic` tag, a curated
              set of famously stunning European spots, and membership of the
              "Most Beautiful Villages" federations (https://lpbvt.org/).

The four components (each 0..1) are blended with documented weights plus a
"standout" bonus so a one-dimension stunner (a pure beach island, a lone fjord)
still scores high. The composite is mapped to 1-5 gems by dataset quantiles whose
cutoffs are stored in meta so the mapping is reproducible.

Everything here is ASCII-clean (no emoji/dingbats) per project convention.
"""

import glob
import json
import math
import os

import city_slot
from rating_config import cfg, section, switch

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UNESCO_CACHE = os.path.join(HERE, "cache", "unesco_whc.json")

# ---------------------------------------------------------------------------
# Blue Flag awarded BEACHES per country (FEE, 2024/25 cycle). Country-level
# density proxy; gated per-destination by that place's own coast/beach/island
# tags. Source: blueflag.global + en.wikipedia.org/wiki/Blue_Flag_beach.
# ---------------------------------------------------------------------------
BLUE_FLAG_BEACHES = {
    "ES": 642, "GR": 623, "TR": 567, "IT": 525, "PT": 404, "FR": 398,
    "DK": 142, "GB": 103, "IE": 85,
    "HR": 66, "CY": 58, "NL": 57, "PL": 31, "MT": 13, "BE": 12,
    "LT": 12, "LV": 12, "SI": 11, "BG": 11, "ME": 18, "NO": 18,
    "DE": 35, "SE": 8, "RO": 5, "IS": 2, "EE": 2, "AL": 1, "FI": 1, "RS": 1,
}
# Highest national count, used to normalise the density to 0..1.
BF_MAX = 642.0

# ---------------------------------------------------------------------------
# Scenic-nature tag weights (0..1 each), summed then saturated. These tags
# already exist in each destination's `categories` (see meta.categories).
# ---------------------------------------------------------------------------
NATURE_TAG_WEIGHTS = {
    "fjord": 1.0, "northern-lights": 0.85, "arctic": 0.7, "volcanic": 0.85,
    "alps": 0.9, "mountains": 0.7, "skiing": 0.5, "national-park": 0.9,
    "lake": 0.7, "island": 0.6, "nature": 0.6, "wilderness": 0.85,
    "remote": 0.5, "valley": 0.6, "countryside": 0.4, "coast": 0.4,
    "thermal": 0.4, "fairytale": 0.5,
}

# Tag-driven part of the "iconic" component (0..1 each, summed then capped).
ICONIC_TAG_WEIGHTS = {
    "iconic": 0.8, "romantic": 0.4, "luxury": 0.3, "fairytale": 0.45,
    "medieval": 0.3, "renaissance": 0.3, "baroque": 0.25, "castle": 0.3,
    "historic": 0.2, "fortress": 0.25, "andalusia": 0.2, "basque": 0.15,
}

# ---------------------------------------------------------------------------
# Curated "famously stunning" spots (matched case-insensitively by city name)
# and Most-Beautiful-Villages federation members that appear in the catalogue.
# A hand-tuned boost so the index matches gut feeling for the postcard places.
# ---------------------------------------------------------------------------
ICONIC_CURATED = {
    # postcard-stunning, near-universally agreed
    "santorini": 1.0, "dubrovnik": 1.0, "hallstatt": 1.0, "cinque terre": 1.0,
    "bled": 0.95, "kotor": 0.95, "positano": 0.95, "amalfi": 0.9, "capri": 0.95,
    "venice": 1.0, "florence": 0.95, "rome": 0.9, "prague": 0.95, "bruges": 0.95,
    "interlaken": 0.9, "lucerne": 0.9, "zermatt": 0.95, "lauterbrunnen": 1.0,
    "bergen": 0.9, "lofoten": 1.0, "tromso": 0.8, "reykjavik": 0.8,
    "rovinj": 0.9, "split": 0.85, "hvar": 0.9, "mostar": 0.95, "sintra": 0.95,
    "porto": 0.9, "lisbon": 0.85, "seville": 0.9, "granada": 0.95, "ronda": 0.95,
    "san sebastian": 0.9, "barcelona": 0.85, "cordoba": 0.85, "toledo": 0.9,
    "nice": 0.85, "annecy": 0.95, "colmar": 0.95, "chamonix": 0.9, "carcassonne": 0.95,
    "mont saint-michel": 1.0, "giethoorn": 0.95, "salzburg": 0.9, "innsbruck": 0.85,
    "cesky krumlov": 1.0, "sibiu": 0.85, "brasov": 0.85, "sighisoara": 0.9,
    "tallinn": 0.9, "riga": 0.85, "vilnius": 0.8, "gdansk": 0.85, "krakow": 0.9,
    "bordeaux": 0.8, "edinburgh": 0.9, "oxford": 0.85, "bath": 0.9,
    "naples": 0.8, "verona": 0.85, "siena": 0.9, "matera": 0.95, "taormina": 0.95,
    "palermo": 0.8, "syracuse": 0.85, "lake como": 1.0, "como": 0.95, "bellagio": 1.0,
    "garda": 0.85, "sorrento": 0.9, "menorca": 0.85, "ibiza": 0.85, "mallorca": 0.85,
    "madeira": 0.95, "funchal": 0.9, "tenerife": 0.85, "faro": 0.8, "lagos": 0.9,
    "corfu": 0.85, "rhodes": 0.85, "crete": 0.85, "heraklion": 0.8, "chania": 0.95,
    "mykonos": 0.9, "naxos": 0.85, "zakynthos": 0.95, "kefalonia": 0.9,
    "valletta": 0.85, "budva": 0.85, "ljubljana": 0.85, "zadar": 0.85, "zagreb": 0.75,
}


# ---------------------------------------------------------------------------
# Multi-airport cities: a single city served by several Ryanair airports keeps
# one catalogue record PER airport (Paris CDG/Orly/Beauvais, London x4, ...).
# Beauty is a property of the CITY, not the airstrip, so all of a city's airport
# records must share one beauty block - otherwise the same place appears in the
# ranking several times with conflicting gem ratings (e.g. Treviso out-scoring
# Venice-Marco Polo). `dedupe_multi_airport_cities` copies the PRIMARY airport's
# beauty onto its siblings. Primary = the city's main international airport
# (city_slot.py, the one grouping every layer uses: E11).
# ---------------------------------------------------------------------------
def dedupe_multi_airport_cities(dests):
    """Unify the beauty block across every airport record of the same city.

    Groups airport-tier records by (country, base city name); for each group of
    more than one, copies the primary airport's beauty onto the others so the
    city ranks once, consistently. Returns the list of (city, primary_iata,
    [sibling_iatas]) it unified. Call AFTER compute_beauty, BEFORE assign_gems.
    """
    import copy

    unified = []
    for head, ids in city_slot.slots(dests).items():
        if len(ids) < 2:
            continue
        primary = dests[head]
        for i in ids[1:]:
            dests[i]["beauty"] = copy.deepcopy(primary["beauty"])
        unified.append((city_slot.base_city(primary.get("city")),
                        primary.get("iata") or head,
                        [dests[i].get("iata") or i for i in ids[1:]]))
    return unified


def _haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


_UNESCO = None


def load_unesco(path=UNESCO_CACHE):
    """Lazy-load the cached UNESCO list (list of {name,lat,lon,category,iso,region})."""
    global _UNESCO
    if _UNESCO is None:
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                _UNESCO = [s for s in json.load(f) if s.get("lat") is not None]
        else:
            _UNESCO = []
    return _UNESCO


def _saturate(x, k):
    """Diminishing-returns map (0..inf) -> (0..1); k = value giving ~0.63."""
    return 1.0 - math.exp(-x / k) if x > 0 else 0.0


def unesco_near(lat, lon, near_km=60.0, mid_km=120.0):
    """(full_count<=near_km, weighted_raw legacy ring credit). Display only."""
    full = 0
    raw = 0.0
    for s in load_unesco():
        d = _haversine_km(lat, lon, s["lat"], s["lon"])
        if d <= near_km:
            full += 1
            raw += 1.0
        elif d <= mid_km:
            raw += 0.4
    return full, raw


def unesco_graded(lat, lon):
    """Graded WHS credit (A3, 2026-09): full within 10 km, half to 25 km,
    a quarter to 50 km, nothing beyond. The old ~60 km ring leaked prestige
    into whatever happened to be nearby: a Harz village inherited Goslar's
    World Heritage at full price. A cathedral you can walk to is this
    place's beauty; one a daytrip away is a quarter of a reason to be here."""
    raw = 0.0
    for s in load_unesco():
        d = _haversine_km(lat, lon, s["lat"], s["lon"])
        if d <= 10.0:
            raw += 1.0
        elif d <= 25.0:
            raw += 0.5
        elif d <= 50.0:
            raw += 0.25
    return raw


def _heritage_component(lat, lon, categories):
    full, _legacy = unesco_near(lat, lon)   # full: display count, ~60 km ring
    raw = unesco_graded(lat, lon)           # scoring: graded 10/25/50 credit
    # A destination explicitly tagged `unesco` but with no nearby plotted site
    # (boundary/coordinate gaps) still gets credit.
    if raw == 0.0 and "unesco" in categories:
        raw = 1.0
    if full == 0 and "unesco" in categories:
        full = 1
    comp = _saturate(raw, 1.2)  # graded raw 1 (one on-site WHS) -> .57, 3 -> .92
    # The UNESCO filter flag is STRICTER than the scoring radius: a site must
    # sit within ~35 km (roughly "in or beside this destination") or the
    # destination itself must be tagged. The old 60 km ring flagged two thirds
    # of the catalogue, which made the filter meaningless.
    strict, _ = unesco_near(lat, lon, near_km=35.0, mid_km=35.0)
    has = strict >= 1 or "unesco" in categories
    return comp, full, has


# Famous beach destinations that the country-level Blue Flag density under-
# rates: Croatia/Montenegro/Albania/Bulgaria have world-class beach towns but
# few national flags (rocky coves are rarely flagged), so comp never crosses
# the 0.6 top-beach line. Matched case-insensitively by city-name substring,
# same mechanism as ICONIC_CURATED.
TOP_BEACH_CURATED = {
    "ksamil", "himara",                                   # Albanian Riviera
    "makarska", "hvar", "korcula", "korčula", "dubrovnik", "zadar", "mljet",  # Croatia
    "budva", "ulcinj", "sveti stefan",                    # Montenegro
    "nesebar", "varna", "burgas",                         # Bulgarian Black Sea
    "curonian spit", "nida", "palanga",                   # Lithuania
    "jurmala", "jūrmala",                            # Latvia
    "texel",                                              # Netherlands
    "tropea",                                             # Calabria
}


def _beach_component(iso2, categories, city=None):
    coastal = 1.0 if "beach" in categories else (
        0.7 if "island" in categories else (0.45 if "coast" in categories else 0.0))
    key = (city or "").strip().lower()
    curated = any(n in key for n in TOP_BEACH_CURATED) if len(key) >= 4 else False
    if coastal == 0.0 and not curated:
        return 0.0, 0, False
    count = BLUE_FLAG_BEACHES.get(iso2, 0)
    bf_norm = min(1.0, count / 300.0)  # ~300 flags saturates the country density
    comp = max(1.0, coastal) * (0.45 + 0.55 * bf_norm) if curated else coastal * (0.45 + 0.55 * bf_norm)
    if curated:
        comp = max(comp, 0.72)  # a curated beach town is a strong beach signal
    top = curated or comp >= 0.6  # strong, well-flagged beach destination
    return comp, count, top


def _nature_component(categories):
    raw = sum(NATURE_TAG_WEIGHTS.get(c, 0.0) for c in categories)
    return min(1.0, raw / 2.0)  # ~two strong scenic tags saturates


def _iconic_component(city, categories):
    base = sum(ICONIC_TAG_WEIGHTS.get(c, 0.0) for c in categories)
    key = (city or "").strip().lower()
    curated = 0.0
    for name, w in ICONIC_CURATED.items():
        if (name in key or key in name) and len(key) >= 4:
            curated = max(curated, w)
    return min(1.0, base * 0.6 + curated)


# Urban fabric (A3, 2026-09): the component that can finally see a beautiful
# BUILT city. Read from cache/urban_fabric.json (harvest_urban_fabric.py:
# pyosmium over the Geofabrik extracts, measured within 1 km of each
# destination centre). None of the other four inputs measures squares,
# riverfronts, pedestrian cores or listed-building density, which is why the
# index correlated -0.158 with log population: it penalised cities for being
# cities.
URBAN_CACHE = os.path.join(HERE, "cache", "urban_fabric.json")
_URBAN = None

# Saturation constants: value at which each signal reaches ~0.63 of its cap.
# The heritage signal is a DENSITY - listed/historic objects per km of
# pedestrian core - because a raw count inside the fixed 1 km disc is a size
# measurement (it correlated +0.66 with log population): a metro fills the
# disc, a village occupies a corner of it. Objects per walkable km asks how
# intact the core is, which Riquewihr can win and a sprawl cannot.
URBAN_PED_KM = 0.5       # a THRESHOLD, not a scale: ~500 m of pedestrian
                         # street marks a real walkable core, which a village
                         # square street reaches; beyond that, length is
                         # extent, i.e. size, and earns nothing more
URBAN_HER_DENSITY = 25.0 # (heritage + historic/2) per km of pedestrian core
URBAN_MIN_CORE_KM = 0.7  # density denominator floor: no divide-by-tiny spikes
URBAN_MAX_CORE_KM = 3.0  # ...and ceiling: a 59 km ped network (Porto's
                         # stairways) must not dilute its core's density
URBAN_CANAL_M = 900.0    # a canal NETWORK, not a drainage ditch
URBAN_BRIDGES = 3.0


def load_urban_fabric():
    global _URBAN
    if _URBAN is None:
        if os.path.exists(URBAN_CACHE):
            with open(URBAN_CACHE, encoding="utf-8") as f:
                _URBAN = json.load(f)
        else:
            _URBAN = {}
    return _URBAN


def _urban_component(dest_id):
    f = load_urban_fabric().get(dest_id or "")
    if not f:
        return 0.0
    core_km = f.get("ped_m", 0) / 1000.0
    ped = _saturate(core_km, URBAN_PED_KM)
    density = ((f.get("heritage_n", 0) + 0.5 * f.get("historic_n", 0))
               / min(max(URBAN_MIN_CORE_KM, core_km), URBAN_MAX_CORE_KM))
    her = _saturate(density, URBAN_HER_DENSITY)
    ensemble = (0.40 * bool(f.get("square"))
                + 0.30 * _saturate(f.get("canal_m", 0), URBAN_CANAL_M)
                + 0.30 * _saturate(f.get("bridges_n", 0), URBAN_BRIDGES))
    walls = 0.12 if f.get("citywalls") else 0.0
    return min(1.0, 0.30 * ped + 0.40 * her + 0.30 * ensemble + walls)


# ---------------------------------------------------------------------------
# Beauty v2 (T756, rating v5 batch R1): what you SEE within 5 km, measured per
# place. Every number is in continent-app/config/rating.json (beauty).
#
#   urban    0.35  built fabric, method unchanged (A3)
#   nature   0.35  natural setting: the scenic tags OR the best rated peak
#                  within 5 km (mountains layer)
#   beach    0.20  water: the place's own rated beaches and lakes within 5 km
#                  (beaches and lakes layers). Replaces the country Blue Flag
#                  count, which gave every Spanish coastal town one value. The
#                  wire key stays "beach" until schema v19 (T775).
#   iconic   0.10  the curated list of famous views only: no tags, no fame,
#                  no beautiful-village membership (that is recognition)
#   heritage 0     UNESCO proximity is still measured for the culture match
#                  and the UNESCO filter, but it is counted in recognition (R),
#                  so it no longer moves beauty: it was counted twice.
#
# The standout bonus stays, so a one-dimension stunner still scores high.
# Items within 5 km are beauty's; beyond that and within 30 minutes they are
# depth's (rating_layer.depth_items), so no item feeds two components.
#
# NOT LIVE (T756): switched on by beauty.live in config/rating.json. Measured
# on the shipped catalogue it fails two gates the rating must keep - beauty
# vs log population +0.152 (gate 0.12: urban at 0.35 favours large places)
# and the tier-3 population (30, gate 35 to 70) - plus one golden pair, so it
# waits for an owner decision (row T756-a). compute_beauty()
# below stays v1 until then; compute_beauty_v2() is what the decision turns on.
# ---------------------------------------------------------------------------
BEAUTY_LIVE = cfg("beauty.live")
_B = section("beauty")
WEIGHTS_V2 = dict(_B["weights"])
STANDOUT_BONUS_V2 = _B["standout_bonus"]
STANDOUT_EXCLUDES_V2 = set(_B["standout_excludes"])
SETTING_KM = _B["setting_km"]
ITEM_FLOOR = _B["item_floor"]          # an item scored here is worth 0
ITEM_SPAN = _B["item_span"]            # ...and ITEM_FLOOR + ITEM_SPAN is worth 1
SECOND_ITEM_SHARE = _B["second_item_share"]
NATURE_TAGS_SATURATE = _B["nature_tags_saturate"]
SCORE_FLOOR = _B["score_floor"]
# Tags that restate a register membership (a national park, World Heritage):
# recognition counts the register, so the setting does not read the tag.
REGISTER_TAGS = set(_B["register_tags"])

# The rated nature items the app ships, one file per country.
NATURE_DIR = os.path.join(HERE, "continent-app", "public")
NATURE_KINDS = ("beaches", "lakes", "mountains")
_NATURE = None

# Evidence v2 (E11, ROADMAP D15 and D23). OFF until the owner approves the score
# moves: config evidence_v2.live, absent = off (rating_config.switch). It repairs
# two inputs, here the water, in rating_layer the depth. A lake was one point in
# its middle, so Lucerne, Lausanne and Vadstena stood 8 to 18 km from "their" lake
# and scored no water at all, as did 53 of the 106 places tagged lake.
EVIDENCE_V2 = switch("evidence_v2.live")
# A lake's shore is taken at the radius of a circle of its area. A long lake
# reaches further along its axis: an ellipse nine times as long as wide ends three
# such radii out. That reach counts only for a place the catalogue tags `lake`,
# so the tag says it lies on the water and the radius says on which.
LONG_LAKE = 3.0


class _Grid:
    """Points in 0.5 degree buckets; near() returns [(km, row)] by distance."""

    def __init__(self):
        self.cells = {}

    def add(self, lat, lon, row):
        key = (int(math.floor(lat * 2)), int(math.floor(lon * 2)))
        self.cells.setdefault(key, []).append((lat, lon, row))

    def near(self, lat, lon, km):
        cy, cx = int(math.floor(lat * 2)), int(math.floor(lon * 2))
        reach = int(math.ceil(km / 25.0)) + 1   # a half degree is >= ~25 km
        out = []
        for y in range(cy - reach, cy + reach + 1):
            for x in range(cx - reach, cx + reach + 1):
                for plat, plon, row in self.cells.get((y, x), ()):
                    d = _haversine_km(lat, lon, plat, plon)
                    if d <= km:
                        out.append((d, row))
        out.sort(key=lambda t: t[0])
        return out


def nature_index():
    """{kind: _Grid} of the RATED beaches, lakes and peaks (t == "r")."""
    global _NATURE
    if _NATURE is None:
        _NATURE = {}
        for kind in NATURE_KINDS:
            grid = _Grid()
            for path in glob.glob(os.path.join(NATURE_DIR, kind, "??.json")):
                with open(path, encoding="utf-8") as f:
                    rows = json.load(f).get(kind) or []
                for r in rows:
                    if (r.get("t") == "r" and r.get("score") is not None
                            and r.get("lat") is not None):
                        grid.add(r["lat"], r["lon"], {
                            "key": f"{kind}:{r['id']}", "kind": kind,
                            "score": float(r["score"]), "name": r.get("name"),
                            "lat": r["lat"], "lon": r["lon"],
                            "wd": r.get("wd"),
                            # only a lake's size is a block with an area
                            "radius_km": math.sqrt(
                                ((r.get("size") or {}).get("areaKm2") or 0.0)
                                / math.pi) if kind == "lakes" else 0.0})
            _NATURE[kind] = grid
    return _NATURE


def nature_near(dest, km):
    """{kind: [(distance, row)]} of the rated items within ``km``, by distance.

    With evidence v2 a lake is measured to its shore, and a lake filed under two
    countries (Geneva, Constance) is one lake."""
    lat, lon = centre(dest)
    if lat is None or lon is None:
        return {k: [] for k in NATURE_KINDS}
    idx = nature_index()
    out = {k: idx[k].near(lat, lon, km) for k in NATURE_KINDS}
    if not EVIDENCE_V2:
        return out
    stretch = LONG_LAKE if "lake" in (dest.get("categories") or []) else 1.0
    lakes, seen = [], set()
    for d, row in sorted(((max(0.0, d - stretch * row["radius_km"]), row) for d, row
                          in idx["lakes"].near(lat, lon, km + stretch * _widest_lake())),
                         key=lambda t: (t[0], -t[1]["score"])):
        if d > km or (row["wd"] and row["wd"] in seen):
            continue
        seen.add(row["wd"])
        lakes.append((d, row))
    out["lakes"] = lakes
    return out


def _widest_lake():
    """The largest radius_km among the rated lakes: how far out to look for one."""
    grid = nature_index()["lakes"]
    if not hasattr(grid, "widest"):
        grid.widest = max((row["radius_km"] for rows in grid.cells.values()
                           for _lat, _lon, row in rows), default=0.0)
    return grid.widest


# Measure from the CITY, not the airport (see compute_beauty).
centre = city_slot.centre


def _item01(score):
    return min(1.0, max(0.0, (score - ITEM_FLOOR) / ITEM_SPAN))


def _best_two(items):
    """Best item in full, the second closes SECOND_ITEM_SHARE of the gap."""
    vals = sorted((_item01(it["score"]) for it in items), reverse=True)
    if not vals:
        return 0.0
    v = vals[0]
    if len(vals) > 1:
        v += (1.0 - v) * SECOND_ITEM_SHARE * vals[1]
    return min(1.0, v)


def setting_items(dest):
    """The rated items within SETTING_KM that beauty reads: {kind: [item]}."""
    return {k: [row for _d, row in rows]
            for k, rows in nature_near(dest, SETTING_KM).items()}


def _setting_component(categories, items):
    tags = min(1.0, sum(NATURE_TAG_WEIGHTS.get(c, 0.0) for c in categories
                        if c not in REGISTER_TAGS) / NATURE_TAGS_SATURATE)
    peaks = _best_two(items["mountains"])
    return 1.0 - (1.0 - tags) * (1.0 - peaks)


def _water_component(items):
    return _best_two(items["beaches"] + items["lakes"])


def _iconic_view(city):
    key = (city or "").strip().lower()
    best = 0.0
    if len(key) >= 4:
        for name, w in ICONIC_CURATED.items():
            if name in key or key in name:
                best = max(best, w)
    return best


def compute_beauty_v2(dest):
    """Beauty v2's `beauty` block for one destination (see the note above)."""
    lat, lon = centre(dest)
    cats = dest.get("categories") or []
    iso2 = dest.get("iso2")
    city = dest.get("city")

    heritage, unesco_count, has_unesco = _heritage_component(lat, lon, cats)
    _old_beach, bf_count, top_beach = _beach_component(iso2, cats, city)
    items = setting_items(dest)
    comps = {
        "heritage": heritage,                      # measured, weight 0 (R)
        "nature": _setting_component(cats, items),
        "iconic": _iconic_view(city),
        "beach": _water_component(items),          # water (T756)
        "urban": _urban_component(dest.get("id")),
    }
    base = sum(WEIGHTS_V2[k] * comps[k] for k in WEIGHTS_V2)
    standout = max(v for k, v in comps.items() if k not in STANDOUT_EXCLUDES_V2)
    score01 = min(1.0, max(SCORE_FLOOR, base + STANDOUT_BONUS_V2 * standout))
    score10 = round(10.0 * score01, 1)

    return {
        "score": score10,                       # 0-10 composite (display)
        "score01": round(score01, 4),           # internal, for gem quantiles
        "gems": None,                           # filled by assign_gems()
        "unesco_count": unesco_count,           # WHS within ~60 km
        "unesco": bool(has_unesco),             # powers the UNESCO filter button
        "blue_flag_country": bf_count,          # national Blue Flag beach count
        "top_beach": bool(top_beach),           # powers the Top-beaches button
        "components": {k: round(v, 3) for k, v in comps.items()},
        "source": "composite_v3",
    }


# Composite weights (sum to 1.0) + a standout bonus rewarding one big dimension.
# A3 (2026-09): urban enters at 0.20, paid for mostly by nature (0.27 ->
# 0.21) and beach (0.15 -> 0.08), with iconic and heritage each giving up a
# few points as well - PLAN.md prescribed nature+beach alone, but taking the
# full 0.20 from two components cratered the landscape destinations
# (Lauterbrunnen -0.28) for no fairness gain. Landscape places keep their
# height through the standout bonus, and beach towns keep the top_beach flag
# and curated list untouched.
WEIGHTS = {"heritage": 0.27, "nature": 0.21, "iconic": 0.24, "beach": 0.08,
           "urban": 0.20}
STANDOUT_BONUS = 0.20
# The standout bonus rewards ONE spectacular classic dimension - a fjord, a
# perfect beach, a World Heritage core. Urban is excluded from it: metros all
# hold urban near 1.0, and letting it drive the bonus handed every large city
# a flat +0.2, which is exactly the size bias this index must not have
# (measured: standout-with-urban pushes corr(beauty, log pop) from +0.07 to
# +0.15). Urban still carries its full 0.20 base weight.
STANDOUT_EXCLUDES = {"urban"}


def compute_beauty(dest):
    """Return the `beauty` block for one destination record (no gems yet -
    gems are assigned dataset-wide by assign_gems once all scores are known).
    Beauty v2 (T756) when config beauty.live is on, else v1 below."""
    if BEAUTY_LIVE:
        return compute_beauty_v2(dest)
    # Measure from the CITY, not the airport: for airport-tier destinations
    # lat/lon is the tarmac, up to 30 km from the place being scored. The old
    # 60 km UNESCO ring hid that error; the graded 10/25/50 credit (A3) makes
    # it fatal - Lyon's own World Heritage Presqu'ile read as "25 km away"
    # from LYS. Same convention as the POI and fabric harvesters.
    lat = dest.get("city_lat") if dest.get("city_lat") is not None else dest.get("lat")
    lon = dest.get("city_lon") if dest.get("city_lon") is not None else dest.get("lon")
    cats = dest.get("categories") or []
    iso2 = dest.get("iso2")
    city = dest.get("city")

    heritage, unesco_count, has_unesco = _heritage_component(lat, lon, cats)
    beach, bf_count, top_beach = _beach_component(iso2, cats, city)
    nature = _nature_component(cats)
    iconic = _iconic_component(city, cats)
    urban = _urban_component(dest.get("id"))

    comps = {"heritage": heritage, "nature": nature, "iconic": iconic,
             "beach": beach, "urban": urban}
    base = sum(WEIGHTS[k] * comps[k] for k in WEIGHTS)
    standout = max(v for k, v in comps.items() if k not in STANDOUT_EXCLUDES)
    # Floor: every real European city has *some* appeal; a stark 0.0 reads like
    # missing data in the UI rather than "ordinary".
    score01 = min(1.0, max(0.06, base + STANDOUT_BONUS * standout))
    score10 = round(10.0 * score01, 1)

    return {
        "score": score10,                       # 0-10 composite (display)
        "score01": round(score01, 4),           # internal, for gem quantiles
        "gems": None,                           # filled by assign_gems()
        "unesco_count": unesco_count,           # WHS within ~60 km
        "unesco": bool(has_unesco),             # powers the UNESCO filter button
        "blue_flag_country": bf_count,          # national Blue Flag beach count
        "top_beach": bool(top_beach),           # powers the Top-beaches button
        "components": {k: round(v, 3) for k, v in comps.items()},
        "source": "composite_v2",
    }


def assign_gems(beauty_blocks, frozen=None):
    """Map score01 -> 1..5 gems by quantile so the catalogue spreads well.
    Mutates each block's `gems`, returns the cutoff list (stored in meta).

    T761 (closes T754-e): the cutoffs are measured once and frozen in the
    reference's `beauty` part, so adding places no longer moves another
    place's gems. `frozen` is that part's gem_cutoffs; without it (a
    deliberate apply_beauty_layer.py --recalibrate) they are measured here.

    The cutoffs are dataset quantiles (reproducible, evidence-based on the score
    distribution) tuned for a balanced, *usable* spread rather than a steep
    pyramid - so the rating filter returns a meaningful number of places at every
    tier instead of a near-empty top end:

        1 gem  : bottom 20%      2 gems : 20-45% (25%)    3 gems : 45-72% (27%)
        4 gems : 72-90% (18%)    5 gems : top 10%
    """
    scores = sorted(b["score01"] for b in beauty_blocks)
    n = len(scores)
    if n == 0:
        return []
    if frozen:
        cut = {k: float(frozen[k]) for k in ("g2", "g3", "g4", "g5")}
    else:
        # cutoffs: indices into the sorted distribution
        cut = {
            "g2": scores[int(0.20 * (n - 1))],
            "g3": scores[int(0.45 * (n - 1))],
            "g4": scores[int(0.72 * (n - 1))],
            "g5": scores[int(0.90 * (n - 1))],
        }
    for b in beauty_blocks:
        s = b["score01"]
        if s >= cut["g5"]:
            b["gems"] = 5
        elif s >= cut["g4"]:
            b["gems"] = 4
        elif s >= cut["g3"]:
            b["gems"] = 3
        elif s >= cut["g2"]:
            b["gems"] = 2
        else:
            b["gems"] = 1
    return cut


BEAUTY_MODEL = {
    "weights": WEIGHTS,
    "standout_bonus": STANDOUT_BONUS,
    "components": {
        "heritage": ("UNESCO WHS, graded credit: full within 10 km, half to "
                     "25 km, quarter to 50 km (unesco_count still reports the "
                     "~60 km ring for display); saturating"),
        "urban": ("built-fabric measurement from OSM within 1 km of centre: "
                  "pedestrian-core length, listed/historic density, named "
                  "principal square, canal network, bridges, city walls"),
        "beach": "Blue Flag national beach density gated by the destination's coast/beach/island tags",
        "nature": "weighted scenic categories (fjord/alps/national-park/lake/island/...)",
        "iconic": "iconic tag + curated famously-stunning spots + Most Beautiful Villages members",
    },
    "scale": "score 0-10; gems 1-5 by dataset quantiles (cutoffs in gem_cutoffs)",
    "sources": {
        "unesco": "https://data.unesco.org/explore/dataset/whc001/ (1247 sites, cached)",
        "blue_flag": "https://www.blueflag.global/ + en.wikipedia.org/wiki/Blue_Flag_beach (2024/25)",
        "most_beautiful_villages": "https://lpbvt.org/",
    },
}

BEAUTY_MODEL_V2 = {
    "version": "beauty_v2 (T756)",
    "weights": WEIGHTS_V2,
    "standout_bonus": STANDOUT_BONUS_V2,
    "standout_excludes": sorted(STANDOUT_EXCLUDES_V2),
    "components": {
        "heritage": ("UNESCO WHS, graded credit: full within 10 km, half to "
                     "25 km, quarter to 50 km (unesco_count still reports the "
                     "~60 km ring for display); weight 0 since T756, counted "
                     "in recognition instead"),
        "urban": ("built-fabric measurement from OSM within 1 km of centre: "
                  "pedestrian-core length, listed/historic density, named "
                  "principal square, canal network, bridges, city walls"),
        "beach": ("water: the place's own rated beaches and lakes within "
                  f"{SETTING_KM:g} km, best in full, second closing part of "
                  "the gap (key renamed to water in schema v19)"),
        "nature": ("natural setting: weighted scenic categories OR the best "
                   f"rated peaks within {SETTING_KM:g} km"),
        "iconic": "the curated list of famous views only",
    },
    "scale": "score 0-10; gems 1-5 by dataset quantiles (cutoffs in gem_cutoffs)",
    "sources": {
        "unesco": "https://data.unesco.org/explore/dataset/whc001/ (1247 sites, cached)",
        "blue_flag": "https://www.blueflag.global/ + en.wikipedia.org/wiki/Blue_Flag_beach (2024/25)",
        "most_beautiful_villages": "https://lpbvt.org/",
    },
}

if BEAUTY_LIVE:
    BEAUTY_MODEL = BEAUTY_MODEL_V2
