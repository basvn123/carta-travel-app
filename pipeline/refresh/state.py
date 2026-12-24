"""What the rolling refresh remembers, in one SQLite file outside git.

  asked    one line per answer, newest last. `rows` stays only on the newest
           answer of a question; older lines keep their price and age, which is
           what drift is measured from.
  spent    pages per source and day. A page is counted before it is asked, so a
           killed run can only have counted too many, never too few.
  pauses   per source: until when it is stopped, how much longer than normal the
           pause is, and from when the next request may go out.
  samples  the daily random questions that are asked again, and the outcome.
  events   every stop and every longer pause, for the owner's admin page.

Two processes may share the file: the reservation of a page is one immediate
transaction, so neither the budget nor "one request at a time" can be passed.
Times are seconds since 1970 (UTC); a day is a UTC day.
"""

import json
import sqlite3
import time
from pathlib import Path

from pipeline.refresh.sources import NONE, ODD, PRICES, FAILED, Question

SCHEMA = """
create table if not exists asked (
  n integer primary key autoincrement,
  id text not null, kind text not null, source text not null, place text not null,
  params text not null, pages integer not null,
  at real not null, status text not null, seconds real, note text,
  n_rows integer not null, price real, low real, high real, rows text,
  odd_row integer not null, fail_row integer not null
);
create index if not exists asked_id on asked(id, n);
create index if not exists asked_source on asked(source, n);
create index if not exists asked_kind on asked(kind, n);
create table if not exists spent (
  source text not null, day text not null, pages integer not null,
  primary key (source, day)
);
create table if not exists pauses (
  source text primary key,
  until real not null default 0,
  factor real not null default 1,
  next_at real not null default 0,
  mark integer not null default 0      -- asked.n when the pause last changed
);
create table if not exists samples (
  day text not null, id text not null, kind text not null,
  status text,                          -- null: drawn, not answered yet
  age_days real, old_price real, new_price real,
  shown_price real, shown_low real, shown_high real, against text,
  primary key (day, id)
);
create table if not exists events (
  n integer primary key autoincrement,
  at real not null, source text not null, kind text not null, days real, text text not null
);
"""

ANSWERED = (PRICES, NONE)


class State:
    def __init__(self, path):
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        # isolation_level None: every transaction below is opened by hand.
        self.con = sqlite3.connect(path, timeout=60, isolation_level=None)
        self.con.row_factory = sqlite3.Row
        self._wal()
        self.con.executescript(SCHEMA)

    def _wal(self, tries=100):
        """Two processes that open a new file at once: SQLite refuses the switch to WAL
        at once, without waiting for `timeout`, so the waiting is done here."""
        while True:
            try:
                self.con.execute("pragma journal_mode=wal")
                return
            except sqlite3.OperationalError as e:
                tries -= 1
                if "locked" not in str(e) or tries <= 0:
                    raise
                time.sleep(0.1)

    def close(self):
        self.con.close()

    def _all(self, sql, *args):
        return self.con.execute(sql, args).fetchall()

    def _one(self, sql, *args):
        return self.con.execute(sql, args).fetchone()

    def _together(self, work):
        """Run work() as one transaction that no other process can come between."""
        self.con.execute("begin immediate")
        try:
            out = work()
        except BaseException:
            self.con.execute("rollback")
            raise
        self.con.execute("commit")
        return out

    # ------------------------------------------------------ budget and pause

    def spent(self, source, day):
        row = self._one("select pages from spent where source=? and day=?", source, day)
        return row["pages"] if row else 0

    def pause(self, source):
        """{"until", "factor", "next_at", "mark"} of a source."""
        row = self._one("select until, factor, next_at, mark from pauses where source=?", source)
        return dict(row) if row else {"until": 0, "factor": 1, "next_at": 0, "mark": 0}

    def _set_pause(self, source, **values):
        self.con.execute("insert or ignore into pauses (source) values (?)", (source,))
        for column, value in values.items():
            self.con.execute(f"update pauses set {column}=? where source=?", (value, source))

    def reserve(self, source, day, pages, budget, now, hold_s, wanted):
        """Count the pages before they are asked. Returns one of
          ("go", None)        ask now; the source is held for hold_s seconds
          ("wait", seconds)   another request is out, or the pause still runs
          ("paused", until)   the source is stopped
          ("budget", left)    too few pages left today
          ("skip", None)      wanted() is no longer true: another process asked it
        """
        def work():
            pause = self.pause(source)
            if pause["until"] > now:
                return "paused", pause["until"]
            if pause["next_at"] > now:
                # Never longer than one hold: a clock that was set back must not
                # keep the source waiting for days.
                return "wait", min(pause["next_at"] - now, hold_s)
            if not wanted():
                return "skip", None
            left = budget - self.spent(source, day)
            if pages > left:
                return "budget", left
            self.con.execute("insert into spent values (?,?,?) on conflict (source, day) "
                             "do update set pages = pages + excluded.pages", (source, day, pages))
            self._set_pause(source, next_at=now + hold_s)
            return "go", None
        return self._together(work)

    def release(self, source, next_at):
        """The request is over; the next one may go out at next_at."""
        self._together(lambda: self._set_pause(source, next_at=next_at))

    def set_factor(self, source, factor):
        """A new pause; the watched answers start again, so that the same answers
        do not count twice."""
        self._together(lambda: self._set_pause(source, factor=factor, mark=self._last_n()))

    def stop(self, source, now, days, factor, text):
        def work():
            self._set_pause(source, until=now + days * 86400, factor=factor, mark=self._last_n())
            self._event(source, "block", now, text, days)
        self._together(work)

    def _last_n(self):
        return self._one("select coalesce(max(n), 0) as n from asked")["n"]

    # --------------------------------------------------------------- events

    def _event(self, source, kind, now, text, days=None):
        self.con.execute("insert into events (at, source, kind, days, text) values (?,?,?,?,?)",
                         (now, source, kind, days, text))

    def event(self, source, kind, now, text, days=None):
        self._event(source, kind, now, text, days)

    def events(self, limit=50):
        return [dict(r) for r in self._all("select at, source, kind, days, text from events "
                                           "order by n desc limit ?", limit)]

    def blocks(self, source):
        """When the source was stopped, oldest first."""
        return [r["at"] for r in self._all("select at from events where source=? and kind='block' "
                                           "order by n", source)]

    # -------------------------------------------------------------- answers

    def record(self, q, answer, summary, now):
        """Keep one answer. Rows are kept for `prices` alone: an odd or failed
        page leaves the last measured price where it is, with its age."""
        def work():
            last = self._one("select odd_row, fail_row from asked where id=? order by n desc limit 1", q.id)
            odd, fail = (last["odd_row"], last["fail_row"]) if last else (0, 0)
            good = answer.status in ANSWERED
            odd = 0 if good else odd + (answer.status == ODD)
            fail = fail + 1 if answer.status == FAILED else 0
            rows = answer.rows if answer.status == PRICES else []
            if good:
                self.con.execute("update asked set rows=null where id=? and rows is not null", (q.id,))
            self.con.execute(
                "insert into asked (id, kind, source, place, params, pages, at, status, seconds, note, "
                "n_rows, price, low, high, rows, odd_row, fail_row) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (q.id, q.kind, q.source, q.place, json.dumps(q.params, sort_keys=True), q.pages, now,
                 answer.status, answer.seconds, answer.note or None, len(rows),
                 summary.get("price"), summary.get("low"), summary.get("high"),
                 json.dumps(rows, ensure_ascii=False) if rows else None, odd, fail))
        self._together(work)

    def answered(self, qid):
        """The last answer that counts (`prices` or `none`) as a dict, or None."""
        row = self._one("select * from asked where id=? and status in (?,?) order by n desc limit 1",
                        qid, *ANSWERED)
        return dict(row) if row else None

    def rows(self, qid):
        """(rows, asked at) of the last measured price; (None, None) without one."""
        row = self.answered(qid)
        if not row or row["status"] != PRICES:
            return None, None
        return json.loads(row["rows"]), row["at"]

    def last(self, qid):
        """The last answer of any kind, or None."""
        row = self._one("select * from asked where id=? order by n desc limit 1", qid)
        return dict(row) if row else None

    def for_person(self, source, odd_retries):
        """Questions that stayed odd after every retry: a person has to look."""
        return [dict(r) for r in self._all(
            "select a.id, a.kind, a.place, a.at, a.note from asked a join "
            "(select max(n) as n from asked where source=? group by id) l on a.n = l.n "
            "where a.odd_row > ? order by a.id", source, odd_retries)]

    def ask_again(self, qid):
        """A person looked at an odd question: it may be asked again."""
        return self.con.execute("update asked set odd_row=0 where n=(select max(n) from asked where id=?)",
                                (qid,)).rowcount > 0

    def watched(self, source, watch, normal_pages):
        """(the last `watch` answers since the pause changed, oldest first,
        the seconds of the good pages before them). Failures say something about
        our own network, not about the site, so they are left out."""
        mark = self.pause(source)["mark"]
        window = self._all("select n, status, seconds from asked where source=? and n>? and status<>? "
                           "order by n desc limit ?", source, mark, FAILED, watch)
        before = window[-1]["n"] if window else mark + 1
        normal = self._all("select seconds from asked where source=? and n<? and seconds is not null "
                           "and status in (?,?) order by n desc limit ?",
                           source, before, *ANSWERED, normal_pages)
        return ([{"status": r["status"], "seconds": r["seconds"]} for r in reversed(window)],
                [r["seconds"] for r in normal])

    # -------------------------------------------------------------- samples

    def priced_before(self, kind, before):
        """Questions whose last counting answer before this moment was a price."""
        rows = self._all(
            "select a.* from asked a join (select max(n) as n from asked where kind=? and at<? "
            "and status in (?,?) group by id) l on a.n = l.n where a.status=? order by a.id",
            kind, before, *ANSWERED, PRICES)
        return [(question_of(r), r["at"]) for r in rows]

    def add_samples(self, day, kind, ids):
        def work():
            # The first draw of the day stands, also when a second process comes.
            if not self._one("select 1 from samples where day=? and kind=?", day, kind):
                self.con.executemany("insert into samples (day, id, kind) values (?,?,?)",
                                     [(day, i, kind) for i in ids])
        self._together(work)

    def open_samples(self, day, kind):
        return [r["id"] for r in self._all("select id from samples where day=? and kind=? and "
                                           "status is null order by rowid", day, kind)]

    def sample_open(self, day, qid):
        return self._one("select 1 from samples where day=? and id=? and status is null", day, qid) is not None

    def finish_sample(self, day, qid, **values):
        names = ", ".join(f"{k}=?" for k in values)
        self.con.execute(f"update samples set {names} where day=? and id=?", (*values.values(), day, qid))

    def samples(self, kind):
        return [dict(r) for r in self._all("select * from samples where kind=? order by day, id", kind)]


def question_of(row):
    return Question(row["id"], row["kind"], row["source"], row["place"],
                    json.loads(row["params"]), row["pages"])
