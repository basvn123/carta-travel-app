"""Why a dossier may lose a block or a key: the cause, checked (D1, D15, D25).

Tier: Library (the dossier layer of gate.py)

The dossier is built from other files that have a gate of their own. When such
a file changed on purpose, the dossier has to follow, and until 2026-12-25 the
gate could only say no: the box compares every run with the dossiers in git, so
nothing after 2026-10-30 got through. This names the drops that are meant. A
drop has one of these five causes or it stays refused:

nature   every beach, lake or mountain the block showed has left the rated lists
         (continent-app/public/{layer}/{CC}.json), and no rated one lies within
         the reach the builder uses, so the block has nothing left to show.
         Refused: a row that is still rated in any country; a country file, its
         own or one that had a rated row within that reach, that is missing or
         holds under 80 percent of the rated rows it had; an `around` without a
         count or with more counted than shown; rows of that kind that are
         still in the new block.
lead     the opening line was one of the catalogue's template sentences, and
         the new dossier has a text with a source in its place that names the
         place in its opening (dossier/place_text.py).
text     the old text was about something else (dossier/place_text.py): it named
         neither the place nor its country, it was a list of namesakes or about
         a person, or it is one of five read by hand. The page keeps its
         opening line or its short text.
badge    the country badge is gone because the new rank lies past the badges
         the country gives (country_context_layer.py). A rank that is no whole
         number from 1 to the number of places: refused.
named    the exact place, block, key and old value stand in
         dossier_drops.json, each with its reason.

It only reads those files. ASCII clean, no em dashes.
"""
from __future__ import annotations

import importlib.util
import json
import math
import re
import sys
from pathlib import Path

NATURE = ("beaches", "lakes", "mountains")
NAMED_FILE = Path(__file__).with_name("dossier_drops.json")
# build_dossier.TEMPLATE_BLURB_RE, not imported: the builder loads far more than a gate needs.
TEMPLATE_RE = re.compile(r"known for its|worth a look for", re.I)
MIN_TEXT = 100      # characters of sourced text that may stand in for a template line
MIN_KEPT = 0.8      # a country file with a smaller share of its rated rows proves nothing
# build_dossier.NEARBY_RULES (radius by class), AROUND_KM and INSIDE_KM; a test holds them together.
NEAR_KM = {
    "beaches": {"village": 15, "town": 15, "city": 25, "metro": 35, "area": 35},
    "lakes": {"village": 20, "town": 20, "city": 30, "metro": 40, "area": 40},
    "mountains": {"village": 25, "town": 25, "city": 40, "metro": 60, "area": 60},
}
AROUND_KM = 20
INSIDE_KM = 0.8

# By path: the dossier folder also holds a common.py, a name other folders use too.
_spec = importlib.util.spec_from_file_location(
    "place_text", Path(__file__).resolve().parents[1] / "dossier" / "place_text.py")
place_text = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(place_text)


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


def km_between(la1, lo1, la2, lo2):
    p1, p2 = math.radians(la1), math.radians(la2)
    a = (math.sin((p2 - p1) / 2) ** 2
         + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lo2 - lo1) / 2) ** 2)
    return 2 * 6371.0 * math.asin(math.sqrt(a))


class Reasons:
    """why(place, old blocks, new blocks, block, key) gives the reason or None.

    before(path) gives the previous version of a repo file, or None. Without
    it no nature drop is explained: there is nothing to hold the files against."""

    def __init__(self, base, named=None, before=None, listed=None):
        self.public = Path(base) / "continent-app" / "public"
        self.before = before or (lambda path: None)
        self.listed = listed or (lambda folder: [])
        self.lists, self.whole, self.had = {}, {}, {}
        rows = json.loads(NAMED_FILE.read_text(encoding="utf-8"))["drops"] if named is None else named
        self.named = {(r["place"], r["block"], r.get("key")): r for r in rows}

    def _rated(self, layer):
        """{country: rated rows} of one layer, over every country file."""
        if layer not in self.lists:
            self.lists[layer] = {
                p.stem: json.loads(p.read_text(encoding="utf-8")).get(layer) or []
                for p in sorted((self.public / layer).glob("[A-Z][A-Z].json"))}
        return self.lists[layer]

    def _had(self, layer):
        """{country: rated rows} of one layer as they were before."""
        if layer not in self.had:
            folder = f"continent-app/public/{layer}"
            self.had[layer] = {
                n[:2]: (self.before(f"{folder}/{n}") or {}).get(layer) or []
                for n in self.listed(folder) if re.fullmatch(r"[A-Z]{2}\.json", n)}
        return self.had[layer]

    def _is_whole(self, layer, cc):
        """True when the country file still holds about the rated rows it had."""
        at = (layer, cc)
        if at not in self.whole:
            now, was = len(self._rated(layer).get(cc) or []), len(self._had(layer).get(cc) or [])
            self.whole[at] = bool(now and was and now >= MIN_KEPT * was)
        return self.whole[at]

    def _in_reach(self, block, layer, place, files):
        """The countries of `files` with a rated row the builder would show at this place."""
        lat, lon, radii = place["lat"], place["lon"], NEAR_KM[layer]
        low, high = (0, AROUND_KM) if block == "around" else (
            INSIDE_KM, radii.get(place.get("class"), radii["town"]))
        return [cc for cc, rows in files.items() if any(
            r.get("name") and r.get("lat") is not None and abs(r["lat"] - lat) <= 1
            and low <= km_between(lat, lon, r["lat"], r["lon"]) <= high for r in rows)]

    def _left(self, block, layer, prev, new):
        """True when every row the block showed of this layer is off the rated
        lists and the builder has none to put in their place."""
        old, place = prev[block], new.get("place") or {}
        rows = old.get(layer) or []
        if place.get("lat") is None or place.get("lon") is None:
            return False
        # `nearby` never says how many it hid; there the reach is what tells.
        count = (old.get("counts") or {}).get(layer) if block == "around" else len(rows)
        if not rows or count != len(rows) or (new.get(block) or {}).get(layer):
            return False
        rated = {str(r.get("id")) for rs in self._rated(layer).values() for r in rs}
        for r in rows:
            if r.get("id") is None or str(r["id"]) in rated or not self._is_whole(layer, r.get("cc")):
                return False
        # The block may have hidden rows of the country next door: a file that had one here must be whole too.
        if not all(self._is_whole(layer, cc) for cc in self._in_reach(block, layer, place, self._had(layer))):
            return False
        return not self._in_reach(block, layer, place, self._rated(layer))

    def why(self, place, prev, new, block, key=None):
        old = prev[block]
        if block in ("nearby", "around"):
            if key:
                layer = key.removeprefix("counts.")
                if layer in NATURE and self._left(block, layer, prev, new):
                    return f"{layer} left the rated list of their own file"
            else:
                held = [k for k in old if k not in ("radius_km", "counts") and old[k]]
                if held and all(k in NATURE and self._left(block, k, prev, new) for k in held):
                    return "every beach, lake and mountain of the block left the rated list"
        if block == "intro" and key in ("lead", "body", "grounding"):
            text, at = new["intro"], new.get("place") or {}
            body = (text.get("body") or "").strip()
            if key == "lead":
                if (TEMPLATE_RE.search(old["lead"]) and len(body) >= MIN_TEXT and text.get("grounding")
                        and old["lead"].strip() not in body
                        and place_text.opening_names(body, at.get("name"))):
                    return "a sourced text instead of a template sentence"
            elif not body and (text.get("lead") or text.get("short")) and old.get("body"):
                # Held against the name it had then: a name that broke in this build proves nothing.
                was = prev.get("place") or {}
                if was.get("name") and was.get("country") and not place_text.is_about(
                        old["body"], was["name"], was["country"]):
                    return "the old text was about something else"
        if (block, key) == ("verdict", "country_badge"):
            rank, n = new["verdict"].get("country_rank"), new["verdict"].get("country_n")
            if type(rank) is int and type(n) is int and badges_of(n) < rank <= n:
                return "the new rank lies past the badges of the country"
        hit = self.named.get((place, block, key))
        if hit and hit["was"] == old_value(old, block, key):
            return f"named: {hit['why']}"
        return None
