"""The rolling price refresh: which question next, how much, how fast, when to stop.

One loop for every source, in place of two big rounds a year. The numbers are in
continent-app/config/refresh.json. What a source is: sources/__init__.py. What is
remembered: state.py.

Four pure functions carry the rules: value, age_limit, budget_left and back_off.
continent-app/functions/_lib/refresh.js holds the same four for the plane sweep;
tests/fixtures/refresh_vectors.json holds the cases both must pass, so change
them together.

Blocks are prevented by asking less, never by evasion: one request at a time,
the present pace as the ceiling, a longer pause at the first sign, then a stop
of at least a day. No proxies, no changed identity, no challenge solving
(ROADMAP I16).
"""

import calendar
import math
import random
import time
from datetime import date, datetime, timezone
from statistics import median

from pipeline.refresh.sources import (BLOCKED, FAILED, NONE, ODD, PRICES, STATUSES, Answer)

DAY_S = 86400


# ------------------------------------------------------------ pure rules --- #

def step(table, x):
    """The value of the last [from, value] step at or below x."""
    out = table[0][1]
    for start, value in table:
        if x >= start:
            out = value
    return out


def demand(place, cfg):
    """0 to 1: how many travellers are likely to ask this. A signal that is not
    known is left out and the others are weighed up; it is never guessed."""
    lo, hi = cfg["rating_range"]
    views, rating, near = place.get("views"), place.get("rating"), place.get("days_ahead")
    parts = {
        "views": None if views is None else min(1, math.log1p(max(0, views)) / math.log1p(cfg["views_full"])),
        "class": cfg["class_score"].get(place.get("class")),
        "rating": None if rating is None else min(1, max(0, (rating - lo) / (hi - lo))),
        "near": None if near is None else step(cfg["near_steps"], near),
    }
    known = [(cfg["weights"][k], v) for k, v in parts.items() if v is not None]
    weight = sum(w for w, _ in known)
    return sum(w * v for w, v in known) / weight if weight else cfg["unknown"]


def need(age_days, limit_days, was_none, cfg):
    """0 to 1: 1 when never asked, 0 while the answer is still good."""
    if age_days is None:
        return 1
    if was_none:
        return 1 if age_days >= cfg["none_days"] else 0
    share = age_days / limit_days
    return 0 if share < cfg["fresh_share"] else min(1, share)


def gain(held, points_per_1000, cfg):
    """0 to 1: how much the answer is expected to cut the error. A kind that is
    measured to win too little is worth nothing and is not asked."""
    if points_per_1000 is None:
        return step(cfg["gain_by_n"], held)
    if points_per_1000 < cfg["stop_below"]:
        return 0
    return step(cfg["gain_by_n"], held) * min(1, points_per_1000 / cfg["points_full"])


def value(facts, cfg):
    """What one page of this question is worth. facts: views, class, rating,
    days_ahead, age_days (None: never asked), was_none, limit_days, held,
    points_per_1000 and pages; cfg: the whole refresh.json."""
    return (demand(facts, cfg["demand"])
            * need(facts.get("age_days"), facts["limit_days"], facts.get("was_none", False), cfg["need"])
            * gain(facts.get("held") or 0, facts.get("points_per_1000"), cfg["gain"])
            / facts["pages"])


def age_limit(pairs, start_days, cfg):
    """{"days", "measured"}: how long a price of this kind is fresh.

    pairs: [age in days, relative change] of the daily sample. The limit is the
    age where the median absolute change leaves drift_band, on a straight line
    between the two buckets around it. When no bucket leaves the band, the
    limit grows to the oldest age that was measured, not further."""
    edges, band = cfg["age_buckets"], cfg["drift_band"]
    if len(pairs) < cfg["drift_min_pairs"]:
        return {"days": start_days, "measured": False}
    points = []
    for lo, hi in zip(edges, edges[1:]):
        inside = [(a, abs(c)) for a, c in pairs if lo <= a < hi]
        if len(inside) >= cfg["bucket_min_pairs"]:
            points.append((median(a for a, _ in inside), median(c for _, c in inside)))
    if not points:
        return {"days": start_days, "measured": False}
    age0, change0 = 0, 0
    days = None
    for age, change in points:
        if change > band:
            days = age0 + (age - age0) * (band - change0) / (change - change0)
            break
        age0, change0 = age, change
    if days is None:
        days = max(start_days, age0)
    # The small addition keeps 29.999999 at 30 in both languages.
    whole = math.floor(days + 1e-9)
    return {"days": min(cfg["limit_max_days"], max(cfg["limit_min_days"], whole)), "measured": True}


def freshness(age_days, limit_days, max_age_factor):
    """"fresh", "old" (shown with its age, not as fresh) or "gone" (not shown)."""
    if age_days <= limit_days:
        return "fresh"
    return "old" if age_days <= limit_days * max_age_factor else "gone"


def budget_left(pages_per_day, margin, spent):
    """Pages still allowed today; the margin is never touched."""
    return max(0, math.floor(pages_per_day * (1 - margin) + 1e-9) - spent)


def back_off(signs, cfg):
    """What the last answers say about the next request.

    signs: answers ({"status", "seconds"} since the pause last changed, oldest
    first), normal_s (the usual seconds of a page, None when unknown), factor
    (how many times the normal pause we are at), pace_s ([low, high]) and
    blocks_days_ago (earlier stops of this source).
    Returns {"action", "factor", "stop_days", "reason"}; action is
      go    nothing to change
      slow  the pause doubles
      ease  a clean round at a longer pause: halve it, never under the normal one
      stop  no request for stop_days days"""
    answers, factor = signs["answers"][-cfg["watch"]:], signs["factor"]
    full = len(answers) >= cfg["watch"]

    def stop(reason):
        recent = sum(1 for d in signs["blocks_days_ago"] if d <= cfg["block_memory_days"])
        days = min(cfg["block_days_max"], cfg["block_days"] * cfg["block_growth"] ** recent)
        # It comes back careful: at least twice the normal pause.
        return {"action": "stop", "factor": max(2, factor), "stop_days": days, "reason": reason}

    if answers and answers[-1]["status"] == BLOCKED:
        return stop("blocked")
    # Odd pages are counted against the whole round, so a bad start shows at once.
    odd = sum(1 for a in answers if a["status"] == ODD) / cfg["watch"] > cfg["odd_share"]
    times = [a["seconds"] for a in answers if a["seconds"] is not None]
    slow = (full and signs["normal_s"] is not None and bool(times)
            and median(times) >= cfg["slow_factor"] * signs["normal_s"])
    if odd or slow:
        reason = "odd" if odd else "slow"
        if signs["pace_s"][0] * factor >= cfg["pause_max_s"]:
            return stop(reason)       # the longest pause did not help
        return {"action": "slow", "factor": factor * 2, "stop_days": 0, "reason": reason}
    if full and factor > 1:
        return {"action": "ease", "factor": max(1, factor / 2), "stop_days": 0, "reason": "clean"}
    return {"action": "go", "factor": factor, "stop_days": 0, "reason": ""}


# ------------------------------------------------------------- small help --- #

def day_of(now):
    return datetime.fromtimestamp(now, timezone.utc).date()


def asked_date(params):
    """(first, last) day a question is about, or None: "2027-08-17" is one day,
    "2027-08" a month. Anything else is refused: a question whose date cannot be
    read would be asked for ever."""
    text = params.get("date")
    if text is None:
        return None
    if len(text) == 7:
        first = date.fromisoformat(text + "-01")
        return first, first.replace(day=calendar.monthrange(first.year, first.month)[1])
    day = date.fromisoformat(text)
    return day, day


def summarise(rows):
    """{"price", "low", "high"} of one answer: the median and the quartiles."""
    found = sorted(r["price"] for r in rows if isinstance(r, dict) and _is_price(r.get("price")))
    if not found:
        return {}
    at = [(len(found) - 1) * share for share in (0.25, 0.75)]
    low, high = (found[math.floor(i)] + (found[math.ceil(i)] - found[math.floor(i)]) * (i % 1) for i in at)
    return {"price": median(found), "low": low, "high": high}


def _is_price(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) and x > 0


def checked(answer):
    """The answer in one of the five statuses. Prices without rows and a "none"
    with rows contradict themselves, so they are odd."""
    if not isinstance(answer, Answer) or answer.status not in STATUSES:
        return Answer(FAILED, note=f"the source returned {str(answer)[:120]!r}")
    if (answer.status == PRICES) != bool(answer.rows):
        if answer.status in (PRICES, NONE, ODD):
            note = f"{answer.status} with {len(answer.rows)} rows. {answer.note}".strip()
            return Answer(ODD, seconds=answer.seconds, note=note)
        return Answer(answer.status, seconds=answer.seconds, note=answer.note)
    return answer


# ------------------------------------------------------------------ engine --- #

class Engine:
    """Asks one source, one question at a time, and remembers everything.

    places: {place id: {"views", "class", "rating"}}. clock and sleep are
    injected so that a test never waits."""

    def __init__(self, source, state, config, places=None, clock=time.time, sleep=time.sleep,
                 rng=None, log=print):
        self.source, self.state, self.config = source, state, config
        self.places = places or {}
        self.clock, self.sleep, self.log = clock, sleep, log
        self.rng = rng or random.Random()
        self.rules = config["sources"][source.name]
        self.limits = {}

    # ---- which question

    def limit_days(self, kind):
        """The age limit of a kind; read once per run, the sample moves it slowly."""
        if kind not in self.limits:
            self.limits[kind] = age_limit(drift_pairs(self.state, kind),
                                          self.config["kinds"][kind]["start_days"],
                                          self.config["drift"])["days"]
        return self.limits[kind]

    def may_ask(self, q, now):
        """False when the date has passed, when it waits after an odd or failed
        page, or when a person has to look at it first."""
        when = asked_date(q.params)
        if when and when[1] < day_of(now):
            return False
        last = self.state.last(q.id)
        if last is None:
            return True
        cfg, age_s = self.config["need"], now - last["at"]
        if last["odd_row"] > cfg["odd_retries"]:
            return False
        if last["status"] == ODD:
            return age_s >= cfg["odd_retry_days"] * DAY_S
        if last["status"] == FAILED:
            wait = cfg["failed_retry_hours"] * 3600 * 2 ** min(last["fail_row"] - 1, 20)
            return age_s >= min(wait, cfg["failed_retry_max_days"] * DAY_S)
        return True

    def facts(self, q, now):
        """What value() wants to know about one question."""
        last, when = self.state.answered(q.id), asked_date(q.params)
        held = q.held if q.held is not None else (last["n_rows"] if last else 0)
        return {**self.places.get(q.place, {}),
                "days_ahead": max(0, (when[0] - day_of(now)).days) if when else None,
                "age_days": max(0, now - last["at"]) / DAY_S if last else None,
                "was_none": bool(last) and last["status"] == NONE,
                "limit_days": self.limit_days(q.kind), "held": held,
                "points_per_1000": self.config["kinds"][q.kind]["points_per_1000"],
                "pages": q.pages}

    def worth(self, q, now):
        return value(self.facts(q, now), self.config) if self.may_ask(q, now) else 0

    def queue(self, questions, now=None):
        """The questions worth asking now, the most useful first, ties by id."""
        now = self.clock() if now is None else now
        ranked = [(-self.worth(q, now), q.id, q) for q in {q.id: q for q in questions}.values()]
        return [q for v, _, q in sorted(ranked, key=lambda r: r[:2]) if v < 0]

    def still_open(self, q):
        """For a --gap list: its order stands, but a question that was answered
        within its limit is not asked again. That is also how it resumes."""
        now = self.clock()
        f = self.facts(q, now)
        return self.may_ask(q, now) and need(f["age_days"], f["limit_days"], f["was_none"],
                                             self.config["need"]) > 0

    def budget(self):
        """The most pages this source may ask in one day."""
        return budget_left(self.rules["pages_per_day"], self.rules["margin"], 0)

    # ---- the loop

    def run(self, questions, sample=(), gap=False, max_pages=None, max_seconds=None):
        """Ask the sample, then the queue (gap: the list as it stands), until
        something says stop. Returns {"pages", "answers", "stop"}."""
        self.pages, self.failures = 0, 0
        self.answers = dict.fromkeys(STATUSES, 0)
        started = self.clock()
        jobs = [(q, True) for q in sample]
        jobs += [(q, False) for q in (questions if gap else self.queue(questions))]
        stop = "nothing left to ask"
        for q, is_sample in jobs:
            if max_pages is not None and self.pages + q.pages > max_pages:
                stop = "--max-pages reached"
                break
            if max_seconds is not None and self.clock() - started >= max_seconds:
                stop = "--max-hours reached"
                break
            said = self._one(q, is_sample, gap)
            if said:
                stop = said
                break
        return {"pages": self.pages, "answers": self.answers, "stop": stop}

    def _one(self, q, is_sample, gap):
        """Reserve, ask, keep, look at the signs. A text ends the run."""
        name, cfg = self.source.name, self.config["back_off"]
        day = day_of(self.clock()).isoformat()

        def wanted():
            if is_sample:
                return self.state.sample_open(day, q.id) and self.may_ask(q, self.clock())
            return self.still_open(q) if gap else self.worth(q, self.clock()) > 0

        while True:
            day = day_of(self.clock()).isoformat()
            word, detail = self.state.reserve(name, day, q.pages, self.budget(), self.clock(),
                                              cfg["ask_max_s"], wanted)
            if word != "wait":
                break
            self.sleep(detail)
        if word == "skip":
            return None
        if word == "budget":
            return f"the budget of {day} is used ({self.budget() - detail} of {self.budget()} pages)"
        if word == "paused":
            return f"stopped until {_stamp(detail)}"
        self.pages += q.pages
        # Read before the answer is kept: this is what the app shows today.
        before = self._before(q) if is_sample else None
        answer = self._ask(q)
        self.answers[answer.status] += 1
        if is_sample:
            self._keep_sample(day, q, before, answer)
        return self._after(q, answer)

    def _ask(self, q):
        """One call to the source; whatever goes wrong there is a failed page."""
        t0 = self.clock()
        summary = {}
        try:
            answer = checked(self.source.ask(q))
            if answer.seconds is None:
                answer.seconds = self.clock() - t0
            if answer.status == PRICES:
                summary = (getattr(self.source, "summary", None) or summarise)(answer.rows) or {}
            if answer.status in (PRICES, NONE) and hasattr(self.source, "store"):
                self.source.store(q, answer)
        except Exception as e:
            first = (str(e).strip().splitlines() or [""])[0][:160]
            answer, summary = Answer(FAILED, note=f"{type(e).__name__}: {first}"), {}
        except BaseException:
            # Stopped by hand: the page stays counted, the source is free again.
            self.state.release(self.source.name, self.clock() + self.rules["pace_s"][1])
            raise
        self.summary = summary
        self.state.record(q, answer, summary, self.clock())
        return answer

    def _after(self, q, answer):
        """Set the next moment a request may go out, or stop."""
        name, cfg, now = self.source.name, self.config["back_off"], self.clock()
        if answer.status == FAILED:
            self.failures += 1
            self.log(f"{name}: failed at {q.id} ({answer.note}); {self.failures} in a row")
            self.state.release(name, now + self._pause(2 ** self.failures))
            if self.failures >= cfg["fail_stop"]:
                text = f"{self.failures} failures in a row, the last at {q.id}: {answer.note}"
                self.state.event(name, "failed", now, text)
                return text
            return None
        self.failures = 0
        last = self.state.last(q.id)
        if answer.status == ODD and last["odd_row"] == self.config["need"]["odd_retries"] + 1:
            self.state.event(name, "person", now, f"{q.id} stays odd: {answer.note}")
        window, normal = self.state.watched(name, cfg["watch"], cfg["normal_pages"])
        factor = self.state.pause(name)["factor"]
        step_ = back_off({"answers": window, "factor": factor, "pace_s": self.rules["pace_s"],
                          "normal_s": median(normal) if len(normal) >= cfg["watch"] else None,
                          "blocks_days_ago": [(now - at) / DAY_S for at in self.state.blocks(name)]}, cfg)
        if step_["action"] == "stop":
            text = f"{step_['reason']} at {q.id}: no request for {step_['stop_days']} days. {answer.note}".strip()
            self.state.stop(name, now, step_["stop_days"], step_["factor"], text)
            self.log(f"{name}: {text}")
            return text
        if step_["action"] != "go":
            self.state.set_factor(name, step_["factor"])
            text = f"{step_['reason']}: the pause is now {step_['factor']:g} times the normal one"
            self.state.event(name, step_["action"], now, text)
            self.log(f"{name}: {text}")
        self.state.release(name, now + self._pause(step_["factor"]))
        return None

    def _pause(self, factor):
        """Seconds to wait: the source's own pace, only ever made longer."""
        return min(self.config["back_off"]["pause_max_s"], self.rng.uniform(*self.rules["pace_s"]) * factor)

    # ---- the daily sample

    def _before(self, q):
        """The last price and what the app shows for it, before it is asked again."""
        old = self.state.answered(q.id)
        out = {"age_days": (self.clock() - old["at"]) / DAY_S, "old_price": old["price"]}
        if hasattr(self.source, "shown"):
            out["against"] = "app"
            try:
                shown = self.source.shown(q) or {}
            except Exception as e:    # no comparison is better than no run
                shown = {}
                self.log(f"{self.source.name}: shown() failed at {q.id} ({type(e).__name__}: {e})")
        else:
            shown, out["against"] = old, "last answer"
        return {**out, "shown_price": shown.get("price"), "shown_low": shown.get("low"),
                "shown_high": shown.get("high")}

    def _keep_sample(self, day, q, before, answer):
        # A failed or blocked one stays open: it is tried again at the next start
        # of the same day, so that trouble does not choose the sample.
        if answer.status not in (FAILED, BLOCKED):
            self.state.finish_sample(day, q.id, status=answer.status,
                                     new_price=self.summary.get("price"), **before)


def drift_pairs(state, kind):
    """[[age, relative change]] of every sampled question that had a price twice."""
    return [[s["age_days"], s["new_price"] / s["old_price"] - 1] for s in state.samples(kind)
            if s["new_price"] and s["old_price"]]


def _stamp(at):
    return datetime.fromtimestamp(at, timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
