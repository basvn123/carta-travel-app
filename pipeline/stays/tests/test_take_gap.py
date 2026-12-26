"""The gap run's rows into the journal, and the coverage words."""
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import coverage as C  # noqa: E402
import take_gap as T  # noqa: E402
from common import insert_obs, journal, migrate_scrape  # noqa: E402


def test_the_header_tells_the_right_town():
    assert T.right_place("Trevi, Perugia, Umbria, Italy", "Trevi: 45 properties found")
    assert not T.right_place("Trevi, Italy", "Rome: 9,412 properties found")
    assert not T.right_place("Prato, Italy", "Monte Rosa, Italy: 3 properties found")
    assert T.right_place("Ústí nad Labem, Czech Republic", "Ústí nad Labem: 30 properties found")
    assert T.right_place("Florence, Italy", "")
    assert T.right_place("Lofoten Islands, Norway", "Lofoten: 200 properties found")


def test_rows_are_added_once_and_a_wrong_page_stays_out(tmp_path):
    gap = journal(tmp_path / "gap.sqlite")
    migrate_scrape(gap)
    gap.executescript(T.PAGES_SQL + "create table card_place (dest_id, prop_key, address, distance);")
    for place, header in (("gem:trevi", "Trevi: 1 property found"), ("gem:prato", "Rome: 9 properties found")):
        gap.execute("insert into pages values (?,?,?,?,?,?,?)",
                    (f"booking|{place}|2027-05-18|all", place, place[4:].title() + ", Italy", header, "prices", 1, "2026-12-25T10:00:00Z"))
        insert_obs(gap, source="booking", dest_id=place, prop_key="it/x", kind="hotel", stars=3, bed="room", adults=2,
                   chk_in="2027-05-18", nights=1, price_eur=90, captured="2026-12-25T10:00:00Z", currency="EUR", unit="room",
                   tax_included=1, from_or_discount=0, per_text="1 night, 2 adults")
    gap.commit()
    gap.close()
    con = journal(tmp_path / "scrape.sqlite")
    assert T.take(tmp_path / "gap.sqlite", None, False)[:2] == (1, 1)
    assert con.execute("select count(*) from obs").fetchone() == (0,)
    for _ in range(2):
        rows, pages, wrong = T.take(tmp_path / "gap.sqlite", con, True)
        assert (rows, pages, [p[1] for p in wrong]) == (1, 1, ["gem:prato"])
    con.close()
    con = sqlite3.connect(tmp_path / "scrape.sqlite")
    assert con.execute("select dest_id, currency from obs").fetchall() == [("gem:trevi", "EUR")]
    assert con.execute("select count(*) from pages").fetchone() == (1,)
    con.close()


def test_a_hotel_far_from_the_point_is_left_out():
    near = [("trevi", f"it/n{i}", f"{i}00 m from map centre") for i in range(1, 7)]
    far = [("trevi", "it/spello", "12.6 km from map centre"), ("trevi", "it/perugia", "33.4 km from map centre")]
    assert T.too_far(near + far) == {("trevi", "it/spello"), ("trevi", "it/perugia")}
    # Few beds near the point: a hotel up to 25 km away counts.
    assert T.too_far(near[:2] + far) == {("trevi", "it/perugia")}
    # From the town's own centre, on a search by name: no judgement.
    assert T.too_far([("malaga", "es/x", "31 km from centre"), ("malaga", "es/y", None)]) == set()


def test_none_needs_proof():
    assert C.word("hotel3", 9, set(), None) == "well"
    assert C.word("hotel3", 2, set(), None) == "thin"
    assert C.word("hotel5", 0, {"all"}, 25) == "not asked"            # a full page hides the rest
    assert C.word("hotel5", 0, {"all"}, 6) == "none"                  # six places, and no five star
    assert C.word("hotel5", 0, {"all", "class5"}, 25) == "none"
    assert C.word("dorm", 0, {"all"}, 25) == "not asked"
    assert C.word("dorm", 0, {"all", "hostelworld"}, 25) == "none"
    assert C.word("bnb_home", 0, set(), None) == "not asked"
    assert C.word("private", 0, {"all"}, 25, seen=True) == "left out"   # read, but dearer than a 4-star
