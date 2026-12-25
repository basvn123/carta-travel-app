"""Add a Hostelworld run that wrote its own journal to the journal the build reads (D10).

  python pipeline/stays/add_hostels.py --from <folder>/journal_scrape.sqlite            count, write nothing
  python pipeline/stays/add_hostels.py --from <folder>/journal_scrape.sqlite --write    add the rows

Rows are only added: the journal's unique index drops a row that is already there,
so this can run as often as you like. A town that came back without one hostel is
printed and does not count as searched: the city was not found under that name, or
its page was empty, and neither says that no hostel exists there (Reims and Stirling
came back empty in December 2026).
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


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--from", dest="source", required=True)
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args()
    if not Path(a.source).exists():
        sys.exit(f"no journal at {a.source}")
    if a.write and not JOURNAL_SCRAPE.exists():
        sys.exit(f"no scrape journal at {JOURNAL_SCRAPE}")
    rows, new, empty = add(a.source, journal(JOURNAL_SCRAPE) if a.write else None, a.write)
    print(f"{rows} hostel prices" + (f", {new} new" if a.write else ", nothing written"))
    print(f"{len(empty)} towns without a hostel, not counted as searched: {', '.join(empty)}")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    main()
