"""One place, one page (ROADMAP D15): the alias map and the guard against new pairs."""
import json
import re
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))

import duplicate_places as dup  # noqa: E402
import place_alias as pa  # noqa: E402
from pipeline_io import atomic_write_json  # noqa: E402

PUBLIC = ROOT / "continent-app" / "public"
DESTS = json.loads((PUBLIC / "app_data.json").read_text(encoding="utf-8"))["destinations"]
FIXTURE = json.loads((ROOT / "continent-app" / "scripts" / "ci" / "fixtures" / "contract-min.json")
                     .read_text(encoding="utf-8"))
# Curated lists that name a place by its id; the trip and journey files are built from them.
CURATED = [ROOT / "pipeline" / "trips", ROOT / "pipeline" / "journeys", ROOT / "continent-app" / "config"]


def test_the_map_is_sound_and_every_kept_page_exists():
    assert pa.problems(pa.rows(), DESTS) == []
    assert len(pa.aliases()) == 9


def test_a_bad_map_is_named():
    row = {"from": "gem:a", "to": "gem:b", "why": "x", "date": "2026-12-25", "path": ["x/a", "x/b"]}
    chain = {**row, "from": "gem:b", "to": "gem:c"}
    assert any("retired itself" in p for p in pa.problems([row, chain]))
    assert any("not in the catalogue" in p for p in pa.problems([row], {"gem:c": {}}))
    assert any("reason and a date" in p for p in pa.problems([{**row, "why": ""}]))
    assert any("listed twice" in p for p in pa.problems([row, row]))
    assert any("picks" in p for p in pa.problems([{**row, "picks": [0, 0]}]))
    assert pa.problems([row], {"gem:b": {}}) == []


def test_resolve():
    assert pa.resolve("gem:lampedusa") == "LMP"
    assert pa.resolve("gem:elafonisos") == "gem:elafonisos-simos"
    assert pa.resolve("gem:elafonisos-simos") == "gem:elafonisos-simos"
    assert pa.resolve("gem:bruges") == "gem:bruges"


def test_drop_retired_takes_the_row_and_the_count():
    data = {"meta": {"n_destinations": 3}, "destinations": {"gem:brugnato": 1, "gem:brugnato-it": 2, "PSA": 3}}
    assert pa.drop_retired(data) == ["gem:brugnato-it"]
    assert list(data["destinations"]) == ["gem:brugnato", "PSA"] and data["meta"]["n_destinations"] == 2
    assert pa.drop_retired(data) == [], "idempotent"


def test_a_retired_row_stays_when_its_kept_page_is_missing():
    data = {"destinations": {"gem:brugnato-it": 2}}
    assert pa.drop_retired(data) == [] and "gem:brugnato-it" in data["destinations"]


@pytest.mark.parametrize("parts", [("app_data", "app_data.json"), ("continent-app", "public", "app_data.json")])
def test_no_write_can_bring_a_retired_row_back(tmp_path, parts):
    d = json.loads(json.dumps(FIXTURE))
    row = next(iter(d["destinations"].values()))
    for i in ("gem:brugnato", "gem:brugnato-it"):
        d["destinations"][i] = {**row, "id": i}
    out = tmp_path.joinpath(*parts)
    out.parent.mkdir(parents=True)
    atomic_write_json(out, d)
    got = json.loads(out.read_text(encoding="utf-8"))["destinations"]
    assert "gem:brugnato" in got and "gem:brugnato-it" not in got


def test_the_dossiers_of_retired_pages_leave_with_their_index_row(tmp_path):
    assert pa.drop_pages(tmp_path) == [], "no folder yet"
    rows = {i: {"f": i.replace(":", "-"), "h": "x"} for i in ("gem:brugnato", "gem:brugnato-it", "gem:elafonisos")}
    for r in rows.values():
        (tmp_path / f"{r['f']}.json").write_text("{}")
    (tmp_path / "index.json").write_text(json.dumps({"schema": 1, "n": 3, "dests": rows}))
    assert pa.drop_pages(tmp_path) == ["gem:brugnato-it"], "elafonisos stays: its kept page has no dossier here"
    index = json.loads((tmp_path / "index.json").read_text(encoding="utf-8"))
    assert set(index["dests"]) == {"gem:brugnato", "gem:elafonisos"} and index["n"] == 2
    assert sorted(p.name for p in tmp_path.iterdir()) == ["gem-brugnato.json", "gem-elafonisos.json", "index.json"]
    assert pa.drop_pages(tmp_path) == []


def test_no_curated_list_names_a_retired_page():
    pat = re.compile(r"(?:%s)(?![a-z0-9-])" % "|".join(map(re.escape, pa.aliases())))
    hits = []
    for f in (f for base in CURATED for f in base.rglob("*")):
        if f.suffix not in {".json", ".py", ".csv"} or f.name == pa.CONFIG.name:
            continue
        if pat.search(f.read_text(encoding="utf-8", errors="ignore")):
            hits.append(f.relative_to(ROOT).as_posix())
    assert hits == [], "use the kept id of place-aliases.json"


# ---------------------------------------------------------------- the guard

def test_the_catalogue_has_no_new_pair():
    table = {tuple(r["ids"]): r["verdict"] for r in dup.judged()}
    new = [r for r in dup.suspects(DESTS) if dup.verdict_of(r["ids"], table) is None]
    assert new == [], ("a place may have two pages: put the pair in place-aliases.json (one place) or in "
                       "data/catalogue/d15/judged-pairs.json (two places, with the reason)")


def test_judged_pairs_keep_their_form():
    seen = set()
    for r in dup.judged():
        a, b = r["ids"]
        assert a < b and (a, b) not in seen and r["verdict"] in dup.VERDICTS and len(r["why"]) > 20
        assert a in DESTS and b in DESTS, "a judged pair names a page that is gone"
        assert pa.resolve(a) != pa.resolve(b), "a pair is in the map or in this list, not in both"
        seen.add((a, b))


def place(i, city, lat, lon, photo="", tier="gem", names=()):
    return {"id": i, "city": city, "lat": lat, "lon": lon, "iso2": "XX", "tier": tier,
            "image": {"url": photo}, "activities": {"items": [{"name": n} for n in names]}}


@pytest.mark.parametrize("a,b,why", [
    (place("gem:a", "Sao Joao", 40.0, 5.0), place("gem:b", "São João", 40.05, 5.0), "name"),
    (place("gem:a", "Krk", 45.0, 14.5), place("gem:b", "Krk (Baška)", 45.05, 14.5), "name"),
    (place("gem:a", "Firenze", 43.0, 11.0), place("gem:b", "Florence", 43.001, 11.0), "point"),
    (place("gem:a", "Rhodes", 36.4, 28.1, "u.jpg"), place("gem:b", "Rodos", 36.44, 28.2, "u.jpg"), "photo"),
    (place("gem:a", "A", 40.0, 5.0, names="vwxyz"), place("gem:b", "B", 40.03, 5.0, names="vwxyz"), "sights"),
])
def test_a_new_pair_is_seen(a, b, why):
    got = dup.suspects({a["id"]: a, b["id"]: b})
    assert len(got) == 1 and why in got[0]["signals"]
    assert dup.verdict_of(got[0]["ids"], {}) is None


def test_what_is_no_pair():
    far = {"gem:a": place("gem:a", "Rothwell", 53.7, -1.5), "gem:b": place("gem:b", "Rothwell", 52.4, -0.8)}
    assert dup.suspects(far) == [], "two towns of one name"
    air = {i: place(i, f"London ({n})", 51.5, -0.1, "l.jpg", "airport")
           for i, n in (("LHR", "Heathrow"), ("STN", "Stansted"))}
    assert dup.suspects(air) == [], "the airports of one city are one slot"


@pytest.mark.parametrize("pair", [
    ("gem:elba-portoferraio", "gem:portoferraio"), ("gem:benbulbin-sligo", "gem:sligo"), ("gem:lednice", "gem:valtice"),
    ("gem:lednice", "gem:lednice-valtice"), ("gem:lednice-valtice", "gem:valtice")])
def test_golden_pairs_that_stay_two(pair):
    assert [pa.resolve(i) for i in pair] == list(pair)
    assert dup.verdict_of(sorted(pair), {tuple(r["ids"]): r["verdict"] for r in dup.judged()}) == "two"
