"""The gate in front of the trail export (D7, D24, 2026-12-25).

export_wire.py asks this module before it promotes, writes or prunes anything,
so a refusal leaves the files that are live whole. It refuses when

  rows_lost  more than MAX_LOST_SHARE of the walks in the live files have no
             row in the new set;
  v5_lost    walks that stay rated would lose their rating on the shared scale
             (`v5`, pipeline/nature_tiers.py), on more than that same share;
  v5         that rating cannot be computed for the new set. It is a rating of
             its own (score, band, rank, and the km, climb and grade it was made
             from), so an old one beside a new row would be untrue: the exporter
             computes it for every row before it writes the first file;
  unreadable a live country file cannot be read, so nothing can be compared.

Why: on 2026-12-25 a full rebuild had 1,125 walks more than the live set, so
every count looked healthy, while 4,724 of the 17,670 live walks were gone from
it (1,094 of them rated 8 or higher), `v5` was gone from every row, and
prune_details had already deleted 4,724 detail files.

A large change that is meant is let through by an entry in REASONS
(export_gate_reasons.json, in git):

    {"rule": "rows_lost", "max": 4800, "until": "2027-01-31",
     "reason": "one sentence that says why these walks may leave"}

`max` is a number of walks, so the entry covers the change somebody looked at
and not the next one; after `until` it no longer counts.

The same report says that the lab is ahead of the live files (standing_refusal):
after a refusal, from the moment rate.py or an export starts until that export
has written its files, and when the publish gate puts the old walks back. What
else reads the lab then stays with the live files as well: attach.py keeps its
walks, nature_tiers.py leaves the trails as they are. Only an export that wrote
every live country ends it (went_through).

A refusal is exit code RC_REFUSED. run_pipeline.py does not try it again, ships
the rest with the old trail files, and ends the run as 6 (red for the heartbeat
and the admin panel). The report with the walks that would leave goes to
logs/trails_export_gate.json.
"""

import json
import re
from collections import Counter
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REASONS = Path(__file__).resolve().parent / "export_gate_reasons.json"
REPORT = ROOT / "logs" / "trails_export_gate.json"
RC_REFUSED = 7
MAX_LOST_SHARE = 0.02
RULES = ("rows_lost", "v5_lost")


class LiveUnreadable(Exception):
    """A live country file that does not parse: there is nothing to compare with."""


def read_live(out_dir, countries=None):
    """{id: {cc, name, rating, rated, v5?}} of the country files this run will
    rewrite (all of them without `countries`). Geometry is dropped per file, so
    the whole catalogue costs a few MB. An empty dict is a first export."""
    live = {}
    for path in sorted(Path(out_dir).glob("*.json")):
        code = path.stem
        if not re.fullmatch(r"[A-Z]{2}", code) or (countries and code not in countries):
            continue
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
            for part in ("trips", "listed"):
                for row in doc.get(part) or []:
                    keep = {"cc": code, "name": row.get("name"), "rating": row.get("rating"),
                            "rated": part == "trips"}
                    if row.get("v5") is not None:
                        keep["v5"] = row["v5"]
                    live[str(row["id"])] = keep
        except (OSError, ValueError, AttributeError, KeyError, TypeError) as exc:
            raise LiveUnreadable(f"{path.name}: {type(exc).__name__}: {exc}") from exc
    return live


def load_reasons(path=REASONS, today=None):
    """{rule: entry} of the entries that still count. A broken file is an
    error: a reason nobody can read lets nothing through and hides nothing."""
    today = today or date.today()
    out = {}
    for entry in json.loads(Path(path).read_text(encoding="utf-8"))["reasons"]:
        if entry["rule"] not in RULES or not str(entry["reason"]).strip():
            raise ValueError(f"{Path(path).name}: an entry needs a rule of {RULES} and a reason: {entry}")
        if date.fromisoformat(entry["until"]) >= today:
            out[entry["rule"]] = {**entry, "max": int(entry["max"])}
    return out


def _judge(rule, lost, of, what, reasons):
    """(refused, line) for one rule."""
    if not of:
        return False, f"trail gate {rule}: nothing live to compare with"
    share = len(lost) / of
    line = f"trail gate {rule}: {len(lost):,} of {of:,} {what} ({share:.1%}, the bound is {MAX_LOST_SHARE:.0%})"
    if share <= MAX_LOST_SHARE:
        return False, line
    entry = reasons.get(rule)
    if entry and len(lost) <= entry["max"]:
        return False, f"{line}; let through until {entry['until']}, at most {entry['max']:,}: {entry['reason']}"
    return True, line + (f"; the reason on file covers only {entry['max']:,}" if entry else "")


def rows_lost(live, new_ids, reasons):
    new_ids = {str(i) for i in new_ids}
    lost = sorted(k for k in live if k not in new_ids)
    return *_judge("rows_lost", lost, len(live), "live walks have no row in the new set", reasons), lost


def v5_lost(live, items, reasons):
    rated = {str(i["id"]): i for i in items if i.get("t") != "l"}
    had = [k for k, old in live.items() if "v5" in old and k in rated]
    lost = sorted(k for k in had if rated[k].get("v5") is None)
    return *_judge("v5_lost", lost, len(had), "walks that stay would lose v5", reasons), lost


def _keep(doc, report):
    if report is None:
        return
    try:
        report.parent.mkdir(parents=True, exist_ok=True)
        report.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"  noted in {report}")
    except OSError as exc:      # the refusal stands without its report
        print(f"  (the report could not be written: {exc})")


def standing_refusal(report=None):
    """Why the lab is ahead of the live walks, or None when they are the same."""
    report = Path(report or REPORT)
    try:
        return json.loads(report.read_text(encoding="utf-8"))["line"]
    except FileNotFoundError:
        return None
    except (OSError, ValueError, KeyError, TypeError) as exc:
        return f"trail gate: {report} cannot be read ({type(exc).__name__})"


def stand(why, report):
    """The lab moves away from the live files now. A refusal that stands already
    keeps its own line: it names the walks."""
    if report is not None and standing_refusal(report) is None:
        _keep({"date": date.today().isoformat(), "line": f"trail gate: {why}"}, report)


def went_through(live, written, report):
    """An export wrote the files of `written`: the lab and the live files are the
    same again, unless a live country was left out. `live` is every live walk."""
    if report is not None and {old["cc"] for old in live.values()} <= set(written):
        Path(report).unlink(missing_ok=True)


def refuse_plain(why, report):
    """A refusal with no list of walks behind it."""
    line = f"trail gate {why}"
    print(f"REFUSED {line}; nothing was written or deleted")
    _keep({"date": date.today().isoformat(), "line": line}, report)
    return RC_REFUSED


def refuse(line, live, lost, n_new, report):
    """Say it in the log, keep who would leave, return the exit code."""
    best = sorted(lost, key=lambda k: -(live[k]["rating"] or 0))
    doc = {"date": date.today().isoformat(), "line": line, "live": len(live), "new": n_new,
           "lost": len(lost), "by_country": dict(Counter(live[k]["cc"] for k in lost).most_common()),
           "rated_8_or_more": sum((live[k]["rating"] or 0) >= 8 for k in lost),
           "best": [{"id": k, "cc": live[k]["cc"], "name": live[k]["name"], "rating": live[k]["rating"]}
                    for k in best[:50]],
           "ids": lost}
    print(f"REFUSED {line}")
    print(f"  {doc['rated_8_or_more']:,} of them are rated 8 or more; first: "
          + ", ".join(f"[{r['id']}] {r['cc']} {r['name']}" for r in doc["best"][:5]))
    print(f"  nothing was written or deleted; the live files stay. If this is meant, name the reason in "
          f"{REASONS.relative_to(ROOT).as_posix()}")
    _keep(doc, report)
    return RC_REFUSED
