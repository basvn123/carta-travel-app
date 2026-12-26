"""A photo and a reader count come from the article about the place itself (D17).

No network: `World` answers as Wikipedia and Wikidata do, with the articles that
went wrong in the catalogue of 2026-12-26."""
from __future__ import annotations

import io
import json
import re
import sys
import urllib.error
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "pipeline") not in sys.path:
    sys.path.insert(0, str(ROOT / "pipeline"))
for sub in ("pipeline/audit", "scripts/quality", "."):
    if str(ROOT / sub) not in sys.path:
        sys.path.insert(0, str(ROOT / sub))

import audit_hero_images as audit  # noqa: E402
import engine  # noqa: E402
import harvest_images as hi  # noqa: E402
import harvest_pageviews as hp  # noqa: E402
import resolve_dest_articles as rd  # noqa: E402

from pipeline.tasks import catalogue  # noqa: E402

art = hi.ART
EN = "https://en.wikipedia.org/wiki/"
CITY, TOWN, VILLAGE, COMMUNE = "Q515", "Q3957", "Q532", "Q484170"
FOOD, DYNASTY, MOUNTAIN, CASTLE, HUMAN = "Q2095", "Q164950", "Q8502", "Q23413", "Q5"
SEAT, RIVER, WINE, STATION = "Q27971968", "Q4022", "Q2140699", "Q55488"

# title: (lat, lon, types, other names, picture)
ARTICLES = {
    "Lagos": (6.455, 3.384, [CITY], ["Lagos"], "Lagos_Island.jpg"),
    "Lagos, Portugal": (37.102, -8.673, [CITY], ["Lagos"], "Lagos_harbour.jpg"),
    "Montserrat": (16.75, -62.2, ["Q46395"], ["Montserrat"], "Soufriere_Hills.jpg"),
    "Montserrat (mountain)": (41.605, 1.811, [MOUNTAIN], ["Montserrat"], "Montserrat_ridge.jpg"),
    "House of Windsor": (None, None, [DYNASTY], ["Windsor"], "Badge_of_the_House_of_Windsor.svg"),
    "Windsor, Berkshire": (51.4839, -0.6044, [TOWN], ["Windsor"], "Windsor_from_the_Thames.jpg"),
    "Sandwich": (None, None, [FOOD], ["sandwich"], "BLT_sandwich.jpg"),
    "Sandwich, Kent": (51.274, 1.338, [TOWN], ["Sandwich"], "Sandwich_quay.jpg"),
    "European Union": (50.84, 4.38, ["Q1335818"], ["EU"], "Flag_of_Europe.svg"),
    "Eu, Seine-Maritime": (50.048, 1.42, [COMMUNE], ["Eu"], "Eu_collegiate_church.jpg"),
    "Dartmouth": (50.351, -3.579, [CASTLE], ["Dartmouth Castle"], "Dartmouth_castle.jpg"),
    "Stirling Castle": (56.1238, -3.9469, [CASTLE], ["Stirling"], "Stirling_Castle.jpg"),
    "Karlstejn": (49.939, 14.188, [CASTLE], ["Karlstejn"], "Karlstejn.jpg"),
    "Rothwell (politician)": (53.75, -1.48, [HUMAN], ["Rothwell"], "Rothwell_at_a_desk.jpg"),
    "Reading (UK Parliament constituency)": (51.45, -0.97, [SEAT], ["Reading"], "Reading_streets.jpg"),
    "Nonette (river)": (45.48, 3.27, [RIVER], ["Nonette"], "Nonette_stream.jpg"),
    "Nonette, Puy-de-Dome": (45.478, 3.275, [COMMUNE], ["Nonette"], "Nonette_village.jpg"),
    "Maury AOC": (42.81, 2.59, [WINE], ["Maury"], "Maury_vines.jpg"),
    "Spili Rethymnis": (35.219, 24.535, [VILLAGE], ["Spilion", "Spili"], "Spili_fountains.jpg"),
    "Holt": (None, None, [TOWN], ["Holt"], "Holt_street.jpg"),
}
AT_WIKIDATA = {"Holt": (52.9, 1.09)}          # the article gives no coordinate, its item does
LISTS = {"Rothwell"}                          # a page that only lists what bears the name


def place(city, lat, lon, country="X", **more):
    return {"city": city, "country": country, "city_lat": lat, "city_lon": lon, **more}


LAGOS = place("Lagos", 37.1, -8.67, "Portugal")
MONTSERRAT = place("Montserrat", 41.593, 1.837, "Spain")
WINDSOR = place("Windsor", 51.48, -0.61, "United Kingdom")
SANDWICH = place("Sandwich", 51.275, 1.34, "United Kingdom")
EU = place("Eu", 50.05, 1.42, "France")


class World:
    """What Wikipedia and Wikidata say about ARTICLES; `no` refuses from that question on."""

    def __init__(self, no=None):
        self.questions, self.no = [], no
        self.q = {f"Q9{i}": t for i, t in enumerate(ARTICLES)}

    def __call__(self, url, params):
        if self.no is not None and len(self.questions) >= self.no:
            raise art.Refused("429")
        self.questions.append(url)
        if "wikipedia.org" in url:
            pages = []
            for t in params["titles"].split("|"):
                if t in LISTS:
                    pages.append({"title": t, "pageprops": {"wikibase_item": "Q1", "disambiguation": ""},
                                  "coordinates": [{"lat": 53.75, "lon": -1.48}]})
                    continue
                if t not in ARTICLES:
                    pages.append({"title": t, "missing": True})
                    continue
                lat, lon = ARTICLES[t][:2]
                pages.append({"title": t, "pageprops": {"wikibase_item": next(q for q, x in self.q.items() if x == t)},
                              **({"coordinates": [{"lat": lat, "lon": lon}]} if lat is not None else {})})
            return {"query": {"pages": pages}}
        rows = [{"i": {"value": "http://www.wikidata.org/entity/Q1"}, "t": {"value": "http://www.wikidata.org/entity/" + TOWN}}] \
            if "wd:Q1 " in params["query"] and "rdfs:label" not in params["query"] else []
        for q in (q for q in re.findall(r"wd:(Q\d+)", params["query"]) if q in self.q):
            types, names = ARTICLES[self.q[q]][2:4]
            asks_names = "rdfs:label" in params["query"]
            rows += [{"i": {"value": "http://www.wikidata.org/entity/" + q},
                      **({"n": {"value": v}} if asks_names else {"t": {"value": "http://www.wikidata.org/entity/" + v}}),
                      **({"c": {"value": "Point(%s %s)" % AT_WIKIDATA[self.q[q]][::-1]}} if self.q[q] in AT_WIKIDATA else {})}
                     for v in (names if asks_names else types)]
        return {"results": {"bindings": rows}}


def right(dest, *titles, world=None):
    return [u.removeprefix(EN).replace("_", " ") for u in
            art.about(dest, [EN + t.replace(" ", "_") for t in titles], world or World())]


@pytest.mark.parametrize("dest, wrong, good", [
    (LAGOS, "Lagos", "Lagos, Portugal"),
    (MONTSERRAT, "Montserrat", "Montserrat (mountain)"),
    (WINDSOR, "House of Windsor", "Windsor, Berkshire"),
    (SANDWICH, "Sandwich", "Sandwich, Kent"),
    (EU, "European Union", "Eu, Seine-Maritime"),
])
def test_the_article_of_something_else_with_the_name_is_refused(dest, wrong, good):
    assert right(dest, wrong, good) == [good]


def facts(title, **more):
    lat, lon, types, names, _ = ARTICLES[title]
    return {"title": title, "lat": lat, "lon": lon, "types": types, "names": names, **more}


def test_why_an_article_is_refused():
    assert art.why_not(LAGOS, facts("Lagos")) == "far"
    assert art.why_not(WINDSOR, facts("House of Windsor")) == "no_coordinate"
    assert art.why_not(place("Rothwell", 53.75, -1.48), facts("Rothwell (politician)")) == "not_a_place"
    assert art.why_not(place("Bray", 51.48, -0.61), facts("Windsor, Berkshire")) == "other_name"
    assert art.why_not(LAGOS, facts("Lagos, Portugal", missing=True)) == "no_article"
    assert art.why_not(LAGOS, facts("Lagos, Portugal", types=["Q1"])) == "unknown_kind"
    assert art.why_not(LAGOS, facts("Lagos, Portugal", types=[])) == "not_a_place"


def test_what_only_bears_the_name_is_not_the_place():
    reading, nonette = place("Reading", 51.454, -0.973), place("Nonette", 45.478, 3.275)
    assert right(reading, "Reading (UK Parliament constituency)") == []
    assert right(nonette, "Nonette (river)", "Nonette, Puy-de-Dome") == ["Nonette, Puy-de-Dome"]
    assert right({**nonette, "place": {"class": "area"}}, "Nonette (river)", "Nonette, Puy-de-Dome") == \
        ["Nonette, Puy-de-Dome", "Nonette (river)"]                         # a settlement goes first
    assert right(place("Maury", 42.81, 2.59), "Maury AOC") == []
    assert art.why_not(place("Tara", 41.6, 1.81), facts("Montserrat (mountain)", names=["Tara"])) == "not_a_place"
    assert art.why_not(place("Tara", 41.6, 1.81, place={"class": "area"}),
                       facts("Montserrat (mountain)", names=["Tara"])) is None


def test_what_a_thing_is():
    assert art.kind([CASTLE, TOWN]) == art.kind([SEAT, TOWN]) == art.kind([MOUNTAIN, CITY]) == "settlement"
    assert art.kind([HUMAN]) == art.kind([STATION]) == art.kind([SEAT, "Q1"]) == art.kind([]) == "none"
    assert art.kind([CASTLE, MOUNTAIN]) == "nature" and art.kind([RIVER]) == "river" and art.kind([CASTLE]) == "sight"
    assert art.kind(["Q1"]) == "unknown"
    assert set(json.loads(art.KINDS.read_text(encoding="utf-8"))["kinds"].values()) == \
        {"settlement", "nature", "river", "sight", "none"}


def test_the_item_fills_in_what_the_article_does_not_say():
    assert right(place("Holt", 52.905, 1.09), "Holt") == ["Holt"]           # the coordinate
    assert right(place("Spilion", 35.22, 24.53), "Spili Rethymnis") == ["Spili Rethymnis"]     # the other names
    assert right(place("Rothwell", 53.75, -1.48), "Rothwell") == []         # a page that lists the name


def test_a_castle_counts_only_where_the_catalogue_lists_that_castle():
    assert art.why_not(place("Karlstejn", 49.94, 14.19), facts("Karlstejn")) is None
    assert art.why_not(place("Stirling", 56.117, -3.94), facts("Stirling Castle")) == "not_a_place"
    assert art.why_not(place("Karlstejn", 49.94, 14.3), facts("Karlstejn")) == "not_a_place"      # 8 km off


def test_a_place_with_a_wrong_coordinate_of_its_own_loses_its_article():
    """Better empty than wrong: such a place is for a row by hand (Martina Franca, 26 km off)."""
    assert art.why_not({**LAGOS, "city_lat": 37.4}, facts("Lagos, Portugal")) == "far"
    assert art.why_not({**LAGOS, "city_lat": 37.4, "place": {"class": "area"}}, facts("Lagos, Portugal")) is None


def test_an_airport_place_counts_from_its_city_or_from_the_airport():
    assert art.why_not({**LAGOS, "lat": 38.77, "lon": -9.13}, facts("Lagos, Portugal")) is None
    assert art.why_not({"city": "Lagos", "lat": 37.1, "lon": -8.6}, facts("Lagos, Portugal")) is None


def test_names_with_two_names_or_a_word_that_says_what_it_is():
    assert {"kea", "tzia"} <= art.names("Kea (Tzia)")
    assert {"siena", "valdorcia"} <= art.names("Siena & Val d'Orcia")
    assert "myvatn" in art.names("Lake Mývatn") and "myvatn" in art.names("Mývatn")
    assert art.names("Łódź") == {"lodz"}


def test_the_facts_come_in_few_questions():
    world = World()
    assert right(LAGOS, "Lagos", "Lagos, Portugal", world=world) == ["Lagos, Portugal"]
    assert len(world.questions) == 2         # articles, types; no names, the titles match
    assert right(LAGOS, world=World()) == []
    assert art.about(LAGOS, ["https://commons.wikimedia.org/wiki/File:Lagos.jpg"], World()) == []


def test_a_refusal_is_never_read_as_an_answer():
    for n in (0, 1):
        with pytest.raises(art.Refused):
            right(LAGOS, "Lagos, Portugal", world=World(no=n))


@pytest.mark.parametrize("answer", [
    urllib.error.HTTPError("https://en.wikipedia.org", 429, "Too many requests", {}, None),
    TimeoutError(), b"<html>busy</html>", b'{"error": {"code": "maxlag"}}'])
def test_the_real_question_raises_when_the_answer_is_no_answer(monkeypatch, answer):
    asked = []

    def urlopen(req, timeout):
        asked.append(req)
        if isinstance(answer, Exception):
            raise answer
        return io.BytesIO(answer)
    monkeypatch.setattr(art.urllib.request, "urlopen", urlopen)
    monkeypatch.setattr(art.time, "sleep", lambda s: None)
    with pytest.raises(art.Refused):
        art.about(LAGOS, [EN + "Lagos,_Portugal"], art.ask)
    assert len(asked) == 1
    agent = asked[0].get_header("User-agent")
    assert agent and "@" not in agent and "http" not in agent


def test_a_moved_article_is_found_under_its_new_title():
    def ask(url, params):
        if "sparql" in url:
            return {"results": {"bindings": []}}
        return {"query": {"normalized": [{"from": "rye_town", "to": "Rye town"}],
                          "redirects": [{"from": "Rye town", "to": "Rye, East Sussex"}],
                          "pages": [{"title": "Rye, East Sussex", "coordinates": [{"lat": 50.95, "lon": 0.73}]}]}}
    found = art.facts([("en", "rye_town")], ask)[("en", "rye_town")]
    assert (found["title"], found["lat"], found["missing"]) == ("Rye, East Sussex", 50.95, False)


def test_an_airport_counts_from_its_city_and_from_itself():
    beauvais = {"city_lat": 48.857, "city_lon": 2.352, "lat": 49.454, "lon": 2.113}
    assert art.km_from(beauvais, {"lat": 48.857, "lon": 2.352}) < 1 and art.km_from(beauvais, {"lat": 49.454, "lon": 2.113}) < 1


def test_a_pause_after_every_question(monkeypatch):
    slept = []
    monkeypatch.setattr(art.urllib.request, "urlopen", lambda req, timeout: io.BytesIO(b'{"query": {}}'))
    monkeypatch.setattr(art.time, "sleep", slept.append)
    art.ask("https://en.wikipedia.org/w/api.php", {})
    assert slept == [art.PAUSE_S] and art.PAUSE_S >= 5
    for module in (hi, audit):
        assert "@" not in module.HEADERS["User-Agent"]


# ── the photo harvest ───────────────────────────────────────────────────────

def hit(title):
    pic = "https://upload.wikimedia.org/wikipedia/commons/a/ab/" + ARTICLES[title][4]
    return {"title": title, "url": EN + title.replace(" ", "_"), "thumb": pic, "original": pic, "source": "wikipedia"}


@pytest.fixture
def wiki(monkeypatch):
    """The harvest against ARTICLES. The bare name is a famous article, the search finds the rest."""
    world = World()
    bare = {"Windsor": "House of Windsor", "Eu": "European Union"}
    monkeypatch.setattr(hi, "by_exact_title", lambda t: hit(bare.get(t, t)) if bare.get(t, t) in ARTICLES else None)
    monkeypatch.setattr(hi, "by_rest_summary", hi.by_exact_title)
    monkeypatch.setattr(hi, "by_search", lambda q: [hit(t) for t in ARTICLES if q.split()[0] in t])
    monkeypatch.setattr(art.about, "__defaults__", (world,))
    return world


@pytest.mark.parametrize("dest, title", [
    (LAGOS, "Lagos, Portugal"), (MONTSERRAT, "Montserrat (mountain)"), (WINDSOR, "Windsor, Berkshire"),
    (SANDWICH, "Sandwich, Kent"), (EU, "Eu, Seine-Maritime")])
def test_the_harvest_takes_the_photo_of_the_place_itself(wiki, dest, title):
    assert hi.best_page(dest)["title"] == title


def test_the_search_goes_on_past_a_namesake(wiki, monkeypatch):
    monkeypatch.setattr(hi, "by_exact_title", lambda t: None)
    monkeypatch.setattr(hi, "by_rest_summary", lambda t: None)
    monkeypatch.setattr(hi, "by_search", lambda q: [hit("Lagos"), hit("Lagos, Portugal")])
    assert hi.best_page(LAGOS)["title"] == "Lagos, Portugal"


def test_no_right_article_is_no_photo(wiki):
    assert hi.best_page(place("Rothwell", 53.75, -1.48)) is None
    assert hi.best_page(place("Lagos", 60.0, 25.0, "Finland")) is None


def test_a_flag_or_a_map_is_no_photo_also_from_the_right_article(wiki, monkeypatch):
    monkeypatch.setitem(ARTICLES, "Lagos, Portugal", (*ARTICLES["Lagos, Portugal"][:4], "Bandera_de_Lagos.png"))
    assert hi.best_page(LAGOS) is None


def test_a_title_to_try_first_passes_the_same_rule(wiki, monkeypatch):
    monkeypatch.setattr(hi, "TITLE_OVERRIDES", {"Lagos": "Montserrat"})
    assert hi.best_page(LAGOS)["title"] == "Lagos, Portugal"
    monkeypatch.setattr(hi, "TITLE_OVERRIDES", {"Lagos": "Lagos, Portugal"})
    wiki.questions.clear()
    assert hi.best_page(LAGOS)["title"] == "Lagos, Portugal" and len(wiki.questions) == 2
    monkeypatch.setitem(ARTICLES, "Lagos, Portugal", (*ARTICLES["Lagos, Portugal"][:4], "Lagos_locator_map.png"))
    assert hi.best_page(LAGOS) is None


@pytest.fixture
def stored(tmp_path, monkeypatch):
    """harvest_images.harvest on a store of its own; best_page answers from `found`, "no" refuses."""
    f = tmp_path / "stored.json"
    monkeypatch.setattr(hi, "CACHE", f)
    monkeypatch.setattr(hi, "DELAY_S", 0)
    asked = []

    def run(before, found, reg, refresh=False):
        f.write_text(json.dumps(before), encoding="utf-8")
        asked.clear()

        def best_page(d, row=None):
            asked.append((d["city"], row))
            if found[d["city"]] == "no":
                raise art.Refused("429")
            return found[d["city"]]
        monkeypatch.setattr(hi, "best_page", best_page)
        monkeypatch.setattr(art, "registry", lambda: reg)
        out = hi.harvest({k: {"city": k} for k in "abcd"}, refresh=refresh)
        assert json.loads(f.read_text(encoding="utf-8")) == out
        return out, asked
    return run


def test_a_refusal_ends_the_harvest_and_is_no_miss(stored, tmp_path):
    off = lists(tmp_path, False, {})
    out, asked = stored({"a": hit("Lagos")}, {"b": hit("Windsor, Berkshire"), "c": "no"}, off)
    assert set(out) == {"a", "b"} and [c for c, _ in asked] == ["b", "c"]


def test_a_refresh_loses_no_record_at_a_refusal(stored, tmp_path):
    before = {"a": hit("Lagos"), "b": {**hit("Eu, Seine-Maritime"), "source": "commons_audit"}, "c": hit("Sandwich"), "d": hit("Dartmouth")}
    out, asked = stored(before, {"a": hit("Lagos, Portugal"), "c": "no"}, lists(tmp_path, False, {}), refresh=True)
    assert out == {**before, "a": hit("Lagos, Portugal")} and [c for c, _ in asked] == ["a", "c"]
    out, asked = stored(before, {}, lists(tmp_path, False, {}))
    assert out == before and asked == []                                    # without refresh nothing is asked


def refused_429(req, timeout):
    raise urllib.error.HTTPError(req.full_url, 429, "Too many requests", {}, None)


@pytest.mark.parametrize("answer, tries", [
    (refused_429, 1), (lambda req, timeout: io.BytesIO(b'{"error": {"code": "ratelimited"}}'), 1),
    (lambda req, timeout: (_ for _ in ()).throw(TimeoutError("slow")), 1 + len(hi.BACKOFFS)),
    (lambda req, timeout: io.BytesIO(b"<html>"), 1 + len(hi.BACKOFFS))])
def test_a_refresh_that_gets_no_answer_loses_nothing(tmp_path, monkeypatch, answer, tries):
    """The real best_page: a refusal of the harvest's own question is not "no photo" (judge 2)."""
    before = {k: hit("Lagos") for k in "abc"}
    f, asked = tmp_path / "stored.json", []
    f.write_text(json.dumps(before), encoding="utf-8")
    monkeypatch.setattr(hi, "CACHE", f)
    monkeypatch.setattr(art, "registry", lambda: lists(tmp_path, False, {}))
    monkeypatch.setattr(hi.time, "sleep", lambda s: None)
    monkeypatch.setattr(hi.urllib.request, "urlopen", lambda req, timeout: asked.append(req.full_url) or answer(req, timeout))
    assert hi.harvest({k: dict(LAGOS) for k in "abc"}, refresh=True) == before
    assert json.loads(f.read_text(encoding="utf-8")) == before and len(asked) == tries


@pytest.mark.parametrize("code, miss", [(404, True), (429, False), (503, False)])
def test_only_a_page_that_is_not_there_is_a_miss(monkeypatch, code, miss):
    def urlopen(req, timeout):
        raise urllib.error.HTTPError(req.full_url, code, "no", {}, None)
    monkeypatch.setattr(hi.urllib.request, "urlopen", urlopen)
    if miss:
        assert hi.by_rest_summary("Nowhere") is None
    else:
        with pytest.raises(art.Refused):
            hi.by_rest_summary("Lagos")


def test_the_harvest_follows_the_list(stored, tmp_path):
    row = {"article": EN + "Eu,_Seine-Maritime"}
    out, asked = stored({}, dict.fromkeys("abcd"), lists(tmp_path, True, {"a": {"hero": None}, "b": row}))
    assert asked == [("b", row), ("c", None), ("d", None)] and "a" not in out


def test_a_decided_article_is_taken_as_it_is(wiki):
    row = {"article": EN + "Stirling_Castle"}
    assert hi.best_page(place("Stirling", 56.117, -3.94), row)["title"] == "Stirling Castle"
    assert not wiki.questions
    assert hi.best_page(EU, {"article": EN + "House_of_Windsor"}) is None       # its picture is a badge


def test_a_search_gives_its_best_five_first(monkeypatch):
    pages = [{"title": t, "index": i, "fullurl": EN + t, "original": {"source": "https://x/%s.jpg" % t}} for t, i in (("b", 2), ("a", 1))]
    asked = []
    monkeypatch.setattr(hi, "fetch", lambda params: asked.append(params) or {"query": {"pages": [*pages, {"title": "c", "index": 3}]}})
    assert [h["title"] for h in hi.by_search("x")] == ["a", "b"] and asked[0]["gsrlimit"] == "5"
    monkeypatch.setattr(hi, "fetch", lambda params: {})
    assert hi.by_search("x") == []


@pytest.mark.parametrize("cmd, refresh", [("harvest", False), ("refresh", True)])
def test_the_command_refresh_asks_again(monkeypatch, cmd, refresh):
    seen = []
    monkeypatch.setattr(sys, "argv", ["harvest_images.py", cmd])
    monkeypatch.setattr(hi, "load_json", lambda p: {"destinations": {}})
    monkeypatch.setattr(hi, "harvest", lambda dests, refresh=False: seen.append(refresh) or {})
    monkeypatch.setattr(hi, "patch", lambda got: None)
    hi.main()
    assert seen == [refresh]


# ── the list of decisions ───────────────────────────────────────────────────

HERO = {"url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Lagos_harbour.jpg/960px-Lagos_harbour.jpg",
        "hires": None, "credit": "Lagos, Portugal", "page": EN + "Lagos,_Portugal", "source": "place_article", "w": 3, "h": 2}


registry = art.registry


def lists(tmp_path, on, places):
    f = tmp_path / "list.json"
    f.write_text(json.dumps({"on": on, "places": places}), encoding="utf-8")
    return registry(f)


def test_a_list_that_is_off_or_empty_does_nothing(tmp_path):
    old = {"url": "https://x/Lagos_Island.jpg", "page": EN + "Lagos"}
    for reg in (lists(tmp_path, False, {"a": {"article": EN + "Lagos,_Portugal", "hero": HERO}}), lists(tmp_path, True, {})):
        dests = {"a": {**LAGOS, "image": dict(old)}}
        assert art.apply(dests, reg) == ([], []) and dests["a"]["image"] == old
        assert art.decided("a", reg) is None and not art.hero_decided("a", reg)
        assert hp.article_of("a", dests["a"], {}, reg) == EN + "Lagos"
    assert lists(tmp_path, "yes", {"a": {}})["on"] is False      # only a real true switches it on


def test_a_decided_photo_wins_and_no_photo_is_a_decision(tmp_path):
    reg = lists(tmp_path, True, {"a": {"hero": HERO}, "b": {"hero": None}, "c": {"article": EN + "Eu,_Seine-Maritime"}, "gone": {"hero": HERO}})
    dests = {k: {"city": k, "image": {"url": "https://x/old.jpg"}} for k in "abcd"}
    assert art.apply(dests, reg) == (["a"], ["b"])
    assert dests["a"]["image"] == HERO and dests["b"]["image"] is None
    assert dests["c"]["image"] == dests["d"]["image"] == {"url": "https://x/old.jpg"}
    assert art.apply(dests, reg) == ([], [])
    assert art.hero_decided("a", reg) and art.hero_decided("b", reg) and not art.hero_decided("c", reg)


def test_the_list_off_gives_each_place_its_photo_back(tmp_path):
    old, now = {"url": "https://x/old.jpg", "w": 3, "h": 2}, {"_src": "commons", "_asof": "2026-12-29"}
    rows = {"a": {"hero": HERO, "was": old}, "b": {"hero": None, "was": old}, "c": {"hero": HERO, "was": old}, "unfree": {"hero": HERO}}
    dests = {k: {"image": {**HERO, **now}} for k in rows} | {"b": {"image": None}, "c": {"image": {"url": "https://x/newer.jpg"}}}
    reg = lists(tmp_path, True, rows)
    assert art.apply({k: dict(v) for k, v in dests.items() if k != "c"}, reg) == ([], [])     # the stamp of a day is no other photo
    off = lists(tmp_path, False, rows)
    assert art.apply(dests, off) == (["a", "b"], []) and art.apply(dests, off) == ([], [])
    assert dests["a"]["image"] == dests["b"]["image"] == old
    assert dests["c"]["image"]["url"] == "https://x/newer.jpg"              # someone chose another since
    assert dests["unfree"]["image"]["url"] == HERO["url"]                   # that photo never comes back


@pytest.mark.parametrize("name", ["app_data", "continent-app/public"])
def test_every_write_of_the_catalogue_holds_the_decided_photos(tmp_path, monkeypatch, name):
    io = hi.sys.modules[hi.atomic_write_json.__module__]
    monkeypatch.setattr(io, "check_wire", lambda path, data: None)
    reg = lists(tmp_path, True, {"a": {"hero": HERO}, "b": {"hero": None}})
    monkeypatch.setattr(io.place_article, "registry", lambda: reg)
    monkeypatch.setattr(art, "registry", lambda: reg)
    f = tmp_path / name / "app_data.json"
    f.parent.mkdir(parents=True)
    f.write_text(json.dumps({"meta": {}, "destinations": {k: {"image": {"url": "https://x/old.jpg"}} for k in "abc"}}), encoding="utf-8")
    monkeypatch.setattr(hi, "TARGETS", [f, tmp_path / "gone.json"])
    monkeypatch.setattr(hi.sys, "argv", ["harvest_images.py", "decided"])
    hi.main()
    out = json.loads(f.read_text(encoding="utf-8"))["destinations"]
    assert out["a"]["image"]["url"] == HERO["url"] and out["a"]["image"]["_src"] == "commons"
    assert out["b"]["image"] is None and out["c"]["image"]["url"] == "https://x/old.jpg"
    io.atomic_write_json(f, {"meta": {}, "destinations": {"a": {"image": {"url": "https://x/harvested.jpg"}}}})      # another step
    assert json.loads(f.read_text(encoding="utf-8"))["destinations"]["a"]["image"]["url"] == HERO["url"]


def test_the_tracked_list_holds_whole_rows():
    data = json.loads(art.REGISTRY.read_text(encoding="utf-8"))
    unfree = {did for did, row in data["places"].items() if "hero" in row and "was" not in row}
    assert unfree == {"BCM", "gem:grazie"}                 # "fair use" files of the Romanian and the English Wikipedia
    for did, row in data["places"].items():
        assert "was" not in row or "hero" in row, did
        assert set(row) & {"article", "hero"}, did
        assert "article" not in row or art.pair_of(row["article"]), did      # no place without an article
        hero = row.get("hero")
        if hero:
            assert hero["url"].startswith("https://upload.wikimedia.org/") and hero["w"] and hero["h"], did
            assert hero["credit"] and hero["page"] and hero["source"], did
            assert not hi.HERO_BANS.is_banned(hero["url"]), did


@pytest.fixture
def master(tmp_path, monkeypatch):
    """harvest_images.patch over a small catalogue; returns what it wrote."""
    f = tmp_path / "app_data.json"
    monkeypatch.setattr(hi, "TARGETS", [f])

    def patch(dests, harvested, reg):
        f.write_text(json.dumps({"meta": {}, "destinations": dests}), encoding="utf-8")
        monkeypatch.setattr(art, "registry", lambda: reg)
        hi.patch(harvested)
        return json.loads(f.read_text(encoding="utf-8"))["destinations"]
    return patch


def test_the_patch_puts_the_decided_photo_over_the_old_harvest(master, tmp_path):
    dests, old = {"a": dict(LAGOS), "b": dict(EU)}, {"a": hit("Lagos"), "b": hit("Eu, Seine-Maritime")}
    out = master(dests, old, lists(tmp_path, False, {"a": {"hero": HERO}, "b": {"hero": None}}))
    assert out["a"]["image"]["credit"] == "Lagos" and out["b"]["image"]["credit"] == "Eu, Seine-Maritime"
    out = master(dests, old, lists(tmp_path, True, {"a": {"hero": HERO}, "b": {"hero": None}}))
    assert out["a"]["image"] == HERO and out["b"]["image"] is None


def test_the_patch_gives_no_place_a_flag(master, tmp_path):
    off, flag = lists(tmp_path, False, {}), {"a": hit("European Union")}
    assert "image" not in master({"a": dict(EU)}, flag, off)["a"]
    kept = {"url": "https://x/old.jpg"}
    assert master({"a": {**EU, "image": kept}}, flag, off)["a"]["image"] == kept


# ── the readers ─────────────────────────────────────────────────────────────

def test_the_readers_are_of_the_decided_article(tmp_path):
    dest = {**LAGOS, "image": {"page": EN + "Lagos"}}
    reg = lists(tmp_path, True, {"a": {"article": EN + "Lagos,_Portugal"}, "c": {"hero": None}})
    assert hp.article_of("a", dest, {}, reg) == EN + "Lagos,_Portugal"
    assert hp.article_of("c", dest, {}, reg) == EN + "Lagos"
    commons = {**LAGOS, "image": {"page": "https://commons.wikimedia.org/wiki/File:X.jpg"}}
    assert hp.article_of("d", commons, {"d": {"url": EN + "Y"}}, reg) == EN + "Y"
    assert hp.article_of("CGN", dest, {}, reg) == hp.FAME_ARTICLE_OVERRIDES["CGN"]
    assert hp.article_of("d", {**LAGOS, "image": None}, {}, reg) is None


def test_a_decided_article_replaces_the_stored_readers(tmp_path, monkeypatch):
    f = tmp_path / "readers.json"
    monkeypatch.setattr(hp, "DEST_CACHE", f)
    monkeypatch.setattr(hp, "FAME_ARTICLE_OVERRIDES", {})
    monkeypatch.setattr(hp, "ITEM_DELAY_S", 0)
    asked = []
    monkeypatch.setattr(hp.ea, "pageviews_avg", lambda url: asked.append(url) or 60)
    data = {"destinations": {"holt": {"image": {"page": EN + "United_Kingdom"}}, "eu": {"image": {"page": EN + "Eu"}}}}
    places = {"holt": {"article": EN + "Holt,_Norfolk"}}
    for on, readers in ((False, 18823), (True, 60)):
        f.write_text(json.dumps({"holt": 18823, "eu": 5}), encoding="utf-8")
        monkeypatch.setattr(art, "registry", lambda: lists(tmp_path, on, places))
        hp.harvest_dests(data)
        out = json.loads(f.read_text(encoding="utf-8"))
        assert out["holt"] == readers and out["eu"] == 5
    assert asked == [EN + "Holt,_Norfolk"]
    hp.harvest_dests(data)
    assert len(asked) == 1                                  # once, then the count stands


@pytest.mark.parametrize("total, measurable, cleared", [(0, 0, False), (3000, 2990, True), (3000, 2900, False)])
def test_the_stored_readers_go_only_when_they_can_come_back(tmp_path, monkeypatch, total, measurable, cleared):
    f = tmp_path / "dest_pageviews.json"
    f.write_text("{}", encoding="utf-8")
    monkeypatch.setattr(catalogue, "CACHE", tmp_path)
    monkeypatch.setattr(catalogue, "run_cmd", lambda cmd: 0)
    monkeypatch.setattr(catalogue, "_fame_measurable", lambda: (total, measurable))
    assert catalogue.fame_step(None) and f.exists() is not cleared


def test_a_place_counts_as_measurable_by_the_article_its_readers_come_from(tmp_path, monkeypatch):
    (tmp_path / "app_data").mkdir()
    (tmp_path / "app_data" / "app_data.json").write_text(json.dumps({"destinations": {
        "a": {"image": {"page": EN + "Lagos"}}, "b": {"image": None}, "c": {"image": None}, "CGN": {}}}), encoding="utf-8")
    monkeypatch.setattr(catalogue, "ROOT", tmp_path)
    monkeypatch.setattr(catalogue, "CACHE", tmp_path)
    monkeypatch.setattr(hp, "FAME_ARTICLE_OVERRIDES", {"CGN": EN + "Cologne"})
    reg = lists(tmp_path, True, {"b": {"article": EN + "Eu,_Seine-Maritime", "hero": None}})
    monkeypatch.setattr(art, "registry", lambda: reg)
    assert catalogue._fame_measurable() == (4, 3)


# ── the article of a place without a photo ──────────────────────────────────

@pytest.fixture
def resolver(monkeypatch):
    """resolve_dest_articles.main with the searches answered from `routes`; returns what it writes."""
    def run(dests, world, **routes):
        written = {}
        monkeypatch.setattr(sys, "argv", ["resolve_dest_articles.py", "--all"])
        monkeypatch.setattr(rd, "DELAY_S", 0)
        monkeypatch.setattr(rd, "_api_errors", [])
        monkeypatch.setattr(rd, "load_json", lambda p: {"destinations": dests} if p == rd.MASTER else {})
        monkeypatch.setattr(rd, "atomic_write_json", lambda p, out: written.update(out))
        for route in ("by_title", "by_search", "geosearch"):
            found = [{"title": t, "url": EN + t.replace(" ", "_"), "lat": (ARTICLES[t][0] or AT_WIKIDATA[t][0]),
                      "lon": (ARTICLES[t][1] or AT_WIKIDATA[t][1]), "rank": i} for i, t in enumerate(routes.get(route, []))]
            monkeypatch.setattr(rd, route, lambda *a, _found=found: _found)
        monkeypatch.setattr(rd.ART.about, "__defaults__", (world,))
        rd.main()
        return {k: v["title"] for k, v in written.items()}
    return run


def test_the_resolver_asks_the_rule_and_goes_on_to_the_next_route(resolver):
    reading = {"r": place("Reading", 51.454, -0.973)}
    for route in ("by_title", "by_search", "geosearch"):
        assert resolver(reading, World(), **{route: ["Reading (UK Parliament constituency)"]}) == {}
    nonette = {"n": place("Nonette", 45.478, 3.275)}
    assert resolver(nonette, World(), by_title=["Nonette (river)"], by_search=["Nonette, Puy-de-Dome"]) == {"n": "Nonette, Puy-de-Dome"}


def test_the_resolver_stops_at_a_refusal(resolver, capsys):
    four, world, asked = {k: dict(LAGOS) for k in "abcd"}, World(no=2), []
    assert resolver(four, lambda *q: asked.append(q) or world(*q), by_title=["Lagos, Portugal"]) == {"a": "Lagos, Portugal"}
    assert "STOPPED at 2 of 4" in capsys.readouterr().out
    assert len(asked) == 3                                                  # two for a, the refused one, no more


# ── the hero audit ──────────────────────────────────────────────────────────

@pytest.fixture
def finder(monkeypatch):
    """best_replacement with every finder stubbed: what does it ask for?"""
    asked = {"views": [], "leads": [], "near": []}
    monkeypatch.setattr(audit, "view_candidates", lambda city: asked["views"].append(city) or [])
    monkeypatch.setattr(audit, "lead_image", lambda lang, t: asked["leads"].append(t))
    monkeypatch.setattr(audit, "article_images", lambda url, city: [])
    monkeypatch.setattr(audit, "geosearch_images", lambda *a, **k: asked["near"].append(k.get("radius")) or [])
    monkeypatch.setattr(audit, "_rank_and_pick", lambda ordered, d, cache, exclude=(): None)
    monkeypatch.setattr(audit.ART.about, "__defaults__", (World(),))
    return asked


def test_the_audit_reads_only_articles_about_the_place(finder):
    audit.best_replacement({**LAGOS, "iso2": "PT", "image": {"page": EN + "Lagos,_Portugal"}}, {})
    assert set(finder["leads"]) == {"Lagos, Portugal"} and finder["views"] == []       # "Views of Lagos" is Nigeria


def test_the_audit_goes_by_coordinate_when_no_article_is_right(finder):
    audit.best_replacement({**LAGOS, "image": {"page": EN + "Lagos"}}, {})
    assert finder["leads"] == [] and finder["views"] == [] and finder["near"] == [6000]


def test_the_audit_follows_a_decided_article(finder):
    audit.best_replacement({**LAGOS, "image": None}, {}, row={"article": EN + "Lagos,_Portugal"})
    assert set(finder["leads"]) == {"Lagos, Portugal"}


def test_the_audit_leaves_a_decided_photo_alone_and_stops_at_a_refusal(monkeypatch, tmp_path):
    row = {"article": EN + "Lagos,_Portugal"}
    reg = lists(tmp_path, True, {"a": {"hero": None}, "b": row})
    monkeypatch.setattr(audit.ART, "registry", lambda: reg)
    monkeypatch.setattr(audit, "load_json", lambda *a, **k: {})
    seen = []

    def replacement(d, meta, coords_only=False, row=None):
        seen.append((d["city"], row))
        if d["city"] == "c":
            raise audit.ART.Refused("429")
    monkeypatch.setattr(audit, "best_replacement", replacement)
    dests = {k: {"city": k} for k in "abcd"}
    report = audit.fix(dests, {"flagged": [], "missing": list("abcd"), "counts": {}}, dry_run=True)
    assert seen == [("b", row), ("c", None)] and report["unfixed"] == ["b"]


def test_the_duplicates_pass_leaves_a_decided_photo_alone(monkeypatch, tmp_path):
    reg = lists(tmp_path, True, {"b": {"hero": HERO}})
    monkeypatch.setattr(audit.ART, "registry", lambda: reg)
    monkeypatch.setattr(audit, "load_json", lambda *a, **k: {})
    seen = []
    monkeypatch.setattr(audit, "best_replacement", lambda d, meta, **k: seen.append(d["city"]))
    shared = {"url": HERO["url"]}
    dests = {"a": place("a", 1.0, 1.0, image=shared, rating={"fame": 9}), "b": place("b", 20.0, 1.0, image=shared),
             "c": place("c", 40.0, 1.0, image=shared)}
    audit.dupes(dests, dry_run=True)
    assert seen == ["c"]


# ── the line without network ────────────────────────────────────────────────

def test_one_article_for_two_places_far_apart_is_counted():
    uk = {"page": EN + "United_Kingdom"}
    dests = {"morley": place("Morley", 53.75, -1.6, image=uk), "holt": place("Holt", 52.9, 1.09, image=uk),
             "krk": place("Krk", 45.03, 14.57, image={"page": EN + "Krk"}),
             "baska": place("Krk (Baška)", 44.97, 14.75, image={"page": EN + "Krk"}),
             "gate": place("Gate", 40.0, 0.0, image=uk, gateway_of="x"),
             "none": place("None", 1.0, 1.0, image=None),
             "photo": place("Photo", 1.0, 1.0, image={"page": "https://commons.wikimedia.org/wiki/File:X.jpg"})}
    assert engine._article_of_two_places({"destinations": dests}, None) == 2
    del dests["holt"]
    assert engine._article_of_two_places({"destinations": dests}, None) == 0
    assert engine._article_of_two_places({"destinations": {}}, None) is None
