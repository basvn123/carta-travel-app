"""Hero bans (D17, wave 2 step 1.5): wrong-subject words, whole words only."""
import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("hero_bans_t", ROOT / "pipeline" / "photos" / "hero_bans.py")
hb = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(hb)


def test_the_research_cases_are_banned():
    assert "portrait" in hb.banned("https://upload.wikimedia.org/x/Official_portrait_of_Keir_Starmer_crop_2.jpg")
    assert "emblem" in hb.banned("Flag_of_Tenno.svg")
    assert "svg" in hb.banned("https://upload.wikimedia.org/thumb/960px-Flag_of_Tenno.svg.png")
    assert "emblem" in hb.banned("Coat_of_arms_of_Luynes.png")
    assert "map" in hb.banned("Heathfield_locator_map.png")
    assert "animal" in hb.banned("Fur_Island_grizzly_bear.jpg")
    assert "not_photo" in hb.banned("Logo_Garrucha.png")


def test_clean_real_names_do_not_trip():
    for name in ("Beara_Peninsula_view.jpg", "Flagstaff_Hill.jpg", "Naousa_town_square.jpg",
                 "Mapledurham_House.jpg", "Coinage_museum.jpg", "Stampa_old_town.jpg", "Bearsden_station.jpg"):
        assert hb.banned(name) == [], name


def test_the_subjects_own_name_is_not_read():
    assert hb.banned("Map_town_hall.jpg", "Map") == []
    assert hb.banned("Map_town_hall.jpg", "Hythe") == ["map"]
    assert hb.banned("President_beach_sunset.jpg", "President") == []
    assert hb.banned("Bear_Island_coast.jpg", "Bear Island") == []


def test_a_url_is_read_by_its_file_not_its_folder_or_query():
    assert hb.banned("https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Hythe_Kent_harbour.jpg/960px-Hythe_Kent_harbour.jpg?x=map") == []
    assert hb.is_banned("https://commons.wikimedia.org/wiki/File:Map_of_Roussillon.svg")


def test_a_file_of_one_wikipedia_needs_its_licence_read():
    """An album cover ("fair use" on the English Wikipedia) stood on the card of Grazie in Italy (2026-12-26)."""
    at = "https://upload.wikimedia.org/wikipedia/"
    assert hb.banned(at + "en/d/de/Grazie.album.jpg") == ["local_wiki"]
    assert hb.banned(at + "ro/b/b3/Catedrala_Bacau_%288370387867%29.jpg") == ["local_wiki"]
    assert hb.banned(at + "zh-min-nan/thumb/a/ab/Town.jpg/960px-Town.jpg") == ["local_wiki"]
    assert hb.banned(at + "commons/thumb/a/ab/Grazie.jpg/960px-Grazie.jpg") == []
    assert hb.banned(at + "en/thumb/d/da/Casa_de_la_Vall_4.JPG/960px-Casa_de_la_Vall_4.JPG") == []
    rows = json.loads((ROOT / "pipeline" / "photos" / "local_wiki_files.json").read_text(encoding="utf-8"))["files"]
    for name, row in rows.items():
        assert re.fullmatch(r"Public domain|CC0|CC BY(-SA)? \d\.\d", row["licence"]), name
    # Creative Commons owes a name; this page gives none, and the owner has still to say what happens to it.
    assert [n for n, r in rows.items() if r["licence"].startswith("CC BY") and not r["by"]] == ["en:Spain-calella-beach.jpg"]


def test_the_same_words_in_other_languages():
    for name, tag in (("Bandera_de_Tenno.png", "emblem"), ("Gravedona-Stemma.png", "emblem"), ("Hanko.vaakuna.jpg", "emblem"),
                      ("Brasão_de_Lagos.png", "emblem"), ("Situacion_Castro_Caldelas.PNG", "map"), ("Argentario_dal_satellite.jpg", "map")):
        assert hb.banned(name) == [tag], name


def test_the_harvest_never_takes_a_banned_file(monkeypatch):
    """harvest_images: not over a hero, and not for a place without one (no photo beats a flag)."""
    import sys
    monkeypatch.syspath_prepend(str(ROOT / "pipeline"))
    sys.modules.pop("harvest_images", None)
    import harvest_images as hi
    flag = {"original": "https://upload.wikimedia.org/x/Flag_of_Tenno.svg"}
    photo = {"original": "https://upload.wikimedia.org/x/Tenno_shrine.jpg"}
    assert hi._wrong_picture({"city": "Tenno", "image": {"url": "https://x/Old.jpg"}}, flag)
    assert hi._wrong_picture({"city": "Tenno"}, flag)
    assert not hi._wrong_picture({"city": "Tenno"}, photo)
