"""Why a dossier may lose a block or a key: the cause, checked (D1, D15, D25).

Tier: Library (the dossier layer of gate.py)

The dossier is built from other files that have a gate of their own. When such
a file changed on purpose, the dossier has to follow, and until 2026-12-25 the
gate could only say no: the box compares every run with the dossiers in git, so
nothing after 2026-10-30 got through. This names the drops that are meant. A
drop has one of these four causes or it stays refused:

nature   every beach, lake or mountain the block showed has left the rated list
         of its own file (continent-app/public/{layer}/{CC}.json). One that is
         still rated there, a file that is missing or holds no rated row, or a
         count that says the block hid more rows than it showed: refused.
lead     the opening line was one of the catalogue's template sentences, and
         the new dossier has a text with a source in its place.
badge    the country badge is gone because the new rank lies past the badges
         the country gives (country_context_layer.py). No rank: refused.
named    the exact place, block, key and old value stand in
         dossier_drops.json, each with its reason.

It only reads those files. ASCII clean, no em dashes.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

NATURE = ("beaches", "lakes", "mountains")
NAMED_FILE = Path(__file__).with_name("dossier_drops.json")
# build_dossier.TEMPLATE_BLURB_RE, not imported: the builder loads far more than a gate needs.
TEMPLATE_RE = re.compile(r"known for its|worth a look for", re.I)
MIN_TEXT = 100      # characters of sourced text that may stand in for a template line


def old_value(row, block, key):
    """What a named drop is held against: the value, and for a walk its stops."""
    value = row.get(key) if key else row
    if block == "walk" and not key:
        return [s.get("id") for s in value.get("stops") or []]
    if key == "designations":
        return [d.get("kind") for d in value]
    return value


def badges_of(n):
    """How many badges a country of `n` places gives. Imported here and not at
    the top: the gate also runs where the pipeline's own packages are absent."""
    sys.path.append(str(Path(__file__).resolve().parents[1]))
    from country_context_layer import MIN_BADGED, TOP_SHARE
    return max(MIN_BADGED, round(TOP_SHARE * n))


class Reasons:
    """why(place, old blocks, new blocks, block, key) gives the reason or None."""

    def __init__(self, base, named=None):
        self.public = Path(base) / "continent-app" / "public"
        self.rated = {}
        rows = json.loads(NAMED_FILE.read_text(encoding="utf-8"))["drops"] if named is None else named
        self.named = {(r["place"], r["block"], r.get("key")): r for r in rows}

    def _rated(self, layer, cc):
        """The ids on the rated list of one country; None when there is nothing to check against."""
        at = (layer, cc)
        if at not in self.rated:
            path = self.public / layer / f"{cc}.json"
            rows = json.loads(path.read_text(encoding="utf-8")).get(layer) if path.exists() else None
            self.rated[at] = {str(r.get("id")) for r in rows} if rows else None
        return self.rated[at]

    def _left(self, block, layer):
        """True when every row the block showed of this layer is off the rated list."""
        rows = block.get(layer) or []
        count = (block.get("counts") or {}).get(layer, len(rows))
        if not rows or count != len(rows):
            return False
        for r in rows:
            ids = self._rated(layer, r.get("cc"))
            if ids is None or r.get("id") is None or str(r["id"]) in ids:
                return False
        return True

    def why(self, place, prev, new, block, key=None):
        old = prev[block]
        if block in ("nearby", "around"):
            if key:
                layer = key.removeprefix("counts.")
                if layer in NATURE and self._left(old, layer):
                    return f"{layer} left the rated list of their own file"
            else:
                held = [k for k in old if k not in ("radius_km", "counts") and old[k]]
                if held and all(k in NATURE and self._left(old, k) for k in held):
                    return "every beach, lake and mountain of the block left the rated list"
        if (block, key) == ("intro", "lead"):
            text = new["intro"]
            if TEMPLATE_RE.search(old["lead"]) and len(text.get("body") or "") >= MIN_TEXT and text.get("grounding"):
                return "a sourced text instead of a template sentence"
        if (block, key) == ("verdict", "country_badge"):
            rank, n = new["verdict"].get("country_rank"), new["verdict"].get("country_n")
            if rank and n and rank > badges_of(n):
                return "the new rank lies past the badges of the country"
        hit = self.named.get((place, block, key))
        if hit and hit["was"] == old_value(old, block, key):
            return f"named: {hit['why']}"
        return None
