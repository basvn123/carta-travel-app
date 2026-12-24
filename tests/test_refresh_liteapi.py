"""LiteAPI as a source of the rolling refresh, and its trial, on made-up answers in the
documented shape. Nothing here uses the network: every test hands in its own fetch.
    python -m pytest tests/test_refresh_liteapi.py -q
"""

import json
import sys
import urllib.error
from collections import Counter
from datetime import date
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts" / "quality"))

import liteapi_trial as T  # noqa: E402

from pipeline.refresh import run  # noqa: E402
from pipeline.refresh.engine import Engine  # noqa: E402
from pipeline.refresh.sources import BLOCKED, FAILED, NONE, ODD, PRICES, question_from  # noqa: E402
from pipeline.refresh.sources import liteapi as L  # noqa: E402
from pipeline.refresh.state import State  # noqa: E402

CONFIG = json.loads((ROOT / "continent-app" / "config" / "refresh.json").read_text(encoding="utf-8"))
KEY = "sand_not-a-real-key-123"
HERE = (47.0, 19.0)
TYPES = [{"id": 11, "name": "Hotels"}, {"id": 12, "name": "Hostels"}, {"id": 13, "name": "Apartments"},
         {"id": 14, "name": "Guest Houses"}, {"id": 15, "name": "Treehouse"}]
ALL = L.question("BUD", "2027-05-12", "all", HERE)
DORM = L.question("BUD", "2027-05-12", "dorm", HERE)


@pytest.fixture(autouse=True)
def key(monkeypatch):
    monkeypatch.setenv(L.KEY_ENV, KEY)


def rate(amount, room="Standard Double Room", taxes=None, currency="EUR", adults=2):
    return {"name": room, "maxOccupancy": 2, "adultCount": adults, "boardType": "RO",
            "retailRate": {"total": [{"amount": amount, "currency": currency}],
                           "suggestedSellingPrice": [{"amount": amount + 30, "currency": currency}],
                           "taxesAndFees": taxes}}


def tax(amount, included, currency="EUR"):
    return {"included": included, "description": "City tax", "amount": amount, "currency": currency}


def hotel(key, *rates):
    return {"hotelId": key, "roomTypes": [{"name": rates[0]["name"], "rates": list(rates)}]}


def fact(key, type_id, stars=0, lat=HERE[0]):
    return {"id": key, "name": f"House {key}", "hotelTypeId": type_id, "stars": stars, "latitude": lat, "longitude": HERE[1]}


class Api:
    """Answers the three paths and remembers what it was asked."""

    def __init__(self, hotels=(), rates=(), types=TYPES, **other):
        self.said = {"/data/hotelTypes": {"data": types}, "/data/hotels": {"data": list(hotels)},
                     "/hotels/rates": {"data": list(rates), "guestLevel": 0, "sandbox": True}}
        self.said.update({"/" + k.replace("_", "/"): v for k, v in other.items()})
        self.asked = []

    def __call__(self, request):
        path = urlsplit(request.full_url).path.removeprefix("/v3.0")
        self.asked.append((path, request))
        said = self.said[path]
        if callable(said):
            said = said(request)
        if isinstance(said, Exception):
            raise said
        status, body = said if isinstance(said, tuple) else (200, said)
        return status, body if isinstance(body, bytes) else json.dumps(body).encode()

    def paths(self):
        return [p for p, _ in self.asked]


def ask(q=ALL, **api):
    api = Api(**api)
    source = L.LiteApi(CONFIG, api)
    return source.ask(q), source, api


def tiers(answer):
    return {(r["hotel"], r["tier"]): r["price"] for r in answer.rows}


# ------------------------------------------------------- one good answer --- #

def test_the_cheapest_total_with_the_taxes_on_top():
    answer, source, api = ask(hotels=[fact("a", 11, 3)], rates=[hotel(
        "a", rate(90, taxes=[tax(4, True), tax(6.5, False)]), rate(95), rate(80, currency="USD"),
        rate(70, taxes=[tax(5, False, "HUF")]), rate(60, taxes=[{"description": "Tax"}]), rate(50, adults=1))])
    # 90 + 6.5 is dearer than 95; dollars, a tax in forint, a silent tax and one adult do not count.
    assert answer.status == PRICES and tiers(answer) == {("a", "hotel3"): 95}
    assert tiers(ask(hotels=[fact("a", 11, 3)], rates=[hotel("a", rate(90, taxes=[tax(4, False)]))])[0]) == {("a", "hotel3"): 94}
    assert source.seen["sandbox"] is True and "sandbox True" in answer.note


def test_one_search_a_question_and_the_lists_once():
    answer, source, api = ask(hotels=[fact("a", 11, 3)], rates=[hotel("a", rate(90))])
    assert api.paths() == ["/data/hotelTypes", "/data/hotels", "/hotels/rates"] and ALL.pages == 3
    source.ask(L.question("BUD", "2027-08-11", "all", HERE))
    assert api.paths()[3:] == ["/hotels/rates"]
    body = json.loads(api.asked[2][1].data)
    assert body["checkin"] == "2027-05-12" and body["checkout"] == "2027-05-13" and body["currency"] == "EUR"
    assert body["occupancies"] == [{"adults": 2, "children": []}] and body["radius"] == 10000 and "hotelTypeIds" not in body
    assert parse_qs(urlsplit(api.asked[1][1].full_url).query)["radius"] == ["10000"]


def test_stars_and_types_to_our_tiers(capsys):
    hotels = [fact(f"h{s}", 11, s) for s in (0, 1, 2, 3, 4, 5, 3.5)]
    hotels += [fact("flat", 13, 4), fact("guest", 14, 3), fact("tree", 15, 3), fact("none", None, 3)]
    rates = [hotel(h["id"], rate(100)) for h in hotels] + [hotel("stranger", rate(100))]
    answer, source, _ = ask(hotels=hotels, rates=rates)
    assert set(tiers(answer)) == {("h2", "hotel2"), ("h3", "hotel3"), ("h4", "hotel4"), ("h5", "hotel5"), ("flat", "home")}
    assert source.seen["left_out"] == {"type not known": 3, "in no stay type of ours": 4}
    assert "Treehouse" in capsys.readouterr().out


def test_a_hostel_needs_a_room_name_that_says_so():
    names = {"p1": "Private Double", "p2": "Twin Room with Shared Bathroom", "bed": "Bed in 6-Bed Dormitory Room",
             "bath": "Bed in Mixed Dorm with Private Bathroom", "vague": "Standard", "suite": "Private Bathroom Standard"}
    hotels = [fact(k, 12, 3) for k in names]
    rates = [hotel(k, rate(40, room=n)) for k, n in names.items()]
    assert set(tiers(ask(hotels=hotels, rates=rates)[0])) == {("p1", "private"), ("p2", "private")}
    rates = [hotel(k, rate(20, room=n, adults=1)) for k, n in names.items()]
    answer, _, api = ask(DORM, hotels=hotels, rates=rates)
    assert set(tiers(answer)) == {("bed", "dorm"), ("bath", "dorm")}
    body = json.loads(api.asked[-1][1].data)
    assert body["hotelTypeIds"] == [12] and body["occupancies"][0]["adults"] == 1


def test_far_hotels_go_by_the_rule_of_booking():
    # 0.1 degree of latitude is 11.1 km: over 10, under 25.
    near = [fact(f"n{i}", 11, 3) for i in range(5)]
    far, gone = fact("far", 11, 3, HERE[0] + 0.1), fact("gone", 11, 3, HERE[0] + 0.3)

    def kept(hotels):
        return {k for k, _ in tiers(ask(hotels=hotels, rates=[hotel(h["id"], rate(90)) for h in hotels])[0])}
    assert kept([*near, far, gone]) == {h["id"] for h in near}
    assert kept([near[0], far, gone]) == {"n0", "far"}
    assert kept([near[0], fact("x", 11, 3, None)]) == {"n0"}


# ---------------------------------------------------- everything else --- #

def test_none_only_when_the_answer_is_well_formed():
    assert ask()[0].status == NONE
    for said in ({}, {"data": None}, [], b"", b"<html>", {"data": [], "error": {"code": 5, "message": "x"}},
                 {"data": [{"hotelId": "a"}]}, {"data": ["a"]}, (204, b""), (302, b""), (404, {"error": {"code": 1, "message": "x"}}),
                 (400, {"error": {"code": 4000, "message": "bad radius"}}), (500, {"error": "oops"})):
        assert ask(hotels=[fact("a", 11, 3)], hotels_rates=said)[0].status == ODD, said
    # Hotels, but none we can place: odd, not none.
    assert ask(hotels=[fact("a", 15, 3)], rates=[hotel("a", rate(90))])[0].status == ODD
    assert ask(types=[])[0].status == ODD
    assert ask(DORM, types=TYPES[:1])[0].status == ODD


@pytest.mark.parametrize("path", ["data_hotelTypes", "data_hotels", "hotels_rates"])
def test_a_block_a_refused_key_and_a_dropped_network(path):
    for status in (403, 429):
        answer = ask(**{path: (status, {"error": {"code": status, "message": f"no {KEY} here"}})})[0]
        assert answer.status == BLOCKED and KEY not in answer.note and "<key>" in answer.note
    with pytest.raises(SystemExit, match="the key is refused") as e:
        ask(**{path: (401, {"error": {"code": 401, "message": KEY}})})
    assert KEY not in str(e.value)
    answer = ask(**{path: urllib.error.URLError(f"timed out {KEY}")})[0]
    assert answer.status == FAILED and KEY not in answer.note


def test_the_key_goes_into_one_header_only(monkeypatch, capsys):
    answer, source, api = ask(hotels=[fact("a", 11, 3)], rates=[hotel("a", rate(90))])
    for _, request in api.asked:
        assert request.headers["X-api-key"] == KEY
        assert KEY not in request.full_url and KEY.encode() not in (request.data or b"")
        assert request.headers["User-agent"] == "hotel-rates-client/1.0"
    out = capsys.readouterr()
    assert KEY not in out.out + out.err + answer.note + repr(vars(source)) + repr(answer.rows)
    monkeypatch.setenv(L.KEY_ENV, "bad\nkey")
    with pytest.raises(SystemExit) as e:
        source.ask(ALL)
    assert "bad" not in str(e.value)
    monkeypatch.delenv(L.KEY_ENV)
    with pytest.raises(SystemExit, match="LITEAPI_KEY is not set"):
        source.ask(ALL)


def test_a_redirect_is_not_followed():
    # urllib would carry the key to the new address.
    assert L._NoRedirect().redirect_request(None, None, 302, "", {}, "https://elsewhere.example") is None


def test_nothing_is_kept_without_permission(tmp_path):
    config = json.loads(json.dumps(CONFIG))
    assert config["sources"]["liteapi"]["may_store"] is False
    api = Api(hotels=[fact("a", 11, 3)], rates=[hotel("a", rate(90))])
    source = L.LiteApi(config, api)
    with pytest.raises(RuntimeError, match="may_store is false"):
        source.store(ALL, source.ask(ALL))
    # Through the engine too: a failed page without its price.
    state = State(tmp_path / "refresh.sqlite")
    Engine(source, state, config, clock=lambda: 1_800_000_000, sleep=lambda s: None, log=lambda t: None).run([ALL], gap=True)
    last = state.last(ALL.id)
    assert last["status"] == FAILED and "may_store is false" in last["note"]
    assert last["price"] is None and state.rows(ALL.id) == (None, None)
    state.close()


def test_the_refresh_command_keeps_it_on_hold_but_plans(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(L.LiteApi, "ask", lambda *a: pytest.fail("asked"))
    monkeypatch.setattr(run, "load_places", lambda: [{"id": "BUD", "lat": 47.0, "lon": 19.0, "class": "metro"}])
    base = ["--source", "liteapi", "--state", str(tmp_path / "r.sqlite")]
    with pytest.raises(SystemExit, match="on hold: no key yet"):
        run.main(base)
    monkeypatch.delenv(L.KEY_ENV)
    assert run.main([*base, "--plan"]) == 0
    out = capsys.readouterr().out
    assert "beds.liteapi.dorm" in out and "120 pages a day" in out and "nothing was asked" in out


def test_the_questions_of_a_place():
    source = L.LiteApi(CONFIG, Api())
    town = source.questions({"id": "x", "lat": 47, "lon": 19, "cls": "town"})
    assert Counter(q.kind for q in town) == {"beds.liteapi.all": 6, "beds.liteapi.dorm": 1}
    assert {q.params["radius_km"] for q in town} == {25.0}
    assert source.questions({"id": "x", "lat": 47, "lon": 19, "class": "metro"})[0].params["radius_km"] == 10.0
    assert question_from(town[0].as_dict()) == town[0]


# ------------------------------------------------------------ the trial --- #

TODAY = date(2026, 12, 25)
TOWN = {"lat": 47.0, "lon": 19.0, "cls": "metro"}


def test_the_plan_asks_nothing_and_stays_under_the_cap(monkeypatch, capsys):
    monkeypatch.delenv(L.KEY_ENV)
    assert T.main(["--plan"], fetch=lambda r: pytest.fail("asked"), today=TODAY) == 0
    out = capsys.readouterr().out
    asks = T.plan(T.scorer(), TODAY)
    n = T.requests_of(asks)
    assert f"{n} requests" in out and "2027-05-12, 2027-07-14, 2027-08-11" in out
    assert 100 < n <= T.MAX_REQUESTS and n == 1 + len({a[0] for a in asks}) + sum(len(a[2]) for a in asks)


def test_the_nights_are_those_of_the_quotes():
    assert T.night(5, TODAY) == "2027-05-12" and T.night(8, TODAY) == "2027-08-11"
    assert T.night(5, date(2027, 5, 12)) == "2028-05-10"
    needs = [{"id": "A", "measure": "bed-double", "tier": "hotel3", "months": [7]},
             {"id": "A", "measure": "bed-dorm", "tier": "dorm", "months": None}]
    assert T.plan(needs, TODAY) == [("A", "all", ["2027-07-14"]), ("A", "dorm", ["2027-05-12", "2027-08-11"])]


def test_the_figure_of_a_town():
    may = {"price": 80, "low": 70, "high": 90, "n": 9}
    aug = {"price": 120, "low": 90, "high": 150, "n": 4}
    assert T.figure({"m": may, "a": aug}, ["m", "a"]) == {"median": 100, "q1": 80, "q3": 120, "n": 4}
    assert T.figure({"m": may}, ["m", "a"])["median"] is None                 # half of the nights
    # Two hotels: their median would be the price of a hotel.
    assert T.figure({"m": {**may, "n": 2}}, ["m"]) == {"median": None, "q1": None, "q3": None, "n": 2}


def whole_trial(tmp_path, monkeypatch, api, *args):
    # A few metres apart: the hotels of a town are looked up once for each point.
    monkeypatch.setattr(T, "load_destinations", lambda: [
        {**TOWN, "id": n["id"], "lat": 47 + i / 1e4} for i, n in enumerate(T.scorer())])
    slept = []
    out = tmp_path / "trial.json"
    code = T.main(["--out", str(out), *args], fetch=api, sleep=slept.append, today=TODAY)
    return code, json.loads(out.read_text(encoding="utf-8")), slept


def full_api():
    """Every town: three 3-star hotels at 90, 100 and 110, three hostels at 20."""
    def rates(request):
        if json.loads(request.data)["occupancies"][0]["adults"] == 1:
            return {"data": [hotel(f"s{i}", rate(20, "Bed in Dorm", adults=1)) for i in range(3)], "sandbox": True}
        return {"data": [hotel(f"h{i}", rate(90 + 10 * i)) for i in range(3)], "sandbox": True}
    return Api(hotels=[fact(f"h{i}", 11, 3) for i in range(3)] + [fact(f"s{i}", 12) for i in range(3)], hotels_rates=rates)


def test_the_trial_scores_by_the_golden_rule(tmp_path, monkeypatch, capsys):
    api = full_api()
    code, kept, slept = whole_trial(tmp_path, monkeypatch, api)
    out = capsys.readouterr().out
    asks = T.plan(T.scorer(), TODAY)
    assert code == 0 and kept["stopped"] is None and kept["requests"] == len(api.asked) == T.requests_of(asks)
    assert len(slept) == len(api.asked) - 1 and all(2 <= s <= 4 for s in slept)
    # The same rows by hand (evals/golden/prices/GUIDE.md, Tolerances): the quote's range,
    # never narrower than 25% either side, and that band alone when an end is missing.
    rows = json.loads((ROOT / "evals/golden/prices/set.json").read_text(encoding="utf-8"))["rows"]
    dorms = [r["expect"] for r in rows if r["input"]["measure"] == "bed-dorm"]

    def right(e, price=20):
        low, high = e["typical"] * 0.75, e["typical"] * 1.25
        if e["low"] is not None and e["high"] is not None and e["low"] != e["high"]:
            low, high = min(low, e["low"]), max(high, e["high"])
        return low <= price <= high
    hits = sum(map(right, dorms))
    assert f"bed-dorm: n {len(dorms)}, 0 without a price" in out
    assert f"in the reference range {100 * hits / len(dorms):.1f}% (95%: " in out
    gaps = sorted(abs(20 - e["typical"]) / e["typical"] for e in dorms)
    signed = sorted(20 / e["typical"] - 1 for e in dorms)
    middle = len(dorms) // 2
    assert len(dorms) % 2 and f"median gap {100 * gaps[middle]:.1f}% (95%: " in out
    assert f"bias {100 * signed[middle]:+.1f}% (95%: " in out and "n/a" not in out
    # A private room is quoted for one town and this API has none: missing, not the hotel's price.
    assert "bed-double: n 33, 2 without a price" in out
    assert "hotel4   0 of 35, 0.0%" in out and "hotel3   35 of 35, 100.0%" in out
    assert "answers say so. Whether sandbox prices are real is not documented." in out
    assert kept["towns"]["BUD"]["hotel3"] == {"nights": ["2027-07-14"], "median": 100, "q1": 95, "q3": 105, "n": 3}
    text = json.dumps(kept)
    assert '"h0"' not in text and "House" not in text and KEY not in text + out


def test_the_trial_stops_at_once(tmp_path, monkeypatch, capsys):
    blocked = full_api()
    blocked.said["/hotels/rates"] = (429, {"error": {"code": 429, "message": "slow down"}})
    code, kept, _ = whole_trial(tmp_path, monkeypatch, blocked)
    assert code == 1 and len(blocked.asked) == 3 and kept["towns"] == {} and "429" in kept["stopped"]

    refused = Api(data_hotelTypes=(401, {"error": {"code": 401, "message": KEY}}))
    code, kept, _ = whole_trial(tmp_path, monkeypatch, refused)
    assert code == 1 and len(refused.asked) == 1 and "the key is refused" in kept["stopped"]

    code, kept, _ = whole_trial(tmp_path, monkeypatch, Api(hotels_rates=(400, {"error": {"code": 4, "message": "x"}})))
    assert code == 1 and "6 answers in a row" in kept["stopped"]
    assert KEY not in json.dumps(kept) + capsys.readouterr().out


def test_the_trial_never_passes_its_cap(tmp_path, monkeypatch, capsys):
    api = full_api()
    code, kept, _ = whole_trial(tmp_path, monkeypatch, api, "--max-requests", "20")
    assert code == 1 and len(api.asked) == kept["requests"] == 20 and "the cap" in kept["stopped"]
    # What was finished is still scored; a town cut off half way is not a town without a price.
    assert kept["towns"] and all(t["hotel3"]["n"] == 3 for t in kept["towns"].values() if "hotel3" in t)
    assert "all: n " in capsys.readouterr().out


def test_the_medians_may_not_land_in_git(tmp_path):
    for bad in (ROOT / "docs" / "x.json", ROOT / ".work" / "x.json", ROOT / ".work" / "run" / "report.md"):
        with pytest.raises(SystemExit, match="inside the repo"):
            T.checked_out(bad)
    assert T.checked_out(tmp_path / "x.json") == (tmp_path / "x.json").resolve()
