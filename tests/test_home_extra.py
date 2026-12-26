"""D10: a home for two from outside the scrape stands only where the scrape found neither a home nor a hotel."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline" / "stays"))
# Three folders carry a `common.py`. In a full run another one can already sit in
# sys.modules, so it steps aside for these imports and comes back after them.
_other = sys.modules.pop("common", None)
import apply_stays  # noqa: E402
import home_extra  # noqa: E402
import home_guess  # noqa: E402
if _other is not None:
    sys.modules["common"] = _other

DESTS = [{"id": i, "iso2": "GB"} for i in ("home", "hotel", "dorm", "none", "LHR", "LGW")]


def rec(place, beds):
    return {**home_extra._empty(place), "beds": beds, "q": "measured", "captured": "2026-12-20",
            "month": {k: [round(v * (1.5 if m == 7 else 1)) for m in range(12)] for k, v in beds.items() if k != "bnb_home"}}


def records():
    return {"home": rec("home", {"bnb_home": {"2": 90}}), "hotel": rec("hotel", {"hotel3": 100}),
            "dorm": rec("dorm", {"dorm": 30, "private": 80})}


def test_only_where_no_home_and_no_hotel_was_found():
    made = records()
    done = home_extra.add(made, DESTS, sources=[("one", dict.fromkeys(["home", "hotel", "dorm", "none", "gone"], 120), {})])
    assert done == {"one": ["dorm", "none"]}
    assert "guess" not in made["home"] and "guess" not in made["hotel"] and "gone" not in made
    assert made["none"]["beds"] == {} and made["none"]["month"] == {} and made["none"]["src"] == {}
    assert made["none"]["guess"]["bnb_home"] == {"eur": 120, "month": [120] * 12}
    # The season of the place's own beds.
    assert made["dorm"]["guess"]["bnb_home"]["month"][7] > made["dorm"]["guess"]["bnb_home"]["month"][1]


def test_the_first_source_speaks_and_a_city_with_more_airports_shares_it():
    made = records()
    done = home_extra.add(made, DESTS, cities=[["LHR", "LGW"]], sources=[
        ("airbnb", {"LHR": 200}, {"from": "airbnb", "charges": "out"}), ("model", {"LGW": 90, "none": 70}, {})])
    assert done == {"airbnb": ["LHR", "LGW"], "model": ["none"]}
    assert made["LGW"]["guess"]["bnb_home"] == {"eur": 200, "month": [200] * 12, "from": "airbnb", "charges": "out"}
    assert apply_stays.compact(made["LGW"])["guess_from"] == {"bnb_home": "airbnb"}
    block = apply_stays.compact(made["none"])
    assert block["guess"] == {"bnb_home": 70} and block["beds"] == {} and "guess_from" not in block


def test_a_place_without_anything_still_has_no_block():
    assert apply_stays.compact(home_extra._empty("none")) is None


def test_the_airbnb_list_is_the_one_the_decision_names():
    """0021: 22 places, each with its source and the mark that cleaning and service come on top."""
    got = {name: (prices, carries) for name, prices, carries in home_extra.load()}
    prices, carries = got["airbnb"]
    assert len(prices) == 22 and carries == {"from": "airbnb", "charges": "out"}
    assert all(isinstance(v, int) and 30 <= v <= 300 for v in prices.values())
    assert {"LHR", "CDG", "FCO", "MXP", "VCE", "ARN", "OSL"} <= set(prices)


def test_estimates_go_only_where_the_model_passed_and_nothing_else_stands():
    d = {"lat": 50.0, "lon": 5.0, "place": {"class": "town"}}
    ds = {cc: {**d, "iso2": cc} for cc in ("GB", "IT", "DE", "ES", "FR", "PT", "CH", "GR", "HR", "SE", "RO")}
    ds.update(area={**d, "iso2": "GB", "place": {"class": "area"}}, hotel={**d, "iso2": "GB"}, airbnb={**d, "iso2": "IT"}, room={**d, "iso2": "IT"})
    recs = {"hotel": {"beds": {"hotel4": 90}}, "airbnb": {"beds": {}, "guess": {"bnb_home": {"eur": 90, "from": "airbnb"}}},
            "room": {"beds": {"private": 50}, "guess": {"bnb_home": {"eur": 70}}}}
    assert home_guess.wanted(ds, recs) == ["DE", "GB", "IT", "room"]
    price = {"GB": {"beds": {"bnb_home": {"2": 90}}, "src": {"bnb_home": {"n": 8}}},
             "IT": {"beds": {"bnb_home": {"2": 90}}, "src": {"bnb_home": {"n": 7}}}, "gone": {"beds": {}}}
    assert home_guess.learn_from(ds, price) == {"GB": 90}, "a price on few homes teaches nothing"


def test_the_list_of_estimates_keeps_to_its_countries():
    got = {name: (prices, carries) for name, prices, carries in home_extra.load()}
    prices, carries = got["model"]
    assert carries == {} and len(prices) > 100
    assert not set(prices) & set(got["airbnb"][0])
    assert all(isinstance(v, int) and 30 <= v <= 300 for v in prices.values())
    assert not home_guess.GIVEN & {"ES", "FR", "PT", "CH", "GR", "HR", "SE", "RO"}
