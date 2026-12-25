"""The gate in front of the trail export (D7, pipeline/trails/export_gate.py): it
says no before anything is promoted, written or deleted, and the run shows it."""
from __future__ import annotations

import importlib.util
import json
import sys
from datetime import date
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline" / "trails"))
sys.path.insert(0, str(ROOT / "pipeline" / "field_stubs"))

import export_gate as eg  # noqa: E402

V5 = {"score": 7.1, "band": "good", "rank": None, "facts": [], "confidence": "high"}


def row(i, **kw):
    return {"id": i, "name": f"Walk {i}", "rating": 8.5 if i % 4 == 0 else 6.0, "geometry": {"big": 1}, "v5": V5, **kw}


def write_live(out, n, cc="BE"):
    """n rated walks plus two listed ones, as the exporter files them."""
    out.mkdir(parents=True, exist_ok=True)
    doc = {"trips": [row(i) for i in range(1, n + 1)],
           "listed": [{"id": 10_000 + i, "name": "L", "t": "l"} for i in range(2)]}
    (out / f"{cc}.json").write_text(json.dumps(doc), encoding="utf-8")
    (out / "index.json").write_text("{}", encoding="utf-8")


def tree(out):
    return {p.relative_to(out).as_posix(): p.read_bytes() for p in out.rglob("*") if p.is_file()}


def test_the_case_of_2026_12_25_more_walks_than_before_and_still_refused():
    live = {str(i): {"cc": "BE", "name": "w", "rating": 6.0, "rated": True} for i in range(17_670)}
    new = [str(i) for i in range(4_724, 17_670)] + [f"n{i}" for i in range(5_849)]
    assert len(new) == 18_795
    refused, line, lost = eg.rows_lost(live, new, {})
    assert refused and len(lost) == 4_724
    assert "4,724 of 17,670" in line and "26.7%" in line


def test_the_bound_is_two_percent_of_the_live_walks():
    live = {str(i): {"cc": "BE", "name": "w", "rating": None, "rated": True} for i in range(1000)}
    assert eg.rows_lost(live, range(20, 1000), {})[0] is False
    assert eg.rows_lost(live, range(21, 1000), {})[0] is True
    assert eg.rows_lost({}, range(5), {})[0] is False, "a first export has nothing to lose"


def test_the_loss_of_v5_on_walks_that_stay_is_refused(tmp_path):
    write_live(tmp_path, 100)
    live = eg.read_live(tmp_path)
    assert len(live) == 102 and "geometry" not in live["1"]
    items = [{"id": i, "t": "r"} for i in range(1, 121)] + [{"id": 10_000, "t": "l"}]
    refused, line, lost = eg.v5_lost(live, items, {})
    assert refused and len(lost) == 100
    for i in items[:98]:
        i["v5"] = V5
    assert eg.v5_lost(live, items, {})[0] is False, "two of a hundred is the bound"


# --- v5 is made from the row it stands on ------------------------------------

KM = {1: 4000, 2: 9000, 3: 15000, 4: 21000}


def wire(i, metres, **kw):
    return {"id": i, "t": "r", "category": "hike", "country": "BE", "distance_m": metres, "ascent_m": 300 + i,
            "duration_min": 200, "f": {"g": "moderate", "rt": "loop"}, "rating": 6.0, **kw}


def lab_row(i, metres):
    return {"id": i, "distance_m": metres, "ascent_m": 300 + i, "highlights": {"weight": 3.0 * i, "features": []},
            "highlight_kinds": ["peak"] * i, "route_type": "loop", "surface": {"quality": i / 5}, "network": "lwn",
            "popularity": None, "n_photos": i, "sac_worst": "mountain_hiking" if i == 4 else None}


@pytest.fixture
def tiers(monkeypatch):
    sys.path.insert(0, str(ROOT / "pipeline"))
    import nature_tiers as nt
    asked = []

    def fetch(conn, ids):
        asked.append(list(ids))
        return [lab_row(i, KM[i]) for i in ids]
    monkeypatch.setattr(nt.scorer("trails"), "fetch_ids", fetch)
    return nt, asked


def test_rating_and_mark_are_both_new(tiers):
    """An old v5 on a row with other facts is untrue (11,420 walks on 2026-12-25)."""
    nt, asked = tiers
    old = {"score": 9.4, "band": "exceptional", "rank": None, "facts": {"km": 99.0}, "confidence": "measured"}
    items = [wire(1, KM[1], v5=old), wire(2, KM[2]), wire(3, KM[3], category="city"), {"id": 9, "t": "l"}]
    assert nt.stamp_rows("trails", items, nt.read_raw(None, "trails", [1, 2, 3], batch=2)) == 2
    assert asked == [[1, 2], [3]], "in batches, the whole set at once does not fit the box"
    one, two, city, listed = items
    assert one["v5"] != old and one["v5"]["facts"]["km"] == 4.0 and one["v5"]["facts"]["climb_m"] == 301
    assert set(one["v5"]) == {"score", "band", "rank", "facts", "confidence"}
    assert one["o"]["v5"]["score"] == one["v5"]["score"] and one["o"]["km"] == 4.0
    assert "v5" not in city and city["o"]["km"] == 15.0 and set(listed) == {"id", "t"}


def test_the_export_and_the_step_after_it_give_the_same_v5(tiers, tmp_path, monkeypatch):
    nt, _ = tiers
    items = [wire(i, KM[i]) for i in KM]
    (tmp_path / "trails").mkdir()
    for name in ("BE", "top"):
        (tmp_path / "trails" / f"{name}.json").write_text(json.dumps({"trips": items}), encoding="utf-8")
    nt.stamp_rows("trails", items, nt.read_raw(None, "trails", KM))
    monkeypatch.setattr(nt, "PUBLIC", tmp_path)
    monkeypatch.setattr(nt, "raw_parts", lambda kind, rows: nt.read_raw(None, kind, [r["id"] for r in rows]))
    nt.write_kind("trails", nt.v5_of("trails", nt.measure_kind("trails", nt.frozen_part()["kinds"]["trails"])))
    assert json.loads((tmp_path / "trails" / "BE.json").read_text(encoding="utf-8"))["trips"] == items


def test_a_reason_covers_the_change_somebody_looked_at_and_no_more(tmp_path):
    live = {str(i): {"cc": "BE", "name": "w", "rating": None, "rated": True} for i in range(1000)}
    f = tmp_path / "reasons.json"

    def reasons(**kw):
        entry = {"rule": "rows_lost", "max": 300, "until": "2027-01-31", "reason": "the quota rule changed", **kw}
        f.write_text(json.dumps({"reasons": [entry]}), encoding="utf-8")
        return eg.load_reasons(f, today=date(2027, 1, 2))

    refused, line, _ = eg.rows_lost(live, range(300, 1000), reasons())
    assert not refused and "the quota rule changed" in line
    assert eg.rows_lost(live, range(301, 1000), reasons())[0] is True, "one walk more than the reason names"
    assert eg.rows_lost(live, range(300, 1000), reasons(until="2027-01-01"))[0] is True, "an old reason"
    assert eg.rows_lost(live, range(300, 1000), reasons(rule="v5_lost"))[0] is True, "a reason for another rule"
    with pytest.raises(ValueError):
        reasons(reason=" ")


def test_the_reason_file_in_git_can_be_read():
    assert set(eg.load_reasons()) <= set(eg.RULES)


# --- the exporter itself, with the lab replaced ------------------------------

class Conn:
    def cursor(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def execute(self, *a):
        pass

    def commit(self):
        pass

    def close(self):
        pass


@pytest.fixture
def exporter(monkeypatch, tmp_path):
    pytest.importorskip("psycopg")
    import export_wire as ew
    out, touched = tmp_path / "trails", []
    monkeypatch.setattr(ew, "connect", lambda: Conn())
    monkeypatch.setattr(ew.route_schema, "ensure_schema", lambda *a, **k: None)
    monkeypatch.setattr(ew, "Hierarchy", lambda *a: None)
    monkeypatch.setattr(ew, "promote", lambda *a: touched.append("promote") or [])

    class Past(Exception):
        """The run got past the gate, to its first real step."""

    def stops(*a):
        raise Past
    monkeypatch.setattr(ew, "fetch_stops", stops)
    monkeypatch.setattr(ew.export_gate, "REPORT", tmp_path / "report.json")
    monkeypatch.setattr(ew, "OUT_DIR", out)
    monkeypatch.setattr(ew.nature_tiers, "read_raw", lambda *a: ({}, {}))

    def run(ids, *args):
        line = {"type": "LineString", "coordinates": [[4, 50], [4.1, 50.1]]}
        monkeypatch.setattr(ew, "fetch_trips", lambda *a: [
            {"id": i, "wire_geom": json.dumps(line), "quality": 1, "status": "approved", "country": "BE",
             "description": None, "title": "t", "category": "hike", "n_full": 2} for i in ids])
        monkeypatch.setattr(sys, "argv", ["export_wire.py", "--out", str(out), *args])
        return ew.main()
    return out, touched, run, Past, tmp_path / "report.json"


def test_a_refusal_leaves_every_live_file_as_it_was(exporter, capsys):
    out, touched, run, _, report = exporter
    write_live(out, 100)
    (out / "trip").mkdir()
    for i in range(1, 101):
        (out / "trip" / f"{i}.json").write_text("{}", encoding="utf-8")
    before = tree(out)
    assert run(range(28, 200), "--countries", "BE") == eg.RC_REFUSED
    assert tree(out) == before, "no country file written, no detail file deleted"
    assert touched == [], "nothing promoted in the lab"
    said = capsys.readouterr().out
    assert "REFUSED trail gate rows_lost: 29 of 102" in said
    kept = json.loads(report.read_text(encoding="utf-8"))
    assert kept["lost"] == 29 and kept["by_country"] == {"BE": 29} and kept["rated_8_or_more"] == 6
    assert kept["best"][0]["rating"] == 8.5
    assert "rows_lost" in eg.standing_refusal(report)


def test_a_normal_run_goes_on_and_a_broken_live_file_stops_it(exporter):
    out, touched, run, Past, _ = exporter
    write_live(out, 100)
    with pytest.raises(Past):
        run([*range(1, 101), 10_000, 10_001, 500], "--countries", "BE")
    assert touched == ["promote"]
    (out / "BE.json").write_text('{"trips": [', encoding="utf-8")
    assert run([*range(1, 101)], "--countries", "BE") == eg.RC_REFUSED
    assert touched == ["promote"]


@pytest.mark.parametrize("error", [SystemExit("no lab"), RuntimeError("connection lost")])
def test_no_v5_for_the_new_set_means_no_export(exporter, monkeypatch, capsys, error):
    out, touched, run, _, report = exporter
    write_live(out, 100)
    before = tree(out)

    def fails(*a):
        raise error
    monkeypatch.setattr(sys.modules["export_wire"].nature_tiers, "read_raw", fails)
    assert run([*range(1, 101), 10_000, 10_001], "--countries", "BE") == eg.RC_REFUSED
    assert tree(out) == before and touched == []
    assert "REFUSED trail gate v5: its parts cannot be read" in capsys.readouterr().out
    assert "v5" in eg.standing_refusal(report)


def test_a_trial_in_another_folder_says_nothing_about_the_live_files(exporter, monkeypatch, tmp_path):
    out, _, run, _, report = exporter
    write_live(out, 100)
    monkeypatch.setattr(sys.modules["export_wire"], "OUT_DIR", tmp_path / "the live folder")
    assert run(range(50, 100), "--countries", "BE") == eg.RC_REFUSED
    assert not report.exists()


# --- what else reads the lab in the same run -----------------------------------

def test_a_refusal_stands_until_an_export_of_every_live_country(tmp_path):
    report, live = tmp_path / "gate.json", {"1": {"cc": "BE"}, "2": {"cc": "NL"}}
    assert eg.standing_refusal(report) is None
    assert eg.refuse_plain("v5: no lab", report) == eg.RC_REFUSED
    eg.went_through(live, ["BE"], report)
    assert "v5: no lab" in eg.standing_refusal(report), "the other country still has its old walks"
    eg.went_through(live, ["BE", "NL", "FR"], report)
    assert eg.standing_refusal(report) is None
    report.write_text("{", encoding="utf-8")
    assert eg.standing_refusal(report), "a report nobody can read is no go"


def test_the_weekly_rating_leaves_the_walks_alone_while_a_refusal_stands(tiers, tmp_path, monkeypatch, capsys):
    nt, asked = tiers
    monkeypatch.setattr(nt, "KINDS", ("trails",))
    monkeypatch.setattr(eg.standing_refusal, "__defaults__", (tmp_path / "gate.json",))
    eg.refuse_plain("v5: no lab", tmp_path / "gate.json")
    monkeypatch.setattr(nt, "write_kind", lambda *a: pytest.fail("the live walks were written"))
    assert nt.apply() == {} and asked == []
    assert "KEPT as it is, trail gate v5: no lab" in capsys.readouterr().out


def test_places_keep_the_walks_of_the_last_good_run(tmp_path):
    """On 2026-12-25 the places named 7,273 walks and 2,024 of them were not in the new set."""
    pytest.importorskip("psycopg")
    import attach
    write_live(tmp_path, 3)
    assert attach.published_walk_ids(tmp_path) == {1, 2, 3, 10_000, 10_001}
    old = {"A": {"hiking": [{"id": 1}], "cycling": [{"id": 7}]}, "B": {"hiking": [{"id": 2}]}, "C": {"cycling": [{"id": 8}]}}
    new = {"A": {"hiking": [{"id": 99}], "cycling": [{"id": 9}]}, "D": {"node_network": {"km": 4}}}
    assert attach.kept_walks(old, new) == {"A": {"hiking": [{"id": 1}], "cycling": [{"id": 9}]},
                                           "B": {"hiking": [{"id": 2}]}, "D": {"node_network": {"km": 4}}}


# --- the run shows it ---------------------------------------------------------

def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_a_refusal_ends_the_run_red_and_lets_the_rest_go_out():
    sys.path.insert(0, str(ROOT))
    rp = load("run_pipeline_gate", ROOT / "run_pipeline.py")
    kept = rp.KEPT_OLD + "trails_rate"
    assert rp.exit_code([kept]) == 6
    assert rp.exit_code([rp.KNOWN_QUALITY, kept]) == 6
    assert rp.exit_code(["ship", kept]) == 1
    assert rp.RC_REFUSED == eg.RC_REFUSED == load("publish_gate", ROOT / "pipeline/field_stubs/publish.py").RC_REFUSED


def test_every_scheduled_export_is_followed_by_the_v5_step():
    sys.path.insert(0, str(ROOT))
    rp = load("run_pipeline_tasks", ROOT / "run_pipeline.py")
    seen = 0
    for t in rp.TASKS:
        cmds = [" ".join(map(str, c)) for c in t.get("cmds") or []]
        for n, c in enumerate(cmds):
            if "trails/export_wire.py" in c:
                seen += 1
                assert "field_stubs/publish.py" in c or any("nature_tiers.py" in x for x in cmds[n + 1:]), t["key"]
    assert seen >= 2
