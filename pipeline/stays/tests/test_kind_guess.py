"""The estimate for a star class that was seen but whose price was thrown out (D10): narrow, and never a price we found."""
import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import apply_stays as A  # noqa: E402
import build_stays as B  # noqa: E402
import kind_guess as K  # noqa: E402
from bed_rules import bed_stats, clean_many, country_medians  # noqa: E402


def town(**beds):
    return {"beds": dict(beds), "month": {t: [round(v * m) for m in [.8] * 6 + [1.2] * 6] for t, v in beds.items()},
            "src": {t: {"q": "measured", "n": 10} for t in beds}, "q": "measured"}


def country(n=10):
    return {f"t{i}": town(hotel2=60 + i, hotel3=90 + 1.5 * i, hotel4=120 + 2 * i) for i in range(n)}


def run(records, seen):
    cc = {i: "XX" for i in records}
    done = K.add(records, seen, cc, country_medians({i: r["beds"] for i, r in records.items()}, cc))
    return done, cc


def test_it_is_on():
    assert B.KIND_GUESS is True


def test_a_seen_class_gets_the_price_its_other_kinds_point_to():
    recs = {**country(), "new": town(hotel2=80, hotel4=160)}
    done, cc = run(recs, {"new": {"hotel3"}})
    assert done == [("new", "hotel3", 120)]
    assert recs["new"]["guess"] == {"hotel3": {"eur": 120, "month": [96] * 6 + [144] * 6, "err": K.ERR["hotel3"]}}
    again, dropped = clean_many(copy.deepcopy(recs), cc)        # the same rules run again when the build goes live
    assert not dropped and again == recs


def test_a_guess_never_counts_as_a_price():
    recs = {**country(), "new": town(hotel2=80, hotel4=160)}
    before = copy.deepcopy(recs)
    _, cc = run(recs, {"new": {"hotel3"}})
    assert {k: v for k, v in recs["new"].items() if k != "guess"} == before["new"]
    assert B.coverage(recs) == B.coverage(before)
    assert B.summarise(recs, cc) == B.summarise(before, cc)
    assert B.bed_value(recs["new"], "hotel3") is None

    def master(records):
        data = {"destinations": {i: {"iso2": "XX"} for i in records}}
        A.apply_build(data, copy.deepcopy(records), {"built": "t"})
        return data

    with_guess, without = master(recs), master(before)
    assert with_guess["destinations"]["new"]["accommodation"].pop("guess") == {"hotel3": 120}
    assert with_guess == without
    assert bed_stats(with_guess["destinations"]) == bed_stats(without["destinations"])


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
    recs = {**country(), "one": town(hotel2=80, hotel4=160), "two": town(hotel2=70)}
    run(recs, {"one": {"hotel3"}})
    alone = {**country(), "two": town(hotel2=70)}
    assert run(recs, {"two": {"hotel3"}})[0] == run(alone, {"two": {"hotel3"}})[0] != []
