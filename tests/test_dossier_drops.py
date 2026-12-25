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

TEXT = "Somewhere is a harbour town on the north coast, known since the Middle Ages for its salt and its two lighthouses. " * 2
BARD = ("A bard was a poet and singer who composed and performed verse in the service of a patron, "
        "a calling attested among the ancient Celts.")
OLD = {
    "place": {"name": "Somewhere", "country": "Norway", "class": "town", "lat": 60.0, "lon": 5.0,
              "designations": [{"kind": "unesco_tentative", "name": "Tentative"}]},
    "intro": {"lead": "Somewhere is known for its beaches.", "body": "Short."},
    "verdict": {"score": 7.1, "country_rank": 40, "country_n": 523, "country_badge": "best_of_country"},
    "nearby": {"beaches": [{"id": "b1", "cc": "GB", "km": 2}]},
    "around": {"radius_km": 30, "beaches": [{"id": "b2", "cc": "GB"}, {"id": "b3", "cc": "GB"}],
               "trails": [{"id": "t1", "cc": "GB"}], "counts": {"beaches": 2, "trails": 9}},
    "walk": {"stops": [{"id": "hl-a"}, {"id": "hl-b"}, {"id": "hl-c"}], "km": 2},
}


def row_at(rid, km):
    """A rated row `km` north of the place."""
    return {"id": rid, "name": "A beach", "lat": 60.0 + km / 111.195, "lon": 5.0}


@pytest.fixture()
def world(tmp_path, monkeypatch):
    """judge(new, rated, place, named) -> (exit code of the gate, what it printed)."""
    snap, base = tmp_path / "prev", tmp_path / "new"
    rel, beaches = gate.LAYERS["dossier"][0], gate.LAYERS["beaches"][0]

    def put(root, path, doc):
        p = root / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(doc), encoding="utf-8")

    def go(new, capsys, rated=("other",), place="gem-somewhere", named=(), file=True, was=1, more=None, more_was=None):
        """rated: ids (far away) or whole rows; was: how many rated rows the
        file had before; more and more_was: the files of other countries, now and before."""
        put(tmp_path, "named.json", {"drops": list(named)})
        monkeypatch.setattr(dossier_drops, "NAMED_FILE", tmp_path / "named.json")
        put(snap, f"{rel}/{place}.json", OLD)
        put(base, f"{rel}/{place}.json", new)
        put(snap, f"{beaches}/GB.json", {"beaches": [row_at(f"was{i}", 200) for i in range(was)]})
        if file:
            rows = [r if isinstance(r, dict) else row_at(r, 200) for r in rated]
            put(base, f"{beaches}/GB.json", {"beaches": rows, "listed": []})
        for cc, rows in (more or {}).items():
            put(base, f"{beaches}/{cc}.json", {"beaches": rows})
        for cc, rows in (more_was or {}).items():
            put(snap, f"{beaches}/{cc}.json", {"beaches": rows})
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


# ---------------------------------------------------------------- nature

def test_beaches_that_left_their_own_file_may_leave_the_dossier(world, capsys):
    rc, out = world(changed(no_beaches), capsys)
    assert rc == 0, out
    assert "meant, 2 time(s): beaches left the rated list of their own file" in out


def test_one_beach_that_is_still_rated_stops_it(world, capsys):
    rc, out = world(changed(no_beaches), capsys, rated=("other", "b3"))
    assert rc == 1 and "coverage fell: counts.beaches 1 -> 0" in out


def test_a_row_that_moved_to_another_country_is_still_rated(world, capsys):
    rc, out = world(changed(no_beaches), capsys, more={"IT": [row_at("b2", 200)]})
    assert rc == 1 and "coverage fell: beaches" in out


@pytest.mark.parametrize("rated, file", [(("other",), False), ((), True)])
def test_a_missing_or_empty_file_explains_nothing(world, capsys, rated, file):
    rc, out = world(changed(no_beaches), capsys, rated=rated, file=file)
    assert rc == 1 and "coverage fell: beaches" in out


@pytest.mark.parametrize("now, was, rc", [(7, 10, 1), (8, 10, 0), (8, 0, 1)])
def test_a_country_file_that_lost_its_rows_explains_nothing(world, capsys, now, was, rc):
    """A thin or an old file looks just like a cleaned one."""
    assert world(changed(no_beaches), capsys, rated=[f"r{i}" for i in range(now)], was=was)[0] == rc


def test_rows_the_block_only_counted_are_not_explained(world, capsys, monkeypatch):
    monkeypatch.setitem(OLD["around"]["counts"], "beaches", 5)
    rc, out = world(changed(no_beaches), capsys)
    assert rc == 1 and "coverage fell: beaches" in out


def test_an_around_without_a_count_is_not_explained(world, capsys, monkeypatch):
    monkeypatch.delitem(OLD["around"]["counts"], "beaches")
    rc, out = world(changed(lambda d: d["around"].pop("beaches")), capsys)
    assert rc == 1 and "coverage fell: beaches 2 -> 1" in out


def test_a_count_does_not_go_while_its_rows_stay(world, capsys):
    rc, out = world(changed(lambda d: d["around"]["counts"].pop("beaches")), capsys)
    assert rc == 1 and "coverage fell: counts.beaches 1 -> 0" in out


@pytest.mark.parametrize("km, around, nearby", [(12, 1, 1), (18, 1, 0), (22, 0, 0), (0.5, 1, 0)])
def test_a_rated_row_within_reach_should_have_been_shown(world, capsys, km, around, nearby):
    """`nearby` of a town reaches from 0.8 to 15 km for beaches, `around` 20 km for every place."""
    rated = [row_at("new", km)]
    assert world(changed(no_beaches), capsys, rated=rated)[0] == around
    assert world(changed(lambda d: d.pop("nearby")), capsys, rated=rated)[0] == nearby


@pytest.mark.parametrize("now, rc", [
    (None, 1), ([], 1), ([row_at("se1", 200)], 1),                       # missing, empty, half of it
    ([row_at("se1", 200), row_at("se2", 200)], 0),                       # the row here left, the file is whole
])
def test_the_country_next_door_has_to_be_whole_too(world, capsys, now, rc):
    """`nearby` may have hidden a row of another country behind its cap."""
    was = [row_at("near", 10), row_at("se1", 200)]
    new = changed(lambda d: d.pop("nearby"))
    assert world(new, capsys, more={} if now is None else {"SE": now}, more_was={"SE": was})[0] == rc


def test_a_thin_file_far_away_does_not_matter(world, capsys):
    was = [row_at(f"it{i}", 200) for i in range(9)]
    assert world(changed(no_beaches), capsys, more_was={"IT": was})[0] == 0


def test_a_place_without_coordinates_is_not_explained(world, capsys):
    def edit(d):
        no_beaches(d)
        d["place"].pop("lat")
    assert "coverage fell: beaches 2 -> 1" in world(changed(edit), capsys)[1]


def test_the_reach_is_the_reach_of_the_builder():
    import build_dossier as b
    assert dossier_drops.NEAR_KM == {k: v[0] for k, v in b.NEARBY_RULES.items()}
    assert (dossier_drops.AROUND_KM, dossier_drops.INSIDE_KM) == (b.AROUND_KM, b.INSIDE_KM)


def test_trails_that_go_are_never_explained(world, capsys):
    rc, out = world(changed(lambda d: d["around"].pop("trails")), capsys)
    assert rc == 1 and "coverage fell: trails 1 -> 0" in out


def test_a_whole_block_may_go_only_when_nothing_else_was_in_it(world, capsys):
    rc, out = world(changed(lambda d: d.pop("nearby")), capsys)
    assert rc == 0, out
    rc, out = world(changed(lambda d: d.pop("around")), capsys)
    assert rc == 1 and "rows lost: 1 (first ['around'])" in out


# ---------------------------------------------------------------- texts

def test_a_template_line_may_make_way_for_a_sourced_text(world, capsys):
    def intro(**kw):
        return changed(lambda d: d.update(intro=kw))
    rc, out = world(intro(body=TEXT, grounding=["wikivoyage"]), capsys)
    assert rc == 0 and "a sourced text instead of a template sentence (gem-somewhere.json: intro.lead)" in out
    assert world(intro(body=TEXT), capsys)[0] == 1
    assert world(intro(body="Short.", grounding=["wikivoyage"]), capsys)[0] == 1


@pytest.mark.parametrize("body", [
    BARD.replace("bard", "somewhere"),                                            # the word, not the name
    "Somewhere" + " " * 200,
    "Somewhere is known for its beaches." + " It is a place to go and see." * 5,  # the old line again
])
def test_a_text_that_is_not_about_the_place_does_not_replace_the_line(world, capsys, body):
    rc, out = world(changed(lambda d: d.update(intro={"body": body, "grounding": ["wikipedia"]})), capsys)
    assert rc == 1 and "coverage fell: lead 1 -> 0" in out


@pytest.mark.parametrize("body, new, rc", [
    ("Marathi is one of the official languages of India.", {"lead": "A port under a cliff."}, 0),
    ("Marathi is one of the official languages of India.", {"short": "A port."}, 0),
    ("Marathi is one of the official languages of India.", {"facts": {"population": 9}}, 1),   # nothing to read is left
    ("There is more than one place called Somewhere:", {"short": "A port."}, 0),
    ("The next town is a port in the west of Norway.", {"lead": "A port under a cliff."}, 1),
    ("Somewhere has a harbour.", {"lead": "A port under a cliff."}, 1),
])
def test_only_a_text_about_something_else_may_go(world, capsys, monkeypatch, body, new, rc):
    monkeypatch.setitem(OLD, "intro", {**new, "body": body, "grounding": [1]})
    assert world(changed(lambda d: d.update(intro=new)), capsys)[0] == rc


def test_a_written_lead_is_not_a_template(world, capsys, monkeypatch):
    monkeypatch.setitem(OLD["intro"], "lead", "A fishing port under a chalk cliff.")
    new = changed(lambda d: d.update(intro={"body": TEXT, "grounding": ["wikivoyage"]}))
    assert world(new, capsys)[0] == 1


@pytest.mark.parametrize("text, name, country, about", [
    (BARD, "Bard", "Italy", False),
    ("Bard is a village in the Aosta valley.", "Bard", "Italy", True),
    ("Marathi is one of the official languages of India.", "Maratea", "Italy", False),
    ("The European Union (EU) is a union of 27 member states.", "Eu", "France", False),
    ("Wrocław is the largest city of Silesia.", "Wroclaw", "Poland", True),
    ("Ano Koufonisi is one of the small Cyclades.", "Koufonisia", "Greece", True),
    ("Odense is the largest city on Funen in Denmark.", "Egeskov Castle", "Denmark", True),
    ("Windsor Castle is a residence.", "Egeskov Castle", "Denmark", False),
    ("Milton Keynes is a city in the South East of England.", "Stony Stratford", "United Kingdom", True),
    ("", "Bard", "Italy", False),
    ("There is more than one place called Rye:", "Rye", "United Kingdom", False),
    ("Shannon may refer to:", "Shannon", "Ireland", False),
    ("There are several places called Lake District in the world.", "Lake District", "United Kingdom", False),
    ("Coca (Erythroxylum coca) is a plant in the family Erythroxylaceae.", "Coca", "Spain", False),
    ("Coca is a town in Segovia with a Mudejar castle.", "Coca", "Spain", True),
    ("Rye is a town in East Sussex. The painter John Doe (born 1921) lived here.", "Rye", "United Kingdom", True),
    ("Rye has more than one place to swim.", "Rye", "United Kingdom", True),
    ("There's more than one place called the High Desert.", "High Fens", "Belgium", False),
    ("The High Desert lies in California.", "High Fens", "Belgium", False),
    ("Federico Castelluccio is an Italian-born American actor and painter.", "Castelluccio (Piano Grande)", "Italy", False),
    ("Castelluccio is a village in Umbria.", "Castelluccio (Piano Grande)", "Italy", True),
    ("A\u00efnhoa Risacher (born 13 July 2007) is a French professional basketball player.", "Ainhoa", "France", False),
    ("Ch\u00e2teauneuf-du-Pape is a French wine, from the south of France.", "Ch\u00e2teauneuf", "France", False),
    ("Toro is one of the headquarters area of Toro Local Government Area and a town in Bauchi State, Nigeria.", "Toro", "Spain", False),
    ("The Hahn Automation Group Holding GmbH is a corporate group in Germany.", "Frankfurt-Hahn", "Germany", False),
])
def test_what_makes_a_text_about_a_place(text, name, country, about):
    assert dossier_drops.place_text.is_about(text, name, country) is about


def test_a_first_text_is_shown_for_a_person_to_read(world, capsys, monkeypatch):
    monkeypatch.setitem(OLD, "intro", {"lead": "A port under a cliff."})
    new = changed(lambda d: d["intro"].update(body=TEXT, grounding=["wikipedia"]))
    rc, out = world(new, capsys)
    assert rc == 0 and f"first text, read it: gem-somewhere: {TEXT[:80]}" in out


def test_the_builder_leaves_a_text_about_something_else_out():
    """D15: Bard keeps its own line, whichever source brings the wrong article."""
    import build_dossier as b
    dest = {"id": "gem:bard", "city": "Bard", "country": "Italy", "blurb": "A village known for its museum."}
    wrong = {"extract": BARD, "title": "Bard", "url": "u"}
    longer = {"status": "ok", "body": BARD, "grounding": [{"title": "Bard"}]}
    for args in (({"gem:bard": wrong},), ({}, {"gem:bard": wrong}), ({}, {}, None, None, {"gem:bard": longer})):
        intro = b.compose_intro(dest, *args)
        assert intro["lead"] == dest["blurb"] and "body" not in intro and "grounding" not in intro
        assert "poet" not in intro["short"]
    right = {"extract": "Bard is a village in the Aosta valley under a large fort.", "title": "Bard (Italy)", "url": "u"}
    assert b.compose_intro(dest, {"gem:bard": right})["body"].startswith("Bard is a village")
    assert dossier_drops.place_text.LETTERS == b.norm_name.__globals__["FOLD"]     # not `import common`: two folders have one


# ---------------------------------------------------------------- badge, named drops, the rest

@pytest.mark.parametrize("rank, rc", [
    (43, 0), (523, 0), (42, 1), (None, 1), (600, 1), (-5, 1), (43.5, 1), ("43", 1)])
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


def test_a_gate_that_breaks_puts_the_old_files_back(tmp_path, monkeypatch, capsys):
    import publish
    done = []
    monkeypatch.setattr(publish, "SNAP_ROOT", tmp_path)
    monkeypatch.setattr(publish, "snapshot", lambda rels, snap: done.append("snapshot"))
    monkeypatch.setattr(publish, "restore", lambda rels, snap: done.append("restore"))
    monkeypatch.setattr(publish.gate, "run", lambda *a, **k: 1 / 0)
    assert publish.main(["--layer", "dossier", "--", sys.executable, "-c", "pass"]) == 1
    assert done == ["snapshot", "restore"] and "gate FAILED for dossier" in capsys.readouterr().out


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
