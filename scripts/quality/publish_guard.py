"""Publish guard: the contract and D2 checks on what is about to go live (D1, D2, D10; wave 1 item 0.3).

The box's step 9 (infra/hetzner/cax11/run_pipeline.sh) calls this before
`push-data.mjs --live`, also in a dry run. `scripts/ship.mjs` should call it
too (a request to the orchestrator: ship.mjs is not data-owned). It runs:

1. the wire contract: `node continent-app/scripts/ci/contract.mjs --check
   <public>/app_data.json`, the assertWire the build's sync-data step runs;
2. the D2 engine (scripts/quality/engine.py run(), check only, nothing
   written), with the history in --out as the baseline for the drop gate;
3. the bed checks, on the served wire and on the staged tree push-data
   uploads (dist-data/dest/*.json, which carry `accommodation`): the
   measured share against rules.yaml `prices.accommodation_measured` and the
   rules.yaml `invariants` (dorm above hotel3, generated_at age, taste on rated
   places hard; wrong hero tokens, Square must-sees soft);
4. with `--previous <last published wire>`, the drift gate
   (scripts/quality/drift.py): PSI or a measured-share drop over rules.yaml
   `drift` refuses the publish.

A fault that is already live can be named in rules.yaml `known_states`, with
the value it has today and an end date. The guard then lets that one rule pass,
with a warning, while the value is no worse and the date has not passed; every
other failure still refuses. The list may only shrink: see the comment there.
A fall is never a known state, with one exception: the beds that box_stays.py
--back put back, and only while every place carries exactly those (checksums).

The staged tree has no app_data.json (stage-data.mjs cuts it into dest/
shards), so steps 1 and 2 read public/, the tree this run's build staged
from, and step 3 reads both.

    python scripts/quality/publish_guard.py [--public DIR] [--staged DIR]
    python scripts/quality/publish_guard.py --override "stopgap 0.2"
    CARTA_PUBLISH_SEED_BREAK=beds python scripts/quality/publish_guard.py   # must FAIL

No `-I`: the guard imports yaml, and on the laptop yaml lives in the user
site-packages, which -I skips (ModuleNotFoundError). On the box the venv has
it, so `-I` works there too.

Exit 0 pass (or failed with --override, which prints every failure and the
reason), 1 refused, 2 configuration error. CARTA_PUBLISH_SEED_BREAK=beds|dorm
breaks the loaded wire in memory (beds: 5 points of measured places lose
`captured`; dorm: one place gets a dorm at twice its hotel3), as
CARTA_CI_SEED_BREAK does for the contract, so a dry run can show the guard
refusing without anyone editing a data file.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import math
import os
import shutil
import subprocess
import sys
from datetime import date, datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
APP = ROOT / "continent-app"
PUBLIC = APP / "public"
STAGED = APP / "dist-data"           # what scripts/r2/push-data.mjs uploads
CONTRACT = APP / "scripts" / "ci" / "contract.mjs"
MEASURED_RULE = "prices.accommodation_measured"
SCRAPED_RULE = "prices.accommodation_scraped"      # refused here under the name of the measured rule: one fault
STAYS_STATE = Path(os.environ.get("STAYS_STATE", ROOT / "cache" / "stays"))      # as in pipeline/stays/common.py
WENT_BACK = "went_back.json"         # box_stays.py --back writes it, its next good publish takes it away
SEEDS = ("beds", "dorm")


def _engine():
    if "quality_engine" in sys.modules:
        return sys.modules["quality_engine"]
    spec = importlib.util.spec_from_file_location("quality_engine", HERE / "engine.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules["quality_engine"] = mod
    spec.loader.exec_module(mod)
    return mod


def run_contract(app_data: Path) -> tuple[bool, str]:
    node = os.environ.get("CARTA_NODE") or shutil.which("node")
    if not node:
        return False, "node not found, so the contract could not run"
    p = subprocess.run([node, str(CONTRACT), "--check", str(app_data)], cwd=APP,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    out = (p.stdout + p.stderr).strip()
    return p.returncode == 0, out.splitlines()[0] if out else f"exit {p.returncode}"


def load_staged(staged: Path) -> dict | None:
    """{id: record} from the staged dest shards, or None when there is no staged tree."""
    if not (staged / "_stage.json").is_file() or not (staged / "dest").is_dir():
        return None
    rows = {}
    for f in sorted((staged / "dest").glob("*.json")):
        if f.name.startswith("_"):
            continue
        blob = json.loads(f.read_text(encoding="utf-8"))
        rows.update({k: v for k, v in blob.items() if isinstance(v, dict)})
    return rows


def seed_break(dests: dict, seed: str, br) -> str:
    """Break the loaded wire in memory. Returns what was done."""
    ids = sorted(k for k, d in dests.items() if not d.get("gateway_of"))
    if seed == "beds":
        measured = [k for k in ids if br.is_measured(dests[k].get("accommodation"))]
        n = math.ceil(0.05 * len(ids))
        for k in measured[:n]:
            dests[k]["accommodation"] = {**dests[k]["accommodation"], "captured": None}
        return f"{min(n, len(measured))} measured places lost captured"
    for k in ids:
        acc = dests[k].get("accommodation") or {}
        h3 = (acc.get("beds") or {}).get("hotel3")
        # A place that is wrong already would leave the count as it is.
        if isinstance(h3, (int, float)) and not br.dorm_above_hotel3(acc.get("beds")):
            dests[k]["accommodation"] = {**acc, "beds": {**acc["beds"], "dorm": 2 * h3}}
            return f"{k} got a dorm at twice its hotel3"
    return "no place with a hotel3 price to break"


def _drift():
    spec = importlib.util.spec_from_file_location("quality_drift", HERE / "drift.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def bed_checks(label: str, data: dict, floor: float, invariants: list, now: datetime,
               public: Path | None = None, scraped_floor: float = 0.0) -> tuple[list, list]:
    eng = _engine()
    br = eng._scorecard()._bed_rules()
    stats = br.bed_stats(data.get("destinations") or {})
    print(f"  {label}: {stats['measured']} of {stats['places']} places measured "
          f"({stats['measured_share']:.1%}, floor {floor:.0%}), {stats['scraped']} with a scraped price "
          f"({stats['scraped_share']:.1%}, floor {scraped_floor:.0%}), dorm above hotel3 {stats['dorm_above_hotel3']}")
    failures = []
    # A tree with no places has nothing measured: a pass there would be vacuous.
    if not stats["places"] or stats["measured_share"] < floor or stats["scraped_share"] < scraped_floor:
        failures.append({"id": f"{label}.{MEASURED_RULE}", "kind": "hard",
                         "value": stats["measured_share"] if stats["places"] else None,
                         "why": f"measured beds {stats['measured_share']:.1%} of {stats['places']} places (floor {floor:.0%}), "
                                f"scraped {stats['scraped_share']:.1%} (floor {scraped_floor:.0%})"})
    ifail, iwarn = eng.invariants_gate(invariants, data, now, public, label)
    failures += [{**f, "id": f"{label}.{f['id']}"} for f in ifail]
    return failures, [{**w, "id": f"{label}.{w['id']}"} for w in iwarn]


def beds_put_back(trees: list) -> str:
    """The date of the kept bed build when all these places carry exactly its beds, else "".
    box_stays.py --back writes the checksums (the way back after an app rollback, docs/owner/stays-box.md)."""
    try:
        kept = json.loads((STAYS_STATE / WENT_BACK).read_text(encoding="utf-8"))
        marks, built = kept["marks"], str(kept["built"])
    except (OSError, ValueError, KeyError, TypeError):
        return ""
    br = _engine()._scorecard()._bed_rules()
    return built if trees and all(t and br.same_beds(t, marks) for t in trees) else ""


def known_states(failures: list, cfg: dict, today: date, put_back: str = "") -> tuple[list, list]:
    """(failures that still refuse, lines to print) after rules.yaml known_states.

    Only a value that breaks its floor or limit can be excused. A fall against
    the last good card (the drop gate) is news, not a known state, so it
    refuses even when the value is above the recorded one. One fall is meant:
    `put_back`, the measured beds after the old bed build was put back whole.
    """
    shares = {r["id"] for r in cfg["rules"]}
    left, lines = list(failures), []
    for k in cfg.get("known_states") or []:
        rid, v0 = k["rule"], k["value"]
        fmt = (lambda v: f"{v:.2%}") if rid in shares else (lambda v: f"{v:g}")
        mine = [f for f in left if f["id"].partition(".")[2] == rid]
        if not mine:
            lines.append(f"known state {rid}: the rule passes by itself, remove the entry from rules.yaml")
            continue
        for f in mine:
            v, delta = f.get("value"), f.get("delta_points")
            if today > k["until"]:
                f["why"] += f"; its known state ended on {k['until']} ({k['owner_step']})"
            elif v is None or (v < v0 if rid in shares else v > v0):
                f["why"] += f"; worse than the known state {fmt(v0)}"
            elif delta is not None and -delta > cfg["drop_points"] and not (put_back and rid == MEASURED_RULE):
                f["why"] += "; a known state does not cover a fall"
            else:
                left.remove(f)
                lines.append(f"WARNING, KNOWN STATE {f['id']}: {f['why']}. Let through until {k['until']} because it is "
                             f"no worse than {fmt(v0)}, which is live already: {k['reason']} (owner step {k['owner_step']})"
                             + (f". The fall is the bed build of {put_back}, put back on purpose" if delta is not None and put_back else ""))
    return left, lines


def engine_known_only(out: Path, cfg: dict, today: date, since: float = 0.0, public: Path = PUBLIC) -> int:
    """0 when every failure of the engine's last written result (out/panel.json) is a known state, else 1.
    A result written before `since` (epoch seconds) is another run's and says nothing.
    run_pipeline.py asks this after a red engine, so a fault that is live already does not stop the box's upload."""
    panel = out / "panel.json"
    try:
        if panel.stat().st_mtime < since:
            print(f"publish guard: {panel} is older than this run, so the engine wrote no result")
            return 1
        failures = json.loads(panel.read_text(encoding="utf-8"))["gate"]["failures"]
    except (OSError, ValueError, KeyError, TypeError) as e:
        print(f"publish guard: cannot read the engine's result in {out}: {e}", file=sys.stderr)
        return 1
    # The engine does not check the beds.* states, so it cannot say that one of them passes by itself.
    rules = {r["id"] for r in cfg["rules"]}
    cfg = {**cfg, "known_states": [k for k in cfg.get("known_states") or [] if k["rule"] in rules]}
    try:
        put_back = beds_put_back([json.loads((public / "app_data.json").read_text(encoding="utf-8"))["destinations"]])
    except (OSError, ValueError, KeyError):
        put_back = ""
    left, lines = known_states([{**f, "id": f"D2.{f['id']}"} for f in failures], cfg, today, put_back)
    for line in lines:
        print(f"  {line}")
    for f in left:
        print(f"  FAIL {f['id']}: {f['why']}")
    ok = bool(failures) and not left
    print(f"publish guard: the engine's failures are {'all known states' if ok else 'not all known states'}")
    return 0 if ok else 1


def main(argv=None) -> int:
    eng = _engine()
    ap = argparse.ArgumentParser(description="Publish guard: contract + D2 + bed checks before a data publish")
    ap.add_argument("--public", default=str(PUBLIC), help="the served tree this run built from")
    ap.add_argument("--staged", default=str(STAGED), help="the tree push-data.mjs uploads (skipped when absent)")
    ap.add_argument("--rules", default=str(eng.RULES))
    ap.add_argument("--out", default=os.environ.get("CARTA_QUALITY_OUT") or str(eng._scorecard().OUT),
                    help="the engine's history folder (baseline for the drop gate); nothing is written")
    ap.add_argument("--no-validation", action="store_true", help="leave the D23 validation gate out")
    ap.add_argument("--no-contract", action="store_true", help="skip the node contract step (tests)")
    ap.add_argument("--previous", default="", help="the last published wire (dir or app_data.json): the drift gate "
                    "(scripts/quality/drift.py) compares it with --public; left out, drift is not checked")
    ap.add_argument("--override", default="", help="publish anyway; give the reason (it is printed in the run log)")
    ap.add_argument("--engine-known-only", action="store_true", help="check no wire: exit 0 when the engine's last "
                    "written result (--out panel.json) fails on known states only")
    ap.add_argument("--since", type=float, default=0.0, help="with --engine-known-only: the result must be written "
                    "at or after this time (epoch seconds)")
    a = ap.parse_args(argv)
    public, staged = Path(a.public).resolve(), Path(a.staged).resolve()
    seed = os.environ.get("CARTA_PUBLISH_SEED_BREAK", "")
    if seed and seed not in SEEDS:
        print(f"publish guard: CARTA_PUBLISH_SEED_BREAK must be one of {', '.join(SEEDS)}", file=sys.stderr)
        return 2
    try:
        cfg = eng.load_rules(Path(a.rules))
    except ValueError as e:
        print(f"publish guard: {e}", file=sys.stderr)
        return 2
    rule = next((r for r in cfg["rules"] if r["id"] == MEASURED_RULE), None)
    if rule is None:
        print(f"publish guard: rules.yaml has no {MEASURED_RULE} rule", file=sys.stderr)
        return 2
    now = datetime.now(timezone.utc)
    if a.engine_known_only:
        return engine_known_only(Path(a.out), cfg, now.date(), a.since, public)
    failures, warnings = [], []
    app_data = public / "app_data.json"
    if not app_data.is_file():
        print(f"publish guard: REFUSED, {app_data} does not exist")
        return 1

    print(f"publish guard: {public}")
    if not a.no_contract:
        ok, line = run_contract(app_data)
        print(f"  contract: {'pass' if ok else 'FAIL'} ({line})")
        if not ok:
            failures.append({"id": "contract", "kind": "hard", "why": line})

    rc, data = eng.run(public, None, Path(a.out), Path(a.rules), write=False, snapshot=None,
                       validation=None if a.no_validation else eng.VALIDATION)
    if rc == 2:
        for p in data["config_errors"]:
            print(f"publish guard: {p}", file=sys.stderr)
        return 2
    g = data["gate"]
    print(f"  D2 engine: {'pass' if g['ok'] else 'FAIL'}, {g['rules']} rules, {len(g['failures'])} failed")
    failures += [{**f, "id": f"D2.{f['id']}"} for f in g["failures"]]
    warnings += [{**w, "id": f"D2.{w['id']}"} for w in g["warnings"]]

    wire = json.loads(app_data.read_text(encoding="utf-8"))
    if a.previous:
        try:
            dr = _drift().compare(_drift().load_wire(a.previous), wire, _drift().load_config(Path(a.rules)))
        except (OSError, ValueError) as e:
            print(f"publish guard: cannot read the previous wire {a.previous}: {e}", file=sys.stderr)
            return 2
        print(f"  drift vs {a.previous}: {'pass' if dr['ok'] else 'FAIL'}, {len(dr['failures'])} failed")
        failures += [{"id": f"drift.{f['field']}", "kind": "hard", "why": f["why"]} for f in dr["failures"]]
    br = eng._scorecard()._bed_rules()
    trees = [("wire", wire)]
    rows = load_staged(staged)
    put_back = beds_put_back([wire.get("destinations") or {}, *([] if rows is None else [rows])])
    if rows is None:
        print(f"  staged: no staged tree in {staged}, bed checks on the served wire only")
    else:
        trees.append(("staged", {"meta": wire.get("meta") or {}, "destinations": rows}))
    for label, tree in trees:
        if seed:
            print(f"  SEED BREAK {seed} on {label}: {seed_break(tree['destinations'], seed, br)}")
        f, w = bed_checks(label, tree, rule["min"], cfg.get("invariants") or [], now, public,
                          next((r["min"] for r in cfg["rules"] if r["id"] == SCRAPED_RULE), 0.0))
        failures += f
        warnings += w

    failures, known = known_states(failures, cfg, now.date(), put_back)
    for w in warnings:
        print(f"  warn {w['id']}: {w['why']}")
    for line in known:
        print(f"  {line}")
    for f in failures:
        print(f"  FAIL {f['id']}: {f['why']}")
    if not failures:
        print("publish guard: PASS")
        return 0
    if a.override:
        print(f"publish guard: OVERRIDE of {len(failures)} failures, reason: {a.override}")
        return 0
    print(f"publish guard: REFUSED, {len(failures)} failures (--override \"reason\" publishes anyway)")
    return 1


if __name__ == "__main__":
    sys.exit(main())
