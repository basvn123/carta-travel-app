"""The Booking source of the rolling refresh, on a page that is not Booking's.

Nothing here opens a browser or the network: the page is a stand-in that answers
what the reader asks of it.
    python -m pytest tests/test_refresh_booking.py -q
"""

import asyncio
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from pipeline.refresh.sources import BLOCKED, NONE, ODD, PRICES  # noqa: E402
from pipeline.refresh.sources import booking as B  # noqa: E402

CARD = {"href": "/hotel/it/casa-trevi.en-gb.html", "title": "Casa", "price": "€ 80", "priceLines": "€ 80",
        "priceFor": "1 night, 2 adults", "tax": "Includes taxes and charges", "unit": "Double Room",
        "stars": 3, "starKind": "stars"}
ASK = B.question("gem:trevi", "Trevi, Perugia, Umbria, Italy", "2027-05-18", "class3")


class Page:
    def __init__(self, cards=(), header="Trevi: 1 property found", empty=False, status=200, url=None):
        self.cards, self.header, self.empty, self.status = list(cards), header, empty, status
        self.drop, self.asked = url, None

    async def goto(self, url, **_):
        self.asked, self.url = url, self.drop or url
        return type("R", (), {"status": self.status})()

    async def evaluate(self, js):
        return {B.HEADER_JS: self.header, B.EMPTY_JS: self.empty,
                B.PLACE_JS: [{"address": "Trevi", "distance": "0.3 km"} for _ in self.cards]}[js]

    async def content(self):
        return "<html></html>"

    async def wait_for_timeout(self, _):
        await asyncio.sleep(0)

    def is_closed(self):
        return False


def ask(monkeypatch, tmp_path, **page):
    source = B.Booking(tmp_path / "gap_journal.sqlite")
    source.page = Page(**page)
    source.browser = type("Bro", (), {"is_connected": lambda self: True, "close": lambda self: asyncio.sleep(0)})()

    async def nothing(_):
        return None

    async def cards(page):
        return page.cards
    monkeypatch.setattr(B, "decline_cookies", nothing)
    monkeypatch.setattr(B, "close_overlays", nothing)
    monkeypatch.setattr(B, "read_cards", cards)
    return source, source.ask(ASK)


def test_prices_reach_the_journal_with_the_header_and_the_place(monkeypatch, tmp_path):
    source, answer = ask(monkeypatch, tmp_path, cards=[CARD])
    assert answer.status == PRICES and answer.rows[0]["price"] == 80
    assert "class%3D3" in source.page.asked and "Trevi%2C+Perugia" in source.page.asked
    source.store(ASK, answer)
    source.close()
    con = sqlite3.connect(tmp_path / "gap_journal.sqlite")
    assert con.execute("select dest_id, prop_key, stars, price_eur, chk_in from obs").fetchall() == \
        [("gem:trevi", "it/casa-trevi", 3, 80.0, "2027-05-18")]
    assert con.execute("select header, status, cards from pages").fetchall() == [("Trevi: 1 property found", PRICES, 1)]
    assert con.execute("select address, distance from card_place").fetchall() == [("Trevi", "0.3 km")]
    con.close()


def test_a_search_round_a_point(monkeypatch, tmp_path):
    source, _ = ask(monkeypatch, tmp_path, cards=[CARD])
    source.ask(B.question("gem:trevi", "Trevi, Italy", "2027-05-18", "all", (42.8767, 12.7469)))
    assert "dest_type=latlong&latitude=42.87670&longitude=12.74690" in source.page.asked
    asked = source.questions({"id": "gem:trevi", "city": "Trevi", "country": "Italy", "tier": "gem", "lat": 42.8767, "lon": 12.7469})
    assert len(asked) == 10 and all(q.id.endswith("|geo") for q in asked)


def test_only_the_page_itself_can_say_there_is_none(monkeypatch, tmp_path):
    # Cards under "0 properties found" stand in other towns.
    assert ask(monkeypatch, tmp_path, cards=[CARD], header="0 properties found", empty=True)[1].status == NONE
    assert ask(monkeypatch, tmp_path, header="")[1].status == ODD


def test_a_refusal_or_a_dropped_search_is_a_block(monkeypatch, tmp_path):
    assert ask(monkeypatch, tmp_path, status=429)[1].status == BLOCKED
    assert ask(monkeypatch, tmp_path, status=403)[1].status == BLOCKED
    assert ask(monkeypatch, tmp_path, url="https://www.booking.com/searchresults.en-gb.html")[1].status == BLOCKED


def test_an_airport_row_is_asked_by_its_city():
    from scrape_booking import search_text
    assert search_text({"id": "LHR", "tier": "airport", "city": "London (Heathrow)", "country": "United Kingdom"}, {}) \
        == "London, United Kingdom"
    assert search_text({"id": "gem:x", "tier": "gem", "city": "Loch Ness (Urquhart Castle)", "country": "United Kingdom"}, {}) \
        == "Loch Ness (Urquhart Castle), United Kingdom"


def test_a_source_on_hold_asks_nothing(tmp_path, monkeypatch):
    import json
    import pytest
    from pipeline.refresh import run
    monkeypatch.setattr(B.Booking, "ask", lambda *a: pytest.fail("asked while on hold"))
    gap = tmp_path / "gap.json"
    gap.write_text(json.dumps([ASK.as_dict()]), encoding="utf-8")
    with pytest.raises(SystemExit, match="on hold"):
        run.main(["--source", "booking", "--gap", str(gap), "--state", str(tmp_path / "r.sqlite")])


def test_another_common_loaded_first_does_not_answer_for_the_stays_one(monkeypatch):
    import types

    from pipeline.refresh.sources import stays_modules
    other = types.ModuleType("common")
    monkeypatch.setitem(sys.modules, "common", other)
    with stays_modules():
        from common import journal
    assert callable(journal) and sys.modules["common"] is other
