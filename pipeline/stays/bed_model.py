"""From a town's scraped properties to one honest price per bed tier (D10, wave 2 of data4).

Three faults this repairs, all measured on the journal of 2026-10 (743,916 rows,
`.work/2026-11-19-fix-data4/w2/`):

1. Hostelworld's list price is an undated "from" price: 2,772 of 2,786 hostel beds
   asked for several dates showed the same figure on all of them. It is a floor, it holds
   no season, and a tier that rests on it is never "measured". It lies under Booking's dated prices: in the
   towns where both list enough places, it is about two thirds for a dorm bed and
   just over half for a private room. `source_factors` learns that ratio from those
   towns on every build and `pool` applies it.
   Booking's own hostel search falls back to everything it has: of 21,343
   "hostel private rooms" nine in ten were apartments and hotels, up to five
   stars. `real_hostel` keeps a card only when it sold a dorm bed or its name
   says hostel ("hostal", a Spanish guesthouse, counts: its rooms sit within a tenth
   of the other Spanish private rooms).
2. One vote per source let two misread Booking rows (121 euro for a "dorm" in
   Dublin) weigh as much as fifteen hostels. `pool` gives every property one vote.
3. A tier with a handful of properties swings: two random halves of a town with
   four to seven differ by 22 percent. The price is still those properties' own
   median (owner, 2026-12-24: measured, nothing estimated); `own_share` decides
   from their number whether the tier may read "measured".

Pure and stdlib only: the box build, the tests and the replay call the same code.
"""

import math
import re
import statistics as st
import unicodedata

# Written in the manifest. Raise it when the method changes what a town costs: the publish gate
# then judges the first new build by the wider limits for a change of method (build_stays.gates).
MODEL = 2

# A town teaches a source ratio only with this many properties on both sites.
PAIR_MIN = 4
# Fewer teaching towns than this and the ratio is the measured fallback below.
PAIR_TOWNS = 6
# Median ratio Booking over Hostelworld on 2026-10-23, used when a build has too few pairs.
FACTOR_FALLBACK = {"dorm": 1.47, "private": 1.8}
FACTOR_RANGE = (1.0, 3.5)
UNDATED = "hostelworld"
# A hostel this many times above or below its town is a whole house, a closed hostel's placeholder
# (873, 900, 1000 euro a bed) or a typing error, never a bed. The town speaks from TOWN_MIN hostels,
# else the country does.
WILD_X = 3.0
TOWN_MIN = 5

# How many properties count as few, per tier: with this many, what the country and the town's other
# tiers say helped the held-out price as much as the town's own median did (large towns cut down to
# a few properties, small towns split in two).
FEW = {"dorm": 4.0, "private": 4.0, "hotel2": 6.0, "hotel3": 8.0, "hotel4": 6.0, "hotel5": 6.0, "bnb_home": 4.0}
# Under this share the tier reads "modelled", which the app calls an estimate.
OWN_SHARE_MEASURED = 0.4
TIERS = tuple(FEW)


HOSTEL_NAME = re.compile(r"host[ae]l|albergue|ostello|jugend|youth|backpack|auberge-de-jeun|schronisko", re.I)


def real_hostel(key, dorm_keys):
    """True when a card of the hostel search is a hostel: it sold a dorm bed on
    some date, or the name in its link says so ("dk/danhostel-rebild")."""
    return key in dorm_keys or bool(HOSTEL_NAME.search(key.split(":", 1)[-1]))


# Two places this far apart cannot share a hotel.
FAR_KM = 60.0
# A neighbour this close often lists the same hotels, which shows where they stand.
NEAR_KM = 40.0
# When nothing tells which of two places a list belongs to, both lose it from this share on.
SHARED_MIN = 1 / 3
# How many hotels must point to a place (see `strangers`) before that settles it.
ROOTED_MIN = 5
# Two far places that share fewer than this many are left alone.
SHARED_FEW = 4


def _km(a, b):
    return 111.2 * math.hypot(a[0] - b[0], (a[1] - b[1]) * math.cos(math.radians(a[0])))


def _slug(text):
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]+", "-", text).strip("-")


def strangers(listed, where, names=None):
    """{place: properties that stand somewhere else}.

    Booking answers a small place's name with its namesake: Civita in Calabria got
    the 40 homes of Civita di Bagnoregio, 475 km away. A property listed for two
    places over FAR_KM apart is in one of them at most. For each such pair the
    evidence is counted on the properties the two share: a property that carries one
    place's name ("grand-hotel-amiens"), or that a neighbour of that place lists too.
    The place with clearly more of it keeps them; undecided, both lose them when they
    are a third or more of the list. A property named after a place stays with it.

    A place that loses a third of its list loses all of it: the rest came from the
    same wrong search. Trevi kept the hotels around the Trevi fountain that no other
    place listed. No price is better than another town's.

    `listed`: {place: {property key}}, `where`: {place: (lat, lon)}, `names`: {place: name}."""
    listed = {i: ks for i, ks in listed.items() if where.get(i)}
    # Whole words: "bagno" is not in "bagnoregio".
    word = {i: next((w for w in _slug((names or {}).get(i)).split("-") if len(w) >= 5), None) for i in listed}
    towns = {}
    for i, ks in listed.items():
        for k in ks:
            towns.setdefault(k, []).append(i)
    shared, near = {}, {}
    for k, ids in towns.items():
        if len(ids) < 2:
            continue
        for a, i in enumerate(ids):
            for j in ids[a + 1:]:
                d = _km(where[i], where[j])
                if d > FAR_KM:
                    shared.setdefault((i, j), set()).add(k)
                elif d <= NEAR_KM:
                    near.setdefault(i, set()).add(k)
                    near.setdefault(j, set()).add(k)

    def named(i, j, ks):
        """The shared properties with this place's name and not the other's."""
        if not word[i] or word[i] == word[j]:
            return set()
        return {k for k in ks if word[i] in _words(k) and word[j] not in _words(k)}

    out = {}
    for (i, j), ks in shared.items():
        if len(ks) < SHARED_FEW:
            continue            # a chain's page or one stray hotel says nothing about the list
        ni, nj = named(i, j, ks), named(j, i, ks)
        ri, rj = len(ni | (near.get(i, set()) & ks)), len(nj | (near.get(j, set()) & ks))
        lose_i = rj >= ROOTED_MIN and rj >= 3 * ri
        lose_j = ri >= ROOTED_MIN and ri >= 3 * rj
        if not lose_i and not lose_j:
            lose_i, lose_j = (len(ks) >= SHARED_MIN * len(listed[p]) for p in (i, j))
        if lose_i:
            out.setdefault(i, set()).update(ks - ni)
        if lose_j:
            out.setdefault(j, set()).update(ks - nj)
    return {i: (set(listed[i]) if len(ks) >= SHARED_MIN * len(listed[i]) else ks) for i, ks in out.items() if ks}


def _words(key):
    return set(key.split("/")[-1].split("-"))


def wild_hostels(prices, country_of):
    """{(town, bed, hostel)} whose "from" price cannot be a bed there.

    `prices`: {(town, bed, hostel): price}."""
    town, land = {}, {}
    for (d, bed, _), p in prices.items():
        town.setdefault((d, bed), []).append(p)
        land.setdefault((country_of.get(d), bed), []).append(p)
    out = set()
    for (d, bed, key), p in prices.items():
        around = town[d, bed] if len(town[d, bed]) >= TOWN_MIN else land[country_of.get(d), bed]
        if len(around) >= TOWN_MIN and not st.median(around) / WILD_X <= p <= st.median(around) * WILD_X:
            out.add((d, bed, key))
    return out


def source_factors(levels):
    """{tier: factor} that turns an undated "from" price into a dated one.

    `levels`: {town: {tier: {source: [property level, ...]}}}."""
    out = {}
    for tier, fallback in FACTOR_FALLBACK.items():
        rs = []
        for tiers in levels.values():
            by = tiers.get(tier) or {}
            low, dated = by.get(UNDATED) or [], [p for s, ps in by.items() if s != UNDATED for p in ps]
            if len(low) >= PAIR_MIN and len(dated) >= PAIR_MIN:
                rs.append(st.median(dated) / st.median(low))
        f = st.median(rs) if len(rs) >= PAIR_TOWNS else fallback
        out[tier] = round(min(max(f, FACTOR_RANGE[0]), FACTOR_RANGE[1]), 3)
    return out


def pool(by_source, factor=1.0):
    """(level, properties, undated share) of one town and tier: every property one vote."""
    ps, undated = [], 0
    for s, xs in by_source.items():
        k = factor if s == UNDATED else 1.0
        ps += [x * k for x in xs]
        undated += len(xs) if s == UNDATED else 0
    if not ps:
        return None, 0, 0.0
    return st.median(ps), len(ps), undated / len(ps)


def own_share(n, tier):
    """0 to 1: how firmly n properties settle the tier."""
    return n / (n + FEW[tier])
