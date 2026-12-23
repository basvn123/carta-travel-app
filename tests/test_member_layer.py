"""A named village of an area is looked for around that area (K1, lane P):
the name alone put the Cinque Terre's Monterosso on Sicily."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))

import member_layer as ml  # noqa: E402


def grid_of(*rows):
    grid = {}
    for r in rows:
        grid.setdefault((int(r[1] / 0.2), int(r[2] / 0.2)), []).append(r)
    return grid


SICILY = ("Monterosso", 37.64282, 15.09128, 900)
LIGURIA = ("Monterosso al Mare", 44.14607, 9.65430, 1400)


def test_the_village_beside_its_parent_wins_from_a_namesake_far_away():
    row = ml.required_near("Monterosso", grid_of(SICILY, LIGURIA), 44.1278, 9.7104)
    assert row == ("Monterosso al Mare", 44.14607, 9.65430)


def test_a_namesake_far_away_is_never_taken():
    assert ml.required_near("Monterosso", grid_of(SICILY), 44.1278, 9.7104) is None
    assert ml.required_near("Monterosso", grid_of(SICILY), None, None) is None


def test_the_exact_name_wins_from_a_longer_one():
    near = ("Monterosso", 44.14, 9.66, 10)
    assert ml.required_near("Monterosso", grid_of(LIGURIA, near), 44.1278, 9.7104)[0] == "Monterosso"
