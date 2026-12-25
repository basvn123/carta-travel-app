"""The watch list for famous places (ROADMAP D15): its form, how a place is found, and no news on the shipped wire."""
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
import destination_watch as W  # noqa: E402

WATCH = json.loads(W.LIST.read_text(encoding="utf-8"))
GHENT = {"wd": "Q1296", "name": "Ghent", "iso2": "BE", "kind": "town", "lat": 51.05, "lon": 3.72}


def test_every_row_can_be_checked():
    ids = [r["wd"] for r in WATCH["places"]]
    assert len(ids) == len(set(ids)) > 500
    for r in WATCH["places"]:
        assert r["name"] and r["kind"] in ("town", "area") and r["iso2"] in W.PAGES, r
        assert 27 < r["lat"] < 72 and -32 < r["lon"] < 45, r
        assert r["source"].startswith("https://en.wikivoyage.org/wiki/"), r
        assert ("stands" in r) != (r["wd"] in WATCH["known_missing"]), f"run pipeline/destination_watch.py --accept: {r}"
    assert all(len(why) > 10 for why in WATCH["known_missing"].values())
    without = set(W.PAGES) - {r["iso2"] for r in WATCH["places"] if r["kind"] == "town"}
    assert without == W.NO_TOWNS, f"no town listed: {without}"


def test_no_famous_place_went_missing():
    dests = json.loads(W.WIRE.read_text(encoding="utf-8"))["destinations"]
    rows, new = W.check(WATCH, dests)
    assert not new, (f"lost: {[(r['name'], r.get('stands')) for r in new]}. Add the place, or name the reason in known_missing, "
                     "or see that another row rightly stands for it. Then run pipeline/destination_watch.py --accept")
    back = W.back(WATCH, rows)
    assert not back, f"no longer missing, run pipeline/destination_watch.py --accept: {back}"


def test_what_stands_for_a_place():
    def one(**d):
        return W.stands_for(GHENT, {"x": {"city": "Elsewhere", "lat": 51.05, "lon": 3.72, **d}})[0]
    assert one(city="Ghent (Gent)", lat=51.1) == "here"
    assert one(city="Gent") == "other"                        # the same point under another name
    assert one(lat=51.12) == "near"
    assert one(lat=51.3) == "missing"
    assert one(city="Ghent", lat=52.0) == "missing"           # a namesake far away
    assert one(lat=48.0, city_lat=51.05, city_lon=3.72) == "other"     # an airport row stands at its town


def test_a_part_of_the_name_and_a_border_need_a_short_way():
    moors = {**GHENT, "name": "North York Moors", "kind": "area"}
    assert W.stands_for(moors, {"x": {"city": "York", "lat": 51.47, "lon": 3.72, "iso2": "BE"}})[0] == "missing"
    assert W.stands_for(moors, {"x": {"city": "York", "lat": 51.12, "lon": 3.72, "iso2": "BE"}})[0] == "here"
    for iso2, state in (("BE", "near"), ("NL", "missing")):
        assert W.stands_for({**GHENT, "kind": "area"}, {"x": {"city": "Elsewhere", "lat": 51.3, "lon": 3.72, "iso2": iso2}})[0] == state


def test_a_place_that_leaves_a_neighbour_behind_is_news():
    ghent, near = {"city": "Ghent", "lat": 51.05, "lon": 3.72}, {"city": "Elsewhere", "lat": 51.095, "lon": 3.72}
    far, twin = {"city": "Ghent South", "lat": 51.3, "lon": 3.72}, {"city": "Ghent", "lat": 51.06, "lon": 3.72}
    watch = {"places": [dict(GHENT)], "known_missing": {}}
    W.accept(watch, {"g": ghent, "n": near})
    assert watch["places"][0]["stands"] == ["here", "g", 0.0]
    assert W.check(watch, {"g": ghent, "n": near})[1] == []
    assert W.check(watch, {"n": near})[1] == watch["places"]             # 5 km off, another place
    assert W.check(watch, {"n": {**near, "lat": 51.07}})[1] == watch["places"]     # 2 km off, still another place
    assert W.check(watch, {"f": far})[1] == watch["places"]              # its name, 28 km off
    assert W.check(watch, {"t": twin, "n": near})[1] == []               # a twin that takes over
    W.accept(watch, {"n": near}, only_new=True)
    assert W.check(watch, {"n": near})[1] == watch["places"]             # a new harvest does not hide it
    W.accept(watch, {"n": near})
    assert W.check(watch, {"n": near})[1] == []


def test_an_area_under_another_name_is_news_when_it_leaves():
    gorge = {**GHENT, "name": "Verdon Gorge", "kind": "area"}
    own, off = {"city": "Gorges du Verdon", "lat": 51.05, "lon": 3.72, "iso2": "BE"}, {"city": "Elsewhere", "lat": 51.2, "lon": 3.72, "iso2": "BE"}
    watch = {"places": [gorge], "known_missing": {}}
    W.accept(watch, {"o": own, "n": off})
    assert gorge["stands"][:2] == ["other", "o"]
    assert W.check(watch, {"n": off})[1] == [gorge]
    assert W.words("Þórsmörk") == W.words("Thórsmörk")


def test_the_advice_ends_in_green():
    ghent = {"g": {"city": "Ghent", "lat": 51.05, "lon": 3.72}}
    watch = {"places": [dict(GHENT)], "known_missing": {}}
    W.accept(watch, ghent)
    watch["known_missing"]["Q1296"] = "refused, a reason"
    W.accept(watch, {})
    assert "stands" not in watch["places"][0] and watch["known_missing"]
    assert W.back(watch, W.check(watch, {})[0]) == []
    assert W.back(watch, W.check(watch, ghent)[0]) == ["Ghent"]
    W.accept(watch, ghent)
    assert watch["known_missing"] == {} and watch["places"][0]["stands"][0] == "here"


def test_the_harvest_takes_point_and_id_from_the_best_source(monkeypatch):
    page = """==Cities==
* {{marker|type=city|name=[[Ghent]]|lat=51.05|long=3.72|wikidata=Q1}}
* {{marker|type=city|name=[[Esch]]|lat=49.5|long=5.98|wikidata=Q16010}}
* [[Lier]]
==Other destinations==
* {{marker|type=other|name=[[Glacier]]|wikidata=Q737657}}
* [[Nowhere]]
"""
    pages = {"Ghent": {"title": "Ghent", "pageprops": {"wikibase_item": "Q1296"}, "coordinates": [{"lat": 0, "lon": 0}]},
             "Esch": {"title": "Red Rocks", "pageprops": {"wikibase_item": "Q99"}},
             "Lier": {"title": "Lier", "pageprops": {"wikibase_item": "Q5"}, "coordinates": [{"lat": 51.1, "lon": 4.5}]},
             "Glacier": {"title": "Glacier"}, "Nowhere": {"title": "Nowhere"}}

    def by_title(titles, **params):
        return ({t: {"revisions": [{"slots": {"main": {"*": page}}}]} for t in titles} if params["prop"] == "revisions"
                else {t: pages[t] for t in titles})
    monkeypatch.setattr(W, "PAGES", {"BE": ["Belgium"]})
    monkeypatch.setattr(W, "by_title", by_title)
    monkeypatch.setattr(W, "points", lambda ids: {"Q737657": (64.6, -20.2)} if ids == ["Q5", "Q737657"] else {})
    got = {r["name"]: (r["wd"], r["kind"], r["lat"], r["lon"]) for r in W.harvest()}
    assert got == {"Ghent": ("Q1296", "town", 51.05, 3.72), "Esch": ("Q16010", "town", 49.5, 5.98),
                   "Lier": ("Q5", "town", 51.1, 4.5), "Glacier": ("Q737657", "area", 64.6, -20.2)}
    page = "==Towns we like==\n* [[Ghent]]"
    with pytest.raises(SystemExit, match="no towns read"):
        W.harvest()


def test_a_lost_place_is_news_once_it_is_not_known():
    watch = {"places": [GHENT], "known_missing": {}}
    assert W.check(watch, {})[1] == [GHENT]
    assert W.check({**watch, "known_missing": {"Q1296": "waits for the next round"}}, {})[1] == []


def test_the_country_page_is_read_by_its_markers():
    text = """==Regions==
* [[Flanders]]
==Cities==<!--before adding
a city, ask-->
* [[File:Gent.jpg|thumb|near [[Bruges]]]]{{marker|type=city|name=[[Ghent]]|lat=51.05| long=-3.72|wikidata=Q1296}} not [[Paris]]
* {{listing | type=city
| name=[[Luxembourg (city)|Luxembourg City]] | alt=
}}
* {{marker|type=city|name=No link}} close to [[Rome]]
* '''[[Lier]]''' small
===Other destinations===
* [[Ardennes]]
==Understand==
* [[Dutch]]
"""
    assert W.listed(text) == [("town", "Ghent", (51.05, -3.72), "Q1296"), ("town", "Luxembourg (city)", None, None),
                              ("town", "Lier", None, None), ("area", "Ardennes", None, None)]
