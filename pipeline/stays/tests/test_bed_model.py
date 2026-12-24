"""The price model behind the bed prices (D10): undated prices, real hostels, thin tiers.

Run:  python -m pytest pipeline/stays/tests -q
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import build_stays as B  # noqa: E402
import bed_model as pm  # noqa: E402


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


# -- another town's hotels ---------------------------------------------------

WHERE = {"civita-a": (39.8, 16.3), "civita-b": (42.6, 12.1), "orvieto": (42.7, 12.1),
         "amiens": (49.9, 2.3), "camon": (43.0, 1.9)}


def test_a_namesake_loses_the_hotels_that_stand_in_the_other_town():
    homes = {f"booking:it/casa-{i}" for i in range(10)}
    out = pm.strangers({"civita-a": homes | {"booking:it/own"}, "civita-b": set(homes), "orvieto": set(homes)}, WHERE,
                       {"civita-a": "Civita", "civita-b": "Civita di Bagnoregio", "orvieto": "Orvieto"})
    assert out == {"civita-a": homes}


def test_a_hotel_named_after_the_town_settles_it():
    hotels = {f"booking:fr/hotel-{i}-amiens" for i in range(6)}
    out = pm.strangers({"amiens": set(hotels), "camon": set(hotels)}, WHERE, {"amiens": "Amiens", "camon": "Camon"})
    assert out == {"camon": hotels}


def test_when_nothing_settles_it_both_lose_the_shared_list_only():
    shared = {f"booking:it/x-{i}" for i in range(6)}
    out = pm.strangers({"civita-a": shared | {"booking:it/own"}, "civita-b": shared | {f"booking:it/y-{i}" for i in range(20)}},
                       WHERE, {"civita-a": "Civita", "civita-b": "Civita di Bagnoregio"})
    # A third of the list or more is in doubt for the first town only.
    assert out == {"civita-a": shared}


def test_the_build_does_not_price_a_town_on_its_namesake():
    import datetime as dt
    day = dt.date(2027, 5, 4)
    def rows(dest, keys, price):
        return [{"dest": dest, "src": "booking", "kind": "hotel", "bed": "room", "adults": 2, "stars": 3, "key": k,
                 "day": day, "price": price, "cap": day, "tax_included": 1, "from_or_discount": None} for k in keys]
    far = [f"booking:it/casa-{i}" for i in range(12)]
    dests = [{"id": i, "iso2": "IT", "city": i, "lat": WHERE[i][0], "lon": WHERE[i][1]} for i in ("civita-a", "civita-b", "orvieto")]
    recs = B.build(dests, rows("civita-a", far, 100) + rows("civita-b", far, 100) + rows("orvieto", far, 100))
    assert "civita-a" not in recs and recs["orvieto"]["beds"]["hotel3"] == 100


# -- the gate for the first build of a new method ---------------------------

def _world(scale=1.0, tiers=("hotel3",)):
    return {f"PT{i}": {"beds": {k: round(100 * scale) for k in tiers},
                       "src": {k: {"q": "measured", "n": 9} for k in tiers}} for i in range(6)}


ISO = {f"PT{i}": "PT" for i in range(6)}


def _man(model=None, tiers=("hotel3",)):
    m = {"n": 6, "coverage": {k: {"measured": 6} for k in tiers}, "levels": {}, "cc_cov": {}}
    return m if model is None else dict(m, model=model)


def test_a_new_method_may_move_prices_once():
    new, old = _world(1.6, ("dorm",)), _world(tiers=("dorm",))
    fails, notes, rep = B.gates(new, ISO, {}, old, _man(tiers=("dorm",)))
    assert not fails, fails
    assert any("method changed" in n for n in notes)
    assert sum("jump PT" in r for r in rep) == 7, "the country and all six towns stay readable in the report"
    # The next build is of the same method, so the same move blocks again.
    assert B.gates(new, ISO, {}, old, _man(pm.MODEL, ("dorm",)))[0]


def test_a_new_method_gives_hotels_no_free_pass():
    fails = B.gates(_world(1.6), ISO, {}, _world(), _man())[0]
    assert any("method PT hotel3: 100 -> 160, more than x1.25" in f for f in fails), fails


def test_a_new_method_may_not_lose_a_country_s_tier():
    both = ("dorm", "hotel3")
    fails = B.gates(_world(tiers=("dorm",)), ISO, {}, _world(tiers=both), _man(tiers=both))[0]
    assert any("method PT hotel3: 6 -> 0 priced towns" in f for f in fails), fails
    # Private rooms leave on purpose: the hostel search sold hotels and flats as them.
    both = ("dorm", "private")
    assert not [f for f in B.gates(_world(tiers=("dorm",)), ISO, {}, _world(tiers=both), _man(tiers=both))[0]
                if "PT private" in f]


def test_a_new_method_does_not_hide_a_broken_scrape():
    old = _world()
    assert any("method PT hotel3" in f for f in B.gates(_world(2.5), ISO, {}, old, _man())[0])
    assert any("method PT hotel3" in f for f in B.gates(_world(0.4), ISO, {}, old, _man())[0])
    few = dict(list(_world().items())[:3])
    fails = B.gates(few, ISO, {}, old, _man())[0]
    assert any("method places" in f for f in fails) and any("method coverage" in f for f in fails)
    gone = {"ES0": _world()["PT0"]}
    assert any("lost every price" in f for f in B.gates(gone, dict(ISO, ES0="ES"), {}, old, _man())[0])
