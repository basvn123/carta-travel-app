"""D25 (2026-12-08): sea beaches, marinas and coastal campsites stay off the
lake tab. Cases are real rows from the box's lake caches."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
sys.path.insert(0, str(ROOT / "pipeline" / "lakes"))

import export_lakes as el  # noqa: E402


def row(name, wtype="Coastal", km=0.3, area_km2=0.02, sitelinks=0, **extra):
    water = {"type": wtype, "km": km} if wtype else {}
    return {"name": name, "water": water, "area_km2": area_km2,
            "sitelinks": sitelinks, **extra}


def test_sea_beaches_marinas_and_campsites_are_left_out():
    for lake in (row("Praia do Magoito", km=0.36, area_km2=0.0281, wd="Q10353035"),
                 row("Praia da Conceição", km=0.02, area_km2=0.0091),
                 row("Beach of Durrës", km=0.8, area_km2=0.1318),
                 row("Sunset Beach", km=2.5, area_km2=0.001),
                 row("Παραλία Ιξιάς", km=2.0, area_km2=0.031),
                 row("Marina Pirovac", km=0.5, area_km2=0.044),
                 row("Camping Ježevac", km=0.4, area_km2=0.104),
                 row("Il Tridente", km=0.6, area_km2=0.107),
                 row("Platja de les Fonts", km=2.0, area_km2=0.01),
                 row("UCD Gym Members Car Park", km=2.5, area_km2=0.002),
                 row("Meri-Rastilan venesatama", km=0.3, area_km2=0.02),
                 row("Aurinkolahti", km=0.2, area_km2=0.05, sitelinks=6),
                 row("Långholmens gasthamn", km=1.5, area_km2=0.01, sitelinks=6),
                 row("Ría de Betanzos", wtype="Transitional", km=1.5, area_km2=24.0,
                     sitelinks=12)):
        assert el.sea_beach(lake), lake["name"]


def test_a_bay_on_a_lake_is_not_the_sea():
    assert not el.sea_beach(row("Hodson Bay", wtype="Lake", km=0.2, area_km2=1.0))


def test_real_lakes_and_lagoons_stay():
    for lake in (row("Lille Vejlesø", km=0.7, area_km2=0.436),
                 row("Lake Butrint", wtype="Transitional", km=0.5, area_km2=16.3, sitelinks=18),
                 row("Tsoukalio Lagoon", km=0.4, area_km2=0.0),
                 row("Lagoa do Ilhéu de Vila Franca do Campo", km=0.2, area_km2=0.017),
                 row("Estany Pudent", km=0.9, area_km2=3.4, sitelinks=6),
                 row("Salines de Calp", km=0.4, area_km2=0.3, sitelinks=6),
                 row("Stagno Notteri", km=0.5, area_km2=0.4, sitelinks=6),
                 row("Lohjanjärvi", km=0.5, area_km2=0.3, sitelinks=20),
                 row("Kallavesi lahti", wtype="Lake", km=0.2),
                 row("Rokle", wtype="Lake", km=0.12),
                 row("Lagoa Rasa", wtype=None),
                 row("Strandbad Wannsee", wtype="Lake", km=0.1),
                 row("Praia Fluvial do Alamal", wtype="River", km=0.1),
                 row("Spiaggia di Calamosche", km=0.4, area_km2=0.015,
                     seed={"why": "famous"})):
        assert not el.sea_beach(lake), lake["name"]


def test_far_site_without_a_beach_name_stays():
    # A small coastal-site neighbour 2 km off, named like a lake would be.
    assert not el.sea_beach(row("Kitros Salt Ponds", km=2.0, area_km2=0.0, sitelinks=1))
    assert not el.sea_beach(row("Drage", km=2.0, area_km2=0.091))
