"""Booking.com as a source of the rolling refresh: one search page is one question.

The page reader is the scraper's own (pipeline/stays/booking/page.py), so a price
means the same in both. Runs on the laptop only, in an ordinary browser window
placed off-screen; Booking turns headless browsers away, and nothing here goes
round that (ROADMAP I16).

What is new against scrape_booking.py: the page header and the place line of each
card are kept, with how far it stands from the searched point. A search for "Trevi,
Italy" once brought the hotels around the Trevi fountain in Rome (D10).

Rows go to `gap_journal.sqlite` beside the refresh state (or REFRESH_JOURNAL), in
the scrape journal's own table, so the build can take them over as they are.
"""

import asyncio
import contextlib
import os
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "pipeline" / "stays"))
from booking.page import (CARD, EMPTY_JS, card_price, close_overlays, decline_cookies,  # noqa: E402
                          looks_blocked, read_cards)
from booking.urls import search_url  # noqa: E402
from common import journal, migrate_scrape, now_iso  # noqa: E402
from scrape_booking import probe_dates, search_text, store, SEARCH_TEXT  # noqa: E402
from common import read_json  # noqa: E402

from pipeline.refresh.sources import (BLOCKED, FAILED, NONE, ODD, PRICES, Answer, Question)  # noqa: E402

CLASSES = {f"class{s}": s for s in (2, 3, 4, 5)}

HEADER_JS = "() => (document.querySelector('h1') || {}).innerText || ''"
# The line under a card's name: "Trevi" or "Rome City Centre, Rome", and how far it is.
PLACE_JS = r"""
() => Array.from(document.querySelectorAll('[data-testid="property-card"]')).map(c => {
  const t = s => { const e = c.querySelector(s); return e ? e.textContent.trim() : null; };
  return {address: t('[data-testid="address-link"]') || t('[data-testid="address"]'), distance: t('[data-testid="distance"]')};
})
"""
PAGES_SQL = """
create table if not exists pages (
  id text not null, place text not null, search text not null, header text,
  status text not null, cards integer not null, captured text not null
);
create table if not exists card_place (
  dest_id text not null, prop_key text not null, address text, distance text,
  primary key (dest_id, prop_key)
);
"""


def question(place_id, ss, day, what, at=None):
    """what: all, class2 to class5, hostel or apartment. at: (lat, lon), the point to
    search around. With a point the text is only a label: "Trevi, Italy" then brings
    Trevi in Umbria and not the Trevi fountain, and "Lofoten Islands" the islands and
    not a house of that name (tried on 2026-12-24)."""
    kind = "beds.booking." + what
    where = {"lat": round(at[0], 5), "lon": round(at[1], 5)} if at else {}
    return Question(f"booking|{place_id}|{day}|{what}{'|geo' if at else ''}", kind, "booking", place_id,
                    {"date": day, "ss": ss, "what": what, **where})


class Booking:
    name = "booking"

    def __init__(self, journal_path=None):
        self.path = journal_path or os.environ.get("REFRESH_JOURNAL")
        self.loop = self.play = self.browser = self.page = self.con = None
        self.texts = (read_json(SEARCH_TEXT, {}) or {}).get("text") or {}

    # ---- the questions of one place

    def questions(self, place):
        start = date.today().replace(day=1)
        ss = search_text(place, self.texts)
        days = [d.isoformat() for _, d in probe_dates(start)]
        at = (place["lat"], place["lon"])
        return ([question(place["id"], ss, d, "all", at) for d in days]
                + [question(place["id"], ss, days[0], w, at) for w in CLASSES])

    # ---- one page

    def ask(self, q):
        self.loop = self.loop or asyncio.new_event_loop()
        return self.loop.run_until_complete(self._ask(q))

    async def _open(self):
        from playwright.async_api import async_playwright
        if self.play is None:
            self.play = await async_playwright().start()
        self.browser = await self.play.chromium.launch(headless=False, args=["--window-position=-32000,-32000"])
        ctx = await self.browser.new_context(locale="en-GB", viewport={"width": 1366, "height": 900})
        self.page = await ctx.new_page()

    async def _ask(self, q):
        what, day = q.params["what"], q.params["date"]
        adults = 1 if what == "hostel" else 2
        url = search_url(q.params["ss"], day, (date.fromisoformat(day) + timedelta(days=1)).isoformat(),
                         adults=adults, kind=what if what in ("hostel", "apartment") else None,
                         stars=CLASSES.get(what), lat=q.params.get("lat"), lon=q.params.get("lon"))
        try:
            if self.page is None or self.page.is_closed() or not self.browser.is_connected():
                await self._open()
            resp = await self.page.goto(url, wait_until="domcontentloaded", timeout=60000)
            await self.page.wait_for_timeout(1500)
            if await looks_blocked(self.page, resp.status if resp else None):
                return Answer(BLOCKED, note=f"status {resp.status if resp else None} at {self.page.url[:120]}")
            if resp and resp.status >= 500:
                return Answer(FAILED, note=f"status {resp.status}")
            await decline_cookies(self.page)
            await close_overlays(self.page)
            cards = await read_cards(self.page)
            header = (await self.page.evaluate(HEADER_JS)).strip()
            empty = await self.page.evaluate(EMPTY_JS)
            places = await self.page.evaluate(PLACE_JS)
            if not cards and await looks_blocked(self.page, None):
                return Answer(BLOCKED, note="a challenge page")
        except Exception:
            with contextlib.suppress(Exception):
                await self.browser.close()
            self.page = None
            raise
        # "No exact matches" with cards under it: those stand elsewhere.
        if empty:
            return Answer(NONE, note=header[:200])
        rows = []
        for card, where in zip(cards, places):
            found = card_price(card)
            if found:
                rows.append({**card, **where, "price": found["price"]})
        if not rows:
            return Answer(ODD, note=f"{len(cards)} cards, no price, header {header[:120]!r}")
        return Answer(PRICES, rows, note=header[:200])

    # ---- what the build reads

    def store(self, q, answer):
        if self.con is None:
            if not self.path:
                raise RuntimeError("no journal: set REFRESH_JOURNAL")
            self.con = journal(self.path)
            migrate_scrape(self.con)
            self.con.executescript(PAGES_SQL)
        what, day = q.params["what"], q.params["date"]
        try:
            store(self.con, q.place, answer.rows, day, 1 if what == "hostel" else 2,
                  forced_kind="hostel" if what == "hostel" else None)
            self.con.execute("insert into pages values (?,?,?,?,?,?,?)",
                             (q.id, q.place, q.params["ss"], answer.note, answer.status, len(answer.rows), now_iso()))
            from booking.page import prop_key
            self.con.executemany("insert or replace into card_place values (?,?,?,?)",
                                 [(q.place, prop_key(r.get("href")), r.get("address"), r.get("distance"))
                                  for r in answer.rows if prop_key(r.get("href"))])
            self.con.commit()
        except Exception:
            self.con.rollback()
            raise

    def close(self):
        """Frees the browser and the journal; the next question opens them again."""
        if self.con is not None:
            self.con.close()
        if self.loop is not None:
            with contextlib.suppress(Exception):
                if self.browser:
                    self.loop.run_until_complete(self.browser.close())
                if self.play:
                    self.loop.run_until_complete(self.play.stop())
            self.loop.close()
        self.loop = self.play = self.browser = self.page = self.con = None


def open_source(_config):
    return Booking()


__all__ = ["CARD", "Booking", "open_source", "question"]
