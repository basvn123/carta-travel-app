"""D25 (2026-12-24): a lift is a way up only when a person can ride it, and only
near this summit. Rows are the shapes the enrich step writes."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
sys.path.insert(0, str(ROOT / "pipeline" / "mountains"))

import enrich_peaks  # noqa: E402
import harvest_peaks  # noqa: E402
import peak_index as pi  # noqa: E402
import seed_peaks  # noqa: E402


def peak(tags=(), seed=None, wd="Q0", **near):
    return {"wd": wd, "osm": {"near": near, "tags": {t: 1 for t in tags}}, "seed": seed}


def kind(p):
    return (pi.lift_of(p) or {}).get("kind")


def test_a_drag_lift_or_a_goods_line_is_no_way_up():
    assert kind(peak(["aerialway=drag_lift", "aerialway=pylon"], lift_m=120)) is None
    assert kind(peak(["aerialway=station"], lift_m=120)) is None
    assert kind(peak(["aerialway=t-bar"], lift_m=900)) is None


def test_a_rideable_lift_still_counts():
    assert kind(peak(["aerialway=cable_car"], lift_m=120)) == "cableCar"
    assert kind(peak(["aerialway=chair_lift"], lift_m=200)) == "chairlift"
    assert kind(peak(["aerialway=gondola"], lift_m=900)) == "liftsNearby"


def test_a_lift_on_the_next_ridge_is_not_on_this_mountain():
    # Parseierspitze: the nearest lift stands 2,604 m away.
    assert kind(peak(["aerialway=gondola"], lift_m=2604)) is None


def test_the_rideable_distance_wins_over_the_nearest_pylon():
    p = peak(["aerialway=cable_car", "aerialway=drag_lift"], lift_m=100, ride_m=1200)
    p["osm"]["ride"] = "cable_car"
    assert pi.lift_of(p) == {"kind": "liftsNearby", "src": "osm", "m": 1200}
    # A sweep that looked and found no lift to board says none.
    none = peak(["aerialway=pylon", "aerialway=cable_car"], lift_m=100)
    none["osm"]["ride"] = None
    assert kind(none) is None


def test_a_cable_car_is_measured_to_where_it_ends(monkeypatch):
    """Hoven: the middle of the Loen Skylift hangs 633 m out over the fjord."""
    hoven = {"wd": "Q31241881", "name": "Hoven", "lat": 61.8700, "lon": 6.8700}
    lift = {"type": "way", "id": 1, "tags": {"aerialway": "cable_car", "name": "Loen Skylift"}}
    monkeypatch.setattr(enrich_peaks, "overpass", lambda query, timeout=0: [
        dict(lift, center={"lat": 61.8757, "lon": 6.8700}),
        {"type": "node", "id": 2, "lat": 61.8701, "lon": 6.8700, "tags": {"aerialway": "pylon"}},
        dict(lift, geometry=[{"lat": 61.8709, "lon": 6.8700}, {"lat": 61.8805, "lon": 6.8700}])])
    osm = enrich_peaks.context_for([hoven])["Q31241881"]
    assert osm["ride"] == "cable_car" and 90 <= osm["near"]["ride_m"] <= 110
    assert kind(dict(hoven, osm=osm)) == "cableCar"


def test_a_pylon_beside_the_summit_is_no_station(monkeypatch):
    top = {"wd": "Q9", "name": "Top", "lat": 47.0, "lon": 11.0}
    monkeypatch.setattr(enrich_peaks, "overpass", lambda query, timeout=0: [
        {"type": "way", "id": 1, "tags": {"aerialway": "gondola"},
         "geometry": [{"lat": 47.0, "lon": 11.013}, {"lat": 47.0, "lon": 11.0005}, {"lat": 47.0, "lon": 10.98}]}])
    osm = enrich_peaks.context_for([top])["Q9"]
    assert 900 <= osm["near"]["ride_m"] <= 1100


def test_a_new_seed_reaches_a_harvested_country(monkeypatch):
    old = {"peaks": [{"wd": "Q1", "name": "Marmolada", "lat": 46.4, "lon": 11.8, "pre": 5.0,
                      "seed": {"name": "Marmolada"}}]}
    saved = {}
    monkeypatch.setattr(harvest_peaks, "load_cache", lambda stage, cc: old)
    monkeypatch.setattr(harvest_peaks, "save_cache", lambda stage, cc, data: saved.update(data))

    def answers(cc, rows):
        rows[0]["seed"] = {"name": "Marmolada"}
        return rows + [{"wd": "Q1257207", "name": "Tre Cime di Lavaredo", "lat": 46.6, "lon": 12.3,
                        "sitelinks": 40, "seed": {"name": "Tre Cime"}}], 2, []

    monkeypatch.setattr(harvest_peaks, "resolve_seed", answers)
    assert {r["wd"] for r in harvest_peaks.harvest_country("IT")["peaks"]} == {"Q1", "Q1257207"}
    assert all("pre" in r for r in saved["peaks"])
    monkeypatch.setattr(harvest_peaks, "resolve_seed", lambda cc, rows: (rows, 0, ["Marmolada"]))
    assert harvest_peaks.harvest_country("IT") is old and old["peaks"][0]["seed"]


def test_a_lift_checked_by_hand_keeps_its_wider_reach():
    wd = sorted(pi.LIFT_TOP_CONFIRMED)[0]
    assert kind(peak(["aerialway=cable_car"], wd=wd, lift_m=2000)) == "cableCar"


def test_the_seed_still_speaks():
    assert kind(peak(seed={"lift": "cable_car", "top": True})) == "cableCar"
    assert kind(peak(seed={"lift": "cable_car"})) == "liftsNearby"


def test_a_famous_mountain_is_famous_whatever_its_seed_says():
    three = next(e for e in seed_peaks.SEED if e["n"] == "Tre Cime di Lavaredo")
    assert three["wd"] in seed_peaks.FAMOUS_IDS
    assert seed_peaks.is_famous({"wd": three["wd"], "seed": {"why": "brief"}})
    assert not seed_peaks.is_famous({"wd": "Q0", "seed": {"why": "brief"}})
