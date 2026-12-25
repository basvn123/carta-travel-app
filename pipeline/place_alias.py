"""One place, one page: which page stands for a retired one (ROADMAP D15).

Tier: Library (also a command: it lists the map, checks it, drops retired rows)

Nine places had two rows. The second row leaves the catalogue; its id stays
in continent-app/config/place-aliases.json with the kept id, the reason and
the date, so an old saved trip, link or Ask answer still opens the page. The
app and the server functions read the same file (continent-app/src/lib/placeAlias.js).

    resolve("gem:brugnato-it")   "gem:brugnato"; any other id comes back as it is
    drop_retired(data)           takes the retired rows out of a payload
    drop_pages(folder)           takes their dossiers out of the folder and its index

pipeline_io.atomic_write_json calls drop_retired on every write of the master
and the served wire, so no harvest, promotion or older file can bring a
retired row back, and nobody edits app_data by hand. A retired row whose kept
row is missing is left where it is: better two pages than none.

Run --apply once after a pair is added to the map. The layer gate
(pipeline/field_stubs/gate.py) counts a row that left as a row lost and puts
the old files back, so a scheduled task behind that gate cannot take the rows
out by itself.

    python pipeline/place_alias.py             the map, checked against the wire
    python pipeline/place_alias.py --apply     write the master and the dossiers without them
"""
import argparse
import json
import re
import sys
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "continent-app" / "config" / "place-aliases.json"
MASTER = ROOT / "app_data" / "app_data.json"
WIRE = ROOT / "continent-app" / "public" / "app_data.json"
DOSSIERS = WIRE.parent / "dossier"
ID_RE = re.compile(r"^(gem:[a-z0-9-]{1,60}|[A-Z]{3})$")


@lru_cache(maxsize=None)
def rows():
    return tuple(json.loads(CONFIG.read_text(encoding="utf-8"))["aliases"])


@lru_cache(maxsize=None)
def aliases():
    """{retired id: kept id}"""
    return {r["from"]: r["to"] for r in rows()}


def resolve(place_id):
    """The id of the page that stands for `place_id`."""
    return aliases().get(place_id, place_id)


def problems(table, known=None):
    """What is wrong with a map; empty when it is sound. `known` holds the
    catalogue's ids, to check that every kept page exists."""
    out = []
    seen = set()
    for r in table:
        old, new = r.get("from") or "", r.get("to") or ""
        if not ID_RE.match(old) or not ID_RE.match(new):
            out.append(f"{old} -> {new}: not a place id")
        if old in seen:
            out.append(f"{old}: listed twice")
        seen.add(old)
        if not r.get("why") or not re.match(r"^\d{4}-\d{2}-\d{2}$", r.get("date") or ""):
            out.append(f"{old}: needs a reason and a date")
        if len(r.get("path") or []) != 2:
            out.append(f"{old}: needs its old and new page address")
        picks = r.get("picks")
        if picks is not None and sorted(picks) != list(range(len(picks))):
            out.append(f"{old}: picks is not one new place for each old one")
        if known is not None and new not in known:
            out.append(f"{old}: the kept page {new} is not in the catalogue")
    for r in table:
        if r.get("to") in seen:
            out.append(f"{r['from']}: points to {r['to']}, which is retired itself")
    return out


def drop_retired(data):
    """Take retired rows out of a {meta, destinations} payload, in place.
    Returns the ids that left. The count in meta follows."""
    dests = data.get("destinations") if isinstance(data, dict) else None
    if not isinstance(dests, dict):
        return []
    gone = [old for old, new in aliases().items() if old in dests and new in dests]
    for old in gone:
        del dests[old]
    meta = data.get("meta")
    if gone and isinstance(meta, dict) and "n_destinations" in meta:
        meta["n_destinations"] = len(dests)
    return gone


def drop_pages(folder):
    """Take the retired pages out of the dossier folder and its index; the
    dossier build only adds to both. Returns the ids that left."""
    index_path = Path(folder) / "index.json"
    if not index_path.exists():
        return []
    index = json.loads(index_path.read_text(encoding="utf-8"))
    dests = index.get("dests") or {}
    gone = [old for old, new in aliases().items() if old in dests and new in dests]
    if gone:
        from pipeline_io import atomic_write_json
        files = [f"{dests.pop(old)['f']}.json" for old in gone]
        if "n" in index:
            index["n"] = len(dests)
        atomic_write_json(index_path, index, indent=None)
        for name in files:
            (Path(folder) / name).unlink(missing_ok=True)
    return gone


def main(argv=None):
    ap = argparse.ArgumentParser(description="Retired place pages (ROADMAP D15)")
    ap.add_argument("--apply", action="store_true", help="write the master and the dossiers without the retired rows")
    args = ap.parse_args(argv)
    path = MASTER if args.apply or MASTER.exists() else WIRE
    data = json.loads(path.read_text(encoding="utf-8"))
    dests = data["destinations"]
    bad = problems(rows(), dests)
    for line in bad:
        print("FAIL", line)
    if bad:
        return 1
    here = [r for r in rows() if r["from"] in dests]
    for r in rows():
        print(f"{r['from']} -> {r['to']} ({r['why']}){'' if r['from'] in dests else ', already gone'}")
    print(f"{path.name}: {len(dests)} places, {len(here)} retired rows still in it")
    if args.apply:
        from pipeline_io import atomic_write_json
        gone = drop_retired(data)
        if gone:
            atomic_write_json(path, data)
        print(f"{len(gone)} retired rows removed, {len(dests)} places left")
        print(f"{len(drop_pages(DOSSIERS))} retired dossiers removed")
    return 0


if __name__ == "__main__":
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    raise SystemExit(main())
