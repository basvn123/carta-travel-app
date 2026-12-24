"""The accuracy number of the rolling refresh: a small random sample a day is
asked again and compared with what the app shows.

draw() picks the questions, the engine asks them before its queue, report()
writes what came out as accuracy.json for the owner's admin page. Nothing is
estimated: a number without data is null, with the reason next to it.
"""

import json
import math
import random
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import median

from pipeline.refresh.engine import DAY_S, age_limit, asked_date, day_of, drift_pairs, freshness

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))   # pipeline_io imports its neighbours by name
from pipeline_io import atomic_write_json  # noqa: E402

Z95 = 1.959964


def wilson(hits, n):
    """[low, high]: the 95% interval of a share (Wilson), None without data. It
    stays inside 0 to 1 and is honest at small n, where hits/n plus or minus is not."""
    if not n:
        return None
    share, z2 = hits / n, Z95 * Z95
    middle = (share + z2 / (2 * n)) / (1 + z2 / n)
    half = Z95 * math.sqrt(share * (1 - share) / n + z2 / (4 * n * n)) / (1 + z2 / n)
    return [round(max(0, middle - half), 4), round(min(1, middle + half), 4)]


def kinds_of(config, source):
    return sorted(k for k, v in config["kinds"].items() if v["source"] == source)


def draw(state, config, source, now):
    """Today's sample for this source as Questions; what is answered is left out.

    Drawn from the questions that had a price before today, whose night has not
    passed and whose price the app may still show. Seeded by the day and the
    kind, so the same state gives the same draw."""
    today = day_of(now)
    midnight = datetime(today.year, today.month, today.day, tzinfo=timezone.utc).timestamp()
    out = []
    for kind in kinds_of(config, source):
        limit = age_limit(drift_pairs(state, kind), config["kinds"][kind]["start_days"],
                          config["drift"])["days"]
        found = {}
        for q, at in state.priced_before(kind, midnight):
            when = asked_date(q.params)
            age = (midnight - at) / DAY_S
            if (when is None or when[1] >= today) and \
                    freshness(age, limit, config["drift"]["max_age_factor"]) != "gone":
                found[q.id] = q
        rng = random.Random(f"{today.isoformat()}|{kind}")
        ids = rng.sample(sorted(found), min(config["accuracy"]["sample_per_day"], len(found)))
        state.add_samples(today.isoformat(), kind, ids)
        out += [found[i] for i in state.open_samples(today.isoformat(), kind) if i in found]
    return out


def _share(hits, n):
    return round(hits / n, 4) if n else None


def _by_age(pairs, edges):
    """The median absolute change per age bucket."""
    out = []
    for lo, hi in zip(edges, edges[1:]):
        inside = [abs(c) for a, c in pairs if lo <= a < hi]
        out.append({"from_days": lo, "to_days": hi, "n": len(inside),
                    "median_change": round(median(inside), 4) if inside else None})
    return out


def _alarm(low, n, cfg):
    """(alarm, reason): null while there are too few pairs to say anything."""
    if n < cfg["alarm_min_n"]:
        return None, f"{n} pairs, an alarm needs {cfg['alarm_min_n']}"
    if low < cfg["alarm_below"]:
        return True, f"the lower end {low} is under {cfg['alarm_below']}"
    return False, f"the lower end {low} is not under {cfg['alarm_below']}"


def _of_kind(state, config, kind, today):
    cfg, rules = config["accuracy"], config["kinds"][kind]
    since = (today - timedelta(days=cfg["alarm_window"] - 1)).isoformat()
    window = [s for s in state.samples(kind) if s["day"] >= since]
    pairs = [s for s in window if s["shown_price"] and s["new_price"]]
    ranged = [s for s in pairs if s["shown_low"] is not None and s["shown_high"] is not None]
    # The error is measured against the new price: that is what the traveller would pay.
    close = sum(1 for s in pairs
                if abs(s["shown_price"] / s["new_price"] - 1) <= cfg["close_share"] + 1e-9)
    inside = sum(1 for s in ranged if s["shown_low"] <= s["new_price"] <= s["shown_high"])
    interval = wilson(close, len(pairs))
    drift = drift_pairs(state, kind)
    limit = age_limit(drift, rules["start_days"], config["drift"])
    alarm, alarm_why = _alarm(interval[0] if interval else None, len(pairs), cfg)
    out = {
        "source": rules["source"], "window_days": cfg["alarm_window"], "n": len(pairs),
        "within_10pct": _share(close, len(pairs)), "within_10pct_interval": interval,
        "n_range": len(ranged), "in_range": _share(inside, len(ranged)),
        "in_range_interval": wilson(inside, len(ranged)),
        # Without these the share could look good because the hard ones gave no answer.
        "drawn": len(window),
        "gone": sum(1 for s in window if s["status"] == "none"),
        "odd": sum(1 for s in window if s["status"] == "odd"),
        "not_answered": sum(1 for s in window if s["status"] is None),
        "against": sorted({s["against"] for s in pairs}),
        "change_by_age": _by_age(drift, config["drift"]["age_buckets"]),
        "limit_days": limit["days"], "limit_measured": limit["measured"],
        "points_per_1000": rules["points_per_1000"], "alarm": alarm, "alarm_why": alarm_why,
        "why_null": {},
    }
    why = out["why_null"]
    if not pairs:
        why["within_10pct"] = "no sampled question had both a shown and a new price yet"
    if not ranged:
        why["in_range"] = "no sampled question had a shown range and a new price yet"
    if out["points_per_1000"] is None:
        why["points_per_1000"] = "not measured yet"
    if not limit["measured"]:
        why["limit_measured"] = f"{len(drift)} pairs so far; the starting limit of refresh.json holds"
    return out


def circle(questions, config, source):
    """Pages and days to ask everything once, at the daily budget after the
    sample. A kind that is stopped for winning too little is left out."""
    stop = config["gain"]["stop_below"]
    pages = {}
    for q in questions:
        points = config["kinds"][q.kind]["points_per_1000"]
        if points is None or points >= stop:
            pages[q.kind] = pages.get(q.kind, 0) + q.pages
    rules = config["sources"][source]
    a_day = math.floor(rules["pages_per_day"] * (1 - rules["margin"]) + 1e-9)
    for_queue = a_day - config["accuracy"]["sample_per_day"] * len(pages)
    total = sum(pages.values())
    return {"pages_by_kind": pages, "pages": total, "budget_pages_a_day": a_day,
            "days": math.ceil(total / for_queue) if for_queue > 0 else None}


def report(state, config, source, now, questions=None):
    """accuracy.json of one source as a dict. questions: everything the source
    can ask, for the size of a full circle; None when they were not listed."""
    today = day_of(now)
    pause = state.pause(source)
    blocks = state.blocks(source)
    memory = config["back_off"]["block_memory_days"]
    return {
        "source": source,
        "built": datetime.fromtimestamp(now, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "kinds": {k: _of_kind(state, config, k, today) for k in kinds_of(config, source)},
        "circle": circle(questions, config, source) if questions is not None else None,
        "circle_why": None if questions is not None else "the questions were not listed in this run",
        "pages_today": state.spent(source, today.isoformat()),
        "blocks": {"total": len(blocks), "days": memory,
                   "recent": sum(1 for at in blocks if now - at <= memory * DAY_S)},
        "stopped_until": (datetime.fromtimestamp(pause["until"], timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                          if pause["until"] > now else None),
        "pause_factor": pause["factor"],
        "for_person": state.for_person(source, config["need"]["odd_retries"]),
        "events": [e for e in state.events(200) if e["source"] == source][:50],
    }


def write(path, state, config, source, now, questions=None):
    """Put this source's report into accuracy.json and leave the other sources'
    as they are: one machine may run more than one source."""
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    reports = {**old.get("sources", {}), source: report(state, config, source, now, questions)}
    atomic_write_json(path, {"version": 1, "sources": reports})
    return reports[source]
