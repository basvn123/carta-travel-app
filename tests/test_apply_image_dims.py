"""The size of a hero photo survives a build (D2): harvest_images.patch() writes
every hero block afresh, without w and h, and apply_image_dims.py --offline must
put them back from the cache, with no request to any site."""
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
import apply_image_dims as dims  # noqa: E402
import harvest_images as harvest  # noqa: E402

UP = "https://upload.wikimedia.org/wikipedia/"


def hero(project, name):
    return {"thumb": f"{UP}{project}/thumb/a/ab/{name}/960px-{name}", "original": f"{UP}{project}/a/ab/{name}",
            "title": name, "url": f"https://en.wikipedia.org/wiki/{name}"}


@pytest.fixture
def files(tmp_path, monkeypatch):
    master, sizes, images = (tmp_path / n for n in ("master.json", "sizes.json", "images.json"))
    old = {"url": f"{UP}commons/x.jpg", "w": 4000, "h": 3000}
    master.write_text(json.dumps({"destinations": {k: {"city": k, "image": dict(old)} for k in ("Commons", "Local", "New")}}), encoding="utf8")
    images.write_text(json.dumps({"Commons": hero("commons", "Old_town.jpg"), "Local": hero("en", "Casa.jpg"),
                                  "New": hero("commons", "Harbour.jpg")}), encoding="utf8")
    sizes.write_text(json.dumps({"File:Old town.jpg": {"width": 4000, "height": 3000},
                                 "en@File:Casa.jpg": {"width": 1600, "height": 1200}}), encoding="utf8")
    monkeypatch.setattr(harvest, "TARGETS", [master])
    monkeypatch.setattr(harvest, "CACHE", images)
    # A file of one Wikipedia counts only when its licence was read (D17).
    monkeypatch.setattr(harvest.HERO_BANS, "LICENCES_READ", frozenset({"en:Casa.jpg"}))
    monkeypatch.setattr(dims, "PRIMARY", master)
    monkeypatch.setattr(dims, "META_CACHE", sizes)
    monkeypatch.setattr(dims, "IMG_CACHE", images)

    def no_network(*_a, **_k):
        raise AssertionError("--offline asked a site")
    monkeypatch.setattr(dims, "fetch", no_network)
    return master, sizes, images


def shapes(master):
    d = json.loads(master.read_text(encoding="utf8"))["destinations"]
    return {k: (v["image"].get("w"), v["image"].get("h")) for k, v in d.items()}


def test_the_patch_drops_the_sizes_and_the_offline_step_brings_them_back(files):
    master, sizes, images = files
    before = sizes.read_bytes(), images.read_bytes()
    assert set(shapes(master).values()) == {(4000, 3000)}

    harvest.patch()
    assert set(shapes(master).values()) == {(None, None)}

    assert dims.main(["--offline"]) == 0
    # New has no size in the cache: it stays empty, never the old photo's size.
    assert shapes(master) == {"Commons": (4000, 3000), "Local": (1600, 1200), "New": (None, None)}
    assert (sizes.read_bytes(), images.read_bytes()) == before
