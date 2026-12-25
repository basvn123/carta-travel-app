"""D13: a composed trip reads the island from the position, as the app does.

    python -m pytest tests/test_trip_islands.py -q
"""

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline" / "trips"))

import trip_model as M  # noqa: E402


def stop(city, iso2, lat, lon, **transit):
    return {"city": city, "raw_city": city, "iso2": iso2, "lat": lat, "lon": lon, "transit": transit}


TAORMINA = stop("Taormina", "IT", 37.85, 15.29)
PALERMO = stop("Palermo", "IT", 38.12, 13.36, road_connected=False)
REGGIO = stop("Reggio Calabria", "IT", 38.11, 15.65)


def test_a_town_without_the_flag_is_on_its_island():
    assert M.landmass_of(TAORMINA) == M.landmass_of(PALERMO) == "sicily"
    assert M.leg(TAORMINA, PALERMO)["ok"]


def test_no_overland_leg_over_the_strait():
    assert M.landmass_of(REGGIO) == "continent"
    assert M.leg(TAORMINA, REGGIO)["why"] == "sea_crossing"


@pytest.mark.parametrize("d,want", [
    (stop("Krk (Ba\u0161ka)", "HR", 44.97, 14.75, road_connected=False), "continent"),
    (stop("\u00cele de R\u00e9", "FR", 46.2, -1.43, road_connected=False), "continent"),
    (stop("Vis", "HR", 43.06, 16.18, road_connected=False), "island:Vis"),
    ({"city": "Nowhere", "iso2": "IT", "transit": {}}, "continent"),
])
def test_bridged_unboxed_and_unplaced_stops(d, want):
    assert M.landmass_of(d) == want
