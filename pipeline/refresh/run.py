"""The command of the rolling price refresh.

  python pipeline/refresh/run.py --source booking --plan
      print the questions per kind, the pages, the hours and the days; asks nothing
  python pipeline/refresh/run.py --source booking
      today's sample, then the queue, until the day's budget is used
  python pipeline/refresh/run.py --source booking --gap gap.json --max-pages 300
      only the questions of that file, in its order; no sample, no queue

Kill it when you like and start it again: it carries on where it was, and the
pages of the day stay counted. --gap takes a JSON list of questions, or
{"questions": [...]}, each {id, kind, source, place, params, pages}; questions of
another source are left out, so one file can serve the laptop and the box.
--keep-going waits for the next day when the budget is used, instead of ending. It
ends when nothing is left to ask, and at a block: a person looks before it is
started again, and the stop of at least a day holds then too.

Files, outside git: refresh.sqlite and beside it accuracy.json. The place comes
from --state, else REFRESH_STATE, else the stays state (pipeline/stays/common.py,
STATE). The stop switches of the data access ladder (ROADMAP I16) count here too.

Nothing starts this by itself: a schedule is the owner's to switch on.
"""

import argparse
import json
import math
import os
import sys
import time
from collections import Counter
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from pipeline.refresh import accuracy  # noqa: E402
from pipeline.refresh.engine import DAY_S, Engine, asked_date, day_of  # noqa: E402
from pipeline.refresh.sources import open_source, question_from  # noqa: E402
from pipeline.refresh.state import State  # noqa: E402

CONFIG = ROOT / "continent-app" / "config" / "refresh.json"


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def stays(name):
    """A module of pipeline/stays, which is written to be imported by its folder.
    Only when needed: it is not part of the engine."""
    sys.path.insert(0, str(ROOT / "pipeline" / "stays"))
    return __import__(name)


def state_path(given, environ=os.environ):
    """Where the state lives; a path inside the repo is refused unless it is in
    cache/, which git ignores: the state holds rows that are never published."""
    path = given or environ.get("REFRESH_STATE")
    path = Path(path) if path else stays("common").STATE / "refresh.sqlite"
    path = path.resolve()
    if path.is_relative_to(ROOT) and not path.is_relative_to(ROOT / "cache"):
        raise SystemExit(f"{path} is inside the repo; put the state in cache/ or outside it")
    return path


def load_places():
    """[{id, views, class, rating, ...}]: every place the stays layer knows, with
    the signals that say how many travellers look at it. views is the daily
    Wikipedia count; 0 can also mean "never measured", so it reads as unknown."""
    common = stays("common")
    source = common.MASTER if common.MASTER.exists() else common.SERVED
    ratings = {k: v.get("rating") or {} for k, v in read_json(source)["destinations"].items()}
    out = []
    for d in common.load_destinations():
        rating = ratings.get(d["id"], {})
        out.append({**d, "views": rating.get("fame") or None, "class": d["cls"], "rating": rating.get("score")})
    return out


def check_questions(questions, config, source):
    """Refuse a list with a kind or a date the engine cannot read, before the
    first request."""
    for q in questions:
        if config["kinds"].get(q.kind, {}).get("source") != source:
            raise SystemExit(f"refresh.json has no kind {q.kind!r} for {source} ({q.id})")
        try:
            asked_date(q.params)
        except (TypeError, ValueError) as e:
            raise SystemExit(f"{q.id}: params.date {q.params.get('date')!r} is not a day or a month") from e
    return questions


def read_gap(path, source):
    raw = read_json(path)
    try:
        listed = [question_from(r) for r in (raw["questions"] if isinstance(raw, dict) else raw)]
    except ValueError as e:
        raise SystemExit(f"{path}: {e}") from e
    once = {}
    for q in listed:
        if q.source == source:
            once.setdefault(q.id, q)
    return list(once.values())


def plan(engine, questions, sample, gap):
    """The lines of --plan: what a full round costs, and what is due now."""
    rules, budget = engine.rules, engine.budget()
    due = [q for q in questions if engine.still_open(q)] if gap else engine.queue(questions)
    rows = [("kind", "questions", "due now", "pages due", "hours", "days")]

    def cost(pages, per_day):
        hours = pages * rules["seconds_per_page"] / 3600
        return f"{hours:.1f}", str(math.ceil(pages / per_day)) if per_day > 0 else "never"

    for_queue = budget if gap else budget - len(sample)
    count, count_due, pages = Counter(q.kind for q in questions), Counter(q.kind for q in due), Counter()
    for q in due:
        pages[q.kind] += q.pages
    for kind in sorted(count):
        rows.append((kind, str(count[kind]), str(count_due[kind]), str(pages[kind]), *cost(pages[kind], for_queue)))
    total = sum(pages.values())
    rows.append(("all", str(len(questions)), str(len(due)), str(total), *cost(total, for_queue)))
    widths = [max(len(r[i]) for r in rows) for i in range(len(rows[0]))]
    lines = ["  ".join(c.ljust(w) if i == 0 else c.rjust(w) for i, (c, w) in enumerate(zip(r, widths)))
             for r in rows]
    name, now = engine.source.name, engine.clock()
    spent = engine.state.spent(name, day_of(now).isoformat())
    lines += [
        f"{name}: {budget} pages a day ({rules['pages_per_day']} less {rules['margin']:.0%}), "
        f"{spent} used today, {rules['seconds_per_page']} s a page, "
        f"{budget * rules['seconds_per_page'] / 3600:.1f} hours a day",
        f"today's sample: {len(sample)} questions" if not gap else "gap list: no sample, no queue",
    ]
    until = engine.state.pause(name)["until"]
    if until > now:
        lines.append(f"{name} is stopped until {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime(until))}")
    lines.append("nothing was asked")
    return lines


def wait_after(stop, engine, still_waiting):
    """Seconds until --keep-going tries again; None when the work is done."""
    now = engine.clock()
    if engine.state.pause(engine.source.name)["until"] > now:
        return None                             # blocked: a person looks first
    if stop.startswith("the budget of"):
        return DAY_S - now % DAY_S + 60         # the budget is counted per UTC day
    if "failures in a row" in stop:
        return 3600
    if stop.startswith("nothing left"):
        return 6 * 3600 if still_waiting else None
    return None


def parse(argv):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", required=True, help="a source of refresh.json, e.g. booking")
    ap.add_argument("--plan", action="store_true", help="count and print, ask nothing")
    ap.add_argument("--gap", help="JSON file with the questions to ask, in that order")
    ap.add_argument("--max-pages", type=int, help="stop after this many pages, also under the budget")
    ap.add_argument("--max-hours", type=float, help="stop after this many hours")
    ap.add_argument("--keep-going", action="store_true",
                    help="wait for the next day until nothing is left; ends at a block")
    ap.add_argument("--again", action="append", default=[], metavar="ID",
                    help="a question a person looked at: it may be asked again")
    ap.add_argument("--state", help="the SQLite file (default: REFRESH_STATE, else beside the stays state)")
    ap.add_argument("--config", default=str(CONFIG))
    return ap.parse_args(argv)


def main(argv=None, **injected):
    """injected: clock, sleep and rng for the tests."""
    a = parse(argv)
    config = read_json(a.config)
    source = open_source(a.source, config)
    stop_env = config["sources"][a.source].get("stop_env")
    if stop_env and not a.plan:
        stays("ladder").refuse_if_stopped(stop_env, f"refresh {a.source}")
    hold = config["sources"][a.source].get("hold")
    if hold and not a.plan:
        raise SystemExit(f"{a.source} is on hold: {hold}")
    path = state_path(a.state)
    with closing(source), closing(State(path)) as state:
        for qid in a.again:
            print(f"{qid}: {'may be asked again' if state.ask_again(qid) else 'never asked, nothing to clear'}")
        places = load_places() if not a.gap else []
        if a.gap:
            rules = config["sources"][a.source]
            rules["pages_per_day"] = rules.get("gap_pages_per_day", rules["pages_per_day"])
        if getattr(source, "path", "") is None:
            source.path = path.with_name("gap_journal.sqlite")
        questions = read_gap(a.gap, a.source) if a.gap else [q for p in places for q in source.questions(p)]
        check_questions(questions, config, a.source)
        engine = Engine(source, state, config, {p["id"]: p for p in places}, **injected)
        sample = [] if a.gap else accuracy.draw(state, config, a.source, engine.clock())
        if a.plan:
            print("\n".join(plan(engine, questions, sample, bool(a.gap))))
            return 0
        try:
            while True:
                out = engine.run(questions, sample, gap=bool(a.gap), max_pages=a.max_pages,
                                 max_seconds=a.max_hours * 3600 if a.max_hours else None)
                print(f"session: {out['pages']} pages, "
                      + ", ".join(f"{n} {word}" for word, n in out["answers"].items()) + f"; {out['stop']}", flush=True)
                if not a.keep_going:
                    break
                # An odd or failed page is tried again later, so it still counts as work.
                waiting = any((engine.state.last(q.id) or {}).get("status") in ("odd", "failed")
                              and engine.state.last(q.id)["odd_row"] <= config["need"]["odd_retries"]
                              and engine.state.last(q.id)["fail_row"] < 10 for q in questions)
                wait = wait_after(out["stop"], engine, waiting)
                if wait is None:
                    break
                print(f"waiting {wait / 3600:.1f} hours", flush=True)
                source.close()          # no browser window open while it waits
                engine.sleep(wait)
                engine.limits.clear()
                sample = [] if a.gap else accuracy.draw(state, config, a.source, engine.clock())
        finally:
            # Also after a stop by hand: the admin page should show the last state.
            made = accuracy.write(path.with_name("accuracy.json"), state, config, a.source,
                                  engine.clock(), None if a.gap else questions)
        for kind, k in made["kinds"].items():
            if k["alarm"]:
                print(f"ALARM {kind}: {k['within_10pct']} within 10% on {k['n']} pairs; {k['alarm_why']}")
    return 0


if __name__ == "__main__":
    # Under Task Scheduler the log is a file in cp1252; a place id with a Polish
    # letter would end the run on its log line (T741).
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())
