"""A Hostelworld run into the journal, and the prices no bed can have (D10)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import add_hostels as H  # noqa: E402
import bed_model as pm  # noqa: E402
import coverage as C  # noqa: E402
from common import insert_obs, journal, mark_done, migrate_scrape  # noqa: E402


def test_rows_go_in_once_and_an_empty_town_is_not_a_searched_town(tmp_path):
    run = journal(tmp_path / "run.sqlite")
    migrate_scrape(run)
    insert_obs(run, source="hostelworld", dest_id="PRG", prop_key="1", kind="hostel", stars=None, bed="dorm", adults=1,
               chk_in="2027-02-16", nights=1, price_eur=21.5, captured="2026-12-24T23:21:52Z", currency="EUR", unit="bed")
    for town in ("PRG", "gem:reims"):
        mark_done(run, "hostelworld", f"2027-01|{town}|2027-02-16")
    run.commit()
    run.close()
    con = journal(tmp_path / "scrape.sqlite")
    assert H.add(tmp_path / "run.sqlite", None, False) == (1, None, ["gem:reims"])
    assert H.add(tmp_path / "run.sqlite", con, True) == (1, 1, ["gem:reims"])
    assert H.add(tmp_path / "run.sqlite", con, True)[1] == 0
    assert set(C.searches(con)) == {"PRG"}
    # The copy to upload holds the rows that are still beside the journal.
    assert (tmp_path / "scrape.sqlite-wal").stat().st_size > 0
    assert H.copy(con, tmp_path / "up.sqlite") == 1


def test_a_placeholder_price_is_out_and_a_dear_town_is_not():
    split = {("split", "dorm", str(i)): p for i, p in enumerate((22, 24, 25, 28, 30, 900))}
    zermatt = {("zermatt", "dorm", str(i)): p for i, p in enumerate((80, 85, 90, 95, 99))}
    small = {("vis", "dorm", "a"): 26, ("vis", "dorm", "b"): 873}
    cc = {"split": "HR", "vis": "HR", "zermatt": "CH"}
    assert pm.wild_hostels({**split, **zermatt, **small}, cc) == {("split", "dorm", "5"), ("vis", "dorm", "b")}
    assert pm.wild_hostels({("x", "dorm", "a"): 20, ("x", "dorm", "b"): 900}, {"x": "XX"}) == set()     # too few to tell
