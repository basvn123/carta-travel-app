"""The LiteAPI trial: are its hotel prices right, and which stay types does it have?

  python scripts/quality/liteapi_trial.py --plan
      print the number of requests; asks nothing, needs no key
  python scripts/quality/liteapi_trial.py --out <file outside git>
      ask the dev towns of evals/golden/prices/set.json and score the answers

The key comes from LITEAPI_KEY. Each town is asked for the nights its quotes are
dated on: the 12 May and 11 August of the Booking quotes, July for a July quote. A
quote without a date is a year's average, and gets the same two nights in May and
August: in our own stays of 2026-12-24 their mean stood a median 2.1% from the year's
average of a 3-star room, 1.4% above it (2,727 places). Only towns with a quote for a
bed are asked; the others hold a food quote and could not be scored.

A price is right or wrong by the golden scorer's own rule (liteapi_score.mjs). The
held-out rows are not read.

One request at a time, --max-requests at most. A refused key (401), a 403 or a 429
ends it at once, and so do six answers in a row without a price. The answers stay in
memory. --out gets the median, the quartiles and the number of properties per town
and stay type, and nothing with fewer than 3 properties behind it. This does not lift
the hold of the refresh (continent-app/config/refresh.json).
"""

import argparse
import json
import random
import subprocess
import sys
import time
from collections import Counter
from datetime import date, timedelta
from pathlib import Path
from statistics import mean, median

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "pipeline" / "stays"))
from bed_rules import MIN_PROPS  # noqa: E402
from common import load_destinations  # noqa: E402

from pipeline.refresh.accuracy import wilson  # noqa: E402
from pipeline.refresh.engine import summarise  # noqa: E402
from pipeline.refresh.sources import BLOCKED, FAILED, ODD  # noqa: E402
from pipeline.refresh.sources import liteapi as L  # noqa: E402

CONFIG = ROOT / "continent-app" / "config" / "refresh.json"
SCORER = ROOT / "scripts" / "quality" / "liteapi_score.mjs"
UNDATED = (5, 8)
MAX_REQUESTS = 200
IN_A_ROW = 6
SEED = 20261224


class CapReached(Exception):
    pass


# ------------------------------------------------------------ the plan --- #

def scorer(*args, values=None):
    done = subprocess.run(["node", str(SCORER), *args], capture_output=True, encoding="utf-8", timeout=120,
                          input=None if values is None else json.dumps(values), check=False)
    if done.returncode:
        raise SystemExit(f"{SCORER.name} failed: {done.stderr.strip()[-500:]}")
    return json.loads(done.stdout)


def night(month, today):
    """The next second Wednesday of this month: 12 May and 11 August in 2027, the
    first nights of the dated Booking quotes."""
    for year in (today.year, today.year + 1):
        first = date(year, month, 1)
        day = first + timedelta(days=(2 - first.weekday()) % 7 + 7)
        if day > today:
            return day.isoformat()
    raise AssertionError("next year's month has not passed")


def plan(needs, today):
    """[(town id, "all" or "dorm", [nights])], the nights of a town together. The
    order is drawn, so that a trial that stops early is still a fair sample."""
    nights = {}
    for n in needs:
        what = "dorm" if n["measure"] == "bed-dorm" else "all"
        nights.setdefault((n["id"], what), set()).update(night(m, today) for m in n["months"] or UNDATED)
    towns = sorted({town for town, _ in nights})
    random.Random(SEED).shuffle(towns)
    return [(t, what, sorted(nights[t, what])) for t in towns for what in ("all", "dorm") if (t, what) in nights]


def requests_of(asks):
    """The type names once, the hotels of each town once, and one search a night."""
    return 1 + len({t for t, _, _ in asks}) + sum(len(days) for _, _, days in asks)


# ------------------------------------------------------------- the asking --- #

class Counted:
    """The network, one request at a time and never more than the cap."""

    def __init__(self, fetch, cap, sleep, pace):
        self.fetch, self.cap, self.sleep, self.pace, self.n = fetch, cap, sleep, pace, 0

    def __call__(self, request):
        if self.n >= self.cap:
            raise CapReached
        if self.n:
            self.sleep(random.uniform(*self.pace))
        self.n += 1
        return self.fetch(request)


def ask_all(source, asks, places, log=print):
    """({(town, tier): {night: summary}}, facts of the run, why it stopped or None)."""
    found, facts, row = {}, {"answers": Counter(), "sandbox": Counter(), "left_out": Counter(), "hotels": 0}, 0
    for town, what, days in asks:
        p = places[town]
        for day in days:
            q = L.question(town, day, what, (p["lat"], p["lon"]), L.radius_for(p.get("cls")))
            try:
                answer = source.ask(q)
            except CapReached:
                return found, facts, "the cap on requests is reached"
            except L.KeyRefused as e:
                return found, facts, str(e)
            facts["answers"][answer.status] += 1
            if source.seen:
                facts["sandbox"][source.seen["sandbox"]] += 1
                facts["left_out"].update(source.seen["left_out"])
                facts["hotels"] += source.seen["hotels"]
            if answer.status == BLOCKED:
                return found, facts, f"blocked, {answer.note}"
            if answer.status in (ODD, FAILED):
                log(f"{answer.status} at {q.id}: {answer.note}")
            row = row + 1 if answer.status in (ODD, FAILED) else 0
            if row >= IN_A_ROW:
                return found, facts, f"{row} answers in a row without a price, the last: {answer.note}"
            for tier in {r["tier"] for r in answer.rows}:
                rows = [r for r in answer.rows if r["tier"] == tier]
                found.setdefault((town, tier), {})[day] = {**summarise(rows), "n": len(rows)}
    return found, facts, None


def figure(by_night, days):
    """One figure for a town and type: the mean over its nights, as the scorer does it
    for the app's months. Without a price when a night is missing or has fewer than
    MIN_PROPS properties: a median of one or two is the price of a hotel."""
    n = min((by_night.get(d, {"n": 0})["n"] for d in days), default=0)
    if n < MIN_PROPS:
        return {"median": None, "q1": None, "q3": None, "n": n}
    return {name: round(mean(by_night[d][key] for d in days), 2)
            for name, key in (("median", "price"), ("q1", "low"), ("q3", "high"))} | {"n": n}


# ------------------------------------------------------------- the report --- #

def interval(rows, stat):
    """[low, high]: the 95% interval of a median, by drawing the towns again 2,000
    times. By town, because a town's two rows err together. None under 5 towns."""
    by = {}
    for r in rows:
        by.setdefault(r["town"], []).append(r)
    if len(by) < 5:
        return None
    rng, towns = random.Random(SEED), sorted(by)
    drawn = sorted(stat([r for t in rng.choices(towns, k=len(towns)) for r in by[t]]) for _ in range(2000))
    return [drawn[49], drawn[1949]]


def gap(rows):
    return median(r["ape"] for r in rows)


def bias(rows):
    return median(r["price"] / r["typical"] - 1 for r in rows)


def _pct(x, sign=""):
    return "n/a" if x is None else f"{100 * x:{sign}.1f}%"


def _between(pair, sign=""):
    return "(95%: n/a)" if pair is None else f"(95%: {_pct(pair[0], sign)} to {_pct(pair[1], sign)})"


def report(asks, figures, scored, facts):
    """The lines of the result."""
    lines = ["Towns with a price, per stay type:"]
    for tier in L.TIERS:
        asked = [t for t, what, _ in asks if what == ("dorm" if tier == "dorm" else "all") and (t, tier) in figures]
        have = sum(figures[t, tier]["median"] is not None for t in asked)
        share = have / len(asked) if asked else None
        lines.append(f"  {tier:8} {have} of {len(asked)}, {_pct(share)} {_between(wilson(have, len(asked)))}")
    lines.append("Against the dated quotes (dev rows, the golden scorer's rule):")
    for name, s in scored["summary"].items():
        rows = [r for r in scored["rows"] if not r["missing"] and name in ("all", r["measure"])]
        hits = sum(r["inRange"] for r in rows)
        lines.append(f"  {name}: n {s['scored']}, {s['missing']} without a price")
        if rows:
            lines += [f"    in the reference range {_pct(s['in_range'])} {_between(wilson(hits, len(rows)))}",
                      f"    median gap {_pct(s['mdape'])} {_between(interval(rows, gap))}",
                      f"    bias {_pct(bias(rows), '+')} {_between(interval(rows, bias), '+')}"]
    told = sum(facts["sandbox"].values())
    lines.append(f"Sandbox: {facts['sandbox'][True]} of {told} answers say so."
                 + (" Whether sandbox prices are real is not documented." if facts["sandbox"][True] else ""))
    lines.append(f"Answers: {', '.join(f'{n} {w}' for w, n in facts['answers'].items()) or 'none'}. "
                 f"Hotels in them: {facts['hotels']}. Left out: "
                 + (", ".join(f"{n} {why}" for why, n in facts["left_out"].most_common()) or "none") + ".")
    return lines


def checked_out(path):
    """The figures may not reach git: their terms on keeping prices are open."""
    path = Path(path).resolve()
    run = ROOT / ".work"
    # git ignores cache/ and what is in a run folder, but not its report.md.
    ignored = path.is_relative_to(ROOT / "cache") or \
        (path.is_relative_to(run) and path.parent != run and path.name != "report.md")
    if path.is_relative_to(ROOT) and not ignored:
        raise SystemExit(f"--out {path} is inside the repo; put it in cache/, in a run folder of .work/ or outside")
    if not path.parent.is_dir():
        raise SystemExit(f"--out: the folder {path.parent} does not exist")
    return path


def main(argv=None, fetch=L.fetch, sleep=time.sleep, today=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--plan", action="store_true", help="count and print, ask nothing")
    ap.add_argument("--out", help="JSON file for the medians per town and stay type")
    ap.add_argument("--max-requests", type=int, default=MAX_REQUESTS, help="stop there (default %(default)s)")
    a = ap.parse_args(argv)
    today = today or date.today()
    needs = scorer()
    asks = plan(needs, today)
    if a.plan:
        nights = sorted({d for _, _, days in asks for d in days})
        towns = len({t for t, _, _ in asks})
        print(f"{towns} towns, {len(needs)} quotes, nights {', '.join(nights)}\n"
              f"{requests_of(asks)} requests: 1 for the type names, {towns} for the hotels of a town, "
              f"{requests_of(asks) - towns - 1} searches; the cap is {a.max_requests}\nnothing was asked")
        return 0
    if not a.out:
        ap.error("--out is needed without --plan")
    out = checked_out(a.out)
    L.the_key()
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    places = {d["id"]: d for d in load_destinations()}
    lost = sorted({t for t, _, _ in asks} - set(places))
    if lost:
        raise SystemExit(f"no coordinates in the app data for {', '.join(lost)}")

    counted = Counted(fetch, a.max_requests, sleep, config["sources"]["liteapi"]["pace_s"])
    source = L.LiteApi(config, counted)
    found, facts, stop = ask_all(source, asks, places)
    answered = facts["answers"].total() - facts["answers"][BLOCKED]
    done, left = [], answered           # a town and party counts when all its nights were asked
    for ask in asks:
        left -= len(ask[2])
        if left < 0:
            break
        done.append(ask)
    figures = {(t, tier): figure(found.get((t, tier), {}), days) for t, what, days in done
               for tier in L.TIERS if (tier == "dorm") == (what == "dorm")}
    # A tier without a figure is a missing row, never the price of another tier.
    values = {f"{n['id']}|{n['measure']}": figures[n["id"], n["tier"]]["median"]
              for n in needs if (n["id"], n["tier"]) in figures}
    nights = {(t, what): days for t, what, days in done}
    out.write_text(json.dumps({
        "_about": "LiteAPI trial. For judging only, never for the app; delete it when they say prices may not be "
                  "kept. median, q1 and q3: euro a night, the mean over the nights. n: properties on the thinnest night.",
        "run": today.isoformat(), "requests": counted.n, "stopped": stop,
        "towns": {t: {tier: {"nights": nights[t, "dorm" if tier == "dorm" else "all"], **figures[t, tier]}
                      for tier in L.TIERS if (t, tier) in figures} for t in sorted({t for t, _ in figures})},
    }, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n".join(report(done, figures, scorer("--score", values=values), facts)))
    print(f"{counted.n} requests; medians in {out}")
    if stop:
        print(f"STOPPED EARLY: {stop}")
    return 1 if stop else 0


if __name__ == "__main__":
    # A town name with a Polish letter would end the run in a cp1252 console (T741).
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())
