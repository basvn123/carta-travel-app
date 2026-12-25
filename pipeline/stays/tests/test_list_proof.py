"""Does a bed list stand in its place (D10)? One test per rule of list_proof.py, and what the build does with the word.

Run:  python -m pytest pipeline/stays/tests -q
"""

import sys
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import apply_stays as A  # noqa: E402
import build_stays as B  # noqa: E402
import list_proof as P  # noqa: E402

# Towns with their real spots; the hotels are made up.
TOWNS = {"Cervo": (43.93, 8.11), "Diano Marina": (43.91, 8.08), "Andora": (43.95, 8.14), "Imperia": (43.89, 8.03),
         "Porto Cervo": (41.13, 9.53), "Arzachena": (41.08, 9.39), "Cannigione": (41.11, 9.44), "Olbia": (40.92, 9.50),
         "Quercianella": (43.46, 10.37), "Ladispoli": (41.95, 12.07)}


def dest(i, city, at, cls="village", **more):
    return {"id": i, "iso2": "IT", "city": city, "lat": at[0], "lon": at[1], "cls": cls, "pop": 1000, "tier": "gem", **more}


def prove(lists, dests, towns=TOWNS, sights=()):
    names = P.Names({k for ks in lists.values() for k in ks})
    for name, at in (towns.items() if isinstance(towns, dict) else towns):
        names.add("IT", name, *at)
    for name, at in sights:
        names.add("IT", name, *at, sight=True)
    return P.prove(lists, dests, names)


def slugs(*names, each=1, cc="it"):
    return {f"{cc}/casa-{chr(97 + n)}-{name}" for name in names for n in range(each)}


CERVO = dest("cervo", "Cervo", TOWNS["Cervo"])


def test_a_namesake_is_wrong_and_the_proof_says_where_the_list_stands():
    # The real case: the village in Liguria got the villas of Porto Cervo, some of them written in one word.
    got = prove({"cervo": slugs("portocervo", "porto-cervo", each=3) | {"it/villa-arzachena", "it/la-casa-al-mare-cannigione"}},
                [CERVO])["cervo"]
    assert got["word"] == P.WRONG and got["near"] == 0 and got["far"] == 8
    assert 320 < got["km"] < 345 and "porto cervo" in got["far_names"]


def test_a_name_inside_another_name_proves_nothing():
    # "Cervo" could be either town. Eight hotels that say only that leave the list unchecked.
    assert prove({"cervo": slugs("cervo", each=8)}, [CERVO])["cervo"]["word"] == P.UNCHECKED
    # A word around it changes nothing.
    got = prove({"cervo": slugs("castello-di-cervo", each=8)}, [CERVO], sights=[("Castello di Cervo", (43.93, 8.11))])
    assert got["cervo"]["word"] == P.UNCHECKED
    # The villages around it settle it: then the name leaves two places, and three hotels say which.
    got = prove({"cervo": slugs("cervo", each=8) | {"it/casa-diano-marina", "it/blu-andora", "it/imperia-mare"}}, [CERVO])
    assert got["cervo"]["word"] == P.RIGHT


def test_a_name_that_only_this_place_has_is_evidence():
    d = dest("q", "Quercianella", TOWNS["Quercianella"])
    assert prove({"q": slugs("quercianella", each=6) | slugs("mare", each=20)}, [d])["q"]["word"] == P.RIGHT
    # Two hotels of twenty are not enough, however rare the name.
    assert prove({"q": slugs("quercianella", each=2) | slugs("mare", each=18)}, [d])["q"]["word"] == P.UNCHECKED


def test_a_region_may_have_a_wide_list_and_a_village_may_not():
    # Five hotels 50 to 60 km away on one side, two here: the nearest beds of a wild area, or another town's list.
    towns = [("Quellavalle", (45.0, 9.0)), ("Fontanabuona", (45.5, 9.0)), ("Bosconero", (45.5, 9.1)), ("Lagopiatto", (45.5, 8.9))]
    lists = {"x": slugs("fontanabuona", "bosconero", "lagopiatto", each=3) | slugs("quellavalle", each=2)}
    at = (45.0, 9.0)
    assert prove(lists, [dest("x", "Montagna", at, cls="area")], towns)["x"]["word"] == P.UNCHECKED
    assert prove(lists, [dest("x", "Montagna", at, tier="airport")], towns)["x"]["word"] == P.UNCHECKED
    assert prove(lists, [dest("x", "Montagna", at)], towns)["x"]["word"] == P.WRONG
    # With enough beds of its own the spread does not count against it.
    lists = {"x": lists["x"] | slugs("quellavalle", each=7)}
    assert prove(lists, [dest("x", "Montagna", at, cls="area")], towns)["x"]["word"] == P.RIGHT


def test_a_common_word_is_no_name():
    # Sole is a hamlet next door, and a word on hotels in the whole country: the other lists show that.
    towns = [("Sole", (43.93, 8.11)), *TOWNS.items()]
    far = {f"t{n}": slugs("sole") | slugs("mare", each=5) for n in range(8)}
    dests = [CERVO] + [dest(i, "Town", (41.0 + n / 10, 14.0)) for n, i in enumerate(far)]
    assert prove({"cervo": slugs("sole", each=8)}, dests, towns)["cervo"]["word"] == P.RIGHT
    assert prove({"cervo": slugs("sole", each=8), **far}, dests, towns)["cervo"]["word"] == P.UNCHECKED


def test_a_list_without_a_single_name_is_unchecked():
    got = prove({"cervo": {"it/sunset-suites", "it/la-terrazza-blu"}}, [CERVO])["cervo"]
    assert got["word"] == P.UNCHECKED and "0 of 2" in got["why"]


def test_a_proven_neighbour_vouches_for_the_hotels_it_lists_too():
    shared = {f"it/hotel-nr-{c}" for c in "abcdefgh"}
    lists = {"cervo": shared, "diano": shared | slugs("diano-marina", each=6)}
    dests = [CERVO, dest("diano", "Diano Marina", TOWNS["Diano Marina"])]
    got = prove(lists, dests)
    assert got["cervo"]["word"] == P.RIGHT and got["cervo"]["names"] == ["also Diano Marina"]
    # A neighbour that did not prove its own place vouches for nobody.
    assert prove({**lists, "diano": shared}, dests)["cervo"]["word"] == P.UNCHECKED
    # Nor does one with the same name: the same word brings the same mistake.
    twin = [CERVO, dest("diano", "Cervo", TOWNS["Diano Marina"])]
    assert prove(lists, twin)["cervo"]["word"] == P.UNCHECKED


def test_hotels_across_the_border_do_not_prove_a_place():
    # Kastellorizo: 64 of its 75 hotels are in Kas, over the water in Turkey.
    lists = {"cervo": slugs("diano-marina", each=6) | slugs("mare", each=9, cc="fr")}
    got = prove(lists, [CERVO])["cervo"]
    assert got["word"] == P.UNCHECKED and "another country" in got["why"]


def test_without_town_names_nothing_is_built(tmp_path):
    with pytest.raises(SystemExit, match="geonames"):
        P.load_names({"it/x"}, tmp_path)


# -- what the build does with it ---------------------------------------------

DAY = date(2027, 5, 4)


def rows(i, price, n=10, src="booking", stars=3):
    hostel = src == "hostelworld"
    return [{"dest": i, "src": src, "kind": "hostel" if hostel else "hotel", "bed": "dorm" if hostel else "room",
             "adults": 1 if hostel else 2, "stars": None if hostel else stars, "key": f"{src}:it/{i}-{k}", "day": DAY,
             "price": price, "cap": DAY, "tax_included": 1, "from_or_discount": None} for k in range(n)]


def said(word):
    return {"word": word, "why": "", "n": 10, "names": [], "far_names": []}


def test_the_word_decides_the_label_and_the_loss():
    dests = [dest("x", "Cervo", TOWNS["Cervo"])]
    obs = rows("x", 100) + rows("x", 20, src="hostelworld")
    right = B.build(dests, obs, {"x": said(P.RIGHT)})["x"]
    assert right["src"]["hotel3"] == {"q": "measured", "n": 10}
    unchecked = B.build(dests, obs, {"x": said(P.UNCHECKED)})["x"]
    assert unchecked["beds"] == right["beds"], "the price stays"
    assert unchecked["src"]["hotel3"] == {"q": "modelled", "n": 10}
    assert set(A.compact(unchecked)["est"]) == {"hotel3", "dorm"}
    wrong = B.build(dests, obs, {"x": said(P.WRONG)})["x"]
    assert set(wrong["beds"]) == {"dorm"}, "Hostelworld was asked separately and keeps its beds"


def test_a_build_that_forgets_the_proof_measures_nothing():
    rec = B.build([dest("x", "Cervo", TOWNS["Cervo"])], rows("x", 100))["x"]
    assert rec["src"]["hotel3"]["q"] == "modelled"


def test_the_rows_of_a_proven_airport_count_for_its_twin():
    # Milan is one town: what Linate's proven list priced is measured for Malpensa too.
    two = [dest(i, f"Milan ({i})", (45.46, 9.19), tier="airport", iata=i) for i in ("LIN", "MXP")]
    recs = B.build(two, rows("LIN", 100), {"LIN": said(P.RIGHT)})
    assert recs["MXP"]["src"]["hotel3"]["q"] == "measured"


def around(price_x, word, near=6):
    dests = [dest("x", "Cervo", TOWNS["Cervo"])] + [dest(f"n{k}", f"N{k}", (43.9 + k / 50, 8.0)) for k in range(near)]
    obs = rows("x", price_x) + [r for k in range(near) for r in rows(f"n{k}", 100 + k)]
    proof = {"x": said(word), **{f"n{k}": said(P.RIGHT) for k in range(near)}}
    return B.build(dests, obs, proof), proof


def test_an_odd_price_takes_an_unproven_list_out_and_only_flags_a_proven_one():
    recs, proof = around(250, P.UNCHECKED)
    assert "x" not in recs and proof["x"]["word"] == P.WRONG and "price is far" in proof["x"]["why"]
    recs, proof = around(250, P.RIGHT)
    assert recs["x"]["beds"]["hotel3"] == 250 and proof["x"]["price"] == [("hotel3", 250, 102, 6)]
    assert any("price to look at" in line for line in P.summary(proof, [dest("x", "Cervo", (0, 0))] + [
        dest(f"n{k}", "N", (0, 0)) for k in range(6)]))


def test_a_price_like_the_neighbours_or_without_neighbours_raises_nothing():
    for recs, proof in (around(180, P.UNCHECKED), around(250, P.UNCHECKED, near=4)):
        assert "x" in recs and proof["x"]["word"] == P.UNCHECKED and "price" not in proof["x"]


def test_half_the_neighbours_price_is_odd_too():
    assert "x" not in around(45, P.UNCHECKED)[0]
