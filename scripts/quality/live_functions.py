"""Does the live database run the functions this repo says it runs (ROADMAP C4)?

On 2026-12-25 "Download my data" turned out to fail for everybody: an old migration
(024) had been pasted again after newer ones, and nothing compared the two. This does:
the body of every function in `public` against the newest one in supabase/migrations.

It reads only. Two steps, because the live database is asked by whoever may do that:

    supabase db query --linked -o json "$(python -I scripts/quality/live_functions.py --sql)" > live.json
    python -I scripts/quality/live_functions.py live.json

In Git Bash: PowerShell's `>` writes UTF-16, which is refused. It ends with 1 when a function is older than the repo, differs from it, is not in it, or
should be gone. `--without 093,094` leaves out migrations that are written and not applied.

It knows functions that were dropped, renamed (069 and 094 keep the older export under
another name) and that share a name (an old one beside a new one with more arguments).
It says nothing of grants, policies, triggers, columns or function settings.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[2] / "supabase" / "migrations"

SQL = (
    "select p.proname as name, pg_catalog.oidvectortypes(p.proargtypes) as args, p.prosrc as body "
    "from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f', 'p') "
    "and not exists (select 1 from pg_catalog.pg_depend d where d.objid = p.oid and d.deptype = 'e') order by 1, 2"
)

ALIAS = {
    "int": "integer", "int4": "integer", "int8": "bigint", "int2": "smallint", "bool": "boolean",
    "timestamptz": "timestamp with time zone", "timestamp": "timestamp without time zone", "float8": "double precision",
    "float4": "real", "varchar": "character varying", "char": "character", "decimal": "numeric",
}
TWO_WORDS = {"double precision", "character varying", "timestamp with", "timestamp without", "time with", "time without"}

EVENT = re.compile(
    r"\bcreate\s+(?:or\s+replace\s+)?(?:function|procedure)\s+(?:public\.)?\"?(?P<create>[a-z0-9_]+)\"?\s*(?=\()"
    r"|\bdrop\s+function\s+(?:if\s+exists\s+)?(?:public\.)?\"?(?P<drop>[a-z0-9_]+)\"?\s*(?=\()"
    r"|\balter\s+function\s+(?:public\.)?\"?(?P<alter>[a-z0-9_]+)\"?\s*(?=\()",
    re.I,
)


def _close(text: str, at: int) -> int:
    """The place of the bracket that closes the one at `at`, past quotes and comments."""
    depth = 0
    i = at
    while i < len(text):
        c = text[i]
        if c == "'":
            i = text.index("'", i + 1)
        elif text.startswith("--", i):
            i = text.index("\n", i)
        elif c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    raise ValueError("a bracket is not closed")


def _split(args: str) -> list[str]:
    out, depth, quoted, start = [], 0, False, 0
    for i, c in enumerate(args):
        if c == "'":
            quoted = not quoted
        elif not quoted and c in "([":
            depth += 1
        elif not quoted and c in ")]":
            depth -= 1
        elif c == "," and not quoted and depth == 0:
            out.append(args[start:i])
            start = i + 1
    return [x for x in (*out, args[start:]) if x.strip()]


def arg_types(args: str, *, named: bool) -> str:
    """The input types of an argument list, written as PostgreSQL writes them."""
    out = []
    for arg in _split(re.sub(r"--[^\n]*", "", args)):
        words = re.sub(r"\s+", " ", re.split(r"\bdefault\b|:=|=", arg, maxsplit=1, flags=re.I)[0]).strip().lower().split(" ")
        if words[0] == "out":
            continue
        if words[0] in ("in", "inout", "variadic"):
            words = words[1:]
        # A definition names its arguments; a drop may leave the names out.
        if named or (len(words) > 1 and " ".join(words[:2]) not in TWO_WORDS):
            words = words[1:] if len(words) > 1 else words
        kind = re.sub(r"\([^)]*\)", "", " ".join(words)).removeprefix("public.").strip()
        base, many = (kind[:-2], "[]") if kind.endswith("[]") else (kind, "")
        out.append(ALIAS.get(base, base) + many)
    return ", ".join(out)


def digest(body: str) -> str:
    return hashlib.sha256(re.sub(r"\s+", " ", body.replace("\r", "")).strip().encode()).hexdigest()


def replay(files: list[tuple[str, str]]) -> tuple[dict, dict]:
    """What the migrations leave behind, in order: the functions, each with every body it had, and what they dropped."""
    here: dict[tuple[str, str], list[tuple[str, str]]] = {}
    gone: dict[tuple[str, str], str] = {}
    for name, text in files:
        text = text.replace("\r", "")
        inside = 0  # a function's body may write `create function` in a text of its own
        for m in EVENT.finditer(text):
            line = text[text.rfind("\n", 0, m.start()) + 1:m.start()]
            if m.start() < inside or "--" in line:
                continue
            at = text.index("(", m.end() - 1) if text[m.end() - 1] == "(" else m.end()
            end = _close(text, at)
            args = text[at + 1:end]
            if m["create"]:
                key = (m["create"].lower(), arg_types(args, named=True))
                q = re.compile(r"\bas\s+(\$[a-z_0-9]*\$|')", re.I).search(text, end)
                if not q:
                    raise ValueError(f"{name}: no body for {key[0]}")
                stop = text.index(q[1], q.end())
                here.setdefault(key, []).append((name, digest(text[q.end():stop])))
                gone.pop(key, None)
                inside = stop
            else:
                key = ((m["drop"] or m["alter"]).lower(), arg_types(args, named=False))
                if m["drop"]:
                    if here.pop(key, None):
                        gone[key] = name
                else:
                    to = re.match(r"\s*rename\s+to\s+\"?([a-z0-9_]+)", text[end + 1:], re.I)
                    if to and key in here:
                        here[(to[1].lower(), key[1])] = here.pop(key)
    return here, gone


def compare(live: list[dict], here: dict, gone: dict) -> list[str]:
    out = []
    seen = set()
    for row in live:
        key = (row["name"], row["args"])
        seen.add(key)
        what = f"{key[0]}({key[1]})"
        had = here.get(key)
        if had is None:
            out.append(f"should be gone: {what}, dropped by {gone[key]}" if key in gone else f"not in the repo: {what}")
            continue
        now = digest(row["body"])
        if now == had[-1][1]:
            continue
        old = [name for name, body in had if body == now]
        out.append(f"older: {what} is the one of {old[-1]}, the newest is in {had[-1][0]}" if old
                   else f"different: {what} is in no migration, the newest is in {had[-1][0]}")
    out += [f"not live: {n}({a}), from {had[-1][0]}" for (n, a), had in here.items() if (n, a) not in seen]
    return sorted(out)


NO_JSON = "the answer is not JSON: ask again with -o json, in Git Bash"


def read_live(text: str) -> list[dict]:
    """The rows of `supabase db query`, which may say something before its JSON."""
    starts = [i for i in (text.find("{"), text.find("[")) if i >= 0]
    if not starts:
        raise SystemExit(NO_JSON)
    try:
        data = json.loads(text[min(starts):])
        rows = data["rows"] if isinstance(data, dict) else data
        return [{"name": r["name"], "args": r["args"], "body": r["body"]} for r in rows]
    except (ValueError, KeyError, TypeError):
        raise SystemExit(NO_JSON) from None


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("live", nargs="?", help="the database's answer to --sql, a JSON file")
    ap.add_argument("--sql", action="store_true", help="print the question for the database")
    ap.add_argument("--without", default="", help="numbers of migrations that are not applied: 093,094")
    ap.add_argument("--migrations", type=Path, default=MIGRATIONS)
    a = ap.parse_args()
    if a.sql:
        print(SQL)
        return 0
    if not a.live:
        ap.error("give the database's answer, or --sql for the question")
    skip = {x.strip() for x in a.without.split(",") if x.strip()}
    files = [(p.name, p.read_text(encoding="utf-8")) for p in sorted(a.migrations.glob("[0-9][0-9][0-9]_*.sql"))
             if not p.stem.endswith("_down") and p.name[:3] not in skip]
    live = read_live(Path(a.live).read_bytes().decode("utf-8", errors="replace"))
    if not live:
        raise SystemExit("the database answered no function at all: nothing was compared")
    wrong = compare(live, *replay(files))
    for line in wrong:
        print(line)
    print(f"{len(live)} live functions, {len(wrong)} not as in {len(files)} migrations")
    return 1 if wrong else 0


if __name__ == "__main__":
    sys.exit(main())
