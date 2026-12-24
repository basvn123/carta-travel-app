"""D25 (2026-12-24): a lift is a way up only when a person can ride it, and only
near this summit. Rows are the shapes the enrich step writes."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
sys.path.insert(0, str(ROOT / "pipeline" / "mountains"))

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
    assert pi.lift_of(p) == {"kind": "liftsNearby", "src": "osm", "m": 1200}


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
