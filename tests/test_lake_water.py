"""D25 (2026-12-24): only standing water is a lake. The map extract also holds
the shore objects, and named ones came through as lakes. Rows are real ones
from the live lake tab of that day, with the tags the map gives them."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
sys.path.insert(0, str(ROOT / "pipeline" / "lakes"))

import export_lakes as el  # noqa: E402
import osm_water  # noqa: E402
import seed_lakes  # noqa: E402


def row(name, tags, sources=("osm",), **extra):
    return {"name": name, "osm_id": "w1", "osm_tags": tags, "sources": list(sources), **extra}


def test_shore_objects_and_running_water_are_not_lakes():
    for name, tags in (("LAGO Eupen Wetzlarbad", {"leisure": "water_park"}),
                       ("Lago Brugge Olympia", {"leisure": "sports_centre", "sport": "swimming"}),
                       ("Parkplatz Pfordter See", {"amenity": "parking"}),
                       ("Camping Laacher See", {"tourism": "camp_site"}),
                       ("Badestrand Obernzenner See", {"natural": "beach"}),
                       ("Port de la Perle du Lac", {"leisure": "marina"}),
                       ("Blindheimer Badesee", {"leisure": "swimming_area"}),
                       ("Lough Foyle", {"natural": "water", "water": "river"}),
                       ("Fürstenberger Innensee", {"natural": "water", "water": "canal"})):
        assert not osm_water.is_lake_water(tags), name
        assert el.not_a_lake(row(name, tags)), name


def test_standing_water_stays():
    for tags in ({"natural": "water"},
                 {"natural": "water", "water": "lake"},
                 {"natural": "water", "water": "pond", "leisure": "swimming_area"},
                 {"water": "reservoir"},
                 {"natural": "water", "water": "lake;river"},
                 {"natural": "water", "water": "oxbow"}):
        assert osm_water.is_lake_water(tags), tags
        assert not el.not_a_lake(row("Badesee", tags))


def test_a_person_and_wikidata_overrule_the_map():
    river = {"natural": "water", "water": "river"}
    assert not el.not_a_lake(row("Skradinski buk", river, seed={"why": "brief"}))
    assert not el.not_a_lake(row("Lago di Garda", river, sources=("osm", "wikidata"), wd="Q6414"))
    # No tags kept means we do not know, and that is no reason to drop a row.
    assert not el.not_a_lake(row("Unknown", {}))


def test_a_lake_gives_back_what_a_car_park_lent_it():
    lake = row("Schliersee", {"amenity": "parking"}, sources=("osm", "wikidata"), wd="Q1",
               area_km2=0.004, area_from="osm")
    out = el.drop_shore_facts(lake)
    assert out["osm_id"] == "" and out["area_km2"] is None and "area_from" not in out
    assert lake["area_km2"] == 0.004
    own = el.drop_shore_facts(dict(lake, area_km2=2.2, area_from="wikidata"))
    assert own["area_km2"] == 2.2
    real = dict(lake, osm_tags={"natural": "water"})
    assert el.drop_shore_facts(real) is real


def test_a_famous_lake_is_famous_whatever_its_seed_says():
    garda = next(iter(seed_lakes.FAMOUS_IDS))
    assert len(seed_lakes.FAMOUS_IDS) > 200
    assert seed_lakes.is_famous({"wd": garda, "seed": {"why": "brief"}})
    assert seed_lakes.is_famous({"wd": None, "seed": {"why": "famous"}})
    assert not seed_lakes.is_famous({"wd": None, "seed": {"why": "brief"}})
    assert not seed_lakes.is_famous({"wd": "Q0"})
