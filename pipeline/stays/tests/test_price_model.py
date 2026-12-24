"""The price model behind the bed prices (D10): undated prices, real hostels, thin tiers.

Run:  python -m pytest pipeline/stays/tests -q
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import build_stays as B  # noqa: E402
import price_model as pm  # noqa: E402


def test_the_undated_price_is_raised_by_what_the_towns_with_both_sites_show():
    towns = {f"t{i}": {"dorm": {"hostelworld": [20.0] * 5, "booking": [30.0] * 5}} for i in range(pm.PAIR_TOWNS)}
    assert pm.source_factors(towns)["dorm"] == 1.5
    # Too few teaching towns: the measured fallback, never a guess from one town.
    assert pm.source_factors({"t0": towns["t0"]})["dorm"] == pm.FACTOR_FALLBACK["dorm"]


def test_a_factor_never_leaves_its_range():
    towns = {f"t{i}": {"dorm": {"hostelworld": [10.0] * 5, "booking": [90.0] * 5}} for i in range(8)}
    assert pm.source_factors(towns)["dorm"] == pm.FACTOR_RANGE[1]


def test_every_property_has_one_vote():
    # Dublin 2026-10: two misread Booking rows against fifteen hostels.
    level, n, undated = pm.pool({"booking": [121.0, 121.0], "hostelworld": [30.0] * 15})
    assert (level, n) == (30.0, 17)
    assert round(undated, 2) == 0.88
    assert pm.pool({}) == (None, 0, 0.0)


def test_a_card_of_the_hostel_search_must_be_a_hostel():
    assert pm.real_hostel("booking:dk/danhostel-rebild", set())
    assert pm.real_hostel("booking:fr/les-piaules", {"booking:fr/les-piaules"})
    assert not pm.real_hostel("booking:fr/grand-hotel-du-lac", set())


def test_a_thin_tier_leans_on_its_peers_and_a_full_one_does_not():
    thin, full = pm.shrink(200.0, 1, 100.0, "hotel3"), pm.shrink(200.0, 60, 100.0, "hotel3")
    assert 100 < thin < 115
    assert 180 < full < 200
    assert pm.shrink(200.0, 3, None, "hotel3") == 200.0
    assert pm.own_share(2, "hotel3") < pm.OWN_SHARE_MEASURED <= pm.own_share(8, "hotel3")


def test_the_peers_read_how_dear_a_town_is_from_its_other_tiers():
    towns = {f"a{i}": {"hotel3": (100.0, 20), "hotel4": (150.0, 20)} for i in range(10)}
    towns.update({f"b{i}": {"hotel3": (200.0, 20), "hotel4": (300.0, 20)} for i in range(10)})
    towns["dear"] = {"hotel4": (300.0, 20)}
    towns["cheap"] = {"hotel4": (150.0, 20)}
    p = pm.Peers(towns, {k: "PT" for k in towns})
    assert p.value("dear", "hotel3") > p.value("cheap", "hotel3") * 1.4
    assert p.value("dear", "hotel5") is None


# -- the gate for the first build of a new method ---------------------------

def _world(scale=1.0, tiers=("hotel3",)):
    return {f"PT{i}": {"beds": {k: round(100 * scale) for k in tiers},
                       "src": {k: {"q": "measured", "n": 9} for k in tiers}} for i in range(6)}


ISO = {f"PT{i}": "PT" for i in range(6)}


def _man(model=None):
    m = {"n": 6, "coverage": {"hotel3": {"measured": 6}}, "levels": {}, "cc_cov": {}}
    return m if model is None else dict(m, model=model)


def test_a_new_method_may_move_prices_once():
    new, old = _world(1.6), _world()
    fails, notes, rep = B.gates(new, ISO, {}, old, _man())
    assert not fails, fails
    assert any("method changed" in n for n in notes)
    assert any("jump PT hotel3" in r for r in rep), "the moves stay readable in the report"
    # The next build is of the same method, so the same move blocks again.
    assert B.gates(new, ISO, {}, old, _man(pm.MODEL))[0]


def test_a_new_method_does_not_hide_a_broken_scrape():
    old = _world()
    assert any("method PT hotel3" in f for f in B.gates(_world(2.5), ISO, {}, old, _man())[0])
    assert any("method PT hotel3" in f for f in B.gates(_world(0.4), ISO, {}, old, _man())[0])
    few = dict(list(_world().items())[:3])
    fails = B.gates(few, ISO, {}, old, _man())[0]
    assert any("method places" in f for f in fails) and any("method coverage" in f for f in fails)
    gone = {"ES0": _world()["PT0"]}
    assert any("lost every price" in f for f in B.gates(gone, dict(ISO, ES0="ES"), {}, old, _man())[0])
