"""The estimate for a star class that was seen but whose price was thrown out (D10): off, and narrow."""
import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build_stays as B  # noqa: E402
import kind_guess as K  # noqa: E402
from bed_rules import clean_many, country_medians  # noqa: E402


def town(**beds):
    return {"beds": dict(beds), "month": {t: [round(v * m) for m in [.8] * 6 + [1.2] * 6] for t, v in beds.items()},
            "src": {t: {"q": "measured", "n": 10} for t in beds}, "q": "measured"}


def country(n=10):
    return {f"t{i}": town(hotel2=60 + i, hotel3=90 + 1.5 * i, hotel4=120 + 2 * i) for i in range(n)}


def run(records, seen):
    cc = {i: "XX" for i in records}
    done = K.add(records, seen, cc, country_medians({i: r["beds"] for i, r in records.items()}, cc))
    return done, cc


def test_it_is_off():
    assert B.KIND_GUESS is False


def test_a_seen_class_gets_the_price_its_other_kinds_point_to():
    recs = {**country(), "new": town(hotel2=80, hotel4=160)}
    done, cc = run(recs, {"new": {"hotel3"}})
    assert done == [("new", "hotel3", 120)]
    src = recs["new"]["src"]["hotel3"]
    assert src == {"q": "modelled", "n": 0, "guess": 1, "err": K.ERR["hotel3"]}
    assert recs["new"]["month"]["hotel3"] == [96] * 6 + [144] * 6
    again, dropped = clean_many(copy.deepcopy(recs), cc)        # the same rules run again when the build goes live
    assert not dropped and again == recs


def test_a_class_nobody_saw_stays_empty():
    recs = {**country(), "new": town(hotel2=80)}
    assert run(recs, {})[0] == []
    assert run(recs, {"new": {"hotel5"}})[0] == []
    assert set(recs["new"]["beds"]) == {"hotel2"}


def test_too_few_towns_or_nothing_to_start_from_gives_no_price():
    assert run({**country(K.PEERS_MIN - 1), "new": town(hotel2=80)}, {"new": {"hotel3"}})[0] == []
    assert run({**country(), "new": town(hotel5=400)}, {"new": {"hotel3"}})[0] == []


def test_a_guess_that_contradicts_a_price_we_trust_is_not_given():
    close = {**country(), "new": town(hotel2=80, hotel4=85)}       # two stars say 120, four stars say 64: 87, above the 85
    assert 85 < K.guess("new", close["new"], "hotel3", K.ratios(close, dict.fromkeys(close, "XX"))["XX"]) < 90
    assert run(close, {"new": {"hotel3"}})[0] == []
    dear = {**country(), "new": town(hotel4=420)}                   # 315, over three times the country's median
    assert run(dear, {"new": {"hotel3"}})[0] == []


def test_a_guess_teaches_no_other_place():
    recs = country(K.PEERS_MIN)
    for i in recs:
        recs[i]["src"]["hotel3"]["guess"] = 1
    recs["new"] = town(hotel2=80)
    assert run(recs, {"new": {"hotel3"}})[0] == []
