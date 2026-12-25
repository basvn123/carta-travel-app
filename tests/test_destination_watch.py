"""The watch list for famous places (ROADMAP D15): its form, how a place is found, and no news on the shipped wire."""
import json
import sys
from pathlib import Path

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
    assert all(len(why) > 10 for why in WATCH["known_missing"].values())


def test_no_famous_place_went_missing():
    dests = json.loads(W.WIRE.read_text(encoding="utf-8"))["destinations"]
    rows, new = W.check(WATCH, dests)
    assert not new, f"new on the missing list: {[r['name'] for r in new]}. Add the place, or name the reason in known_missing"
    state = {r["wd"]: s for r, s, _, _ in rows}
    back = [wd for wd in WATCH["known_missing"] if state.get(wd) != "missing"]
    assert not back, f"no longer missing, take them out of known_missing: {back}"


def test_what_stands_for_a_place():
    def one(**d):
        return W.stands_for(GHENT, {"x": {"city": "Elsewhere", "lat": 51.05, "lon": 3.72, **d}})[0]
    assert one(city="Ghent (Gent)", lat=51.1) == "here"
    assert one(city="Gent") == "other"                        # the same point under another name
    assert one(lat=51.12) == "near"
    assert one(lat=51.3) == "missing"
    assert one(city="Ghent", lat=52.0) == "missing"           # a namesake far away
    assert one(lat=48.0, city_lat=51.05, city_lon=3.72) == "other"     # an airport row stands at its town
    assert W.stands_for({**GHENT, "kind": "area"}, {"x": {"city": "Elsewhere", "lat": 51.3, "lon": 3.72}})[0] == "near"


def test_a_lost_place_is_news_once_it_is_not_known():
    watch = {"places": [GHENT], "known_missing": {}}
    assert W.check(watch, {})[1] == [GHENT]
    assert W.check({**watch, "known_missing": {"Q1296": "waits for the next round"}}, {})[1] == []


def test_the_country_page_is_read_by_its_markers():
    text = """==Regions==
* [[Flanders]]
==Cities==
* [[File:Gent.jpg|thumb|near [[Bruges]]]]{{marker|type=city|name=[[Ghent]]|lat=51}} not [[Paris]]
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
    assert W.listed(text) == [("town", "Ghent"), ("town", "Luxembourg (city)"), ("town", "Lier"), ("area", "Ardennes")]
