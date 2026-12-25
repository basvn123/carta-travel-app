"""The dossier layer of the publish gate (D1, D15, D25, 2026-12-25).

A drop whose cause is checked passes and is printed; every other drop still
stops the build. Each cause has a test for both sides: the same drop with the
cause taken away must fail."""
import copy
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline" / "field_stubs"))
sys.path.insert(0, str(ROOT / "pipeline" / "dossier"))

import dossier_drops  # noqa: E402
import gate  # noqa: E402

TEXT = "A harbour town on the north coast, known since the Middle Ages for its salt and its two lighthouses. " * 2
OLD = {
    "place": {"name": "Somewhere", "designations": [{"kind": "unesco_tentative", "name": "Tentative"}]},
    "intro": {"lead": "Somewhere is known for its beaches.", "body": "Short."},
    "verdict": {"score": 7.1, "country_rank": 40, "country_n": 523, "country_badge": "best_of_country"},
    "nearby": {"beaches": [{"id": "b1", "cc": "GB", "km": 2}]},
    "around": {"radius_km": 30, "beaches": [{"id": "b2", "cc": "GB"}, {"id": "b3", "cc": "GB"}],
               "trails": [{"id": "t1", "cc": "GB"}], "counts": {"beaches": 2, "trails": 9}},
    "walk": {"stops": [{"id": "hl-a"}, {"id": "hl-b"}, {"id": "hl-c"}], "km": 2},
}


@pytest.fixture()
def world(tmp_path, monkeypatch):
    """judge(new, rated, place, named) -> (exit code of the gate, what it printed)."""
    snap, base = tmp_path / "prev", tmp_path / "new"
    rel = gate.LAYERS["dossier"][0]

    def put(root, path, doc):
        p = root / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(doc), encoding="utf-8")

    def go(new, capsys, rated=("other",), place="gem-somewhere", named=(), files=("beaches",)):
        names = tmp_path / "named.json"
        put(tmp_path, "named.json", {"drops": list(named)})
        monkeypatch.setattr(dossier_drops, "NAMED_FILE", names)
        put(snap, f"{rel}/{place}.json", OLD)
        put(base, f"{rel}/{place}.json", new)
        for layer in files:
            put(base, f"continent-app/public/{layer}/GB.json", {layer: [{"id": i} for i in rated], "listed": []})
        rc = gate.run("dossier", "HEAD", None, False, False, base=str(base), prev_dir=str(snap))
        return rc, capsys.readouterr().out
    return go


def changed(edit):
    new = copy.deepcopy(OLD)
    edit(new)
    return new


def no_beaches(d):
    d["around"].pop("beaches")
    d["around"]["counts"].pop("beaches")


def test_beaches_that_left_their_own_file_may_leave_the_dossier(world, capsys):
    rc, out = world(changed(no_beaches), capsys)
    assert rc == 0, out
    assert "meant, 2 time(s): beaches left the rated list of their own file" in out


def test_one_beach_that_is_still_rated_stops_it(world, capsys):
    rc, out = world(changed(no_beaches), capsys, rated=("other", "b3"))
    assert rc == 1 and "coverage fell: counts.beaches 1 -> 0" in out


@pytest.mark.parametrize("rated, files", [(("other",), ()), ((), ("beaches",))])
def test_a_missing_or_empty_file_explains_nothing(world, capsys, rated, files):
    rc, out = world(changed(no_beaches), capsys, rated=rated, files=files)
    assert rc == 1 and "coverage fell: beaches" in out


def test_rows_the_block_only_counted_are_not_explained(world, capsys, monkeypatch):
    monkeypatch.setitem(OLD["around"]["counts"], "beaches", 5)
    rc, out = world(changed(no_beaches), capsys)
    assert rc == 1 and "coverage fell: beaches" in out


def test_trails_that_go_are_never_explained(world, capsys):
    rc, out = world(changed(lambda d: d["around"].pop("trails")), capsys)
    assert rc == 1 and "coverage fell: trails 1 -> 0" in out


def test_a_whole_block_may_go_only_when_nothing_else_was_in_it(world, capsys):
    rc, out = world(changed(lambda d: d.pop("nearby")), capsys)
    assert rc == 0, out
    rc, out = world(changed(lambda d: d.pop("around")), capsys)
    assert rc == 1 and "rows lost: 1 (first ['around'])" in out


def test_a_template_line_may_make_way_for_a_sourced_text(world, capsys):
    def sourced(d):
        d["intro"] = {"body": TEXT, "grounding": ["wikivoyage"]}
    assert world(changed(sourced), capsys)[0] == 0

    def bare(d):
        d["intro"] = {"body": TEXT}
    assert world(changed(bare), capsys)[0] == 1

    def short(d):
        d["intro"] = {"body": "Short.", "grounding": ["wikivoyage"]}
    assert world(changed(short), capsys)[0] == 1


def test_a_written_lead_is_not_a_template(world, capsys, monkeypatch):
    monkeypatch.setitem(OLD["intro"], "lead", "A fishing port under a chalk cliff.")

    def sourced(d):
        d["intro"] = {"body": TEXT, "grounding": ["wikivoyage"]}
    assert world(changed(sourced), capsys)[0] == 1


@pytest.mark.parametrize("rank, rc", [(43, 0), (42, 1), (None, 1)])
def test_a_badge_goes_only_past_the_badges_of_the_country(world, capsys, rank, rc):
    """523 places give 42 badges (country_context_layer.py)."""
    def edit(d):
        d["verdict"].pop("country_badge")
        d["verdict"]["country_rank"] = rank
        if rank is None:
            d["verdict"].pop("country_rank")
    assert world(changed(edit), capsys)[0] == rc


def test_a_named_drop_counts_for_its_place_and_old_value_only(world, capsys):
    gone = changed(lambda d: d["place"].pop("designations"))
    row = {"place": "gem-somewhere", "block": "place", "key": "designations", "was": ["unesco_tentative"], "why": "gone from the register"}
    rc, out = world(gone, capsys, named=[row])
    assert rc == 0 and "named: gone from the register" in out
    assert world(gone, capsys, named=[{**row, "was": ["unesco_whc"]}])[0] == 1
    assert world(gone, capsys, named=[{**row, "place": "gem-elsewhere"}])[0] == 1
    walk = changed(lambda d: d.pop("walk"))
    stops = {"place": "gem-somewhere", "block": "walk", "key": None, "was": ["hl-a", "hl-b", "hl-c"], "why": "no walk"}
    assert world(walk, capsys, named=[stops])[0] == 0
    assert world(walk, capsys, named=[{**stops, "was": ["hl-a", "hl-b"]}])[0] == 1
    assert world(walk, capsys)[0] == 1


def test_an_explained_drop_does_not_carry_another_through(world, capsys):
    def both(d):
        no_beaches(d)
        d["verdict"].pop("score")
    rc, out = world(changed(both), capsys)
    assert rc == 1 and "coverage fell: score 1 -> 0" in out and "meant, 2 time(s)" in out


def test_other_layers_know_no_reasons():
    prev, new = {"a": {"x": 1}}, {"a": {}}
    assert gate.judge(prev, new, layer="beaches")[0] == ["coverage fell: x 1 -> 0"]


def test_every_named_drop_has_a_reason_and_fits_the_dossier_in_git():
    """A row whose old value is no longer in git explains nothing and can go."""
    drops = json.loads(dossier_drops.NAMED_FILE.read_text(encoding="utf-8"))["drops"]
    assert len({(d["place"], d["block"], d["key"]) for d in drops}) == len(drops)
    folder = ROOT / gate.LAYERS["dossier"][0]
    for d in drops:
        assert len(d["why"]) > 20, d
        path = folder / f"{d['place']}.json"
        if path.exists():
            block = json.loads(path.read_text(encoding="utf-8")).get(d["block"]) or {}
            if block and (not d["key"] or block.get(d["key"])):
                assert dossier_drops.old_value(block, d["block"], d["key"]) == d["was"], d


def test_the_dossier_calls_the_score_parts_by_their_v5_names():
    """The rating writer says highlights and acclaim; the gate read 3,846 dossiers as having lost both parts."""
    import build_dossier as b
    assert b.part_names({"appeal": 0.7, "beauty": 0.3, "highlights": 0.5, "acclaim": 0}) == {
        "appeal": 0.7, "beauty": 0.3, "depth": 0.5, "recognition": 0}
    assert b.part_names({"depth": 0.6, "highlights": 0.5}) == {"depth": 0.6}
    assert b.TEMPLATE_BLURB_RE.pattern == dossier_drops.TEMPLATE_RE.pattern
