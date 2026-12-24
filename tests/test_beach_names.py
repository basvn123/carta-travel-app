"""D25 (2026-12-24): a nameless beach that borrowed the name of the village next
door is not rated on the village's photographs."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
sys.path.insert(0, str(ROOT / "pipeline" / "beaches"))

import export_beaches as eb  # noqa: E402


def img(name, evidence="name", caption=""):
    return {"file": f"File:{name}", "evidence": evidence, "caption": caption,
            "author": "A", "license": "CC BY-SA 4.0", "url": f"https://x/{name}"}


def beach(name, *images, src="osm_near", **extra):
    return {"name": name, "name_src": src, "images": list(images), **extra}


def test_the_village_next_door_does_not_name_a_beach():
    rieka = beach("Rieka", *[img(f"Motorest Rieka {i}.jpg") for i in range(4)])
    assert eb.borrowed_name(rieka)
    assert eb.usable_images(rieka) == []
    assert not eb.photo_gate(rieka)
    assert not eb.publishable(rieka)


def test_a_bay_names_its_beach():
    bay = beach("Three Cliffs Bay", *[img(f"Three Cliffs {i}.jpg") for i in range(4)])
    assert not eb.borrowed_name(bay)
    assert len(eb.usable_images(bay)) == 4


def test_a_photograph_that_says_beach_proves_the_name():
    for proof in (img("Strand bei Jellenbek.jpg"),
                  img("Jellenbek 01.jpg", caption="The beach of Jellenbek")):
        row = beach("Jellenbek", proof, img("Jellenbek church square.jpg"))
        assert not eb.borrowed_name(row)
        assert [i["file"] for i in eb.usable_images(row)] == [proof["file"]]


def test_a_name_of_its_own_and_a_seed_are_left_alone():
    own = beach("Rieka", *[img(f"Rieka {i}.jpg") for i in range(4)], src="osm")
    assert not eb.borrowed_name(own) and len(eb.usable_images(own)) == 4
    assert not eb.borrowed_name(beach("Rieka", seed={"why": "famous"}))


def test_the_famous_ones_that_were_missing_are_seeded():
    rows = json.loads((ROOT / "data/famous/seed_beaches.json").read_text(encoding="utf-8"))["rows"]
    ids = {r["wd"] for r in rows}
    # Durdle Door, Elafonisi, Ses Illetes, Cala Mariolu, Barceloneta
    assert {"Q1267296", "Q53630572", "Q6126237", "Q3649989", "Q1053014"} <= ids
