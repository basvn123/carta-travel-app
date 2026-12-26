"""The box's monthly stay-price refresh (T1021): scrape journal in, live wire out.

The laptop scrapes Booking and Hostelworld (Booking turns away datacenter
addresses like the box's) and, after every run, uploads its journal to the
private bucket (r2:carta-stays-state/state/journal_scrape.sqlite). Each month
the box:

  1. downloads that journal (rclone copyto: only when R2 holds a different
     file; a run still in progress on the laptop never uploads, so what R2
     holds is always a finished run)
  2. downloads the live build (r2:carta/data/stays-live/v1/) as the one the
     gate judges against (with nothing live yet: the copy the app ships)
  3. runs build_stays.py --gate (scrape only)
  4. on a passed gate, publishes the country files to data/stays-live/v1/,
     which the app already reads (staysData keeps whichever copy is newer),
     so new prices need no app deploy; on a failed gate the live files stay.
     The one exception is a build of a price method (`model` in the manifest)
     that the live site does not know: it would add fees twice and call our own
     correction a price move. The site says what it knows in its first page
     (<meta name="bed-prices">), and until it does nothing is published. The
     files that a new method replaces are kept first, for --back. A build that
     passed the gate and waits for the site is not made again: the next run
     within a day, from the same journal, code and master, takes it as it is.
     Is it no good any more, a hand run says why and stops (CARTA_STAYS_REBUILD=1
     makes a new one; a timer makes one by itself). --waiting says in one line
     how it stands
  5. writes the same build into the box master and the served copy
     (apply_stays.write_all), so the next wire carries it (D10, wave 1)

Exit codes: 0 published, 2 gate failed or the live site does not know the method (nothing published), 1 an rclone step
failed or apply_stays refused (measured beds would drop). Needs the rclone remote `r2` (CARTA_RCLONE names another binary):
on the box, `set -a; . ~/.config/carta/env; set +a` first.

Usage:  python pipeline/stays/box_stays.py [--dry-run]
        python pipeline/stays/box_stays.py --back    the way back after an app rollback; CARTA_STAYS_BACK=1 says
                                                     the same to a whole run, which also publishes the wire
"""

import argparse
import contextlib
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bed_rules import fingerprint  # noqa: E402
from common import JOURNAL_SCRAPE, MASTER, OUT, ROOT, STATE, read_json  # noqa: E402

RCLONE = os.environ.get("CARTA_RCLONE", "rclone")
JOURNAL_R2 = "r2:carta-stays-state/state/journal_scrape.sqlite"
LIVE_R2 = "r2:carta/data/stays-live/v1/"
BAKED_R2 = "r2:carta/data/stays/v1/"           # the copy the wire carries; the app takes the newer of the two
KEPT_R2 = "r2:carta-stays-state/state/stays-before-method/"
BLOCKS = "master.blocks"                        # beside those files: the beds the master had then
SITE = (os.environ.get("CARTA_APP_URL") or "https://www.carta-europetravel.com") + "/"
PREV = STATE / "live_prev"
V = OUT / "v1"
CHECKED = "checked.json"                        # in STATE: a build that passed its gate, and what it was made from
RULES = ROOT / "scripts" / "quality" / "rules.yaml"
OLD_BEDS = ("prices.accommodation_measured", "beds.dorm_above_hotel3")      # what the guard must let through for --back
WENT_BACK = "went_back.json"                    # in STATE: the beds that --back put back, for scripts/quality/publish_guard.py
REUSE_HOURS = 24
HEADERS = ["--header-upload", "Content-Type: application/json",
           "--header-upload", "Cache-Control: public, max-age=3600, stale-while-revalidate=86400"]


@contextlib.contextmanager
def step(name):
    """Prints when a step starts and ends, because nobody knows yet how long this takes on the box."""
    t = time.time()
    print(f"box_stays: {datetime.now(timezone.utc):%H:%M:%S} UTC, start: {name}", flush=True)
    try:
        yield
    finally:
        print(f"box_stays: {datetime.now(timezone.utc):%H:%M:%S} UTC, end: {name}, {(time.time() - t) / 60:.1f} minutes", flush=True)


def made_from():
    """Checksums of what a build is made from: the scrape journal, the master with the places, the code and its settings."""
    def sha(paths):
        h = hashlib.sha256()
        for p in paths:
            if p.exists():
                h.update(p.name.encode())
                with open(p, "rb") as f:
                    h.update(hashlib.file_digest(f, "sha256").digest())
        return h.hexdigest()
    here = Path(__file__).resolve().parent
    code = [p for p in sorted(here.glob("*.*")) if p.suffix in (".py", ".json")]
    return {"journal": sha([JOURNAL_SCRAPE]), "master": sha([MASTER]),
            "code": sha([*code, here.parent / "pricing_config.py", ROOT / "continent-app" / "config" / "pricing.json"])}


def waiting_build(source, live):
    """(made, why): when the build that waits in V was made (None: no build waits), and why it can not be published as
    it is ("" when it can). It must have passed its gate less than a day ago, be made from the same things and judged
    against the same live files (or its own upload stopped halfway, which is what changed them)."""
    from build_stays import files_hash
    c = read_json(STATE / CHECKED)
    if not c:
        return None, "no build waits"
    made = f"{datetime.fromtimestamp(c.get('at', 0), timezone.utc):%Y-%m-%d %H:%M} UTC"
    gate = (read_json(V / "manifest.json") or {}).get("gate") or {}
    if not 0 <= time.time() - c.get("at", 0) < REUSE_HOURS * 3600:
        return made, f"it is older than {REUSE_HOURS} hours"
    changed = [k for k in source if (c.get("made_from") or {}).get(k) != source[k]]
    if changed:
        return made, "changed since: " + ", ".join(changed)
    if c.get("live") != live and not c.get("uploading"):
        return made, "changed since: the live files"
    if not gate.get("passed") or not gate.get("hash") == c.get("hash") == files_hash(V):
        return made, "its files are not the ones that passed the gate"
    return made, ""


def write_state(name, data):
    (STATE / name).write_text(json.dumps(data), encoding="utf-8")


def keep_before_method():
    """The files this build replaces, and the master's beds, once: a second try after an upload that stopped halfway
    finds a mix of old and new files live, and must not write that over the kept ones."""
    kept = STATE / "live_kept"
    rc = run([RCLONE, "sync", KEPT_R2, str(kept)])
    if rc not in (0, 3):          # 3: nothing kept yet
        sys.exit("box_stays: could not see what is kept already")
    built = (read_json(PREV / "manifest.json") or {}).get("built")
    have = (read_json(kept / "manifest.json") or {}) if rc == 0 else {}
    if built and have.get("built") == built and (kept / BLOCKS).exists():
        print(f"box_stays: the build of {built} is kept already")
        return
    if MASTER.exists():
        (PREV / BLOCKS).write_text(json.dumps(master_blocks(MASTER), ensure_ascii=False), encoding="utf-8")
    # The manifest last, as with the publish: it is what says "kept already", so it may only be there when all the rest is.
    if (run([RCLONE, "copy", str(PREV), KEPT_R2, "--exclude", "manifest.json"])
            or run([RCLONE, "sync", str(PREV), KEPT_R2])):
        sys.exit("box_stays: could not keep a copy of what this build replaces")


def run(cmd, dry=False):
    print("+", " ".join(cmd), flush=True)
    if dry:
        return 0
    return subprocess.run(cmd, cwd=ROOT).returncode


def site_knows():
    """The newest price method the live site can read, 1 for a site from before the mark, None without an answer."""
    try:
        req = urllib.request.Request(SITE, headers={"User-Agent": "stays-build/1.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            page = r.read().decode("utf-8", "replace")
    except OSError as e:
        print(f"box_stays: the live site did not answer: {e}")
        return None
    if '<div id="root"' not in page:
        return None
    mark = re.search(r'<meta name="bed-prices" content="(\d+)"', page)
    return int(mark.group(1)) if mark else 1


def master_blocks(path):
    """{place: its bed block} and meta.stays of a master or a served copy, as they stand."""
    data = json.loads(path.read_text(encoding="utf-8"))
    return {"blocks": {i: d["accommodation"] for i, d in data["destinations"].items() if d.get("accommodation")},
            "stays": (data.get("meta") or {}).get("stays")}


def old_beds_until():
    """The last day the publish guard lets the old beds through (known_states in rules.yaml), "" when it does not."""
    import yaml
    states = {s["rule"]: str(s["until"]) for s in yaml.safe_load(RULES.read_text(encoding="utf-8")).get("known_states") or []}
    return min(states.get(rule, "") for rule in OLD_BEDS)


def back(dry):
    """What stood before the newest price method, back in both folders the app reads and in the box master."""
    until = old_beds_until()
    if f"{datetime.now(timezone.utc):%Y-%m-%d}" > until:
        # The country files would go back and the wire would not: two price methods on one page.
        sys.exit("box_stays: the way back is closed, the publish guard refuses the old beds "
                 f"({f'their known states ended on {until}' if until else 'their known states are no longer in rules.yaml'}); nothing changed. "
                 "docs/owner/stays-box.md says how to open it again")
    import apply_stays
    kept = STATE / "live_kept"
    if run([RCLONE, "sync", KEPT_R2, str(kept)], dry):
        sys.exit("box_stays: could not download the kept files")
    if dry:
        return
    manifest = read_json(kept / "manifest.json") or {}
    was = read_json(kept / BLOCKS)
    if not manifest.get("built") or not was or len(list(kept.glob("*.json"))) < 2:
        sys.exit(f"box_stays: {KEPT_R2} holds no build; nothing changed")
    (kept / BLOCKS).unlink()          # the master's, no file of the site
    for folder in (LIVE_R2, BAKED_R2):
        if run([RCLONE, "sync", str(kept), folder, *HEADERS]):
            sys.exit(f"box_stays: could not put the files back in {folder}")
    for path in (apply_stays.MASTER, apply_stays.SERVED):
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        for did, d in data["destinations"].items():
            d.pop("accommodation", None)
            if did in was["blocks"]:
                d["accommodation"] = was["blocks"][did]
        data.setdefault("meta", {})["stays"] = was["stays"]
        apply_stays.write_json(path, data, compact=path == apply_stays.SERVED)
    shutil.rmtree(apply_stays.PUBLIC, ignore_errors=True)
    shutil.copytree(kept, apply_stays.PUBLIC)          # what the next wire bakes
    # The publish guard refuses a fall in measured beds; this one is meant, and only for exactly these beds.
    write_state(WENT_BACK, {"built": manifest["built"], "marks": {i: fingerprint(b) for i, b in was["blocks"].items()}})
    print(f"box_stays: the build of {manifest['built']} is back in both folders and in the master")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="print the rclone steps, publish nothing")
    ap.add_argument("--back", action="store_true",
                    help="put the files back that the newest price method replaced (docs/owner/stays-box.md)")
    ap.add_argument("--waiting", action="store_true",
                    help="one line: does a build wait, when was it made, did it pass its gate; downloads and changes nothing")
    a = ap.parse_args()
    if a.waiting:
        from build_stays import files_hash
        made, why = waiting_build(made_from(), files_hash(PREV))
        print(f"beds build waiting, made at {made}, gate passed" if made and not why
              else f"NO beds build to publish: {f'the one made at {made} is no good any more, {why}' if made else why}")
        sys.exit(2 if why else 0)
    STATE.mkdir(parents=True, exist_ok=True)
    if a.back or os.environ.get("CARTA_STAYS_BACK") == "1":
        return back(a.dry_run)
    if run([RCLONE, "copyto", JOURNAL_R2, str(JOURNAL_SCRAPE)], a.dry_run):
        sys.exit("box_stays: could not download the scrape journal")
    if run([RCLONE, "sync", LIVE_R2, str(PREV)], a.dry_run):
        sys.exit("box_stays: could not download the live build")
    from build_stays import files_hash
    source, live = made_from(), files_hash(PREV)
    # Judge against the live build; with nothing live yet, against the copy
    # the app ships (build_stays' default).
    env = dict(os.environ)
    if any(f.name != "manifest.json" for f in PREV.glob("*.json")):
        env["STAYS_PREV"] = str(PREV)
    made, why = waiting_build(source, live)
    ready = bool(made) and not why
    # Somebody published the app for THIS build: a new one takes long and was not looked at, so a hand run asks first.
    # A timer goes on, or a build that nobody published would stop every month after it.
    if made and why and not os.environ.get("CARTA_TIER") and os.environ.get("CARTA_STAYS_REBUILD") != "1":
        print(f"box_stays: REFUSED, nothing published and nothing built: a beds build made at {made} waits, but {why}. "
              "To make a new one, which takes as long as the first time: CARTA_STAYS_REBUILD=1 before the same command")
        sys.exit(2)
    if ready:
        rc = 0
        print(f"box_stays: beds build waiting, made at {made}, gate passed: taken as it is")
    else:
        (STATE / CHECKED).unlink(missing_ok=True)
        with step("build the beds and judge them"):
            rc = subprocess.run([sys.executable, str(Path(__file__).with_name("build_stays.py")), "--gate"],
                                cwd=ROOT, env=env).returncode
    if rc:
        print("box_stays: the gate did not pass; the live files stay (cache/stays/gate_report.md)")
        sys.exit(2)
    gate = (read_json(V / "manifest.json") or {}).get("gate") or {}
    if not gate.get("passed") or files_hash(V) != gate.get("hash"):
        print("box_stays: the build carries no passed gate stamp; nothing published")
        sys.exit(2)
    checked = read_json(STATE / CHECKED) if ready else {"at": time.time(), "made_from": source, "live": live, "hash": gate["hash"]}
    write_state(CHECKED, checked)
    was, now = ((read_json(d / "manifest.json") or {}).get("model", 1) for d in (PREV, V))
    knows = site_knows()
    # Unreachable is no reason to hold back a build made the way the live one was.
    if (was != now) if knows is None else (knows < now):
        print(f"box_stays: this build is of price method {now} and the live site "
              f"{'did not answer' if knows is None else f'knows {knows}'}; nothing published, the live files stay. "
              "Deploy the app first (docs/owner/stays-box.md). The build passed its gate and waits: the same command "
              f"within {REUSE_HOURS} hours publishes it without making it again")
        print(f"beds build waiting, made at {waiting_build(source, live)[0]}, gate passed")
        sys.exit(2)
    if was != now and not a.dry_run:
        with step("keep what this build replaces"):
            keep_before_method()
    if not a.dry_run:
        write_state(CHECKED, {**checked, "uploading": True})
    with step("publish the country files"):
        # The manifest last: until every file is there, what is live says it is the old build.
        if (run([RCLONE, "copy", str(V), LIVE_R2, "--exclude", "manifest.json", *HEADERS], a.dry_run)
                or run([RCLONE, "sync", str(V), LIVE_R2, *HEADERS], a.dry_run)):
            sys.exit("box_stays: the publish failed")
    print(f"box_stays: published {len(list(V.glob('*.json')))} files to {LIVE_R2}")
    if a.dry_run:
        return
    # D10 (wave 1): the box master is the one master (owner default 19), and
    # before this it never got the blocks it had just published, so its
    # pre-T1021 beds went out with every weekly wire.
    import apply_stays
    with step("write the beds into the master and the wire"):
        apply_stays.write_all(apply_stays.load_records(), read_json(V / "manifest.json"))
    for name in (CHECKED, WENT_BACK):
        (STATE / name).unlink(missing_ok=True)


if __name__ == "__main__":
    main()
