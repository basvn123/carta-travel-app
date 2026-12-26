"""A photo and a reader count come from the article about the place itself (D17).

No network: `World` answers as Wikipedia and Wikidata do, with the articles that
went wrong in the catalogue of 2026-12-26."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "pipeline") not in sys.path:
    sys.path.insert(0, str(ROOT / "pipeline"))
if str(ROOT / "pipeline" / "audit") not in sys.path:
    sys.path.insert(0, str(ROOT / "pipeline" / "audit"))

import audit_hero_images as audit  # noqa: E402
import harvest_images as hi  # noqa: E402
import harvest_pageviews as hp  # noqa: E402

art = hi.ART
EN = "https://en.wikipedia.org/wiki/"
CITY, TOWN, VILLAGE, COMMUNE = "Q515", "Q3957", "Q532", "Q484170"
FOOD, DYNASTY, MOUNTAIN, CASTLE, HUMAN = "Q2095", "Q164950", "Q8502", "Q23413", "Q5"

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
}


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
                if t not in ARTICLES:
                    pages.append({"title": t, "missing": True})
                    continue
                lat, lon = ARTICLES[t][:2]
                pages.append({"title": t, "pageprops": {"wikibase_item": next(q for q, x in self.q.items() if x == t)},
                              **({"coordinates": [{"lat": lat, "lon": lon}]} if lat is not None else {})})
            return {"query": {"pages": pages}}
        rows = []
        for q in re.findall(r"wd:(Q\d+)", params["query"]):
            types, names = ARTICLES[self.q[q]][2:4]
            asks_names = "rdfs:label" in params["query"]
            rows += [{"i": {"value": "http://www.wikidata.org/entity/" + q},
                      **({"n": {"value": v}} if asks_names else {"t": {"value": "http://www.wikidata.org/entity/" + v}})}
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


def test_no_right_article_is_no_photo(wiki):
    assert hi.best_page(place("Rothwell", 53.75, -1.48)) is None
    assert hi.best_page(place("Lagos", 60.0, 25.0, "Finland")) is None


def test_a_flag_or_a_map_is_no_photo_also_from_the_right_article(wiki, monkeypatch):
    monkeypatch.setitem(ARTICLES, "Lagos, Portugal", (*ARTICLES["Lagos, Portugal"][:4], "Bandera_de_Lagos.png"))
    assert hi.best_page(LAGOS) is None


def test_a_decided_article_is_taken_as_it_is(wiki):
    row = {"article": EN + "Stirling_Castle"}
    assert hi.best_page(place("Stirling", 56.117, -3.94), row)["title"] == "Stirling Castle"
    assert not wiki.questions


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


def test_the_tracked_list_holds_whole_rows():
    data = json.loads(art.REGISTRY.read_text(encoding="utf-8"))
    for did, row in data["places"].items():
        assert set(row) & {"article", "hero"}, did
        assert row.get("article") is None or art.pair_of(row["article"]), did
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
    reg = lists(tmp_path, True, {"a": {"article": EN + "Lagos,_Portugal"}, "b": {"article": None}, "c": {"hero": None}})
    assert hp.article_of("a", dest, {}, reg) == EN + "Lagos,_Portugal"
    assert hp.article_of("b", dest, {}, reg) is None                    # no article: not measured, never another's
    assert hp.article_of("c", dest, {}, reg) == EN + "Lagos"
    commons = {**LAGOS, "image": {"page": "https://commons.wikimedia.org/wiki/File:X.jpg"}}
    assert hp.article_of("d", commons, {"d": {"url": EN + "Y"}}, reg) == EN + "Y"
    assert hp.article_of("CGN", dest, {}, reg) == hp.FAME_ARTICLE_OVERRIDES["CGN"]


# ── the hero audit ──────────────────────────────────────────────────────────

@pytest.fixture
def finder(monkeypatch):
    """best_replacement with every finder stubbed: what does it ask for?"""
    asked = {"views": [], "leads": [], "near": 0}
    monkeypatch.setattr(audit, "view_candidates", lambda city: asked["views"].append(city) or [])
    monkeypatch.setattr(audit, "lead_image", lambda lang, t: asked["leads"].append(t))
    monkeypatch.setattr(audit, "article_images", lambda url, city: [])
    monkeypatch.setattr(audit, "geosearch_images", lambda *a, **k: asked.update(near=asked["near"] + 1) or [])
    monkeypatch.setattr(audit, "_rank_and_pick", lambda ordered, d, cache, exclude=(): None)
    monkeypatch.setattr(audit.ART.about, "__defaults__", (World(),))
    return asked


def test_the_audit_reads_only_articles_about_the_place(finder):
    audit.best_replacement({**LAGOS, "iso2": "PT", "image": {"page": EN + "Lagos,_Portugal"}}, {})
    assert set(finder["leads"]) == {"Lagos, Portugal"} and finder["views"] == []       # "Views of Lagos" is Nigeria


def test_the_audit_goes_by_coordinate_when_no_article_is_right(finder):
    audit.best_replacement({**LAGOS, "image": {"page": EN + "Lagos"}}, {})
    assert finder["leads"] == [] and finder["views"] == [] and finder["near"] == 1


def test_the_audit_follows_a_decided_article(finder):
    audit.best_replacement({**LAGOS, "image": None}, {}, row={"article": EN + "Lagos,_Portugal"})
    assert set(finder["leads"]) == {"Lagos, Portugal"}


def test_the_audit_leaves_a_decided_photo_alone_and_stops_at_a_refusal(monkeypatch, tmp_path):
    reg = lists(tmp_path, True, {"a": {"hero": None}})
    monkeypatch.setattr(audit.ART, "registry", lambda: reg)
    monkeypatch.setattr(audit, "load_json", lambda *a, **k: {})
    seen = []

    def replacement(d, meta, coords_only=False, row=None):
        seen.append(d["city"])
        if d["city"] == "c":
            raise audit.ART.Refused("429")
    monkeypatch.setattr(audit, "best_replacement", replacement)
    dests = {k: {"city": k} for k in "abcd"}
    report = audit.fix(dests, {"flagged": [], "missing": list("abcd"), "counts": {}}, dry_run=True)
    assert seen == ["b", "c"] and report["unfixed"] == ["b"]


# ── the line without network ────────────────────────────────────────────────

def test_one_article_for_two_places_far_apart_is_counted():
    sys.path.insert(0, str(ROOT / "scripts" / "quality"))
    import engine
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
