"""One city, one row: which catalogue row stands for a city (E11, ROADMAP D15).

Tier: Library

A city with several airports keeps one row per airport (London has four) for
flight search. Everything about the CITY - beauty, registers, rating, standing,
vibes - belongs to one of them, the primary. The grouping used to be written out
in four places, and two readers had none: London's World Heritage sites were
matched to the Stansted row, so London scored without them.

    slots(dests)      {primary id: [every id of the city, primary first]}
    primary_of(dests) {id: primary id}, itself for a one-row place
    centre(dest)      the city's coordinates, never the runway's

The grouping reads tier, country and city name only, never `gateway_of`, which
exists only after a rating run.
"""
import re

# The city's main international airport where the catalogue holds several.
# pick_primary's fallback is only a safety net for a city not listed here.
CITY_PRIMARY_IATA = {
    "london": "LHR", "paris": "CDG", "rome": "FCO", "milan": "MXP",
    "venice": "VCE", "stockholm": "ARN", "oslo": "OSL", "warsaw": "WAW",
}


def base_city(city):
    """Strip an airport qualifier: 'Paris (CDG)' -> 'paris'."""
    return re.sub(r"\s*\(.*?\)\s*", "", city or "").strip().lower()


def pick_primary(recs):
    """Choose the record that best represents the city among same-city airports."""
    want = CITY_PRIMARY_IATA.get(base_city(recs[0].get("city")))
    if want:
        for r in recs:
            if r.get("iata") == want or r.get("id") == want:
                return r
    # Fallback (no curated primary): a non-anchored airport, richest data first.
    return sorted(
        recs,
        key=lambda r: (
            r.get("anchor_estimated") is True,        # real airports before anchored ones
            -len(r.get("routes") or {}),              # more routes = busier/main
            -len(r.get("categories") or []),          # richer description
            r.get("iata") or r.get("id") or "",       # deterministic tie-break
        ),
    )[0]


def centre(dest):
    """(lat, lon) of the city, not of the airport."""
    lat = dest.get("city_lat") if dest.get("city_lat") is not None else dest.get("lat")
    lon = dest.get("city_lon") if dest.get("city_lon") is not None else dest.get("lon")
    return lat, lon


def slots(dests):
    """{primary id: [ids of the slot, primary first]}, in catalogue order."""
    groups = {}
    for did, d in dests.items():
        key = (("air", d.get("iso2"), base_city(d.get("city")))
               if d.get("tier") == "airport" else ("one", did))
        groups.setdefault(key, []).append(did)
    out = {}
    for ids in groups.values():
        recs = [dests[i] for i in ids]
        head = ids[0] if len(ids) == 1 else ids[
            next(k for k, r in enumerate(recs) if r is pick_primary(recs))]
        out[head] = [head] + [i for i in ids if i != head]
    return out


def primary_of(dests):
    """{id: the id of the row that stands for its city}."""
    return {i: head for head, ids in slots(dests).items() for i in ids}
