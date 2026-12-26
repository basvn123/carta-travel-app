"""Add a Hostelworld run that wrote its own journal to the journal the build reads (D10).

  python pipeline/stays/add_hostels.py --from <folder>/journal_scrape.sqlite            count, write nothing
  python pipeline/stays/add_hostels.py --from <folder>/journal_scrape.sqlite --write    add the rows
  ... --write --copy <file>    and write the whole journal to <file>, the one to upload

Rows are only added: the journal's unique index drops a row that is already there,
so this can run as often as you like. A town that came back without one hostel is
printed and does not count as searched: the city was not found under that name, or
its page was empty, and neither says that no hostel exists there (Reims and Stirling
came back empty in December 2026).

The journal keeps its newest rows in a file beside it, so what goes up is a copy
made by SQLite, never the file itself.
"""

import argparse
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import JOURNAL_SCRAPE, OBS_FIELDS, journal, migrate_scrape  # noqa: E402


def add(source, con, write):
    """(rows offered, rows new, [towns without a hostel])."""
    src = sqlite3.connect(f"file:{Path(source).as_posix()}?mode=ro", uri=True)
    cols = ",".join(OBS_FIELDS)
    rows = src.execute(f"select {cols} from obs where source='hostelworld'").fetchall()
    done = src.execute("select source, task, finished from done where source='hostelworld'").fetchall()
    src.close()
    found = {r[OBS_FIELDS.index("dest_id")] for r in rows}
    town = {d[1]: d[1].split("|")[1] for d in done if d[1].count("|") >= 2}
    empty = sorted({t for t in town.values() if t not in found})
    new = None
    if write:
        migrate_scrape(con)
        before = con.total_changes
        con.executemany(f"insert or ignore into obs ({cols}) values ({','.join('?' * len(OBS_FIELDS))})", rows)
        new = con.total_changes - before
        con.executemany("insert or ignore into done values (?,?,?)", [d for d in done if town.get(d[1]) in found])
        con.commit()
    return len(rows), new, empty


def copy(con, target):
    """The whole journal in one file; how many prices it holds."""
    out = sqlite3.connect(target)
    con.backup(out)
    n = out.execute("select count(*) from obs").fetchone()[0]
    out.close()
    return n


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--from", dest="source", required=True)
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--copy", default="", help="with --write: the whole journal to this file, for the upload")
    a = ap.parse_args()
    if a.copy and not a.write:
        sys.exit("--copy goes with --write")
    if not Path(a.source).exists():
        sys.exit(f"no journal at {a.source}")
    if a.write and not JOURNAL_SCRAPE.exists():
        sys.exit(f"no scrape journal at {JOURNAL_SCRAPE}")
    con = journal(JOURNAL_SCRAPE) if a.write else None
    rows, new, empty = add(a.source, con, a.write)
    print(f"{rows} hostel prices" + (f", {new} new" if a.write else ", nothing written"))
    print(f"{len(empty)} towns without a hostel, not counted as searched: {', '.join(empty)}")
    if a.copy:
        print(f"{copy(con, a.copy)} prices in {a.copy}, ready to upload")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    main()
