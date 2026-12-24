"""The hidden gem rule, the significance prior, the label gate and the evidence v2
switch (E11, ROADMAP D15 and D23). Synthetic places only.

Runs under pytest.
"""
import json
import math
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))

import beauty_layer  # noqa: E402
import rating_config  # noqa: E402
import rating_layer  # noqa: E402
import score_significance as sig  # noqa: E402
from backfill_landmarks import BOX_DEG, box_elsewhere, names_a_sight  # noqa: E402


# --- hidden gem ---------------------------------------------------------------

@pytest.mark.parametrize("score,fame,measured,curated,gem", [
    (8.6, 0.40, True, False, True),     # very good and up: to the 40th percentile
    (8.6, 0.41, True, False, False),
    (8.6, 0.41, True, True, False),     # the editors' flag buys no wider limit
    (7.2, 0.20, True, False, True),     # good: only the least known fifth
    (7.2, 0.21, True, False, False),
    (7.2, 0.39, True, True, True),      # unless an editor picked it
    (6.4, 0.05, True, True, False),     # quality first, whatever the flag
    (9.5, 0.00, False, True, False),    # unmeasured fame is not "nobody goes there"
])
def test_hidden_gem(score, fame, measured, curated, gem):
    assert rating_layer.is_hidden_gem(score, fame, measured, curated) is gem


# --- the significance prior ----------------------------------------------------

def _sights(rate):
    return {"destinations": {"d": {
        "lat": 46.0, "lon": 14.0, "iso2": "SI", "place": {"class": "town"},
        "activities": {"items_full": [
            {"name": f"Castle {i}", "kind": "Castle", "lat": 46.0, "lon": 14.0 + i / 1000,
             "heritage": i % 2 == 0, "rate": rate(i)} for i in range(6)]}}}}


@pytest.fixture
def no_harvest(monkeypatch):
    """No outside evidence, so the rows carry only what the test gives them."""
    monkeypatch.setattr(sig, "load_json", lambda _p: {})


def _ref(**more):
    return {"zlog": {"views": (0.0, 1.0), "sitelinks": (0.0, 1.0)},
            "knots": [[0.0, 0.0], [1.0, 1.0]], **more}


def test_the_score_no_longer_reads_its_own_last_answer(no_harvest):
    ref = _ref(inputs=list(sig.INPUTS))
    runs = [[r["sig"] for r in sig.compute(_sights(rate), ref)[0]]
            for rate in (lambda i: 0, lambda i: 3)]
    assert runs[0] == runs[1]


def test_an_older_reference_still_gets_the_prior_it_was_measured_with(no_harvest):
    low = [r["score"] for r in sig.compute(_sights(lambda i: 0), _ref())[0]]
    high = [r["score"] for r in sig.compute(_sights(lambda i: 3), _ref())[0]]
    assert all(b > a for a, b in zip(low, high))


# --- the label gate -------------------------------------------------------------

def _row(label, heritage=True, sl=30, corroborated=True):
    return {"it": {"label": label}, "heritage": heritage, "sl": sl, "wv": 0.9,
            "corroborated": corroborated, "own_article": False, "new_rate": 3}


def test_the_gate_reads_the_label_a_traveller_sees():
    good = [_row("must_see")] * 4
    assert sig.validate(good)["gate_passed"]
    # the quota rate says 3 on all of them, the labels do not
    assert not sig.validate(good + [_row("worth_a_look")] * 4)["gate_passed"]


def test_a_must_see_without_any_evidence_fails_the_gate():
    rows = [_row("must_see")] * 9 + [_row("must_see", False, 0, corroborated=False)]
    checks = sig.validate(rows)
    assert checks["uncorroborated_must_see"]["count"] == 1 and not checks["gate_passed"]


# --- the landmark harvest --------------------------------------------------------

@pytest.mark.parametrize("label,desc,sight", [
    ("Alexander Nevsky Cathedral", "Cathedral in Warsaw, Poland", True),
    ("Chichester Cathedral", "church in Chichester District, West Sussex, UK", True),
    ("Anne Frank House", "museum in Amsterdam, dedicated to Jewish wartime diarist Anne Frank", True),
    ("Philippi", "ancient city in Macedonia", True),
    ("Worms", "town in Rhineland-Palatinate, Germany", False),
    ("Omodos", "community in Limassol District", False),
    ("Treaty of Brest-Litovsk", "peace treaty between Soviet Russia and the Central Powers", False),
    ("2014 Championships", "sports event", False),
])
def test_names_a_sight(label, desc, sight):
    assert names_a_sight([], label, desc) is sight


def test_a_blacklisted_type_is_never_a_sight():
    assert not names_a_sight(["Q532"], "Some castle", "castle in Austria")


def test_a_box_asked_around_the_airport_is_noticed():
    vienna, schwechat = (48.2084, 16.3725), (48.1103, 16.5697)
    rows = [["Q1", schwechat[0], schwechat[1] + BOX_DEG * 0.9, 20, None, None, "x", "", []]]
    assert box_elsewhere(rows, *vienna)
    assert not box_elsewhere(rows, *schwechat)
    assert not box_elsewhere([], *vienna)


# --- evidence v2 --------------------------------------------------------------

def test_evidence_v2_is_off_until_the_owner_turns_it_on():
    assert rating_config.switch("evidence_v2.live") is False
    assert beauty_layer.EVIDENCE_V2 is False
    assert rating_config.switch("no.such.key") is False


def test_the_switch_and_the_reference_must_agree(monkeypatch):
    monkeypatch.setattr(beauty_layer, "EVIDENCE_V2", True)
    with pytest.raises(ValueError, match="[Rr]ecalibrate"):
        rating_layer.compute_ratings({})


@pytest.fixture
def one_lake(monkeypatch):
    """A lake of 314 km2 (radius 10 km) in place of the rated layers."""
    grids = {k: beauty_layer._Grid() for k in beauty_layer.NATURE_KINDS}
    grids["lakes"].add(47.0, 8.0, {"key": "lakes:1", "kind": "lakes", "score": 9.0, "name": "Lake",
                                   "lat": 47.0, "lon": 8.0, "wd": "Q1", "radius_km": 10.0})
    monkeypatch.setattr(beauty_layer, "_NATURE", grids)


def test_a_lake_is_measured_to_its_shore(one_lake, monkeypatch):
    twelve_km_north = {"lat": 47.0 + 12 / 111.2, "lon": 8.0, "categories": []}
    assert beauty_layer.nature_near(twelve_km_north, 5)["lakes"] == []      # today
    monkeypatch.setattr(beauty_layer, "EVIDENCE_V2", True)
    (km, row), = beauty_layer.nature_near(twelve_km_north, 5)["lakes"]
    assert row["key"] == "lakes:1" and km == pytest.approx(2.0, abs=0.1)


def _harvest(tmp_path, monkeypatch, rows):
    f = tmp_path / "landmarks.json"
    f.write_text(json.dumps(rows), encoding="utf-8")
    monkeypatch.setattr(rating_layer, "LANDMARKS", f)


def _place(lat, lon, cls):
    return {"tier": "gem", "city": f"{lat}", "lat": lat, "lon": lon, "place": {"class": cls}}


def test_a_sight_belongs_to_the_place_it_lies_deepest_inside(tmp_path, monkeypatch):
    """A suburb 10 km out does not count the big city's cathedral; an area counts
    all it holds; a place nobody looked at gets the middle of its class."""
    cathedral = ["Q9", 50.03, 10.0, 100, None, None, "Cathedral", "cathedral in Big", []]
    chapel = ["Q8", 50.085, 10.0, 10, None, None, "Chapel", "chapel in Small", []]
    dests = {"big": _place(50.0, 10.0, "metro"), "small": _place(50.088, 10.0, "city"),
             "land": _place(50.05, 10.0, "area"), "blind": _place(40.0, 10.0, "city")}
    _harvest(tmp_path, monkeypatch, {"big": [cathedral, chapel], "small": [cathedral, chapel],
                                     "land": [cathedral, chapel]})
    note = rating_layer.sights_of_note(dests)
    big, small = 0.3 + math.log(10), 0.3
    assert note["big"] == pytest.approx(big)
    assert note["small"] == pytest.approx(small)
    assert note["land"] == pytest.approx(big + small)
    assert note["blind"] == pytest.approx(small)       # the only measured city


def test_depth_is_unchanged_while_the_switch_is_off(tmp_path, monkeypatch):
    _harvest(tmp_path, monkeypatch, {"a": [["Q9", 50.0, 10.0, 100, None, None, "Cathedral", "cathedral", []]]})
    dests = {"a": _place(50.0, 10.0, "city")}
    assert rating_layer.raw_depths(dests) == {"a": rating_layer.depth_listed("a", dests["a"])}
    monkeypatch.setattr(beauty_layer, "EVIDENCE_V2", True)
    assert rating_layer.raw_depths(dests)["a"] > rating_layer.depth_listed("a", dests["a"])
