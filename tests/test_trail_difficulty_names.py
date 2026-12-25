"""T1092 (ROADMAP D7): trail difficulty per day of walking, and display names.

Difficulty: a flat 286 km path is long, not very hard. The rows are the
published wire of 2026-09-13 (continent-app/public/trails/NL.json and
GB.json, detail files trip/114362.json), cut to the fields each pass reads.

Names: route codes and network prefixes folded, Cyrillic and Greek
transliterated, long titles shortened, and the source name kept apart.

Pure functions only: no lab, no network.
    python -m pytest tests/test_trail_difficulty_names.py -q
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline" / "trails"))

import pytest  # noqa: E402

import attributes  # noqa: E402
import difficulty  # noqa: E402
import export_wire  # noqa: E402
import names  # noqa: E402

# Veluwe Zwerfpad (NL, id 114362): 285,992 m, 10 m of climb per km, a 112 m
# dune at its top. Shipped f.g "very_hard" (grade_parts: effort very_hard
# from the 40 km rule, terrain hard from one 26% DEM span).
VELUWE = {
    "id": 114362, "country": "NL", "distance_m": 285992,
    "ascent_m": 2888, "descent_m": 2889, "duration_min": 4752,
    "elevation": {"status": "ok", "ele_min_m": 10.4, "ele_max_m": 112.0,
                  "max_grade_pct": 26.0},
    "way_tags": {"cover": {"sac_scale": 0.011}},
}
# Thames Path (GB, id 185706): 312,680 m and 496 m of climb.
THAMES = {"id": 185706, "country": "GB", "distance_m": 312680,
          "ascent_m": 496, "descent_m": 602,
          "elevation": {"status": "ok", "ele_min_m": 0.0, "ele_max_m": 110.0,
                        "max_grade_pct": 9.0}}


def app_reads_long(grade, days):
    """The app's rule (continent-app/src/lib/trailStory.js isLongWalk)."""
    return difficulty.is_long(days) and \
        attributes.GRADE_RANK[grade] <= attributes.GRADE_RANK["moderate"]


# -- difficulty ---------------------------------------------------------------

def test_din_hours_match_the_stored_duration():
    # One formula: difficulty.py and elevation.py's duration_min agree.
    # elevation.py needs rasterio, so its formula is read as text here.
    src = (ROOT / "pipeline" / "trails" / "elevation.py").read_text("utf-8")
    for needle in ("dist_km / 4.0", "ascent_m / 300.0", "descent_m / 500.0",
                   "max(horiz, vert) + min(horiz, vert) / 2.0"):
        assert needle in src, needle
    assert (difficulty.FLAT_KMH, difficulty.UP_MH, difficulty.DOWN_MH) \
        == (4.0, 300.0, 500.0)
    # And the published Veluwe row's stored duration is what this computes.
    assert VELUWE["duration_min"] == round(difficulty.din_hours(
        285992, 2888, 2889) * 60)


def test_a_flat_286_km_path_reads_long_not_very_hard():
    row = attributes.oriented(VELUWE)
    grade, src, parts = attributes.grade_of(row)
    assert grade == "moderate"
    assert src == "derived"
    assert parts["days"] == 14
    assert parts["effort"] == "moderate"
    # One 26% span on 10 m of climb per km is no terrain grade: both DEM terms
    # must clear (D24), so the relief cap has nothing left to catch here.
    assert parts["terrain"] == "easy"
    assert "relief_capped" not in parts
    assert app_reads_long(grade, parts["days"])
    # The wire ships the days beside the grade.
    assert export_wire.days_of_trip(VELUWE) == 14


def test_the_thames_path_reads_long():
    grade, _src, parts = attributes.grade_of(attributes.oriented(THAMES))
    assert grade in ("easy", "moderate")
    assert parts["days"] >= 10
    assert app_reads_long(grade, parts["days"])


def test_length_alone_never_raises_the_grade():
    # The same climb per km at 20, 100 and 300 km: the per day grade is flat.
    grades = set()
    for km in (40, 100, 300):
        day = difficulty.day_effort({"distance_m": km * 1000,
                                     "ascent_m": km * 10, "descent_m": km * 10})
        grades.add(day["grade"])
        assert day["days"] >= 2
    assert grades == {"moderate"}


def test_a_single_day_is_graded_on_its_hours_and_climb():
    assert difficulty.day_effort({"distance_m": 6000, "ascent_m": 150,
                                  "descent_m": 150})["grade"] == "easy"
    assert difficulty.day_effort({"distance_m": 15000, "ascent_m": 600,
                                  "descent_m": 600})["grade"] == "moderate"
    # Korab (9) walked uphill: 1,423 m in under 8 km is a hard day.
    korab = {"distance_m": 7941, "ascent_m": 1423, "descent_m": 7}
    day = difficulty.day_effort(korab)
    assert (day["days"], day["grade"]) == (1, "hard")
    # 28 km and 1,000 m up and down in one go (about 9.7 h) is very hard,
    # and still one day.
    big = difficulty.day_effort({"distance_m": 28000, "ascent_m": 1000,
                                 "descent_m": 1000})
    assert (big["days"], big["grade"]) == (1, "very_hard")


def test_a_steep_multi_day_route_is_graded_by_its_ground():
    # 80 km with 10,000 m up and down: a 6 h stage holds about 900 m of
    # climb, a moderate day, but 125 m of climb per km is hard ground, and
    # the published grade is the harder of the two. It does not read long.
    row = {"distance_m": 80000, "ascent_m": 10000, "descent_m": 10000,
           "elevation": {"status": "ok", "ele_min_m": 500, "ele_max_m": 2400,
                         "max_grade_pct": 24.0}}
    day = difficulty.day_effort(row)
    assert day["days"] >= 2 and day["grade"] == "moderate"
    grade, _src, parts = attributes.grade_of(row)
    assert (grade, parts["terrain"]) == ("hard", "hard")
    assert not app_reads_long(grade, parts["days"])


def test_terrain_still_wins_on_a_long_route():
    # A long traverse tagged T5 stays alpine, and never reads "long".
    row = {**VELUWE, "way_tags": {"cover": {"sac_scale": 0.9},
                                  "sac_worst": "demanding_alpine_hiking"}}
    grade, src, parts = attributes.grade_of(row)
    assert (grade, src) == ("alpine", "tagged")
    assert not app_reads_long(grade, parts["days"])


def test_relief_cap_only_touches_derived_terrain_on_low_ground():
    low = {"distance_m": 10000, "ascent_m": 1900,
           "elevation": {"status": "ok", "ele_min_m": 0, "ele_max_m": 150,
                         "max_grade_pct": 35.0}}
    assert attributes.dem_grade(low)[0] == "moderate"
    high = {**low, "elevation": {**low["elevation"], "ele_max_m": 600}}
    assert attributes.dem_grade(high)[0] == "very_hard"


def test_days_are_absent_on_a_one_day_walk():
    assert export_wire.days_of_trip({"distance_m": 12000, "ascent_m": 400,
                                     "descent_m": 400}) is None
    assert export_wire.days_of_trip({"distance_m": None}) is None


# -- names --------------------------------------------------------------------

def test_network_prefixes_fold_to_the_code():
    cases = {
        "European long distance path E7, Andorra": "E7, Andorra",
        "European long distance path E3 - part Poland (west)":
            "E3, Poland (west)",
        "European walking route E2, UK, East Midlands":
            "E2, UK, East Midlands",
        "Europäischer Fernwanderweg E4, Österreich, Rofan":
            "E4, Österreich, Rofan",
        "Sentier de Grande Randonnée 10": "GR 10",
        "Veluwe Zwerfpad": "Veluwe Zwerfpad",
    }
    for src, want in cases.items():
        assert names.strip_network(src) == want, src


def test_cyrillic_and_greek_are_transliterated_per_country():
    cases = [
        ("Големо Караниколичко Езеро", "MK",
         "Golemo Karanikoličko Ezero"),
        ("Жабљак", "ME", "Žabljak"),
        ("Щастливец", "BG",
         "Shtastlivets"),
        ("Говерла", "UA", "Hoverla"),
        ("Ορειβατικό Μονοπάτι Ολύμπου", "GR",
         "Oreivatiko Monopati Olympou"),
    ]
    for src, cc, want in cases:
        assert names.transliterate(src, cc) == want, src
        assert names.is_latin(names.wire_name(src, cc))
    # A Latin name is left alone.
    assert names.transliterate("Pas de la Casa", "AD") == "Pas de la Casa"


def test_the_ladder_uses_a_latin_name_before_transliterating():
    tags = {"name": "Рила", "name:en": "Rila Lakes"}
    assert names.title_ladder(tags, country="BG")["title"] == "Rila Lakes"
    only = {"name": "Патека до "
                    "Шишевски "
                    "манастир"}
    out = names.title_ladder(only, country="MK", route_type="point",
                             distance_m=9000)
    assert out["title"] == "Pateka do Šiševski manastir"
    assert out["rung"] == "name"


def test_wire_name_is_short_readable_and_idempotent():
    long_ro = ("Traseul turistic de creasta din Muntii Fagaras de la Cabana "
               "Barcaciu pana la Cabana Podragu prin Saua Scara")
    out = names.wire_name(long_ro, "RO")
    assert out == long_ro      # wave 4: no word cuts, a name with no boundary ships whole
    assert not out.endswith((" ", "-", ","))
    for src, cc in (("European long distance path E7, Andorra", "AD"),
                    (long_ro, "RO"),
                    ("Жабљак", "ME")):
        once = names.wire_name(src, cc)
        assert names.wire_name(once, cc) == once


def test_shortening_never_leaves_a_broken_end():
    # Real titles from the 2026-09 wire (PL, GB, CZ).
    cases = {
        'Scie\u017cka przyrodniczo-dydaktyczna "Kobyle Jezioro"':
            'Scie\u017cka przyrodniczo-dydaktyczna "Kobyle Jezioro"',
        "Rail Trail: Marston Green Circular via Elmdon":
            "Rail Trail: Marston Green Circular via Elmdon",
        # data4: the waymark symbol is on the tree, not in the name.
        "[\u010c] \u010cesk\u00fd Krumlov": "\u010cesk\u00fd Krumlov",
    }
    for src, want in cases.items():
        assert names.wire_name(src, None) == want, src


def test_the_source_name_rides_apart_only_when_it_differs():
    tags = {"name": "European long distance path E7, Andorra"}
    shown = names.wire_name(tags["name"], "AD")
    assert names.source_label(tags, None, shown) == tags["name"]
    same = {"name": "Veluwe Zwerfpad"}
    assert names.source_label(same, None, "Veluwe Zwerfpad") is None
    assert names.source_label({}, "Some title", "Some title") is None
    assert names.source_label({"name": "osm route=hiking"}, None, "x") is None


# -- D7 (wave 1, 0.4): the 36 research rows ----------------------------------
# Names from the 2026-11-17 trails wire (id, country, shipped name), with what
# the next export ships: the ladder's name rung (export_title), then wire_name.
# Data4 (2026-12): a title may take TITLE_MAX = 72 characters, so no place goes
# that fits on a card's two lines. HOLD rows are not
# in the 0.4 rules (generic plus number, colour only, codes, empties, stage
# words without a parent, typos): pinned unchanged so a later change shows.
HOLD = None
NAME_ROWS = [
    (311203, "AL", "", HOLD),
    (311344, "AL", "", HOLD),
    (19278, "AT", "JK02", HOLD),
    (16130, "AT", "VR", HOLD),
    (10506, "AT", "471", HOLD),
    (13915, "AT", "PWHa2", HOLD),
    (95805, "BE", "33-36", HOLD),
    (148040, "DE", "J25-K65", HOLD),
    (63471, "AL", "(SH-MR-011)", HOLD),
    (10071, "AT", "Wanderweg 1", HOLD),
    (14120, "AT", "Wanderweg 543", HOLD),
    (11235, "AT", "Wanderweg 937", HOLD),
    (187394, "GB", "Red", HOLD),
    (75394, "BG", "blue bar", HOLD),
    (3964, "CH", "fixme - fixme", ""),
    (2292, "CH", "Saulcy - fixme", "Saulcy"),
    (62376, "LI", "Gafleisattel -fixme", "Gafleisattel"),
    (75386, "BG", "Златни мостове - Алеко",
     "Zlatni mostove - Aleko"),
    # One Latin "e" inside the Cyrillic "езера".
    (75333, "BG", "х.Ловна - х. 7-те eзера - х.Иван Вазов",
     "Hizha Lovna - Hizha 7-te ezera - Hizha Ivan Vazov"),
    (74839, "GR", "ΜΟΝΟΠΑΤΙ ΚΟΡΥΚΕΙΟΝ ΑΝΤΡΟ",
     "Monopati Korykeion Antro"),
    (75481, "BG", "КРЕПОСТ СТОРГОЗИЯ - ЯЗ. ТОТЛЕБЕНОВ ВАЛ - Х. СРЕБРОСТРУЙ",
     "Krepost Storgoziya - Yaz. Totlebenov Val - H. Srebrostruy"),
    (199937, "IT", "ANELLO 13 - TORCIGLIANO - PASSO DEL LUCESE - BUCA DEL CORNO - TORCIGLIANO",
     "Anello 13: Torcigliano - Buca del Corno - Torcigliano"),
    (80630, "GB", "GLENTIES TO KILLETER", "Glenties to Killeter"),
    (30507, "AD", "European long distance path E7 - Andorra", "E7 - Andorra"),
    (9959, "AT", "Europäischer Fernwanderweg E4, Österreich, Rofan", "E4, Österreich, Rofan"),
    (25575, "AD", "HRP Étape 32", HOLD),
    (17369, "AT", "Adlerweg Etappe 12", HOLD),
    (11137, "AT", "Wanderweg Adlerweg Etappe 90 - Kaiserwinkl", HOLD),
    (39826, "AD", "El Camí IT1TR5 El Camí Capçaler: de Salzes a Balaguer",
     "El Camí IT1TR5 El Camí Capçaler: de Salzes a Balaguer"),
    (63461, "AL", "7 (The Blue Eye)", "The Blue Eye"),
    (93975, "BE", "RVN 5 - Pe 2 - 08 - Roosteren-Thorn", "Roosteren-Thorn"),
    (13338, "AT", "P (Ágfalva, főtér – Harka-Nyéki határkilépő)",
     "Ágfalva, főtér – Harka-Nyéki határkilépő"),
    (20050, "AT", "BergeSeen Trail 15: Gosau-Hintertal - Hallstatt", HOLD),
    (19116, "AT", "Sultans Trail Section 1: Vienna - Bratislava", HOLD),
    (188593, "GB", "Bideam nam Bian Trail", HOLD),
    (17965, "AT", "murauen.weg", HOLD),
]


def shipped(name, cc):
    """The path of an export: the title from the row's own tags (export_title,
    the ladder's name rung), then wire_name."""
    return names.wire_name(names.export_title({"name": name}, name, cc), cc) or ""


def test_the_36_rows_ship_the_expected_names():
    assert len(NAME_ROWS) == 36
    for rid, cc, src, want in NAME_ROWS:
        got = shipped(src, cc)
        assert got == (src if want is HOLD else want), (rid, src, got)
        assert len(got) <= names.TITLE_MAX, rid


def test_fixme_alone_ships_no_name_not_the_original():
    assert names.wire_name("fixme - fixme", "CH") == ""


def test_wire_name_is_idempotent_over_the_36_rows():
    for rid, cc, src, _want in NAME_ROWS:
        once = names.wire_name(src, cc) or ""
        assert (names.wire_name(once, cc) or "") == once, rid
        s = shipped(src, cc)
        assert shipped(s, cc) == s, rid


def test_a_two_part_name_never_drops_its_end():
    # Every row with exactly one dash separator, plus long two-part names
    # that must shorten their parts rather than cut the end off.
    extra = [("AT", "Sultans Trail Section 1: Vienna - Bratislava"),
             ("DE", "Wanderparkplatz am Hohen Meissner Nord - Bad Sooden-Allendorf"),
             ("FR", "Sentier de la Grande Randonnee des Cretes - Col de la Schlucht")]
    rows = [(cc, src) for _rid, cc, src, _w in NAME_ROWS] + extra
    checked = 0
    for cc, src in rows:
        segs = names._DASH_SEP_RE.split(names.readable(src, cc).split(": ", 1)[-1])
        if len(segs) != 2:
            continue
        end = names.split_code(segs[-1])[0] or segs[-1]
        if len(end) > names.TITLE_MAX:
            continue
        got = shipped(src, cc)
        assert len(got) <= names.TITLE_MAX, src
        last = end.split()[0]
        assert names.squash(last) in names.squash(got), (src, got)
        checked += 1
    assert checked >= 6


def test_dedupe_tells_mount_korab_9_and_9_1_apart():
    # Both originals split to "Mount Korab"; the code goes back on as a suffix.
    rows = [{"id": 2, "country": "MK", "name": "Mount Korab", "distance_m": 9000},
            {"id": 1, "country": "MK", "name": "Mount Korab", "distance_m": 9000},
            {"id": 3, "country": "AL", "name": "Mount Korab", "distance_m": 9000}]
    originals = {1: "Mount Korab (9)", 2: "Mount Korab (9/1)", 3: "Mount Korab (9)"}
    changed = names.dedupe_names(rows, originals)
    by_id = {r["id"]: r["name"] for r in rows}
    assert by_id[1] != by_id[2]
    assert "9/1" in by_id[2] and by_id[1].startswith("Mount Korab")
    assert by_id[3] == "Mount Korab"          # another country is no clash
    assert set(changed) == {1, 2}
    # Run again on its own output: nothing changes.
    assert names.dedupe_names(rows, originals) == {}


def test_dedupe_falls_back_to_distance_and_never_to_a_database_id():
    rows = [{"id": 5, "country": "MK", "name": "Mount Korab", "distance_m": 9000},
            {"id": 6, "country": "MK", "name": "Mount Korab", "distance_m": 12000}]
    names.dedupe_names(rows, {5: "Mount Korab 9", 6: "Mount Korab 9/1"})
    assert [r["name"] for r in rows] == ["Mount Korab, 9 km", "Mount Korab, 12 km"]
    same = [{"id": 7, "country": "MK", "name": "Korab"},
            {"id": 8, "country": "MK", "name": "Korab"}]
    names.dedupe_names(same, {})
    assert [r["name"] for r in same] == ["Korab", "Korab (2)"]


# Judge fix 1 (D7): the start A of a two-part name stays whole, and since data4
# the end stays too. Inputs are rows of the 2026-11-17 trails wire.
HEAD_ROWS = [
    (194178, "IT", "Il Cammino di santa Giulia - CSG-T002_V26 Valle-Benedetta_Parrana-San-Martino_Collesalvetti-Loc-le-Badie",
     "Il Cammino di santa Giulia, stage 2: Valle Benedetta - Collesalvetti Loc le Badie"),
    (194858, "IT", "Il Cammino di santa Giulia - CSG-T025_V24 Canneto-sull'Oglio_Fontanella-Grazioli_Isola-Dovarese_Monticelli-Ripa-d'Oglio",
     "Il Cammino di santa Giulia, stage 25: Canneto sull'Oglio - Monticelli Ripa d'Oglio"),
    (199440, "IT", "Il Cammino di santa Giulia - CSG-T028_V24 San-Gervasio-Bresciano_Cigole_Pavone-del-Mella_Leno",
     "Il Cammino di santa Giulia, stage 28: San Gervasio Bresciano - Leno"),
    (36137, "FR", "Grande Traversée des Alpes - variante Montchavin (ancien tracé principal)",
     "Grande Traversée des Alpes - variante Montchavin"),
    (191970, "IT", "Alta Via dell’Anfiteatro Morenico di Ivrea - Itinerario di Collegamento di Fiorano Canavese",
     "Alta Via dell’Anfiteatro Morenico di Ivrea - Itinerario di Collegamento di Fiorano Canavese"),
    (218204, "DE", "[B4] - Rundwanderweg des Verkehrs- und Verschönerungsvereins Marburg",
     "Rundwanderweg des Verkehrs- und Verschönerungsvereins Marburg"),
]


def test_a_long_end_never_cuts_the_start_or_leaves_a_code_behind():
    for rid, cc, src, want in HEAD_ROWS:
        got = shipped(src, cc)
        assert got == want, (rid, got)
        assert not [x for x in names.name_problems(got) if x not in ("too_long", "stage_word")], rid


def test_a_stage_code_is_a_code_fragment_and_goes_to_the_chip():
    assert "code_fragment" in names.name_problems("Il Cammino di santa Giulia, CSG-T030_V24 Valle")
    name, code = names.split_code("CSG-T002_V26 Valle-Benedetta_Parrana-San-Martino_Collesalvetti")
    assert name.startswith("CSG-T002") or code == "CSG-T002_V26"
    # What ships reads the code as the stage it is.
    got = shipped("Il Cammino di santa Giulia - CSG-T030_V24 Capriano-del-Colle_Flero", "IT")
    assert got == "Il Cammino di santa Giulia, stage 30: Capriano del Colle - Flero"


def _dedupe(group):
    rows = [{"id": rid, "country": cc, "name": shipped(src, cc)} for rid, cc, src in group]
    names.dedupe_names(rows, {rid: names.source_name({"name": src}, src, cc) for rid, cc, src in group},
                       facts={rid: {"name": src} for rid, _cc, src in group})
    return {r["id"]: r["name"] for r in rows}


def test_dedupe_reads_a_stage_code_as_a_stage_not_an_id():
    got = _dedupe([
        (194178, "IT", HEAD_ROWS[0][2]), (194858, "IT", HEAD_ROWS[1][2]), (199440, "IT", HEAD_ROWS[2][2])])
    assert got == {194178: HEAD_ROWS[0][3], 194858: HEAD_ROWS[1][3], 199440: HEAD_ROWS[2][3]}
    got = _dedupe([
        (231963, "DE", "Via Sancti Martini HW-37-02 Neustadt an der Weinstraße - Neustadt an der Weinstraße"),
        (231961, "DE", "Via Sancti Martini HW-37-01 Speyer - Neustadt an der Weinstraße")])
    assert got == {231963: "Via Sancti Martini: Neustadt an der Weinstraße",
                   231961: "Via Sancti Martini: Speyer - Neustadt an der Weinstraße"}


def test_dedupe_keeps_the_place_and_every_title_fits():
    got = _dedupe([
        (222934, "DE", "Roter Schmetterling, Rundwanderweg Burgsinn"),
        (224117, "DE", "Roter Schmetterling, Rundwanderweg Mechenhard")])
    assert got == {222934: "Roter Schmetterling, Rundwanderweg Burgsinn",
                   224117: "Roter Schmetterling, Rundwanderweg Mechenhard"}
    got = _dedupe([
        (186725, "GB", "King Charles III England Coast Path: Portland to Lulworth"),
        (186824, "GB", "King Charles III England Coast Path: Sea Palling to Weybourne")])
    assert got == {186725: "King Charles III England Coast Path: Portland to Lulworth",
                   186824: "King Charles III England Coast Path: Sea Palling to Weybourne"}
    got = _dedupe([
        (191970, "IT", HEAD_ROWS[4][2]),
        (191975, "IT", "Alta Via dell’Anfiteatro Morenico di Ivrea - Itinerario di Collegamento di Perosa canavese")])
    assert len(set(got.values())) == 2
    # Wave 4: no word cut and no id when the whole names tell the rows apart.
    assert got[191970] == "Alta Via dell’Anfiteatro Morenico di Ivrea - Itinerario di Collegamento di Fiorano Canavese"
    got = _dedupe([(191971, "IT", "Alta Via dell’Anfiteatro Morenico di Ivrea - Itinerario di Collegamento di Mercenasco Direzione Ovest"),
                   (191972, "IT", "Alta Via dell’Anfiteatro Morenico di Ivrea - Itinerario di Collegamento di Mercenasco Direzione Sud")])
    assert len(set(got.values())) == 2 and not any("#" in n for n in got.values())


def test_a_head_cut_at_a_comma_leaves_no_dangling_word():
    src = "Šetnica 4 - \"Okretaljka\", put Franja-Okretaljka-Livade-Trsisče (kružna 1 1/2h)"
    assert shipped(src, "HR") == "Šetnica 4 - \"Okretaljka\", put Franja-Okretaljka-Livade-Trsisče"


# Judge 3 (D7, wave 2 step 0a): the cases that went wrong on the real wire.
SANTA_GIULIA = [
    (193943, "CSG-T001_V26 Livorno_Pian-di-Rota_Eremo-Sambuca_Valle-Benedetta"),
    (194178, "CSG-T002_V26 Valle-Benedetta_Parrana-San-Martino_Collesalvetti-Loc-le-Badie"),
    (194824, "CSG-T022_V24 Cicognara_Casalmaggiore_Sabbioneta"),
    (203025, "CSG-T023_V24 Sabbioneta_Cividale_Rivarolo-Mantovano"),
    (194832, "CSG-T024_V24 Rivarolo-Mantovano_Canneto-sull'Oglio"),
    (199434, "CSG-T024VA_V24 Calvatone_Asola_Cascina-Cavalta"),
    (194858, "CSG-T025_V24 Canneto-sull'Oglio_Fontanella-Grazioli_Isola-Dovarese_Monticelli-Ripa-d'Oglio"),
    (199436, "CSG-T025VA_V24 Cascina-Cavalta_Fontanella-Grazioli"),
    (194873, "CSG-T026_V24 Villarocca_Ostiano_Seniga_Alfiano-Nuovo"),
    (199438, "CSG-T027_V25 Alfiano-Vecchio_RoBecco-d'Oglio_Pontevico_San-Gervasio-Bresciano"),
    (199440, "CSG-T028_V24 San-Gervasio-Bresciano_Cigole_Pavone-del-Mella_Leno"),
    (203052, "CSG-T028VA_V24 Verolanuova_Cadignano_Faverzano_Offlaga_Corticelle-Pieve"),
    (194875, "CSG-T030_V24 Capriano-del-Colle_Flero_Villaggio-Sereno_Brescia-Museo-S-Giulia"),
]


def test_dedupe_santa_giulia_group_of_13_gets_stages_and_no_id():
    got = _dedupe([(rid, "IT", "Il Cammino di santa Giulia - " + tail) for rid, tail in SANTA_GIULIA])
    assert not any(", no." in n for n in got.values())
    assert got[194832] == "Il Cammino di santa Giulia, stage 24: Rivarolo Mantovano - Canneto sull'Oglio"
    assert got[199434] == "Il Cammino di santa Giulia, stage 24A: Calvatone - Cascina Cavalta"
    assert got[203052] == "Il Cammino di santa Giulia, stage 28A: Verolanuova - Corticelle Pieve"
    assert len(set(got.values())) == 13


MAIN_TRAILS = [
    (185703, "GB", "West Highland Way", 185703),
    (189982, "GB", "West Highland Way (Kinlochleven to Fort William)", 0),
    (189977, "GB", "West Highland Way (Rowardennan to Inverarnan)", 0),
]


def test_the_main_row_of_a_long_trail_keeps_its_bare_name_not_an_id():
    got = _dedupe([(rid, cc, src) for rid, cc, src, _ in MAIN_TRAILS])
    assert got[185703] == "West Highland Way"
    assert got[189982] == MAIN_TRAILS[1][2]
    assert got[189977] == MAIN_TRAILS[2][2]
    # Bare rows with nothing on any tag: numbered behind the first, never a database id (data4).
    got = _dedupe([(1, "GB", "Pentland Way"), (2, "GB", "Pentland Way"), (3, "GB", "Pentland Way")])
    assert len(set(got.values())) == 3 and set(got.values()) == {"Pentland Way", "Pentland Way (2)", "Pentland Way (3)"}
    # No main trail of the wire ever ships a raw id.
    for rid, name in ((185697, "Coast to Coast Walk"), (187913, "Pentland Way"), (189308, "Shropshire Way")):
        got = _dedupe([(rid, "GB", name), (rid + 1, "GB", name + " (Alpha to Beta)")])
        assert got[rid] == name


def test_an_end_is_used_whole_or_not_at_all():
    got = _dedupe([
        (187084, "GB", "Coast to Coast Walk (Richmond to Robin Hood’s Bay)"),
        (187085, "GB", "Coast to Coast Walk (Kirkby Stephen to Keld)")])
    assert got == {187084: "Coast to Coast Walk (Richmond to Robin Hood’s Bay)",
                   187085: "Coast to Coast Walk (Kirkby Stephen to Keld)"}
    assert not any(n.endswith(("to Robin", "to Fort")) for n in got.values())
    # A name that is the start of a hyphenated word is not finished with the next word.
    got = _dedupe([(17664, "AT", "Nickelsdorfer Rad-, Lauf- und Wanderstrecke L1"),
                   (17666, "AT", "Nickelsdorfer Rad-, Lauf- und Wanderstrecke L3")])
    assert len(set(got.values())) == 2 and not any(n.endswith(("Rad", "Lauf")) for n in got.values())


def test_a_quoted_or_bracketed_part_stands_in_for_a_start_that_cannot_take_a_suffix():
    got = _dedupe([(185107, "PL", 'Ścieżka przyrodniczo-dydaktyczna "Czarnocińskie buczyny"'),
                   (184470, "PL", 'Ścieżka przyrodniczo-dydaktyczna "Zielona Pętla"')])
    assert got[185107].endswith('"Czarnocińskie buczyny"') and got[184470].endswith('"Zielona Pętla"')
    got = _dedupe([(79384, "PT", "Passeio no vale por caminhos de almocreves (Trilho da Ribeira de Alportel)"),
                   (79385, "PT", "Passeio no vale por caminhos de almocreves (Trilho da Alcaria)")])
    assert got[79385].endswith("(Trilho da Alcaria)") and got[79385] != got[79384]


def test_a_start_is_trimmed_by_whole_segments_never_inside_a_word():
    got = _dedupe([
        (74250, "GR", "Άγιος Κωνσταντίνος - Καταφύγιο Κορομηλιάς - Καταφύγιο Πετρόστρουγκας"),
        (74251, "GR", "Άγιος Κωνσταντίνος - Καταφύγιο Κορομηλιάς")])
    assert got[74250].startswith("Agios Konstantinos")
    assert "Agios, " not in got[74250] and "Agios - " not in got[74250]
    got = _dedupe([(191970, "IT", HEAD_ROWS[4][2]), (203554, "IT", "Alta Via dell'Anfiteatro Morenico di Ivrea Tappa 5A")])
    assert got[191970].startswith("Alta Via dell’Anfiteatro")
    assert len(set(got.values())) == 2
    # Never down to two words: the id sits beside a whole short start instead.
    assert names._fit_base("Ścieżka przyrodniczo-dydaktyczna", 20, True) is None


def test_john_muir_way_keeps_its_main_row_and_its_stages_read_without_ids():
    """Judge 1 fix 1 (D7): a main trail beside bracketed stages never ships a raw id."""
    rows = [(185726, "GB", "John Muir Way"),
            (190218, "GB", "John Muir Way (Balloch to Strathblane part 1)"),
            (190219, "GB", "John Muir Way (Balloch to Strathblane part 2)"),
            (190225, "GB", "John Muir Way (South Queensferry to Edinburgh part 1)"),
            (190226, "GB", "John Muir Way (South Queensferry to Edinburgh part 2)"),
            (190227, "GB", "John Muir Way (South Queensferry to Edinburgh)")]
    got = _dedupe(rows)
    assert got[185726] == "John Muir Way"
    assert len(set(got.values())) == len(rows)
    assert not any(", no." in n or "#" in n for n in got.values())
    assert got[190225] != got[190226]


def test_a_quoted_part_tells_generic_rows_apart_before_an_id():
    """Judge 1 fix 2: 'Rundwanderweg "..."' rows take the quoted part, not an id."""
    got = _dedupe([(184510, "PL", 'Ściezka dydaktyczna "Lubiatowskie Uroczyska"'),
                   (185373, "PL", 'Ścieżka dydaktyczna "PRZEZ LEŚNE SIEDLISKA"'),
                   (3, "PL", "Ściezka dydaktyczna"), (4, "PL", "Ścieżka dydaktyczna"),
                   (208139, "DE", 'Rundwanderweg "Auf den Spuren der Eisenbahn" Mistelbach'),
                   (5, "DE", "Rundwanderweg")])
    assert "Lubiatowskie Uroczyska" in got[184510] and "Auf den Spuren der Eisenbahn" in got[208139]
    assert all(", no." not in got[i] for i in (184510, 185373, 208139))


def test_a_suspended_hyphen_is_not_split_and_a_code_does_not_eat_the_word_after_it():
    """Judge 1 fixes 3 and 4."""
    n = names
    for rid, cc, src in ((17664, "AT", "Nickelsdorfer Rad-, Lauf- und Wanderstrecke L1"),):
        out = _dedupe([(rid, cc, src), (rid + 1, cc, src)])[rid]
        assert out.startswith("Nickelsdorfer Rad") and "Rad-, Lauf," not in out.replace("Rad-, Lauf-", "")
    assert shipped("PRC43SMI Pico das Camarinhas - Ponta da Ferraria", "PT")         == "Pico das Camarinhas - Ponta da Ferraria"
    got = shipped("Via Sancti Martini HW-33-01 Geisenhausen - Landshut", "DE")
    assert "Geisenhausen" in got and "Landshut" in got and "HW-33-01" not in got
    assert n.wire_name("[C] Moravský Krumlov - Suchohrdly u Miroslavi", "CZ").startswith("Moravský Krumlov")


def test_a_cap_cuts_at_a_boundary_and_never_ends_on_a_joining_word_or_symbol():
    """Judge 2 fix 1 (D7): a start is whole or cut at a boundary; a cut name never ends on a
    separator or a function word. The wire shows each of these whole today."""
    got = names.wire_name("Tour Du Mont Blanc - Variante du Col de Tricot", "FR")
    assert got == "Tour Du Mont Blanc - Variante du Col de Tricot"
    assert "Sentiero dei -" not in names.wire_name("Sentiero dei Partigiani - Anello della Battaglia", "IT")
    for src, cc in (("Ścieżka historyczno-przyrodnicza wokół Maślic", "PL"),
                    ("Rail Trail: Birmingham International > Marston Green", "GB"),
                    ("Below Kinder Scout: A Circular Walk Around Kinder Reservoir, High Peak", "GB"),
                    ("Lynmouth Circular via Watersmeet & Countisbury", "GB"),
                    ("Les Arbres remarquables de Bagnoles-de-l'Orne", "FR")):
        out = names.wire_name(src, cc)
        assert (len(out) <= names.TITLE_MAX or out == names.readable(src, cc)) and out[-1] not in ">_|-:,&(" and not out.lower().endswith(
            (" wokół", " around", " de", " &")), out
    got = _dedupe([(185498, "PL", "Ścieżka historyczno-przyrodnicza wokół Maślic"),
                   (189276, "GB", "Rail Trail: Birmingham International > Marston Green")])
    assert not got[185498].endswith("wokół") and not got[189276].endswith(">")


def test_a_cut_name_never_ends_on_a_short_or_joining_word_or_an_open_quote():
    """Wave 3 step 0 (judge 3 fix 1): one rule, names.trim_dangling, for every language."""
    cases = [
        (255880, "DE", "Etappe 4 der Wiesengänger Route der Wandertrilogie Allgäu", " der"),
        (182034, "ES", "Sendero de Ubiernaentre la Dehesa y el Cañón", " y"),
        (64543, "LT", "Babėnų miško sveikatingumo trasa ir pažintinis rekreacinis takas", " ir"),
        (89744, "BE", "Promenade à Ottignies-Louvain-la-Neuve nᵒ 1 : Céroux", "nᵒ"),
        (24642, "NO", "Fottur til Frafjordhatten og Kjærlighetsstien", " og"),
        (203885, "IT", "Sui pascoli del M.Comero fra Bruschete e Pian delle Riti", " e"),
    ]
    for rid, cc, src, bad in cases:
        got = _dedupe([(rid, cc, src)])[rid]
        assert not got.endswith(bad) and names.trim_dangling(got) == got, got
    got = _dedupe([(229222, "DE", "Südheide 'Wacholderwald in der Teufelsheide' W1m (mittlere Tour)")])[229222]
    assert got.count("'") % 2 == 0
    for word in ("der", "den", "das", "y", "e", "i", "ja", "og", "ir", "w", "nr", "son", "und", "et", "ve"):
        assert names.trim_dangling("Wanderweg Alpenblick " + word) == "Wanderweg Alpenblick", word
    assert names.trim_dangling("Walk Round Burghclere 'Footsteps") == "Walk Round Burghclere"
    assert names.trim_dangling("Nickelsdorfer Rad-, Lauf-") == "Nickelsdorfer Rad-, Lauf-"
    # An abbreviation keeps its dot (judge 1: "Śl.", "pl.", "1241 r.").
    for kept in ("Szlak Śl.", "Droga pl.", "Trasa 1241 r."):
        assert names.trim_dangling(kept) == kept, kept
    assert names.trim_dangling("Szlak w") == "Szlak"


def test_142161_takes_its_readable_original_without_the_network_prefix_before_an_id():
    """Judge 3 fix 2; since data4 the network stays, because the whole name fits."""
    got = _dedupe([(142161, "NL", "WNW IJsseldelta -IJsselmuiden/Station Kampen - groene route"),
                   (159251, "NL", "WNW Twente- Mariaparochie/Harbrinkhoek - groene route"),
                   (166611, "NL", "Groene route")])
    assert ", no. " not in got[142161] and ", no. " not in got[159251]
    assert got[142161] == "WNW IJsseldelta - IJsselmuiden/Station Kampen - groene route"

def test_abbreviation_dot_survives_the_wire_path():
    # Judge 2 (wave 3): trim_dangling kept the dot but strip_network and
    # cap_title dropped it first; pin the real export path.
    for name in ("Szlak Bitwy 1241 r.", "Szlak Śl.", "Droga pl."):
        assert names.readable(name, "PL") == name
        assert names.wire_name(name, "PL") == name
    assert names.wire_name("Lake walk.", "GB") == "Lake walk"

def test_dotted_initials_keep_their_dot():
    # Judge 3 (wave 3): dotted initials and a 4 letter abbreviation beside
    # another one; the cap path ("Goldsteig S8: ..." folded off) as well.
    cases = {"Bítov - Podhradí n.D.": "CZ", "Partinico - Masseria Signora S.I.": "IT",
             "Krosno Odrz.- Radnica Szkl.": "PL"}
    for name, cc in cases.items():
        assert names.wire_name(name, cc) == name      # the whole name, so a cut start cannot pass
    assert names._ends_in_abbrev("Szabó-pallag-eh") and names.wire_name("Szabó-pallag-eh.", "HU") == "Szabó-pallag-eh."
    got = names.wire_name("Goldsteig S8: Verzweigung Kulzer Moos - Neunburg v.W.", "DE")
    assert got.endswith("Neunburg v.W.") and len(got) <= names.TITLE_MAX
    assert names.trim_dangling("Lake walk around the w.") == "Lake walk"


def test_a_name_never_ends_on_a_joining_word_bis_or_durch():
    """Judge 4 fix 1: "Hohe Düne bis" and "Rinkerode und durch" were cut names that
    ended on a joining word the list did not know."""
    cases = {
        235061: ("Thalasso-Kurweg 10 -- Hohe Düne bis Markgrafenheide", "Thalasso-Kurweg 10 -- Hohe Düne bis Markgrafenheide"),
        245310: ("12 – A bis Z-Tour – Von A wie Arnach bis Z wie Ziegel", "A bis Z-Tour – Von A wie Arnach bis Z wie Ziegel"),
        211293: ("Raute 2 Wanderung in Rinkerode und durch die Davert", "Raute 2 Wanderung in Rinkerode und durch die Davert"),
    }
    for rid, (src, want) in cases.items():
        got = shipped(src, "DE")
        assert got == want and not got.endswith((" bis", " durch")), (rid, got)
    for word in ("bis", "durch", "zu", "ins", "über", "unter", "gegen", "hinter", "vor", "ohne", "entlang", "przy"):
        assert names.trim_dangling("Wanderweg Alpenblick " + word) == "Wanderweg Alpenblick", word
    # "bis" after a number is a variant suffix, a real end.
    assert names.wire_name("Sentiero Italia Tappa 19 bis", "IT") == "Sentiero Italia Tappa 19 bis"


def test_a_trailing_bracket_goes_before_a_place_does():
    """Judge 4 fix 2: over the limit "A - B (note)" is "A - B" once the note goes. Checked at the
    old limit of 42: at 72 these ship whole."""
    cases = [
        (62609, "ME", "Kapetanovo Jezero – Zagradac (suggested trail, no trailmarks)", "Kapetanovo Jezero – Zagradac"),
        (2641, "CH", "Concise - Vaumarcus (par Le Camp de Vaumarcus)", "Concise - Vaumarcus"),
        (215780, "DE", "Östlicher Albrandweg Lichtenfels - Thurnau (Teil 1)", "Östlicher Albrandweg Lichtenfels - Thurnau"),
        (9509, "DE", "Lörrach Bahnhof - Rührberg (Westweg Etappe 1 bis Basel)", "Lörrach Bahnhof - Rührberg"),
    ]
    for rid, cc, src, want in cases:
        if want:
            assert names.cap_title(src, 42) == want, rid
            assert shipped(src, cc) == src, rid
    # The twin "A - B" and "A - B (variant)" still tell apart, and never end on an open bracket.
    got = _dedupe([(1, "BE", "Via Brabantica, Antwerpen - Mechelen"),
                   (2, "BE", "Via Brabantica, Antwerpen - Mechelen (variant)")])
    assert got[1] != got[2] and "(" not in got[2].replace("(variant)", ""), got


def test_a_lead_code_peeled_before_a_bracket_leaves_no_stray_closer():
    """Judge 1 (wave 3b): "Wm 03 (Untergrafenrieder Weg)" is balanced on the wire."""
    cases = [
        (107843, "DE", "Wm 03 (Untergrafenrieder Weg)", "Untergrafenrieder Weg"),
        (209992, "DE", "Tour 11 (orange 11)", "Tour 11 (orange 11)"),
        (77072, "RO", "DJ 708 (Julita - Gurahonț) - Vf. Drocea", "Julita - Gurahonț - Vf. Drocea"),
        (75869, "RO", "Piatra Pușcată / Confluența Tâmnei cu Cerna (km 26) - Km 18 DN67D (Motel Dumbrava)",
         "Piatra Pușcată / Confluența Tâmnei cu Cerna - Km 18 DN67D (Motel Dumbrava)"),
    ]
    for rid, cc, src, want in cases:
        got = shipped(src, cc)
        assert got == want, (rid, got)
        assert got.count("(") == got.count(")") and got.count("[") == got.count("]")


def _ship(src, cc):
    return shipped(src, cc)


def test_the_lead_code_is_off_before_the_cut():
    """Judge 2 fix 1: the code rides the chip, so a place is not cut to make room for it."""
    cases = [
        (8534, "IT", "10 - Rifugio Maria Luisa - Piano delle Creste", "Rifugio Maria Luisa - Piano delle Creste"),
        (7618, "IT", "G24a - Laghi del Boden - Passo di San Giacomo", "Laghi del Boden - Passo di San Giacomo"),
        (74263, "GR", "M4A Agapi-Sklavochori - Skalados - Koumaros", "Agapi-Sklavochori - Skalados - Koumaros"),
        (76441, "RO", "DN10-Crasna - Urlătoarea - Poarta Vânturilor", "Crasna - Urlătoarea - Poarta Vânturilor"),
        (225185, "DE", "Weg 3 - gelb - Wanderung im Loccumer Klosterwald", "Gelb - Wanderung im Loccumer Klosterwald"),
    ]
    for rid, cc, src, want in cases:
        assert _ship(src, cc) == want, rid


def test_a_cut_never_leaves_a_bare_number_where_a_unit_was():
    """Judge 2 fix 3: "3 km" is not "3"; 27360 and 77470 keep no number without its unit."""
    for src, cc in (("Buzet-sur-Baïse, randonnée autour du Château - 11.1 km", "FR"),
                    ("Løberuter i Albertslund - Rød rute i Kongsholmparken 3 km", "DK"),
                    ("Tour du Mont Fallère - Deuxième étape - un tour très long de 34 km", "FR")):
        got = _ship(src, cc)
        assert not re.search(r"\d$", got) or got.endswith(" km"), got
    assert _ship("Buzet-sur-Baïse, randonnée autour du Château - 11.1 km", "FR").startswith("Buzet-sur-Baïse")
    assert names.worse_reason("Rote Route 3 km", "Rote Route 3", "DE") == "unit_dropped"


def test_quotes_pair_up_and_nothing_is_emptied():
    """Judge 2 fix 4: 240768 keeps its name whole, 117724 and 75370 are not emptied."""
    assert _ship("Natura Trail „Krofdorfer Forst - Im Reich der Wildkatze“", "DE") \
        == "Natura Trail „Krofdorfer Forst - Im Reich der Wildkatze“"
    got = _ship("'Langs wad, plas, duin, strand en vuurtoren\"", "NL")
    assert got == "Langs wad, plas, duin, strand en vuurtoren"
    got = _ship('N#3 "В подножието на угасналия вулкан при Варвара" (губи се)', "BG")
    assert got and not names.is_code(got) and names.is_latin(got)


def test_never_worse_reverts_a_worse_name_and_keeps_a_better_one():
    assert names.never_worse("Rifugio Maria Luisa", "", "IT") == "Rifugio Maria Luisa"
    assert names.never_worse("Rifugio Maria Luisa", "Rifugio", "IT") == "Rifugio Maria Luisa"      # a content word lost
    assert names.never_worse("Tour 11 (orange 11)", "orange 11)", "DE") == "Tour 11 (orange 11)"    # unbalanced
    assert names.never_worse("Rifugio Maria Luisa", "Rifugio Maria Luisa, 7.5 km", "IT") == "Rifugio Maria Luisa, 7.5 km"
    assert names.never_worse("Weg 3 - gelb - Wald", "gelb - Wald", "DE") == "gelb - Wald"            # a lead code is no loss
    long_src = "Via Sancti Martini HW-37-02 Neustadt an der Weinstraße - Neustadt an der Weinstraße"
    assert names.never_worse(long_src, "Via Sancti Martini, stage 2", "DE") == "Via Sancti Martini, stage 2"


def test_a_name_never_keeps_only_a_descriptor_where_the_wire_had_a_place():
    """Judge 3 fix 2: "versantul drept", "paarse route" and "Bewegung" say what, not where."""
    cases = [
        (76648, "RO", "Circuit Cheile Vălișoarei (Aiudului) - versantul drept", "Circuit Cheile Vălișoarei (Aiudului) - versantul drept"),
        (41836, "FR", "Le sentier de Ferrières - Circuit pédestre n°9", "Le sentier de Ferrières - Circuit pédestre n°9"),
        (211890, "DE", 'Vitalwanderweg "rot - Bewegung" Bad Wünnenberg', 'Vitalwanderweg "rot - Bewegung" Bad Wünnenberg'),
        (138004, "NL", "WNW Twente Hesingen/Hezingerveld/Springendal/Uelsen - paarse route", None),
        (150136, "NL", "WNW Twente Hengelo - blauwe route", None),
    ]
    for rid, cc, src, want in cases:
        got = _ship(src, cc)
        assert not names._only_generic(got), (rid, got)
        assert "Twente" in got or want, (rid, got)
        if want:
            assert got == want, (rid, got)
    assert names.worse_reason("Circuit Cheile Valisoarei (Aiudului) - versantul drept", "versantul drept", "RO") == "generic_only"
    assert names.worse_reason("Rundweg", "Rundweg", "DE") is None      # nothing was lost


def test_no_word_cuts_a_cut_keeps_a_place():
    """Wave 4 (D7, judge 1): a name with no boundary that keeps it within 42 ships whole; a
    boundary cut keeps a place word and ends on no joiner. The six names the judge found cut."""
    cases = [
        (240215, "DE", "Neudorfer historischer Bergbaurundwanderweg"),
        (184645, "PL", "Ścieżka ekologiczno-przyrodnicza w Kozielcu"),
        (69709, "CZ", "Internationaler Bergwanderweg Eisenach–Budapest (Tschechien Ost)"),
        (72830, "HU", "IVV, kék (Esztergom, vá. – Vaskapu Th. – Barát- kút – Esztergom, vá.)"),
        (27723, "FR", "Chemin de découverte de la vallée de la Maulde"),
        (196459, "IT", "Percorso fluviale della Cassa di Espansione Fiume Panaro"),
    ]
    for rid, cc, src in cases:
        got = _ship(src, cc)
        assert got == names.readable(src, cc), (rid, got)
    # A boundary cut is kept only when it holds a place and ends clean.
    assert names._keeps_a_place("Neudorf - Wilhelmsfeld", "Neudorf - Wilhelmsfeld - Rundweg Alpenblick")
    assert not names._keeps_a_place("Rail Trail", "Rail Trail: Marston Green Circular via Elmdon")
    assert not names._keeps_a_place("Marston Green via", "Marston Green via Elmdon Park Lane")


def test_a_prefix_never_ends_at_an_in_word_hyphen_and_a_cut_is_at_a_boundary():
    """Wave 4, judge 2: 72741 and 232403 lost the start of a hyphenated word to the network
    prefix rule; 79556, 230721, 76609, 200773 and 79356 were cut at a plain space."""
    assert _ship("RPDDK 9/3 (Jakab-hegy – Büdös-kúti kulcsosház)", "HU") == "Jakab-hegy – Büdös-kúti kulcsosház"
    assert _ship("IVV Rundweitwanderweg München Fünf-Seen-Land", "DE") == "IVV Rundweitwanderweg München Fünf-Seen-Land"
    whole = [
        ("PT", "Caminhos do Pão e Caminhos da Fé (Percurso Longo)"),
        ("DE", "Westpfalz-Wanderweg Rotes W (Potzberg-Burg Lichtenberg-Weg)"),
        ("IT", "Var - Sentiero Brigata Fiamme Verdi Giacomo Perlasca"),
        ("PT", "Camino Torres - 02 Caminho de Don Diego de Torres Villarroel"),
    ]
    for cc, src in whole:
        got = _ship(src, cc)
        assert got == names.readable(src, cc), (src, got)
    # A chain over 72 characters keeps its first and its last place whole (data4).
    assert _ship("Pasul Prislop - intersecție traseul BR (sub Vf. Hăjmaru) - Vf. Cearănul - Valea Furului - Borșa", "RO") \
        == "Pasul Prislop - Borșa"
    # A cut that a trim had to shorten, or that is no boundary, ships whole.
    assert names.cap_title("Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda") == "Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda"


# -- D7 (data4): the golden set ------------------------------------------------
# 120 real rows: 60 the old code shipped cut, coded or under another name, and
# 60 it had right. "want" is typed from the row's own tags. The rules were made
# on the dev half; the held-out half was only run at the end. judge_1, judge_2 and
# judge_3 hold the rows the judges (2026-12) found worse, coded or cut, each with its cause.
GOLDEN = json.loads((ROOT / "tests" / "fixtures" / "trail_name_golden.json").read_text(encoding="utf-8"))["rows"]


def golden_names(rows):
    """The path of the January export: export_title, wire_name, dedupe_names.
    A row that needed a suffix gets a bare twin, as the wire has."""
    wire, originals, facts = [], {}, {}
    for r in rows:
        title = names.export_title(r["tags"], r.get("title") or r["tags"].get("name"), r["country"])
        for rid, tags in [(r["id"], r["tags"])] + ([(-r["id"], {})] if r["cause"] == "coded / database id" else []):
            wire.append({"id": rid, "country": r["country"], "name": names.wire_name(title, r["country"])})
            originals[rid], facts[rid] = names.source_name(tags, title, r["country"]), tags
    # One twin a name is enough.
    seen = set()
    wire = [w for w in wire if w["id"] > 0 or not (w["name"] in seen or seen.add(w["name"]))]
    names.dedupe_names(wire, originals, facts=facts)
    return {w["id"]: w["name"] for w in wire if w["id"] > 0}


# Two known misses, kept as misses: the expected name was typed without the E7 in
# front, the export keeps the number of an E path. 118 of 120.
GOLDEN_MISSES = {62602: "E7: Murtenica – Sjenica", 67962: "E7: Sjenica – Gradac"}


@pytest.mark.parametrize("half", ["dev", "held_out", "judge_1", "judge_2", "judge_3"])
def test_the_golden_rows_ship_the_name_their_tags_say(half):
    rows = [r for r in GOLDEN if r["half"] == half]
    assert len(rows) == {"dev": 60, "held_out": 60, "judge_1": 21, "judge_2": 22, "judge_3": 1}[half]
    got = golden_names(rows)
    wrong = {r["id"]: (got[r["id"]], r["want"]) for r in rows if got[r["id"]] != r["want"]}
    assert {i: g for i, (g, _want) in wrong.items()} == {r["id"]: GOLDEN_MISSES[r["id"]] for r in rows if r["id"] in GOLDEN_MISSES}


def test_a_slash_is_one_place_with_two_names_not_a_stop():
    src = "Via Alpina Stage 26: Silianer Hütte - Drei-Zinnen-Hütte / Rifugio Locatelli"
    assert len(src) > names.TITLE_MAX and shipped(src, "IT") == src
    # A dash inside a note is no stop either, and a closing abbreviation keeps its dot.
    src = "Lörrach Bahnhof - Rührberg (Westweg östliche Variante / Hochrhein-Höhenweg)"
    assert shipped(src, "DE") == src
    src = "Z (Szentendre, Szigetmonostori rév aut. m. – Álló-rét – Dunabogdány, községháza aut. m.)"
    assert shipped(src, "HU") == "Szentendre, Szigetmonostori rév aut. m. - Dunabogdány, községháza aut. m."


def test_a_stored_title_cut_by_an_older_cap_is_built_again_from_its_tags():
    tags = {"from": "Rifugio Marmolada Pian di Fedaia", "to": "Rifugio Calvi"}
    want = "Rifugio Marmolada Pian di Fedaia to Rifugio Calvi"
    assert names.export_title(tags, "Rifugio Marmolada Pian di Fedaia", "IT") == want
    assert names.title_ladder(tags, title="Rifugio Marmolada Pian di Fedaia", country="IT")["title"] == want
    # Another stored title is kept: its rung needed what only the lab has.
    assert names.export_title(tags, "Walk to Punta Penia", "IT") == "Walk to Punta Penia"


def test_a_name_that_says_nothing_takes_only_tagged_facts():
    tags = {"name": "Wanderweg 911", "from": "Ströden", "to": "Vorderes Umbaltörl"}
    assert shipped_tags(tags, "AT") == "Wanderweg 911: Ströden - Vorderes Umbaltörl"
    assert shipped_tags({"name": "Wanderweg 549"}, "AT") == "Wanderweg 549"      # no fact, the source name stays
    assert shipped_tags({"name": "AV Weg 421 (Wimbachtal)", "from": "Oberlahner", "to": "Wimbachbrücke"}, "DE") \
        == "AV Weg 421 (Wimbachtal)"


def test_the_number_on_the_board_goes_and_a_number_in_the_name_stays():
    assert shipped_tags({"name": "19 Schnittlinger Eiche", "symbol": "Blaue Tafel mit weißer 19"}, "DE") == "Schnittlinger Eiche"
    for src, tags in (("66-Seen-Wanderweg", {"ref": "66"}), ("5-Seenweg", {"ref": "186"}), ("3_Gipfel_Weg", {"ref": "3G"})):
        assert shipped_tags({"name": src, **tags}, "DE") == src.replace("_", " ")


def test_unnamed_node_walks_are_told_apart_by_the_numbers_on_the_posts():
    rows = [{"id": i, "country": "NL", "name": "Walk, 4 km", "distance_m": 4000} for i in (1, 2)]
    names.dedupe_names(rows, {}, facts={1: {"ref": "47-71"}, 2: {"ref": "84-96"}})
    assert [r["name"] for r in rows] == ["Walk, 4 km, node 47 to node 71", "Walk, 4 km, node 84 to node 96"]


def shipped_tags(tags, cc):
    return names.wire_name(names.export_title(tags, tags["name"], cc), cc)


def test_the_golden_names_are_a_fixed_point():
    for r in GOLDEN:
        once = names.wire_name(names.export_title(r["tags"], r.get("title") or r["tags"].get("name"), r["country"]), r["country"])
        assert names.wire_name(once, r["country"]) == once, r["id"]
        assert names.wire_name(names.export_title({"name": once}, once, r["country"]), r["country"]) == once, r["id"]


# -- D7 (data4): what judge 1 found -------------------------------------------

def test_a_code_rides_the_chip_and_never_the_end_of_the_name():
    """"A12 Lienen" shipped as "Lienen, A12": moved, not gone."""
    def row(tags, cc):
        return shipped_tags(tags, cc), names.title_ladder(tags, country=cc)["ref"]
    assert row({"name": "PRC04FAI Caldeira", "ref": "PRC04FAI"}, "PT") == ("Caldeira", "PRC04FAI")
    assert row({"name": "Lennetalweg, L2", "ref": "L2"}, "DE") == ("Lennetalweg", "L2")
    assert row({"name": "VI 3 (Vianden)"}, "LU") == ("Vianden", "VI 3")
    assert row({"name": "Ischlwelle Runde (Jainzen Runde, B2)", "ref": "B2"}, "AT") == ("Ischlwelle Runde (Jainzen Runde)", "B2")
    # Another code in the ref: the chip carries both.
    tvp = {"name": "TVP 20 Alternatieve route Brinkhorsterveer", "ref": "LAW 2", "from": "Brummen", "to": "Wichmond"}
    assert row(tvp, "NL") == ("Alternatieve route Brinkhorsterveer: Brummen - Wichmond", "LAW 2, TVP 20")
    assert row({"name": "E7-12a: Brija\u010d - Uvac", "ref": "E7"}, "RS") == ("E7: Brija\u010d - Uvac", "E7-12a")
    # A word and a number is a name, not a code.
    assert row({"name": "Avala, staza 1", "ref": "2-3-2"}, "RS") == ("Avala, staza 1", "2-3-2")


def test_the_export_keeps_the_mark_the_name_gave_up():
    tvp = {"name": "TVP 09 Alternatieve route met hond", "ref": "LAW 2"}
    once = names.export_ref(tvp, "LAW 2", "NL")
    assert once == "LAW 2, TVP 09" and names.export_ref(tvp, once, "NL") == once
    assert names.export_ref({"name": "Veluwe Zwerfpad"}, "VZP", "NL") == "VZP"
    # Too long for a chip together: the tagged ref stays, it is what the sign says.
    assert names._join_ref("SL-PR 123 Montejaque", "TVP 09") == "SL-PR 123 Montejaque"


def test_also_called_is_silent_when_only_a_code_or_a_symbol_differs():
    for src, shown in (("[M] Mikulov - Rendezvous", "Mikulov - Rendezvous"), ("4. Sn\u00e9ri", "Sn\u00e9ri"),
                       ("P (Tokaj \u2013 Tarcal)", "Tokaj \u2013 Tarcal"), ("SdG 1 Variante Nord", "Variante Nord")):
        assert names.source_label({"name": src}, None, shown) is None, src
    # Another script, a longer chain or another name does add something.
    for src, shown in (("\u0410\u0432\u0430\u043b\u0430", "Avala"), ("Alpenp\u00e4sse-Weg", "Alpine Passes Trail, stage 4"),
                       ("Pasul Prislop - Valea Furului - Bor\u0219a", "Pasul Prislop - Bor\u0219a")):
        assert names.source_label({"name": src}, None, shown) == src


def test_a_stage_without_a_place_takes_its_own_from_and_to():
    tags = {"from": "Domarudden", "to": "Wira bruk"}
    assert shipped_tags({"name": "Roslagsleden, etapp 5", **tags}, "SE") == "Roslagsleden, etapp 5: Domarudden - Wira bruk"
    assert shipped_tags({"name": "Roslagsleden, etapp 5"}, "SE") == "Roslagsleden, etapp 5"
    # Stages of one route stay one trek: the base in front of the marker is the same.
    import treks
    assert treks.parse_stage_name("Roslagsleden, etapp 5: Domarudden - Wira bruk") == ("Roslagsleden", 5, "")


def test_the_map_makers_note_is_no_part_of_the_name():
    assert names.readable("Blindensee-H\u00fcflih\u00fctte (incomplete)", "CH") == "Blindensee-H\u00fcflih\u00fctte"


def test_a_number_that_is_the_name_stays():
    assert shipped_tags({"name": "8000 Jahre Landwirtschaft", "ref": "\u2318 4"}, "DE") == "8000 Jahre Landwirtschaft"
    assert shipped_tags({"name": "1066 Country Walk - Bexhill Link"}, "GB") == "1066 Country Walk - Bexhill Link"
    assert shipped_tags({"name": "432 Goldbrunnenweg", "ref": "432"}, "DE") == "Goldbrunnenweg"     # its own ref


def test_a_long_chain_in_the_last_bracket_is_shortened_inside_it():
    src = "\u0150rz\u0151k \u00f6r\u00f6me \u00fat (S\u00e1rga kereszt) (Kercaszomor - Szent Vencel-templom helye (Pusztatemet\u0151) - Szerdahely)"
    assert len(src) > names.TITLE_MAX
    assert shipped(src, "HU") == "\u0150rz\u0151k \u00f6r\u00f6me \u00fat (S\u00e1rga kereszt) (Kercaszomor - Szerdahely)"


def test_one_place_with_two_names_reads_as_one_stop():
    tags = {"name": "Cammino del beato Enrico - Tappa 1", "from": "Bolzano - Bozen", "to": "Caldaro - Kaltern"}
    assert shipped_tags(tags, "IT") == "Cammino del beato Enrico - Tappa 1: Bolzano/Bozen - Caldaro/Kaltern"


def test_a_stage_number_and_another_code_stay_in_also_called():
    # treks.py reads the stage number of "Brioude - Blesle" from the source name.
    assert names.source_label({"name": "VA 05 : Brioude - Blesle", "ref": "VA05"}, None, "Brioude - Blesle") == "VA 05 : Brioude - Blesle"
    assert names.source_label({"name": "PR 3", "ref": "PR 2bis"}, None, "Plage du Loc'h loop") == "PR 3"
    assert names.source_label({"name": "PR 3", "ref": "PR3"}, None, "Plage du Loc'h loop") is None


def test_same_name_walks_take_the_distance_before_a_code_and_no_place_twice():
    rows = [{"id": 1, "country": "GR", "name": "Agapi-Skalados", "distance_m": 11300},
            {"id": 2, "country": "GR", "name": "Agapi-Skalados", "distance_m": 9400}]
    names.dedupe_names(rows, {1: "M4 Agapi-Skalados", 2: "M4A Agapi-Skalados"}, facts={1: {"from": "Agapi", "to": "Agapi"}})
    assert [r["name"] for r in rows] == ["Agapi-Skalados, 11 km", "Agapi-Skalados, 9.4 km"]


# -- D7 (data4): what judge 2 found -------------------------------------------

def _name_and_chip(tags, cc):
    return shipped_tags(tags, cc), names.title_ladder(tags, country=cc)["ref"]


def test_a_stage_in_the_operators_shorthand_is_said_as_a_stage():
    """"Senda Pirenaica - E16" is etapa 16 of the GR 11, not the European path E16."""
    import treks
    ends = {"from": "Refugi Baiau", "to": "Tavascan"}
    got = shipped_tags({"name": "Senda Pirenaica - E16", "ref": "GR 11", **ends}, "ES")
    assert got == "Senda Pirenaica, stage 16: Refugi Baiau - Tavascan"
    assert treks.parse_stage_name(got) == ("Senda Pirenaica", 16, "")
    # It is not said twice, and the zero of "04" is no new word for the chip.
    assert names.source_label({"name": "Senda Pirenaica - E16"}, None, got) is None
    assert names.source_label({"name": "La travers\u00e9e des Pyr\u00e9n\u00e9es - sec.8"}, None, "La travers\u00e9e des Pyr\u00e9n\u00e9es, section 8") is None
    assert names.title_ladder({"name": "Camino Franc\u00e9s - 04", **ends}, country="ES")["ref"] is None
    assert names.route_facts({"from": "Maarheeze", "to": "2Km Weert"}, "NL") == ["Maarheeze - Weert"]
    # Two places that do not fit beside the name are left out whole.
    tags = {"name": "Senda Pirenaica - E03", "ref": "GR 11", "from": "Sant Quirze de Colera de Dalt", "to": "Mare de D\u00e9u de Requesens"}
    assert shipped_tags(tags, "ES") == "Senda Pirenaica, stage 3"


def test_a_number_that_can_be_a_path_or_a_board_number_is_no_stage():
    ends = {"from": "Bregenz", "to": "Oberstdorf"}
    for tags in ({"name": "Alpenquerung E5", "ref": "E5"},               # its own ref: the European path
                 {"name": "Alpenquerung E5"},                            # no ref that says another code
                 {"name": "Europ\u00e4ischer Fernwanderweg - E5", "ref": "X1"},
                 {"name": "Zubringer zum E11", "ref": "ZE11"},
                 {"name": "Nederlands Kustpad deel 1 - Hoofdroute - E9", "ref": "LAW 5-1"},
                 {"name": "Oberstaufen - 7", "ref": "7"},                # the number on the board
                 {"name": "Waldrunde 7", "ref": "WR"}):
        assert "stage" not in shipped_tags({**tags, **ends}, "DE"), tags
    # Without from and to an E number stays what it is, and so does a number without a route code.
    assert shipped_tags({"name": "Senda Pirenaica - E16", "ref": "GR 11"}, "ES") == "Senda Pirenaica - E16"
    assert shipped_tags({"name": "La travers\u00e9e des Pyr\u00e9n\u00e9es - sec.8"}, "FR") == "La travers\u00e9e des Pyr\u00e9n\u00e9es - sec.8"
    for ref in (None, "CP1"):
        assert shipped_tags({"name": "Canal du Puy - 1", "ref": ref}, "FR") == "Canal du Puy - 1"


def test_a_code_behind_a_dash_or_in_a_bracket_rides_the_chip():
    assert _name_and_chip({"name": "Zwergen - Z2", "ref": "Z2"}, "DE") == ("Zwergen", "Z2")
    assert _name_and_chip({"name": "B\u00fchlertann - RW 7", "ref": "RW7"}, "DE") == ("B\u00fchlertann", "RW7")
    assert _name_and_chip({"name": "B\u00f6hne 1 (B\u00f61)", "ref": "B\u00f61"}, "DE") == ("B\u00f6hne 1", "B\u00f61")
    assert _name_and_chip({"name": "Sentier de la C\u00f4te Bleue - GR51", "ref": "GR51"}, "FR") == ("Sentier de la C\u00f4te Bleue", "GR51")
    assert _name_and_chip({"name": "Sentiero Italia - Molise Q00", "ref": "SI"}, "IT") == ("Sentiero Italia - Molise", "SI, Q00")
    # What stands behind the dash is part of the name: the path it goes to, a word and a number, a word with one glued on.
    # Without a ref that says so, a code behind a dash stays too: a dash mostly joins two places.
    for src, cc in (("Liaison GR34 - GR38", "FR"), ("B\u00fchlertann - RW 7", "DE"), ("Steinbergrundweg - Nr. 18", "DE"), ("Genie\u00dferpfad - 3-Schluchten-Tour", "DE"),
                    ("Oude Kalevallei Wandelroute - Lus 1", "BE"), ("Sofia - Mladost3", "BG"), ("Eijsden-Margraten E7", "NL")):
        assert shipped_tags({"name": src}, cc) == src


def test_a_hungarian_waymark_in_front_goes_to_the_chip():
    for src, want, chip in (("ZT, Di\u00f3sjen\u0151i erd\u00e9szeti tan\u00f6sv\u00e9ny", "Di\u00f3sjen\u0151i erd\u00e9szeti tan\u00f6sv\u00e9ny", "ZT"),
                            ("T, Denev\u00e9r tan\u00f6sv\u00e9ny", "Denev\u00e9r tan\u00f6sv\u00e9ny", "T"),
                            ("KT, \u00c1mos-hegyi pihen\u0151erd\u0151", "\u00c1mos-hegyi pihen\u0151erd\u0151", "KT"),
                            ("Z P\u00f3zva - Zalaegerszeg", "P\u00f3zva - Zalaegerszeg", "Z")):
        assert _name_and_chip({"name": src}, "HU") == (want, chip)
        assert names.export_ref({"name": src}, None, "HU") == chip       # an export before trails_attributes shows it too
    # IVV is a walking body, and elsewhere a single letter is a word.
    assert shipped_tags({"name": "IVV, Tatai k\u00f6rt\u00fara"}, "HU") == "IVV, Tatai k\u00f6rt\u00fara"
    assert shipped_tags({"name": "Z Michniowa na Kamie\u0144"}, "PL") == "Z Michniowa na Kamie\u0144"
    assert shipped_tags({"name": "A Coventry Way", "ref": "ACW"}, "GB") == "A Coventry Way"
    assert _name_and_chip({"name": "A Lauf- und Nordicwalkingstrecke", "ref": "A"}, "AT") == ("Lauf- und Nordicwalkingstrecke", "A")


def test_the_chip_does_not_say_one_code_in_two_scripts():
    # The ref of 67998 holds a Cyrillic letter: "S\u0422326".
    tags = {"name": "ST326 Novi Sad - Sremski Karlovci", "ref": "S\u0422326"}
    assert _name_and_chip(tags, "RS") == ("Novi Sad - Sremski Karlovci", "S\u0422326")
    assert names._join_ref("\u0421\u0422326", "ST326") == "\u0421\u0422326"
    assert names._join_ref("LAW 2", "TVP 09") == "LAW 2, TVP 09"


# -- the replay (scripts/quality/trail_names_replay.py) ------------------------

def _replay_module():
    import importlib.util
    spec = importlib.util.spec_from_file_location("trail_names_replay", ROOT / "scripts" / "quality" / "trail_names_replay.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _replay_rows(*wanted):
    return [{"id": i, "country": cc, "category": "hike", "name": n, "distance_m": 9000 + i, "ascent_m": 100, "_counted": True}
            for i, (cc, n) in enumerate(wanted, 1)]


NEW_NAMES = (("NL", "Marskramerpad, stage 6: Holten - Lettele"),
             ("NL", "Nederlands Kustpad deel 3, sectie 03: Makkum - Harlingen"),
             ("AT", "BergeSeen Trail 15: Gosau-Hintertal - Hallstatt"),
             ("DE", "Moselsteig Etappe 12: Traben-Trarbach - Reil"),
             ("GB", "West Highland Way"))


def test_the_replay_takes_the_stage_names_the_export_writes():
    rp = _replay_module()
    res = rp.replay(_replay_rows(*NEW_NAMES))
    assert res["unclean_after"] == 3 and res["kept_stage"] == 3
    assert (res["unclean_left"], res["changed"], res["accept"]) == (0, 0, True)


def test_the_replay_still_counts_a_name_that_is_only_a_stage_or_a_code():
    rp = _replay_module()
    for name in ("Etappe 5", "Stage 12", "Wanderweg Etappe 3", "LK 08", "Wanderweg 543", ""):
        assert rp.unclean_left(name), name
    # A stage word does not hide another problem of the same name.
    assert rp.unclean_left("E4 alpin, Etappe 3: Rax - Mattersburg") == ["network_code_in_name", "code_fragment"]


def test_the_replay_fails_on_a_planted_bad_name(monkeypatch):
    rp = _replay_module()
    rows = _replay_rows(*NEW_NAMES, ("AT", "Rundweg Almsee 12 km"))
    plain = rp.run_one
    assert rp.replay([dict(r) for r in rows])["accept"]
    cut = {"Marskramerpad, stage 6: Holten - Lettele": ("Marskramerpad, stage 6: Holten - Let", "end_losses_unexplained"),
           "West Highland Way": ("West Highland", "worse_than_wire"),
           "Rundweg Almsee 12 km": ("Rundweg Almsee 12", "unit_dropped")}
    for name, (bad, counter) in cut.items():
        monkeypatch.setattr(rp, "run_one", lambda n0, cc, name=name, bad=bad: bad if n0 == name else plain(n0, cc))
        res = rp.replay([dict(r) for r in rows])
        assert res[counter] >= 1 and not res["accept"], (bad, res)


def test_the_replay_fails_when_more_names_are_unclean_than_measured(monkeypatch):
    rp = _replay_module()
    monkeypatch.setattr(rp, "MAX_UNCLEAN", 0)
    assert rp.replay(_replay_rows(*NEW_NAMES))["accept"]
    assert not rp.replay(_replay_rows(*NEW_NAMES, ("DE", "Wanderweg 543")))["accept"]
