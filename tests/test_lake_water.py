"""D25 (2026-12-24): only standing water is a lake. The map extract also holds
the shore objects, and named ones came through as lakes. Rows are real ones
from the live lake tab of that day, with the tags the map gives them."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
sys.path.insert(0, str(ROOT / "pipeline" / "lakes"))

import export_lakes as el  # noqa: E402
import harvest_lakes as hl  # noqa: E402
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
                       ("Fürstenberger Innensee", {"natural": "water", "water": "canal"}),
                       ("Fontein der Geknielden", {"natural": "water", "amenity": "fountain"}),
                       ("Fontaine de Jouvence", {"natural": "water", "man_made": "drinking_fountain"}),
                       ("Yachthafen Bregenz", {"natural": "water", "leisure": "marina"}),
                       ("Albert Dock", {"natural": "water", "waterway": "dock"}),
                       ("Royal Dock", {"natural": "water", "water": "dock"})):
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


def test_a_second_tier_lake_needs_a_person_beside_the_list():
    derwentwater = "Q934551"
    assert seed_lakes.is_famous({"wd": derwentwater, "seed": {"why": "editorial"}})
    assert not seed_lakes.is_famous({"wd": derwentwater})
    assert not seed_lakes.is_famous({"wd": "Q0", "seed": {"why": "editorial"}})


def test_the_tags_the_rule_reads_are_kept():
    assert {k for k, _ in osm_water.ALSO_SAYS_NO} <= set(osm_water.KEEP_KEYS)


def test_a_sweep_under_older_rules_is_made_again(tmp_path, monkeypatch):
    monkeypatch.setattr(osm_water, "CACHE", tmp_path)
    monkeypatch.setattr(osm_water, "newest_pbf", lambda slug: ("2026-12-01", tmp_path / "x.pbf"))
    monkeypatch.setattr(osm_water, "build_extract", lambda *a, **k: tmp_path / "x.pbf")
    monkeypatch.setattr(osm_water, "join_shore", lambda *a: None)
    seen = []

    def scan(*a, **k):
        seen.append(1)
        return [({"osm_id": "w1", "name": "Lake", "area_ha": 9, "tags": {"natural": "water"}}, None)]

    monkeypatch.setattr(osm_water, "scan_waters", scan)
    (tmp_path / "osm_MT.json").write_text('{"waters": []}', encoding="utf-8")
    assert len(osm_water.sweep_country("MT")["waters"]) == 1
    osm_water.sweep_country("MT")
    assert len(seen) == 1


def test_a_new_seed_and_a_new_sweep_reach_a_harvested_country(monkeypatch):
    saved = {}
    old = {"lakes": [{"wd": "Q1", "name": "Balaton", "seed": {"name": "Balaton"}}], "osm_swept_at": "a"}
    monkeypatch.setattr(hl, "load_cache", lambda stage, cc: old)
    monkeypatch.setattr(hl, "save_cache", lambda stage, cc, data: saved.update(data))
    monkeypatch.setattr(hl, "_osm_sweep", lambda cc: {"swept_at": "a", "waters": []})

    def answers(cc, rows, lang):
        rows[0]["seed"] = {"name": "Balaton"}
        return rows + [{"wd": "Q2", "name": "Velence", "seed": {"name": "Velence"}}], 2, []

    monkeypatch.setattr(hl, "resolve_seed", answers)
    assert [r["wd"] for r in hl.harvest_country("HU")["lakes"]] == ["Q1", "Q2"]
    assert len(saved["lakes"]) == 2
    # Nobody answers: the pins stay as they are.
    monkeypatch.setattr(hl, "resolve_seed", lambda cc, rows, lang: (rows, 0, ["Balaton"]))
    assert hl.harvest_country("HU") is old and old["lakes"][0]["seed"]
    # A newer sweep is folded in, which pins the seeds as well.
    monkeypatch.setattr(hl, "_osm_sweep", lambda cc: {"swept_at": "b", "waters": []})
    monkeypatch.setattr(hl, "fold_osm", lambda cc: "folded")
    assert hl.harvest_country("HU") == "folded"
