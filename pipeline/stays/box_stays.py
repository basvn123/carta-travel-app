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
     files that a new method replaces are kept first, for --back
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
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import JOURNAL_SCRAPE, OUT, ROOT, STATE, read_json  # noqa: E402

RCLONE = os.environ.get("CARTA_RCLONE", "rclone")
JOURNAL_R2 = "r2:carta-stays-state/state/journal_scrape.sqlite"
LIVE_R2 = "r2:carta/data/stays-live/v1/"
BAKED_R2 = "r2:carta/data/stays/v1/"           # the copy the wire carries; the app takes the newer of the two
KEPT_R2 = "r2:carta-stays-state/state/stays-before-method/"
BLOCKS = "master.blocks"                        # beside those files: the beds the master had then
SITE = os.environ.get("CARTA_APP_URL", "https://www.carta-europetravel.com") + "/"
PREV = STATE / "live_prev"
V = OUT / "v1"
HEADERS = ["--header-upload", "Content-Type: application/json",
           "--header-upload", "Cache-Control: public, max-age=3600, stale-while-revalidate=86400"]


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


def back(dry):
    """What stood before the newest price method, back in both folders the app reads and in the box master."""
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
    print(f"box_stays: the build of {manifest['built']} is back in both folders and in the master")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="print the rclone steps, publish nothing")
    ap.add_argument("--back", action="store_true",
                    help="put the files back that the newest price method replaced (docs/owner/stays-box.md)")
    a = ap.parse_args()
    STATE.mkdir(parents=True, exist_ok=True)
    if a.back or os.environ.get("CARTA_STAYS_BACK") == "1":
        return back(a.dry_run)
    if run([RCLONE, "copyto", JOURNAL_R2, str(JOURNAL_SCRAPE)], a.dry_run):
        sys.exit("box_stays: could not download the scrape journal")
    if run([RCLONE, "sync", LIVE_R2, str(PREV)], a.dry_run):
        sys.exit("box_stays: could not download the live build")
    # Judge against the live build; with nothing live yet, against the copy
    # the app ships (build_stays' default).
    env = dict(os.environ)
    if any(f.name != "manifest.json" for f in PREV.glob("*.json")):
        env["STAYS_PREV"] = str(PREV)
    rc = subprocess.run([sys.executable, str(Path(__file__).with_name("build_stays.py")), "--gate"],
                        cwd=ROOT, env=env).returncode
    if rc:
        print("box_stays: the gate did not pass; the live files stay (cache/stays/gate_report.md)")
        sys.exit(2)
    from build_stays import files_hash
    gate = (read_json(V / "manifest.json") or {}).get("gate") or {}
    if not gate.get("passed") or files_hash(V) != gate.get("hash"):
        print("box_stays: the build carries no passed gate stamp; nothing published")
        sys.exit(2)
    was, now = ((read_json(d / "manifest.json") or {}).get("model", 1) for d in (PREV, V))
    knows = site_knows()
    # Unreachable is no reason to hold back a build made the way the live one was.
    if (was != now) if knows is None else (knows < now):
        print(f"box_stays: this build is of price method {now} and the live site "
              f"{'did not answer' if knows is None else f'knows {knows}'}; nothing published, the live files stay. "
              "Deploy the app first (docs/owner/stays-box.md)")
        sys.exit(2)
    if was != now:
        import apply_stays
        if apply_stays.MASTER.exists() and not a.dry_run:
            (PREV / BLOCKS).write_text(json.dumps(master_blocks(apply_stays.MASTER), ensure_ascii=False), encoding="utf-8")
        if run([RCLONE, "sync", str(PREV), KEPT_R2], a.dry_run):
            sys.exit("box_stays: could not keep a copy of what this build replaces")
    if run([RCLONE, "sync", str(V), LIVE_R2, *HEADERS], a.dry_run):
        sys.exit("box_stays: the publish failed")
    print(f"box_stays: published {len(list(V.glob('*.json')))} files to {LIVE_R2}")
    if a.dry_run:
        return
    # D10 (wave 1): the box master is the one master (owner default 19), and
    # before this it never got the blocks it had just published, so its
    # pre-T1021 beds went out with every weekly wire.
    import apply_stays
    apply_stays.write_all(apply_stays.load_records(), read_json(V / "manifest.json"))


if __name__ == "__main__":
    main()
