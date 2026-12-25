"""scripts/quality/live_functions.py: which body a database should run, read from the migrations (C4)."""
import importlib.util
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "quality" / "live_functions.py"
spec = importlib.util.spec_from_file_location("live_functions", SCRIPT)
lf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lf)


def fn(name, args, body):
    return f"create or replace function public.{name}({args})\nreturns int language sql as $$ {body} $$;\n"


def live(name, args, body):
    return {"name": name, "args": args, "body": body}


FILES = [
    ("001_a.sql", fn("f", "p_id bigint, p_when timestamptz default now()", "select 1") + fn("old", "p_x text, p_n numeric(10,2) default null", "select 9")),
    ("002_b.sql", fn("f", "p_id int8, p_when timestamp with time zone default (now() - '1 day'::interval)", "select 2") + "-- drop function public.f(bigint, timestamptz);\n"),
    ("003_c.sql", "do $x$ begin\n  drop function if exists public.old(text, numeric);\n  alter function public.f(bigint, timestamptz) rename to f_kept;\nend $x$;\n"
     + fn("f", "p_id bigint, p_when timestamptz", "select 3")),
]


def said(*rows):
    return lf.compare(list(rows), *lf.replay(FILES))


KEPT = live("f_kept", "bigint, timestamp with time zone", "select 2")
NEW = live("f", "bigint, timestamp with time zone", "select  3\r\n")


def test_the_newest_bodies_are_right_also_under_a_kept_name_and_with_other_white_space():
    assert said(KEPT, NEW) == []


def test_an_old_file_pasted_again_is_named_with_the_file_it_came_from():
    assert said({**KEPT, "body": "select 1"}, NEW) == ["older: f_kept(bigint, timestamp with time zone) is the one of 001_a.sql, the newest is in 002_b.sql"]


def test_a_body_nobody_wrote_a_dropped_function_a_missing_one_and_a_stranger():
    got = said(KEPT, {**NEW, "body": "select 4"}, live("old", "text, numeric", "select 9"), live("mine", "", "x"))
    assert [x.split(":")[0] for x in got] == ["different", "not in the repo", "should be gone"]
    assert got[2].endswith("dropped by 003_c.sql")
    assert said(NEW) == ["not live: f_kept(bigint, timestamp with time zone), from 002_b.sql"]


def test_types_are_written_as_postgresql_writes_them():
    assert lf.arg_types("p_a uuid[], inout p_b int = 3, out p_c text, variadic p_d text[], p_e varchar(20)", named=True) == "uuid[], integer, text[], character varying"
    assert lf.arg_types("text, double precision, timestamptz, p_named jsonb", named=False) == "text, double precision, timestamp with time zone, jsonb"


def test_every_migration_of_this_repo_can_be_read():
    files = [(p.name, p.read_text(encoding="utf-8")) for p in sorted(lf.MIGRATIONS.glob("[0-9]*.sql")) if not p.stem.endswith("_down")]
    here, gone = lf.replay(files)
    assert len(here) > 200
    assert ("admin_set_override", "text, text, jsonb, text") in gone
    assert here[("export_user_data_v3", "")][-1][0].startswith("095_")


def test_the_command_ends_with_1_on_a_difference_and_never_passes_on_no_answer(tmp_path):
    (tmp_path / "001_a.sql").write_text(fn("f", "", "select 1"), encoding="utf-8")
    answer = tmp_path / "live.json"

    def run(text):
        answer.write_text(text, encoding="utf-8")
        return subprocess.run([sys.executable, "-I", str(SCRIPT), str(answer), "--migrations", str(tmp_path)], capture_output=True, text=True, check=False)

    assert run("Connecting...\n" + json.dumps({"rows": [live("f", "", "select 1")]})).returncode == 0
    assert run(json.dumps([live("f", "", "select 2")])).returncode == 1
    for nothing in ('{"rows": []}', "error: no access"):
        assert run(nothing).returncode not in (0, None)
    # What a person gets without `-o json`: a table, with a bracket in a body somewhere.
    for table in ("| name | args | body |\n| f | | select '{1,2}'::int[] |\n", '["no", "rows"]', '{"error": "x"}'):
        got = run(table)
        assert got.returncode == 1
        assert "-o json" in got.stderr
        assert "Traceback" not in got.stderr
    answer.write_text(json.dumps([live("f", "", "select 1")]), encoding="utf-16")
    got = subprocess.run([sys.executable, "-I", str(SCRIPT), str(answer), "--migrations", str(tmp_path)], capture_output=True, text=True, check=False)
    assert "-o json" in got.stderr
