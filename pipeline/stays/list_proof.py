"""Does the bed list of a place stand in that place? (D10, data4 wave 10)

Booking answers a name, not a place. Cervo on the Ligurian coast got the villas of
Porto Cervo in Sardinia, 330 km away, and the price said "measured". A list read by
hand (search_text.json) cannot be complete, so every list has to show from its own rows
where it stands:

  right      enough of its properties carry the name of something near the place, or are
             listed by a proven neighbour too
  wrong      they carry the names of one other area, and hardly any of this one
  unchecked  neither. The price may stay, but it reads as an estimate

It fails closed: no evidence is "unchecked", never "right".

What a slug can say. A property key is a country and a name ("it/dimora-lombardi-portocervo").
Every run of words in it that is also (part of) the name of a town, village, lake, beach,
peak or sight is looked up with ALL the spots in that country that carry it:

  * "porto cervo" is one spot, 330 km off: evidence for that spot.
  * "cervo" is the village and every longer name that holds it (Porto Cervo): it points two
    ways, so it proves nothing. The place's own name is no exception.
  * "villa", "sole", "park" lie everywhere, or turn up in the lists of far away places. How
    often is learned from the journal (Rules.common), not from a list of words.

One spelling is one name: slugs drop accents and join words ("portocervo").

Read only: the journal, GeoNames cities500, the OSM settlements, the catalogue and the app's
own layers. Nothing here asks a website.

Usage:  python pipeline/stays/list_proof.py --out proof.json [--csv proof.csv]
"""

import argparse
import csv
import json
import math
import re
import statistics
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

RIGHT, WRONG, UNCHECKED = "right", "wrong", "unchecked"


class Rules:
    """Every threshold, with its reason. Measured on the October 2026 journal
    (`.work/2026-11-19-fix-data4/w10/build.md`)."""
    # Distance, in km.
    near_km = 25.0       # a town's list reaches about this far: Booking fills a page from the villages around
    far_km = 35.0        # from here a name stands for another area. Between the two it only says "not here"
    wide_km = 75.0       # islands, regions, metros and airport rows have lists spread this wide, which is not wrong
    split_km = 60.0      # a name with spots this far apart is two places, so it points nowhere
    # Names.
    letters = 4          # shorter names ("ulm", "bar") are words in some language
    joined = 8           # a joined name ("portocervo") needs this many letters, or it is part of a word
    gram = 5             # the longest name looked for, in words
    common = 0.03        # a name in more than 3 in 100 of the country's far lists is a common word
    lists_min = 40       # a country with fewer lists cannot show what is common: count as if it had this many
    # What makes a list right.
    min_near = 5         # properties that must point at the place: two or three may be a street's or an owner's name
    min_share = 0.08     # and this share of the list: 5 of 150 may be chance
    few_near = 3         # three will do when they are a fifth of a short list (an island with 8 hotels), or when
    few_share = 0.20     # the list also says the place's own name this often. That name alone may be a namesake's,
    own_said = 5         # but it leaves only the places that carry it, and the three settle which of them it is
    few_names = 2        # and then in at least two different names
    luck = 0.2           # near names a far list would show by accident may explain at most this part of the count
    half = 0.5           # half of what can be placed must stand near, or the list is centred elsewhere
    # What makes a list wrong.
    min_far = 5          # properties that must point at one other area
    min_names = 3        # carried by this many different names (one is a chain or a street), unless the
    #                      name holds the place's own ("Campulung Moldovenesc"): that is the namesake
    clear = 3.0          # one side needs this many times the other. Less is a mixed list: unchecked
    # The price alarm (`price_alarm`).
    alarm_km = 60.0      # neighbours no further than this
    alarm_places = 5     # and at least this many, or one odd neighbour makes the level
    alarm_x = 2.0        # a price this many times the neighbours' median, or under one part in this many


# Words that join names. They never make one: "in rennes" is Rennes, with all its namesakes.
LINK = frozenset("""a al am an and at auf aux by d da dal dalla de degli dei del dell della delle den der des di die do dos
e el en et fra gli i il im in is it its km l la las le les lo los na nad near next no o od of on or os pod pri s sous
sul sulla sur the to u und v ve w with y z za zu zum zur""".split())
_ASCII = str.maketrans({"ł": "l", "Ł": "L", "ø": "o", "Ø": "O", "đ": "d", "Đ": "D", "ß": "ss", "æ": "ae", "Æ": "Ae",
                        "œ": "oe", "Œ": "Oe", "ı": "i", "ð": "d", "Ð": "D", "þ": "th", "Þ": "Th", "’": " ", "'": " "})


def words(text):
    """A name as a slug would write it, in words: "Sant'Agata" is ("sant", "agata")."""
    if not text.isascii():
        text = unicodedata.normalize("NFKD", text.translate(_ASCII)).encode("ascii", "ignore").decode()
    return tuple(re.findall(r"[a-z]+", text.lower()))


def country(key):
    """The country of a property key. Booking files Northern Cyprus under its own code."""
    cc = key.partition("/")[0].upper()
    return {"XY": "CY"}.get(cc, cc)


def km(a, b):
    return 111.2 * math.hypot(a[0] - b[0], (a[1] - b[1]) * math.cos(math.radians(a[0])))


def _grams(ws, most):
    """Every run of words in a name that does not start or end on a joining word."""
    for a in range(len(ws)):
        if ws[a] in LINK:
            continue
        for b in range(a + 1, min(len(ws), a + most) + 1):
            if ws[b - 1] not in LINK:
                yield ws[a:b]


class Names:
    """Which spots in a country carry a name, or hold it in a longer one.

    `slugs`: the property keys that will be asked. Only names whose words occur there are kept,
    or the index of Europe would not fit in memory."""

    def __init__(self, slugs):
        self.vocab = defaultdict(set)
        for s in slugs:
            self.vocab[country(s)].update(re.findall(r"[a-z]+", s.partition("/")[2]))
        self.spots = ({}, {})            # towns and areas; sights. {cc: {gram: {spot}}}
        self.join = defaultdict(dict)    # {cc: {"portocervo": ("porto", "cervo")}}
        self.whole = defaultdict(set)    # {cc: {gram}}: the full name of a town, village or area
        self.n = Counter()

    def add(self, cc, name, lat, lon, sight=False):
        """A sight only names what no town, village or area does: a "Rue de Lyon" is not Lyon."""
        vocab = self.vocab.get(cc)
        ws = words(name or "")
        if not vocab or not ws:
            return
        self.n["sights" if sight else "places"] += 1
        spot = (round(lat, 2), round(lon, 2))
        index = self.spots[sight].setdefault(cc, {})
        for g in _grams(ws, Rules.gram):
            whole = "".join(g)
            if len(whole) < Rules.letters:
                continue
            if len(g) > 1 and len(whole) >= Rules.joined and whole in vocab:
                self.join[cc].setdefault(whole, g)
            elif not all(w in vocab for w in g):
                continue
            index.setdefault(g, set()).add(spot)
            if g == ws and not sight:
                self.whole[cc].add(g)

    def where(self, cc, gram):
        return self.spots[0].get(cc, {}).get(gram) or self.spots[1].get(cc, {}).get(gram) or ()

    def is_place(self, cc, gram):
        return gram in self.whole.get(cc, ())

    def carriers(self, cc, gram, at):
        """How many towns, villages and areas out of reach of `at` hold this name in theirs."""
        return sum(km(at, s) > Rules.far_km for s in self.spots[0].get(cc, {}).get(gram, ()))

    def hits(self, key):
        """The names in a property key, longest first and without overlap: [(cc, gram)]."""
        cc, ws = country(key), re.findall(r"[a-z]+", key.partition("/")[2])
        used, out = [False] * len(ws), []
        for n in range(min(Rules.gram, len(ws)), 0, -1):
            for a in range(len(ws) - n + 1):
                if any(used[a:a + n]) or ws[a] in LINK or ws[a + n - 1] in LINK:
                    continue
                g = tuple(ws[a:a + n])
                if not self.where(cc, g):
                    g = self.join[cc].get(g[0]) if n == 1 and cc in self.join else None
                    if not g:
                        continue
                out.append((cc, g))
                used[a:a + n] = [True] * n
        return out


def _holds(gram, own):
    """True when `own` stands in `gram` as whole words."""
    n = len(own)
    return n and any(gram[a:a + n] == own for a in range(len(gram) - n + 1))


def own_names(city):
    """What a place calls itself: "Siena & Val d'Orcia" is two names, "London (Luton)" is London."""
    text = re.sub(r"\(.*?\)", " ", city or "")
    out = []
    for part in re.split(r"[&,/]| and ", text):
        ws = words(part)
        while ws and ws[0] in LINK:
            ws = ws[1:]
        if ws:
            out.append(ws)
    return out


def is_wide(d):
    return d.get("cls") in ("area", "metro") or d.get("tier") == "airport"


class _Lists:
    """The lists together: what each name says, and how common it is far from where it stands."""

    def __init__(self, listed, dests, names):
        self.names, self.dest = names, {d["id"]: d for d in dests}
        self.at = {i: (d["lat"], d["lon"]) for i, d in self.dest.items() if d.get("lat") is not None}
        self.listed = {i: ks for i, ks in listed.items() if i in self.at and ks}
        self.hit = {}
        for ks in self.listed.values():
            for k in ks:
                if k not in self.hit:
                    self.hit[k] = names.hits(k)
        self.spots = {h: list(names.where(*h)) for hs in self.hit.values() for h in hs}
        # A name points at one spot when all that carry it lie together.
        self.one = {h: ss[0] if all(km(ss[0], s) <= Rules.split_km for s in ss) else None
                    for h, ss in self.spots.items()}
        self.around = _around(self)
        self.learn()

    def learn(self, skip=()):
        """In how many lists far from its spot does a name turn up? `skip`: lists already known to be wrong,
        which would make every name of the wrong town look common."""
        self.lists_in, self.strays, skip = Counter(), defaultdict(set), set(skip)
        for i, ks in self.listed.items():
            if i in skip:
                continue
            self.lists_in[self.dest[i]["iso2"]] += 1
            for h in {h for k in ks for h in self.hit[k]}:
                if self.one[h] and min(km(self.at[i], s) for s in self.spots[h]) > Rules.split_km:
                    self.strays[h].add(i)

    def stray(self, h, i):
        """Share of the far lists that carry the name, the list itself left out."""
        n = len(self.strays.get(h, ())) - (i in self.strays.get(h, ()))
        return n / max(self.lists_in[h[0]], Rules.lists_min)


class _Said:
    """What one list says. near: {property: name}; other: [(spot, property, name, holds the own name, km)]."""

    def __init__(self):
        self.near, self.other, self.own, self.luck, self.abroad = {}, [], 0, 0.0, 0


def _names_say(i, L, keys=None):
    """The evidence in the names of one list."""
    at, cc, names = L.at[i], L.dest[i]["iso2"], L.names
    keys, own, say = L.listed[i] if keys is None else keys, own_names(L.dest[i].get("city")), _Said()
    # The own name counts only when no town, village or area elsewhere in the country holds it.
    mute = [w for w in own if names.carriers(cc, w, at)]

    def silent(c, g):
        """The own name with a word around it ("castello di cervo") says no more than the own name,
        unless a town or area is called that ("montreal du gers")."""
        return any(_holds(g, w) for w in mute) and (g in mute or not names.is_place(c, g))

    for k in keys:
        mine = country(k) == cc
        say.abroad += not mine
        say.own += mine and any(_holds(words(k.partition("/")[2]), w) for w in own)
        for h in L.hit[k]:
            if not L.one[h] or L.stray(h, i) > Rules.common:
                continue
            away = min(km(at, s) for s in L.spots[h])
            if away > Rules.near_km:
                say.other.append((L.one[h], k, " ".join(h[1]), any(_holds(h[1], w) for w in own), away))
            elif not silent(*h):
                say.near.setdefault(k, " ".join(h[1]))
    # What a list from far away would show by accident: the strays of every name around here.
    say.luck = sum(L.stray(h, i) for h in L.around[i] if L.stray(h, i) <= Rules.common and not silent(*h))
    return say


def _verdict(i, n, say, L):
    d, near = L.dest[i], set(say.near)
    other = [o for o in say.other if o[1] not in near]
    limit = Rules.wide_km if is_wide(d) else Rules.far_km
    best, bk, bn = None, set(), Counter()
    for s in {o[0] for o in other if o[4] > Rules.far_km}:
        ks, ns = set(), defaultdict(set)
        for q, k, name, own, away in other:
            if away > Rules.far_km and km(s, q) <= Rules.near_km:
                ks.add(k)
                ns[name, own].add(k)
        if len(ks) > len(bk) and (len(ns) >= Rules.min_names or any(own for _, own in ns)):
            best, bk, bn = s, ks, Counter({name: len(v) for (name, _), v in ns.items()})
    a, b, said = len(near), len(bk), Counter(say.near.values())
    away = round(km(L.at[i], best)) if best else None
    out = {"n": n, "near": a, "far": b, "km": away, "names": [x for x, _ in said.most_common(4)],
           "far_names": [x for x, _ in bn.most_common(4)], "at": best}

    def word(w, why):
        return dict(out, word=w, why=why)

    if b >= Rules.min_far and b >= Rules.clear * a and away > limit:
        return word(WRONG, f"{b} of {n} carry names of one area {away} km away, {a} of this one")
    if say.abroad > Rules.half * n:
        return word(UNCHECKED, f"{say.abroad} of {n} stand in another country")
    enough = a >= max(Rules.min_near, Rules.min_share * n)
    enough = enough or (a >= Rules.few_near and (a >= Rules.few_share * n or (
        say.own >= Rules.own_said and len(said) >= Rules.few_names)))
    if not enough or say.luck > Rules.luck * a:
        return word(UNCHECKED, f"only {a} of {n} point here")
    if b and a < Rules.clear * b and away > limit:
        return word(UNCHECKED, f"mixed: {a} of {n} point here, {b} at an area {away} km away")
    if a < Rules.half * (a + len({o[1] for o in other if o[4] <= Rules.wide_km and not is_wide(d)})):
        return word(UNCHECKED, f"centred elsewhere: {a} of {n} within {Rules.near_km:.0f} km")
    return word(RIGHT, f"{a} of {n} stand here by name or by a proven neighbour")


def _around(L):
    """{list: names in use with a spot near it}, through a grid of half degrees."""
    grid = defaultdict(set)
    for h, spot in L.one.items():
        if spot:
            for la, lo in L.spots[h]:
                grid[math.floor(la * 2), math.floor(lo * 2)].add(h)
    out = {}
    for i, (la, lo) in L.at.items():
        if i in L.listed:
            # Two cells to the side: a degree of longitude is short in the north.
            cells = (grid.get((math.floor(la * 2) + a, math.floor(lo * 2) + b), ()) for a in (-1, 0, 1)
                     for b in (-2, -1, 0, 1, 2))
            out[i] = {h for c in cells for h in c if min(km((la, lo), s) for s in L.spots[h]) <= Rules.near_km}
    return out


def _neighbours_say(i, say, L, proven, keys=None):
    """A property that a proven place lists too stands near that place. A neighbour with the
    same name is no witness: the same word typed twice brings the same mistake twice."""
    own = own_names(L.dest[i].get("city"))
    for k in L.listed[i] if keys is None else keys:
        for j in proven.get(k, ()):
            if j == i or own == own_names(L.dest[j].get("city")):
                continue
            away, name = km(L.at[i], L.at[j]), "also " + L.dest[j]["city"]
            if away <= Rules.near_km:
                say.near.setdefault(k, name)
            elif away > Rules.split_km:
                say.other.append((L.at[j], k, name, False, away))
    return say


def _proven(L, first):
    out = defaultdict(list)
    for i, v in first.items():
        if v["word"] == RIGHT:
            for k in L.listed[i]:
                out[k].append(i)
    return out


def prove(listed, dests, names):
    """{place: {"word": right | wrong | unchecked, "why", "n", "near", "far", "km", ...}}.

    `listed`: {place: {property key "it/hotel-x"}}, `dests`: load_destinations() rows.
    Three passes: the names, the names again without the lists found wrong, then the neighbours."""
    L = _Lists(listed, dests, names)
    for _ in range(2):
        first = {i: _verdict(i, len(ks), _names_say(i, L), L) for i, ks in L.listed.items()}
        L.learn(i for i, v in first.items() if v["word"] == WRONG)
    proven = _proven(L, first)
    return {i: _verdict(i, len(ks), _neighbours_say(i, _names_say(i, L), L, proven), L) for i, ks in L.listed.items()}


# ------------------------------------------------------------------ inputs -- #

LATIN = re.compile(r"[A-Za-zÀ-ɏ' .\-/]+")
LAYERS = (("lakes", "lakes"), ("beaches", "beaches"), ("mountains", "mountains"))


def load_names(slugs, root, master=None):
    """The names of Europe that occur in the slugs. Stops without GeoNames: a proof without
    town names would call every list unchecked, and an old one may not be reused."""
    root, names = Path(root), Names(slugs)
    geo = root / "cache" / "geonames_cities500.txt"
    if not geo.exists():
        raise SystemExit(f"list_proof: {geo} is missing, so no bed list can be checked (GeoNames cities500)")
    with open(geo, encoding="utf-8") as f:
        for line in f:
            p = line.split("\t")
            if p[8] in names.vocab:
                lat, lon = float(p[4]), float(p[5])
                for n in {p[1], p[2], *(a for a in p[3].split(",") if not a.isupper() and LATIN.fullmatch(a))}:
                    names.add(p[8], n, lat, lon)
    osm = root / "cache" / "osm_settlements.json"
    if osm.exists():
        with open(osm, encoding="utf-8") as f:
            for cc, rows in json.load(f).items():
                if not cc.startswith("_"):
                    for r in rows:
                        names.add(cc, r[0], r[1], r[2])
    with open(master or root / "app_data" / "app_data.json", encoding="utf-8") as f:
        dests = json.load(f)["destinations"]
    for d in dests.values():
        cc, lat, lon = d.get("iso2"), d.get("city_lat") or d.get("lat"), d.get("city_lon") or d.get("lon")
        if lat is None:
            continue
        for own in own_names(d.get("city")):
            names.add(cc, " ".join(own), float(lat), float(lon))
        for p in (d.get("activities") or {}).get("items_full") or []:
            if p.get("lat") is not None:
                names.add(cc, p.get("name"), p["lat"], p["lon"], sight=True)
    for folder, key in LAYERS:
        for f in sorted((root / "continent-app" / "public" / folder).glob("??.json")):
            for r in json.loads(f.read_text(encoding="utf-8")).get(key) or []:
                names.add(r.get("cc"), r.get("name"), r["lat"], r["lon"])
    print(f"list_proof: {names.n['places']} names of places and areas, {names.n['sights']} of sights")
    return names


def listed_of(obs):
    """{place: {property key}} of the Booking rows: Hostelworld's keys are numbers and say nothing."""
    out = defaultdict(set)
    for o in obs:
        if o["src"] == "booking":
            out[o["dest"]].add(o["key"].split(":", 1)[-1])
    return out


def check(dests, obs, root, master=None):
    listed = listed_of(obs)
    return prove(listed, dests, load_names({k for ks in listed.values() for k in ks}, root, master))


# ------------------------------------------------------------- price alarm -- #

def _euro(v):
    return v.get("2") if isinstance(v, dict) else v


def price_alarm(records, dests, proof):
    """{place: [(tier, price, the neighbours' median, how many neighbours)]}: prices far from what the same
    kind of bed costs nearby. It looks at prices only, so it can catch what the names miss. Neighbours are places
    of the same country proven right; it never says why a price is odd (a ski resort above cheap villages is)."""
    at = {d["id"]: (d["lat"], d["lon"]) for d in dests if d.get("lat") is not None}
    cc = {d["id"]: d.get("iso2") for d in dests}
    right = defaultdict(list)
    for i, r in records.items():
        if i in at and (proof.get(i) or {}).get("word") == RIGHT:
            for t, v in r["beds"].items():
                if _euro(v):
                    right[cc[i], t].append((i, _euro(v)))
    out = {}
    for i, r in records.items():
        for t, v in r["beds"].items():
            v = _euro(v)
            if i not in at or not v:
                continue
            around = [w for j, w in right.get((cc[i], t), ()) if j != i and km(at[i], at[j]) <= Rules.alarm_km]
            if len(around) < Rules.alarm_places:
                continue
            m = statistics.median(around)
            if v >= Rules.alarm_x * m or v <= m / Rules.alarm_x:
                out.setdefault(i, []).append((t, v, round(m), len(around)))
    return out


def summary(proof, dests):
    """Lines for the gate report and the terminal."""
    big = [d["id"] for d in sorted(dests, key=lambda d: -(d.get("pop") or 0)) if d["id"] in proof][:300]
    city = {d["id"]: d.get("city") for d in dests}
    lines = []
    for name, ids in (("all places with a list", proof), ("the 300 largest", big)):
        c = Counter(proof[i]["word"] for i in ids)
        lines.append(f"- {name}: {c[RIGHT]} right, {c[WRONG]} wrong, {c[UNCHECKED]} unchecked")
    for i in sorted(i for i in proof if proof[i]["word"] == WRONG):
        lines.append(f"- left out, {city[i]} ({i}): {proof[i]['why']}; {', '.join(proof[i]['far_names'])}")
    for i in sorted(i for i in proof if proof[i].get("price")):
        said = ", ".join(f"{t} {v} against {m} ({n} places)" for t, v, m, n in proof[i]["price"])
        lines.append(f"- price to look at, {city[i]} ({i}, {proof[i]['word']}): {said}")
    return lines


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", required=True)
    ap.add_argument("--csv")
    a = ap.parse_args()
    import build_stays as B
    from common import JOURNAL_SCRAPE, journal, load_destinations, write_json
    dests = load_destinations()
    obs = B.load_obs(journal(JOURNAL_SCRAPE), {d["id"]: d["iso2"] for d in dests})
    proof = B.prove_lists(dests, obs)
    B.build(dests, obs, proof)          # adds the price alarm
    write_json(a.out, proof)
    if a.csv:
        with open(a.csv, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["id", "word", "why", "names", "far_names"])
            w.writerows([i, v["word"], v["why"], "; ".join(v["names"]), "; ".join(v["far_names"])]
                        for i, v in sorted(proof.items()))
    print("\n".join(summary(proof, dests)))


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    main()
