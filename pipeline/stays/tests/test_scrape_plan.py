"""Which pages the Booking scrape asks for (D10): enough hotels per star class, and one page
for a town OpenStreetMap knows no bed in.

Run:  python -m pytest pipeline/stays/tests -q
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import scrape_booking as S  # noqa: E402
from common import insert_obs, journal, migrate_scrape  # noqa: E402


def test_one_hotel_does_not_close_a_star_class():
    assert S.wants_star_search(3, {"hotel3": 5}, {3: 1})
    assert not S.wants_star_search(3, {"hotel3": 50}, {3: S.STARS_ENOUGH})
    assert not S.wants_star_search(3, {"hotel3": 2}, {3: 2})     # a village's two hotels are both in


def test_a_class_the_map_does_not_know_is_unknown_in_a_large_town_only():
    assert S.wants_star_search(3, {"hotel3": 0, "hotel": 40}, {}, pop=390_000)     # Bologna
    assert not S.wants_star_search(3, {"hotel3": 0, "hotel": 1}, {}, pop=900)
    assert S.wants_star_search(3, None, {}, pop=0)


def test_a_town_without_mapped_beds_gets_one_page_and_more_only_with_a_result(tmp_path):
    con = journal(tmp_path / "j.sqlite")
    migrate_scrape(con)
    supply = {"gem:lofoten": {"hotel3": 0, "hostel": 0}, "PMO": {"hotel3": 9}}
    assert not S.probe_first(con, {"id": "PMO"}, supply)
    assert not S.probe_first(con, {"id": "not-in-the-file"}, supply)
    assert S.probe_first(con, {"id": "gem:lofoten"}, supply)
    insert_obs(con, source=S.SOURCE, dest_id="gem:lofoten", prop_key="no/x", kind="hotel", stars=3, bed="room",
               adults=2, chk_in="2027-03-09", nights=1, price_eur=120, captured="2027-03-01T10:00:00Z",
               currency="EUR", unit="room", tax_included=1, from_or_discount=0)
    assert S.stars_seen(con, "gem:lofoten", "2027-03-09") == {3: 1}
    assert not S.probe_first(con, {"id": "gem:lofoten"}, supply)


def test_a_place_with_a_namesake_is_searched_with_its_region():
    text = json.loads((Path(S.__file__).with_name("search_text.json")).read_text(encoding="utf-8"))["text"]
    assert S.search_text({"id": "gem:civita", "city": "Civita", "country": "Italy"}, text) == "Civita, Cosenza, Calabria, Italy"
    assert S.search_text({"id": "gem:x", "city": "X", "country": "Italy"}, text) == "X, Italy"
