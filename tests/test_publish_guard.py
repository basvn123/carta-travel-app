"""scripts/quality/publish_guard.py: a seeded bed regression fails the box publish (D10, D2; wave 1 item 0.3)."""
from __future__ import annotations

import importlib.util
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def guard():
    spec = importlib.util.spec_from_file_location("publish_guard", ROOT / "scripts/quality/publish_guard.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules["publish_guard"] = mod
    spec.loader.exec_module(mod)
    return mod


def acc(i, dorm=None):
    beds = {"hotel3": 100, "hotel4": 140}
    if dorm is not None:
        beds["dorm"] = dorm
    return {"q": "measured", "captured": "2026-11-03", "beds": beds, "supply": {}, "_asof": "2026-11-03"}


def make_public(tmp: Path, n=100, measured=87, dorm_bad=0) -> Path:
    # 87%: the local wire's 86.6%, so the beds seed (5 points) lands under the floor as it would there.
    tmp.mkdir(parents=True, exist_ok=True)
    dests = {}
    for i in range(n):
        d = {"id": f"p{i:03d}", "tier": "gem", "city": f"P{i}", "country": "Belgium", "iso2": "BE",
             "lat": 50.8, "lon": 4.4, "categories": ["city"], "blurb": "A town.",
             "rating": {"score": 6.0 + i % 3, "_asof": "2026-11-01"}, "taste": {"likes": {"hiking": [0.5]}},
             "climate": {"best": [6, 7, 8], "_asof": "2026-10-01"},
             "image": {"url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Town_hall.jpg/900px-Town_hall.jpg",
                       "page": f"https://en.wikipedia.org/wiki/P{i}"}}
        if i < measured:
            d["accommodation"] = acc(i, dorm=200 if i < dorm_bad else 30)
        dests[d["id"]] = d
    # Now, not a date: the age rule is hard (16 days), a fixed date would rot.
    meta = {"generated_at": datetime.now(timezone.utc).isoformat()}
    (tmp / "poi").mkdir(exist_ok=True)
    (tmp / "poi" / "p000.json").write_text(json.dumps([
        {"name": "Town hall", "kind": "Building", "label": "must_see"}]), encoding="utf-8")
    (tmp / "app_data.json").write_text(json.dumps({"meta": meta, "destinations": dests}), encoding="utf-8")
    return tmp


def make_staged(tmp: Path, public: Path, dorm_bad=0) -> Path:
    tmp.mkdir(parents=True, exist_ok=True)
    (tmp / "dest").mkdir()
    (tmp / "_stage.json").write_text("{}", encoding="utf-8")
    dests = json.loads((public / "app_data.json").read_text(encoding="utf-8"))["destinations"]
    for k in list(dests)[:dorm_bad]:
        dests[k]["accommodation"]["beds"]["dorm"] = 500
    (tmp / "dest" / "BE.json").write_text(json.dumps(dests), encoding="utf-8")
    (tmp / "dest" / "_rank.json").write_text("[]", encoding="utf-8")
    return tmp


def rules(guard, tmp: Path, known=None) -> Path:
    """Every measured field soft at 0, the measured-beds rule hard at 0.84,
    and the shipped invariants."""
    eng = guard._engine()
    rs = [{"id": f"{lay}.{f}", "layer": lay, "field": f, "level": "must_have", "kind": "soft", "min": 0.0}
          for lay, f in sorted(eng.measured_fields())]
    for r in rs:
        if r["id"] == "prices.accommodation_measured":
            r.update(level="must_see", kind="hard", min=0.84)
    shipped = eng.load_rules()
    p = tmp / "rules.yaml"
    p.write_text(yaml.safe_dump({"version": 1, "gate": {"must_see_drop_points": 2, "trend_days": 90},
                                 "rules": rs, "invariants": shipped["invariants"],
                                 "known_states": known or []}), encoding="utf-8")
    return p


def state(rule="prices.accommodation_measured", value=0.02, days=30):
    until = datetime.now(timezone.utc).date() + timedelta(days=days)
    return {"rule": rule, "value": value, "until": until, "owner_step": "T1021-a", "reason": "live already"}


def call(guard, tmp, public, staged=None, *extra, known=None):
    args = ["--public", str(public), "--staged", str(staged or tmp / "no-stage"), "--rules", str(rules(guard, tmp, known)),
            "--out", str(tmp / "out"), "--no-validation", "--no-contract", *extra]
    return guard.main(args)


def test_shipped_rules_carry_the_bed_rule_and_invariants(guard):
    cfg = guard._engine().load_rules()
    r = next(r for r in cfg["rules"] if r["id"] == "prices.accommodation_measured")
    assert r["kind"] == "hard" and r["level"] == "must_see" and 0.62 <= r["min"] < 0.654   # the build of 2026-12-26 has 65.4%
    inv = {c["id"]: c for c in cfg["invariants"]}
    assert inv["beds.dorm_above_hotel3"]["kind"] == "hard" and inv["beds.dorm_above_hotel3"]["max"] == 0
    assert inv["wire.generated_at_age_days"]["kind"] == "hard" and inv["wire.generated_at_age_days"]["max"] == 16
    assert inv["place.taste_on_rated"]["kind"] == "hard" and inv["hero.wrong_tokens"]["kind"] == "hard" == inv["hero.article_of_two_places"]["kind"]
    assert inv["poi.must_see_square"]["kind"] == "soft"


def test_a_clean_tree_passes(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub")
    assert call(guard, tmp_path, pub, make_staged(tmp_path / "stage", pub)) == 0
    assert "publish guard: PASS" in capsys.readouterr().out


def test_a_measured_beds_drop_fails(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub", measured=80)          # 80% under the 84% floor
    assert call(guard, tmp_path, pub) == 1
    assert "wire.prices.accommodation_measured" in capsys.readouterr().out


@pytest.mark.parametrize("scraped, estimated, refused", [
    (85, 0, False),
    (85, 20, False),   # 65% measured: under the floor of the scraped rule, above its own
    (85, 23, True),    # 62% measured: estimates do not stand in for measured prices
    (83, 0, True),     # one point under the floor of the scraped rule, where main refused too
    (80, 0, True),     # 80% scraped and all of it measured: a scrape that lost places
])
def test_both_bed_floors_refuse_in_their_own_way(guard, tmp_path, scraped, estimated, refused):
    """D10: measured under 63% or scraped under 84% stops a publish, and it is one fault with one name."""
    pub = make_public(tmp_path / "pub", measured=scraped)
    data = json.loads((pub / "app_data.json").read_text(encoding="utf-8"))
    for d in list(data["destinations"].values())[:estimated]:
        d["accommodation"]["est"] = sorted(d["accommodation"]["beds"])
    floor = {r["id"]: r["min"] for r in guard._engine().load_rules()["rules"]}
    fails, _ = guard.bed_checks("wire", data, floor[guard.MEASURED_RULE], [], datetime.now(timezone.utc),
                                pub, floor[guard.SCRAPED_RULE])
    assert [f["id"] for f in fails] == (["wire.prices.accommodation_measured"] if refused else [])


def test_a_dorm_above_hotel3_fails(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub", dorm_bad=1)
    assert call(guard, tmp_path, pub) == 1
    assert "wire.beds.dorm_above_hotel3" in capsys.readouterr().out


def test_the_staged_tree_is_checked_too(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub")
    assert call(guard, tmp_path, pub, make_staged(tmp_path / "stage", pub, dorm_bad=2)) == 1
    out = capsys.readouterr().out
    assert "staged.beds.dorm_above_hotel3" in out and "wire.beds" not in out


@pytest.mark.parametrize("seed", ["beds", "dorm"])
def test_a_seeded_break_fails_a_clean_tree(guard, tmp_path, monkeypatch, capsys, seed):
    pub = make_public(tmp_path / "pub")
    monkeypatch.setenv("CARTA_PUBLISH_SEED_BREAK", seed)
    assert call(guard, tmp_path, pub) == 1
    out = capsys.readouterr().out
    assert f"SEED BREAK {seed}" in out and "REFUSED" in out
    # Nothing is written: the file on disk still passes.
    monkeypatch.delenv("CARTA_PUBLISH_SEED_BREAK")
    assert call(guard, tmp_path, pub) == 0


def test_override_publishes_and_says_why(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub", dorm_bad=3)
    assert call(guard, tmp_path, pub, None, "--override", "stopgap 0.2") == 0
    assert "OVERRIDE of 1 failures, reason: stopgap 0.2" in capsys.readouterr().out


def test_an_empty_wire_never_passes(guard, tmp_path):
    pub = make_public(tmp_path / "pub", n=0, measured=0)
    assert call(guard, tmp_path, pub) == 1


def test_a_contract_break_fails(guard, tmp_path, monkeypatch):
    pub = make_public(tmp_path / "pub")
    monkeypatch.setattr(guard, "run_contract", lambda p: (False, "meta.schema_version is missing"))
    args = ["--public", str(pub), "--staged", str(tmp_path / "x"), "--rules", str(rules(guard, tmp_path)),
            "--out", str(tmp_path / "out"), "--no-validation"]
    assert guard.main(args) == 1


def test_an_unknown_invariant_is_a_config_error(guard, tmp_path):
    p = rules(guard, tmp_path)
    d = yaml.safe_load(p.read_text(encoding="utf-8"))
    d["invariants"].append({"id": "x", "check": "nope", "max": 0, "kind": "hard"})
    p.write_text(yaml.safe_dump(d), encoding="utf-8")
    with pytest.raises(ValueError, match="check must be one of"):
        guard._engine().load_rules(p)


def test_d2_wave2_rules_fail_and_warn(guard, tmp_path, capsys):
    """Step 1.2: taste on a rated place and the age are hard, so are a banned hero and
    one article for two far places (D17); a Square must-see is a warning, and a wire with no rated place is not a pass."""
    pub = make_public(tmp_path / "pub")
    wire = json.loads((pub / "app_data.json").read_text(encoding="utf-8"))
    wire["destinations"]["p001"]["taste"] = {}
    wire["destinations"]["p002"]["image"]["url"] = "https://x/commons/a/a1/Flag_of_Town.svg.png"
    wire["destinations"]["p003"].update(lat=53.7, lon=-1.6, image=dict(wire["destinations"]["p004"]["image"]))
    wire["meta"]["generated_at"] = "2026-06-01T00:00:00+00:00"
    (pub / "app_data.json").write_text(json.dumps(wire), encoding="utf-8")
    (pub / "poi" / "p000.json").write_text(json.dumps([
        {"name": "Manneken Pis", "kind": "Square", "label": "must_see"}]), encoding="utf-8")
    assert call(guard, tmp_path, pub) == 1
    out = capsys.readouterr().out
    assert "FAIL wire.place.taste_on_rated: rated_without_taste is 1" in out
    assert "FAIL wire.wire.generated_at_age_days" in out
    assert "FAIL wire.hero.wrong_tokens: wrong_hero_tokens is 1" in out
    assert "FAIL wire.hero.article_of_two_places: article_of_two_places is 2" in out
    assert "warn wire.poi.must_see_square: must_see_square_mislabelled is 1" in out
    eng = guard._engine()
    assert eng._rated_without_taste({"destinations": {"a": {"id": "a"}}}, None) is None


# --- known states: a fault that is already live, named with an end date (D10) ---

def test_a_known_state_lets_the_live_share_through_with_a_warning(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub", measured=2)
    stage = make_staged(tmp_path / "stage", pub)
    assert call(guard, tmp_path, pub, stage) == 1                       # without the entry it refuses
    capsys.readouterr()
    assert call(guard, tmp_path, pub, stage, known=[state()]) == 0
    out = capsys.readouterr().out
    # All three places the rule is read: the engine, the served wire, the staged tree.
    for where in ("D2", "wire", "staged"):
        assert f"KNOWN STATE {where}.prices.accommodation_measured" in out
    assert "T1021-a" in out and "publish guard: PASS" in out


def test_one_place_fewer_than_the_known_state_is_refused(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub", measured=1)
    assert call(guard, tmp_path, pub, known=[state()]) == 1
    out = capsys.readouterr().out
    assert "FAIL wire.prices.accommodation_measured" in out and "worse than the known state" in out


def test_a_known_state_counts_through_its_last_day_and_no_longer(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub", measured=2)
    assert call(guard, tmp_path, pub, known=[state(days=0)]) == 0
    assert call(guard, tmp_path, pub, known=[state(days=-1)]) == 1
    assert "its known state ended on" in capsys.readouterr().out


def test_a_known_state_covers_no_other_rule(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub", measured=2, dorm_bad=1)
    assert call(guard, tmp_path, pub, known=[state()]) == 1
    out = capsys.readouterr().out
    assert "FAIL wire.beds.dorm_above_hotel3" in out and "FAIL wire.prices" not in out


def test_a_known_count_passes_up_to_its_number(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub", dorm_bad=3)
    assert call(guard, tmp_path, pub, known=[state("beds.dorm_above_hotel3", 3)]) == 0
    assert "KNOWN STATE wire.beds.dorm_above_hotel3: dorm_above_hotel3 is 3" in capsys.readouterr().out
    assert call(guard, tmp_path, pub, known=[state("beds.dorm_above_hotel3", 2)]) == 1
    assert call(guard, tmp_path, pub, known=[state("beds.dorm_above_hotel3", 3, days=-1)]) == 1


def test_the_shipped_states_stop_at_today_s_numbers(guard):
    """8 of 3,855 measured and 589 dorms pass; 7 measured, 590 dorms or a day after the end do not."""
    cfg = guard._engine().load_rules()
    end = cfg["known_states"][0]["until"]

    def refused(share, dorms, day=end):
        fs = [{"id": "wire.prices.accommodation_measured", "value": round(share / 3855, 4), "why": "x"},
              {"id": "wire.beds.dorm_above_hotel3", "value": dorms, "why": "x"}]
        return [f["id"] for f in guard.known_states(fs, cfg, day)[0]]

    assert refused(8, 589) == []
    assert refused(7, 589) == ["wire.prices.accommodation_measured"]
    assert refused(8, 590) == ["wire.beds.dorm_above_hotel3"]
    assert len(refused(8, 589, end + timedelta(days=1))) == 2


@pytest.mark.parametrize("seed", ["beds", "dorm"])
def test_a_seeded_break_fails_with_the_known_states_too(guard, tmp_path, monkeypatch, seed):
    pub = make_public(tmp_path / "pub", measured=20, dorm_bad=3)
    known = [state(value=0.2), state("beds.dorm_above_hotel3", 3)]
    assert call(guard, tmp_path, pub, known=known) == 0
    monkeypatch.setenv("CARTA_PUBLISH_SEED_BREAK", seed)
    assert call(guard, tmp_path, pub, known=known) == 1


def test_a_tree_with_no_places_is_no_known_state(guard, tmp_path):
    pub = make_public(tmp_path / "pub", n=0, measured=0)
    assert call(guard, tmp_path, pub, known=[state(value=0)]) == 1
    f = {"id": "wire.prices.accommodation_measured", "value": None, "why": "not measured"}
    cfg = {"rules": [{"id": "prices.accommodation_measured"}], "drop_points": 2.0, "known_states": [state(value=0)]}
    assert guard.known_states([f], cfg, datetime.now(timezone.utc).date())[0] == [f]


def test_the_engine_s_result_is_known_only_when_every_failure_is(guard, tmp_path):
    """run_pipeline.py asks this after a red engine; 0 lets the box go on to the guard."""
    bed = {"id": "prices.accommodation_measured", "value": 0.0021, "why": "x"}
    other = {"id": "core.blurb", "value": 0.5, "why": "x"}
    p = rules(guard, tmp_path, [state(value=0.002)])

    def ask(failures):
        (tmp_path / "panel.json").write_text(json.dumps({"gate": {"failures": failures}}), encoding="utf-8")
        return guard.main(["--engine-known-only", "--rules", str(p), "--out", str(tmp_path)])

    assert ask([bed]) == 0
    assert ask([bed, other]) == 1 and ask([{**bed, "value": 0.0018}]) == 1 and ask([]) == 1
    (tmp_path / "panel.json").unlink()
    assert guard.main(["--engine-known-only", "--rules", str(p), "--out", str(tmp_path)]) == 1


def test_an_older_engine_result_says_nothing_about_this_run(guard, tmp_path):
    """An engine that crashes leaves the last run's panel.json behind."""
    p = rules(guard, tmp_path, [state(value=0.002)])
    panel = tmp_path / "panel.json"
    panel.write_text(json.dumps({"gate": {"failures": [{"id": "prices.accommodation_measured", "value": 0.0021, "why": "x"}]}}), encoding="utf-8")
    args = ["--engine-known-only", "--rules", str(p), "--out", str(tmp_path), "--since"]
    os.utime(panel, (1000, 1000))
    assert guard.main([*args, "1001"]) == 1
    assert guard.main([*args, "1000"]) == 0


def test_the_engine_check_never_says_to_remove_a_state_it_does_not_check(guard, tmp_path, capsys):
    """The engine does not count dorms; only the guard itself knows whether that state is over."""
    p = rules(guard, tmp_path, [state(value=0.002), state(rule="beds.dorm_above_hotel3", value=589)])
    (tmp_path / "panel.json").write_text(json.dumps({"gate": {"failures": [{"id": "prices.accommodation_measured", "value": 0.0021, "why": "x"}]}}), encoding="utf-8")
    assert guard.main(["--engine-known-only", "--rules", str(p), "--out", str(tmp_path)]) == 0
    out = capsys.readouterr().out
    assert "KNOWN STATE" in out and "remove the entry" not in out


def test_a_fall_against_the_last_card_is_never_a_known_state(guard):
    cfg = {"rules": [{"id": "prices.accommodation_measured"}], "drop_points": 2.0, "known_states": [state()]}
    f = {"id": "D2.prices.accommodation_measured", "value": 0.5, "delta_points": -36.0, "why": "fell 36.0 points"}
    left, _ = guard.known_states([f], cfg, datetime.now(timezone.utc).date())
    assert left == [f]


@pytest.mark.parametrize("case, passes", [
    ("exactly the kept beds", True), ("no marker", False), ("one price differs", False), ("one place more", False),
    ("a place lost its beds", False), ("the staged tree differs", False), ("the known state is over", False)])
def test_only_the_beds_that_were_put_back_may_fall(guard, tmp_path, monkeypatch, capsys, case, passes):
    """The way back after an app rollback (box_stays.py --back): 87% measured was the last good run, 2% is what comes back."""
    out = tmp_path / "out"
    good = make_public(tmp_path / "good", measured=87)
    known = [state(days=-1 if case == "the known state is over" else 30)]
    cfg = rules(guard, tmp_path, known)

    def engine(public, hours):          # apart in time, or the last good run is no baseline yet
        at = (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()
        return guard._engine().main(["--public", str(public), "--now", at, "--rules", str(cfg), "--out", str(out), "--write", "--no-snapshot", "--no-validation"])
    assert engine(good, -1) == 0
    old = make_public(tmp_path / "old", measured=2)
    dests = json.loads((old / "app_data.json").read_text(encoding="utf-8"))["destinations"]
    br = guard._engine()._scorecard()._bed_rules()
    monkeypatch.setattr(guard, "STAYS_STATE", tmp_path)
    if case != "no marker":
        (tmp_path / guard.WENT_BACK).write_text(json.dumps({"built": "2026-11-03", "marks": {
            i: br.fingerprint(d["accommodation"]) for i, d in dests.items() if d.get("accommodation")}}), encoding="utf-8")
    staged = make_staged(tmp_path / "staged", old, dorm_bad=1 if case == "the staged tree differs" else 0)
    if case in ("one price differs", "one place more", "a place lost its beds"):
        wire = json.loads((old / "app_data.json").read_text(encoding="utf-8"))
        p = wire["destinations"]
        if case == "one price differs":
            p["p000"]["accommodation"]["beds"]["hotel3"] += 1
        elif case == "one place more":
            p["p050"]["accommodation"] = acc(50, dorm=30)
        else:
            p["p000"].pop("accommodation")
        (old / "app_data.json").write_text(json.dumps(wire), encoding="utf-8")
    rc = call(guard, tmp_path, old, staged, "--out", str(out), known=known)
    said = capsys.readouterr().out
    assert (rc == 0) is passes, said
    assert ("put back on purpose" in said) is passes
    # run_pipeline.py asks the same before it, about the engine's own result. It sees no staged tree.
    assert engine(old, 1) == 1
    known_only = guard.main(["--engine-known-only", "--rules", str(cfg), "--out", str(out), "--public", str(old)])
    assert (known_only == 0) is (passes or case == "the staged tree differs")
    assert engine(old, 2) == 1 and (guard.main(["--engine-known-only", "--rules", str(cfg), "--out", str(out), "--public", str(old)]) == 0
                                 ) is (known_only == 0)          # and the week after says the same


def test_a_known_state_that_is_over_says_so(guard, tmp_path, capsys):
    pub = make_public(tmp_path / "pub")
    assert call(guard, tmp_path, pub, known=[state()]) == 0
    assert "remove the entry from rules.yaml" in capsys.readouterr().out


@pytest.mark.parametrize("bad", [{"rule": "nope"}, {"value": None}, {"value": float("nan")}, {"value": float("inf")}, {"until": "soon"}, {"reason": ""}, {"owner_step": None}])
def test_a_known_state_must_be_complete(guard, tmp_path, bad):
    with pytest.raises(ValueError, match="known_states"):
        guard._engine().load_rules(rules(guard, tmp_path, [{**state(), **bad}]))


def test_the_shipped_known_states_leave_the_rules_alone(guard):
    """The floor and the limit stay; the list is read by the guard only, so the engine and evals stay red."""
    cfg = guard._engine().load_rules()
    assert {k["rule"]: k["value"] for k in cfg["known_states"]} == {
        "prices.accommodation_measured": 0.002, "beds.dorm_above_hotel3": 589}
    assert all(k["until"].isoformat() == "2027-01-31" and k["owner_step"] == "step 6 of docs/owner/data-and-pipeline-runs.md" for k in cfg["known_states"])
    engine_src = (ROOT / "scripts/quality/engine.py").read_text(encoding="utf-8")
    assert 'cfg["known_states"]' not in engine_src and 'cfg.get("known_states")' not in engine_src
