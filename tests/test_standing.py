"""Standings say no more than the truth, and a city holds one slot (E11, D15, D23).

Synthetic places only, no catalogue needed. Before E11 a tie group got its best
member's percentile and rounding sharpened it again: 410 of 442 "Top n%" lines
of the 2026-11-08 master claimed too much. All four London airports also matched
the registers on their shared city coordinates, so London's World Heritage sat
on the Stansted row.

Runs under pytest.
"""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))

import apply_designations  # noqa: E402
import city_slot  # noqa: E402
import country_context_layer as ccl  # noqa: E402
import guided_search_layer  # noqa: E402
import standing  # noqa: E402


def town(score, country="Testland", cls="town"):
    return {"tier": "gem", "city": "x", "country": country, "iso2": "TL", "lat": 1.0, "lon": 1.0,
            "place": {"class": cls}, "rating": {"score": score}}


def london():
    """Four airport rows of one city: Stansted first in the file, Heathrow rated."""
    row = {"tier": "airport", "country": "United Kingdom", "iso2": "GB",
           "city_lat": 51.507, "city_lon": -0.128, "place": {"class": "metro"}}
    out = {i: dict(row, id=i, iata=i, city=f"London ({n})", lat=lat, lon=lon, gateway_of="LHR")
           for i, n, lat, lon in (("STN", "Stansted", 51.885, 0.235), ("LGW", "Gatwick", 51.148, -0.19),
                                  ("LHR", "Heathrow", 51.47, -0.4543), ("LTN", "Luton", 51.875, -0.368))}
    out["LHR"].pop("gateway_of")
    out["LHR"]["rating"] = {"score": 8.6}
    return out


# --- top_share ---------------------------------------------------------------

def test_a_tie_shares_the_lower_claim():
    scores = [9.0] * 5 + [5.0] * 95
    assert standing.top_share(9.0, scores) == 5        # not "top 1%"
    assert standing.tied(9.0, scores) == 5
    assert standing.shared_ranks(scores)[:6] == [1, 1, 1, 1, 1, 6]


def test_the_share_rounds_up_never_down():
    assert standing.top_share(9.0, [9.0] + [1.0] * 249) == 1
    assert standing.top_share(9.0, [9.0] * 3 + [1.0] * 249) == 2      # 1.19%
    assert standing.top_share(9.0, [9.0] * 2 + [1.0] * 7) == 23       # 22.2%


def test_the_last_place_and_a_group_of_one():
    assert standing.top_share(1.0, [3.0, 2.0, 1.0]) == 100
    assert standing.top_share(4.2, [4.2]) == 100
    with pytest.raises(ValueError):
        standing.top_share(1.0, [])


def test_no_claim_is_better_than_the_truth():
    scores = [round(3 + (i * 7919 % 71) / 10, 1) for i in range(437)]
    for s in set(scores):
        assert standing.top_share(s, scores) >= 100 * sum(x >= s for x in scores) / len(scores)


# --- country context ----------------------------------------------------------

def test_country_and_class_standing_on_a_tie():
    dests = {f"t{i}": town(9.0 if i < 2 else 5.0 + i / 100) for i in range(20)}
    out, _ = ccl.compute(dests)
    first = out["t0"]
    assert (first["country_rank"], first["country_tied"], first["country_top_pct"]) == (1, 2, 10)
    assert first["_class_rank"]["top"] == 10
    assert first["_class_rank"]["pct"] == 100          # the old field, which hid the tie


def test_airports_of_one_city_hold_one_slot():
    dests = {**london(), "t1": town(5.0, "United Kingdom"), "t2": town(6.0, "United Kingdom")}
    out, _ = ccl.compute(dests)
    assert out["LHR"]["country_n"] == 3 and out["LHR"]["country_rank"] == 1
    for gate in ("STN", "LGW", "LTN"):
        assert out[gate] == {f: None for f in ccl.FIELDS}


# --- city slots ---------------------------------------------------------------

def test_the_primary_stands_for_the_city():
    dests = london()
    assert city_slot.slots(dests) == {"LHR": ["LHR", "STN", "LGW", "LTN"]}
    assert set(city_slot.primary_of(dests).values()) == {"LHR"}
    assert city_slot.centre(dests["LHR"]) == (51.507, -0.128)


def test_two_places_with_one_name_stay_two():
    dests = {"a": town(5.0), "b": town(6.0)}
    assert city_slot.slots(dests) == {"a": ["a"], "b": ["b"]}


def test_a_register_lands_on_the_primary_only():
    rows = apply_designations.dest_rows(london())
    assert [r[0] for r in rows] == ["LHR"]
    did, km = apply_designations.match(51.4994, -0.1273, "Palace of Westminster", rows)
    assert did == "LHR" and km < 1


def test_vibes_are_measured_from_the_city():
    dests = london()
    beside_the_runway = [(51.4700, -0.4543)]
    in_town = [(51.5080, -0.1290)]
    rows = guided_search_layer.place_rows(dests, {"beach": {"GB": beside_the_runway},
                                                  "lake": {"GB": in_town}})
    assert list(rows) == ["LHR"]
    assert "lake" in rows["LHR"]["nb"]
    assert rows["LHR"]["nb"].get("beach", 99) > 20
