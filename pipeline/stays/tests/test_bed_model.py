"""The price model behind the bed prices (D10): undated prices, real hostels, thin tiers.

Run:  python -m pytest pipeline/stays/tests -q
"""

import math
import sys
from datetime import date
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


def test_few_properties_do_not_read_measured():
    assert pm.own_share(2, "hotel3") < pm.OWN_SHARE_MEASURED <= pm.own_share(8, "hotel3")
    assert all(pm.own_share(8, t) >= pm.OWN_SHARE_MEASURED > pm.own_share(2, t) for t in pm.TIERS)
    assert pm.own_share(7, "bnb_home") < pm.OWN_SHARE_MEASURED      # a home price needs 8


def test_a_home_is_the_one_at_30_percent_from_the_cheapest():
    homes = [50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 900]
    assert pm.pool({"booking": homes}, share=pm.HOME_POINT)[:2] == (80, 11)
    assert pm.pool({"booking": homes})[0] == 100                    # every other kind keeps its median
    assert pm.at([10, 20], 0.3) == 13 and pm.at([7], 0.3) == 7 and pm.at([3, 1, 2], 0.5) == 2


def test_a_home_without_a_room_is_held_against_the_homes_nearby():
    where = {"x": (45.0, 10.0), "far": (47.0, 10.0), **{f"t{i}": (45.0 + i / 20, 10.0) for i in range(9)}}
    land = dict.fromkeys(where, "IT")
    near = {f"t{i}": (100, 20, True) for i in range(4)}
    assert pm.lone_homes({"x": (151, 20, False), **near}, where, land) == {"x": 1.51}
    assert pm.lone_homes({"x": (150, 20, False), **near}, where, land) == {}
    assert pm.lone_homes({"x": (400, 20, True), **near}, where, land) == {}         # its own room speaks
    assert pm.lone_homes({"far": (400, 20, False), **near}, where, land) == {}      # nobody within 60 km
    assert pm.lone_homes({"x": (400, 20, False), **dict(list(near.items())[:3])}, where, land) == {}
    # A neighbour counts with a room of its own, 8 homes and the same country.
    for other in ((100, 20, False), (100, 7, True)):
        assert pm.lone_homes({"x": (400, 20, False), **near, "t3": other}, where, land) == {}
    assert pm.lone_homes({"x": (400, 20, False), **near}, where, {**land, "t3": "CH"}) == {}
    # Only the eight nearest: a ninth, dear and further away, does not lift the middle.
    eight = {f"t{i}": (100 if i < 4 else 300, 20, True) for i in range(8)}
    assert pm.lone_homes({"x": (301, 20, False), **eight}, where, land) == {"x": 1.5}
    assert pm.lone_homes({"x": (301, 20, False), **eight, "t8": (300, 20, True)}, where, land) == {"x": 1.5}


# -- another town's hotels ---------------------------------------------------

WHERE = {"civita-a": (39.8, 16.3), "civita-b": (42.6, 12.1), "orvieto": (42.7, 12.1),
         "amiens": (49.9, 2.3), "camon": (43.0, 1.9)}


def booking(prefix, n, cc="it"):
    return {f"booking:{cc}/{prefix}-{i}" for i in range(n)}


def test_a_namesake_loses_its_whole_list():
    # The rest of the list came from the same wrong search, though no other place lists it.
    homes, rest = booking("casa", 10), booking("bagnoregio", 5)
    out = pm.strangers({"civita-a": homes | rest, "civita-b": set(homes), "orvieto": set(homes)}, WHERE,
                       {"civita-a": "Civita", "civita-b": "Civita di Bagnoregio", "orvieto": "Orvieto"})
    assert out == {"civita-a": homes | rest}


def test_a_hotel_named_after_the_town_settles_it():
    hotels = {f"booking:fr/hotel-{i}-amiens" for i in range(6)}
    out = pm.strangers({"amiens": set(hotels), "camon": set(hotels)}, WHERE, {"amiens": "Amiens", "camon": "Camon"})
    assert out == {"camon": hotels}


def test_when_nothing_settles_it_a_list_that_is_a_third_in_doubt_goes():
    shared = booking("x", 6)
    out = pm.strangers({"civita-a": shared | {"booking:it/own"}, "civita-b": shared | booking("y", 20)},
                       WHERE, {"civita-a": "Civita", "civita-b": "Civita di Bagnoregio"})
    assert out == {"civita-a": shared | {"booking:it/own"}}


TOWNS = {"bautzen": (51.18, 14.42), "usti": (50.66, 14.03), "pirna": (50.96, 13.94), "decin": (50.78, 14.21),
         "cuneo": (44.39, 7.55), "prato": (43.88, 11.10), "mondovi": (44.39, 7.82), "limone": (44.20, 7.58),
         "maruggio": (40.32, 17.57), "manduria": (40.40, 17.63), "bevagna": (42.93, 12.61)}


def test_a_hotel_with_the_towns_own_name_stays_with_it():
    # Usti's neighbours list these hotels, so they count for Usti; the seven that say Bautzen do not move.
    own = {f"booking:de/hotel-{i}-bautzen" for i in range(7)}
    shared = own | booking("saechsische-schweiz", 8, "de")
    out = pm.strangers({"bautzen": shared | booking("oberlausitz", 40, "de"), "usti": shared | booking("cz", 40, "cz"),
                        "decin": set(shared)}, TOWNS, {"bautzen": "Bautzen", "usti": "Ústí nad Labem", "decin": "Decin"})
    assert not own & out.get("bautzen", set())


def test_two_or_three_shared_hotels_flag_nobody():
    # Cuneo lost three hotels to "Prato", whose list stood in Prato Nevoso next door.
    three = {"booking:it/best-western-principe", "booking:it/royal-superga", "booking:it/palazzo-lovera"}
    out = pm.strangers({"cuneo": three | booking("cn", 20), "prato": three | booking("nevoso", 20), "mondovi": set(three)},
                       TOWNS, {"cuneo": "Cuneo", "prato": "Prato", "mondovi": "Mondovì"})
    assert out == {}


def test_a_list_read_by_hand_is_left_out_until_it_is_asked_again():
    # Bevagna in Umbria got San Pietro in Bevagna, next to Maruggio in Apulia: once its rows
    # are out by date, Maruggio keeps its homes.
    wrong = B.wrong_lists()
    assert {"gem:trevi", "gem:bevagna", "gem:prato", "LHR", "ORY", "CIA", "LIN", "VCE", "OTP"} <= set(wrong)
    assert not {"gem:maruggio", "gem:formentera", "gem:edam-volendam"} & set(wrong)
    assert all(day == "2026-12-24" for day in wrong.values())


def test_old_rows_of_a_wrong_list_go_and_new_ones_stay(tmp_path):
    from common import insert_obs, journal, migrate_scrape
    con = journal(tmp_path / "j.sqlite")
    migrate_scrape(con)
    for key, day in (("it/fontana-di-trevi", "2026-10-25"), ("it/villa-trevi-umbria", "2026-12-25")):
        for dest in ("gem:trevi", "gem:spello"):
            insert_obs(con, source="booking", dest_id=dest, prop_key=key, kind="hotel", stars=3, bed="room", adults=2,
                       chk_in="2027-05-18", nights=1, price_eur=100, captured=day + "T10:00:00Z", currency="EUR",
                       unit="room", tax_included=1, from_or_discount=0, per_text="1 night, 2 adults")
    got = B.load_obs(con, {"gem:trevi": "IT", "gem:spello": "IT"}, wrong={"gem:trevi": "2026-12-24"})
    con.close()
    assert sorted((o["dest"], o["key"]) for o in got) == [
        ("gem:spello", "booking:it/fontana-di-trevi"), ("gem:spello", "booking:it/villa-trevi-umbria"),
        ("gem:trevi", "booking:it/villa-trevi-umbria")]


def test_an_undated_from_price_is_never_measured():
    town = {"dorm": [{"src": "hostelworld", "key": f"hostelworld:{i}", "price": 20, "day": date(2027, m, 12)}
                     for i in range(12) for m in (1, 7)]}
    level, n, own = B.price_levels({"prague": town})[0]["prague"]["dorm"]
    assert n == 12, "a hostel counts once, however many dates were asked"
    assert level == 20 * pm.FACTOR_FALLBACK["dorm"] and own < pm.OWN_SHARE_MEASURED
    town["dorm"] += [{"src": "booking", "key": f"booking:{i}", "price": 30, "day": date(2027, 5, 4)} for i in range(3)]
    assert B.price_levels({"prague": town})[0]["prague"]["dorm"][2] >= pm.OWN_SHARE_MEASURED


def test_the_airports_of_one_city_share_its_beds():
    dests = [{"id": "LIN", "tier": "airport", "iso2": "IT", "city": "Milan (Linate)", "lat": 45.46, "lon": 9.19},
             {"id": "MXP", "tier": "airport", "iso2": "IT", "city": "Milan (Malpensa)", "lat": 45.46, "lon": 9.19},
             {"id": "BLQ", "tier": "airport", "iso2": "IT", "city": "Bologna", "lat": 44.49, "lon": 11.34}]
    out = B.one_city(dests, [{"dest": "LIN", "key": "a"}, {"dest": "BLQ", "key": "b"}])
    assert sorted((o["dest"], o["key"]) for o in out) == [("BLQ", "b"), ("LIN", "a"), ("MXP", "a")]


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


def test_a_named_move_passes_the_method_gate_and_nothing_else_does():
    new, old = _world(1.6), _world()
    said = [{"key": "PT:hotel3", "old": 100, "new": 160}]
    assert not B.gates(new, ISO, {}, old, _man(), explain=said)[0]
    assert B.gates(_world(1.7), ISO, {}, old, _man(), explain=said)[0], "another value is another move"
    both = ("dorm", "hotel3")
    gone = B.gates(_world(tiers=("dorm",)), ISO, {}, _world(tiers=both), _man(tiers=both),
                   explain=[{"key": "PT:hotel3:towns", "old": 6, "new": 0}])[0]
    assert any("method PT hotel3: 6 -> 0" in f for f in gone), "a tier that is gone cannot be explained away"


def test_a_new_method_does_not_hide_a_broken_scrape():
    old = _world()
    assert any("method PT hotel3" in f for f in B.gates(_world(2.5), ISO, {}, old, _man())[0])
    assert any("method PT hotel3" in f for f in B.gates(_world(0.4), ISO, {}, old, _man())[0])
    few = dict(list(_world().items())[:3])
    fails = B.gates(few, ISO, {}, old, _man())[0]
    assert any("method places" in f for f in fails) and any("method coverage" in f for f in fails)
    said = lambda n: B.gates(few, ISO, {}, old, _man(), explain=[{"key": "all:places", "old": 12, "new": n}])[0]
    assert not any("method places" in f for f in said(3)) and any("method coverage" in f for f in said(3))
    assert any("method places" in f for f in said(4)), "another number is another loss"
    many, was = {f"PT{i}": _world()["PT0"] for i in range(3246)}, _man() | {"n": 3353}
    real = [{"key": "all:places", "old": 3353, "new": 3269}]
    lost = [f for f in B.gates(many, dict.fromkeys(many, "PT"), {}, old, was, explain=real)[0] if "method places" in f]
    assert lost == ["method places: 3353 -> 3246"], "without the hostel run the named loss does not hold"
    gone = {"ES0": _world()["PT0"]}
    assert any("lost every price" in f for f in B.gates(gone, dict(ISO, ES0="ES"), {}, old, _man())[0])
