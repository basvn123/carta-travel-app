"""Take the pages of a gap run into the scrape journal the build reads (D10).

  python pipeline/stays/take_gap.py --from <folder>/gap_journal.sqlite            count, write nothing
  python pipeline/stays/take_gap.py --from <folder>/gap_journal.sqlite --write    add the rows

The gap run (pipeline/refresh/run.py --gap) writes its own journal, so it can go
on for days without touching this one. Rows are only added: the journal's unique
index drops a row that is already there, so this can run as often as you like.

A search round a point says how far each hotel stands from it: those further than
NEAR_KM are left out, or FAR_KM where fewer than ENOUGH stand near (a region, an
island, a sight in the hills).

A page is left out when its header names another place than was asked: that is how
a search for Trevi in Umbria once became the Trevi fountain in Rome. Those pages
are printed; the place needs a better text in search_text.json.
"""

import argparse
import re
import sqlite3
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import JOURNAL_SCRAPE, OBS_FIELDS, journal, migrate_scrape  # noqa: E402

NEAR_KM, FAR_KM, ENOUGH = 10.0, 25.0, 5
PAGES_SQL = """
create table if not exists pages (
  id text not null, place text not null, search text not null, header text,
  status text not null, cards integer not null, captured text not null
);
create unique index if not exists pages_uniq on pages(id, captured);
"""
# Words that say nothing about which town it is.
PLAIN = {"the", "and", "les", "las", "los", "del", "der", "die", "das", "von", "san", "sant", "santa", "saint",
         "sankt", "island", "islands", "national", "park", "lake", "mount", "city", "old", "town", "port", "porto"}


def km(text):
    """"2.4 km from map centre" -> 2.4; None for a distance from another centre or none."""
    m = re.match(r"([\d.,]+)\s*(km|m)\b.*map cent", text or "")
    return None if not m else float(m.group(1).replace(",", "")) / (1 if m.group(2) == "km" else 1000)


def too_far(places):
    """{(place, hotel)} that stand too far from the searched point. places: [(place, hotel, distance)]."""
    by = {}
    for place, key, text in places:
        d = km(text)
        if d is not None:
            by.setdefault(place, []).append((d, key))
    out = set()
    for place, rows in by.items():
        most = NEAR_KM if sum(d <= NEAR_KM for d, _ in rows) >= ENOUGH else FAR_KM
        out |= {(place, key) for d, key in rows if d > most}
    return out


def words(text):
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    return {w for w in re.findall(r"[a-z]+", text) if len(w) >= 3 and w not in PLAIN}


def right_place(search, header):
    """False when the header names a place the search did not. A header without a
    name, or one in another script, says nothing and passes."""
    named = words((header or "").split(":")[0]) if ":" in (header or "") else set()
    # The country alone is no match: "Rome, Italy" is not Trevi.
    asked = words(",".join((search or "").split(",")[:-1]) or search)
    return not named or not asked or any(
        a == n or (min(len(a), len(n)) >= 5 and a[:5] == n[:5]) for a in asked for n in named)


def take(source, con, write):
    """(rows taken, pages taken, [wrong pages])."""
    src = sqlite3.connect(f"file:{Path(source).as_posix()}?mode=ro", uri=True)
    pages = src.execute("select id, place, search, header, status, cards, captured from pages").fetchall()
    wrong = [p for p in pages if not right_place(p[2], p[3])]
    # A place whose text finds another town is out altogether: its other pages used the same text.
    bad = {p[1] for p in wrong}
    cols = ",".join(OBS_FIELDS)
    far = too_far(src.execute("select dest_id, prop_key, distance from card_place").fetchall())
    rows = [r for r in src.execute(f"select {cols} from obs") if r[1] not in bad and (r[1], r[2]) not in far]
    good = [p for p in pages if p[1] not in bad]
    src.close()
    if write:
        migrate_scrape(con)
        con.executescript(PAGES_SQL)
        con.executemany(f"insert or ignore into obs ({cols}) values ({','.join('?' * len(OBS_FIELDS))})", rows)
        con.executemany("insert or ignore into pages values (?,?,?,?,?,?,?)", good)
        con.commit()
    return len(rows), len(good), wrong


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--from", dest="source", required=True)
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args()
    if not Path(a.source).exists():
        sys.exit(f"no gap journal at {a.source}")
    if a.write and not JOURNAL_SCRAPE.exists():
        sys.exit(f"no scrape journal at {JOURNAL_SCRAPE}")
    con = journal(JOURNAL_SCRAPE) if a.write else None
    rows, pages, wrong = take(a.source, con, a.write)
    print(f"{'added' if a.write else 'would add'} {rows} rows of {pages} pages")
    for p in wrong:
        print(f"left out, another place: {p[1]} asked {p[2]!r}, got {p[3]!r}")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    main()
