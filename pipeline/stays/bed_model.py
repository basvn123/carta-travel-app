"""From a town's scraped properties to one honest price per bed tier (D10, wave 2 of data4).

Three faults this repairs, all measured on the journal of 2026-10 (743,916 rows,
`.work/2026-11-19-fix-data4/w2/`):

1. Hostelworld's list price is an undated "from" price: the same hostel shows the
   same figure for January and for August. Against Booking's dated prices, in the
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
   four to seven differ by 22 percent. `shrink` pulls such a tier toward what the
   town's other tiers and its country say, less so the more properties it has.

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

# How many properties the borrowed value is worth, per tier. Chosen where the held-out error is
# lowest in both tests: large towns cut down to a few properties, and small towns split in two.
PEER_WEIGHT = {"dorm": 4.0, "private": 4.0, "hotel2": 6.0, "hotel3": 8.0, "hotel4": 6.0, "hotel5": 6.0, "bnb_home": 4.0}
# The town's own properties must carry at least this share for the tier to read "measured".
OWN_SHARE_MEASURED = 0.4
# A country's own level counts as this many towns against the Europe-wide one.
COUNTRY_WEIGHT = 4.0
TIERS = tuple(PEER_WEIGHT)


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


def _km(a, b):
    return 111.2 * math.hypot(a[0] - b[0], (a[1] - b[1]) * math.cos(math.radians(a[0])))


def _slug(text):
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]+", "-", text).strip("-")


def strangers(listed, where, names=None):
    """{place: properties that stand somewhere else}.

    Booking answers a small place's name with its namesake: Civita in Calabria got
    the 40 homes of Civita di Bagnoregio, 475 km away. A property listed for two
    places over FAR_KM apart is in one of them at most. Two things point to its home:
    the neighbours list it too, or its own name says so ("grand-hotel-amiens"). The
    place with clearly more of that keeps the shared list. When neither has it, both
    lose the list if it is a third or more of what they have: no price is better than
    another town's.

    `listed`: {place: {property key}}, `where`: {place: (lat, lon)}, `names`: {place: name}."""
    listed = {i: ks for i, ks in listed.items() if where.get(i)}
    word = {i: next((w for w in _slug((names or {}).get(i)).split("-") if len(w) >= 5), None) for i in listed}
    towns = {}
    for i, ks in listed.items():
        for k in ks:
            towns.setdefault(k, []).append(i)
    rooted, shared = {}, {}
    for k, ids in towns.items():
        if len(ids) < 2:
            continue
        for i in ids:
            others = [(j, _km(where[i], where[j])) for j in ids if j != i]
            named = word[i] and word[i] in k and not any(d > FAR_KM and word[j] == word[i] for j, d in others)
            if named or any(d <= NEAR_KM for _, d in others):
                rooted[i] = rooted.get(i, 0) + 1
            for j, d in others:
                if d > FAR_KM:
                    shared.setdefault((i, j), set()).add(k)
    out, unsure = {}, {}
    for (i, j), ks in shared.items():
        ri, rj = rooted.get(i, 0), rooted.get(j, 0)
        if rj >= ROOTED_MIN and rj >= 3 * ri:
            out.setdefault(i, set()).update(ks)
        elif not (ri >= ROOTED_MIN and ri >= 3 * rj):
            unsure.setdefault(i, set()).update(ks)
    for i, ks in unsure.items():
        if len(ks) >= SHARED_MIN * len(listed[i]):
            out.setdefault(i, set()).update(ks)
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


def _wmean(pairs):
    w = sum(b for _, b in pairs)
    return sum(a * b for a, b in pairs) / w if w else None


class Peers:
    """What a town's tier should cost, judged by everything except that tier.

    log price = Europe's level of the tier + the country's step + how dear the town
    is, the last read from the town's OTHER tiers. `slope` says how strongly each
    tier follows the town (a hostel bed moves less than a hotel room)."""

    def __init__(self, towns, country_of):
        """`towns`: {id: {tier: (level, n)}}."""
        self.towns, self.cc = towns, country_of
        self.base = {}
        self.step = {}
        for t in TIERS:
            xs = [(math.log(v[t][0]), country_of.get(i)) for i, v in towns.items() if t in v]
            if not xs:
                continue
            self.base[t] = st.median(x for x, _ in xs)
            by = {}
            for x, c in xs:
                by.setdefault(c, []).append(x - self.base[t])
            for c, rs in by.items():
                self.step[(c, t)] = st.median(rs) * len(rs) / (len(rs) + COUNTRY_WEIGHT)
        self.slope = {t: self._slope(t) for t in self.base}

    def usual(self, i, t):
        """The country's usual log price for the tier."""
        return self.base[t] + self.step.get((self.cc.get(i), t), 0.0)

    def dear(self, i, skip=None):
        """How dear the town is against its country, from every tier but `skip`: (log step, weight)."""
        rs = [(math.log(v) - self.usual(i, t), n / (n + 3.0)) for t, (v, n) in self.towns.get(i, {}).items()
              if t != skip and t in self.base]
        if not rs:
            return 0.0, 0.0
        w = sum(b for _, b in rs)
        return _wmean(rs) * w / (w + 0.5), w

    def _slope(self, t):
        num = den = 0.0
        for i, v in self.towns.items():
            if t not in v or v[t][1] < 3:
                continue
            d, w = self.dear(i, skip=t)
            if w:
                y = max(-1.0, min(1.0, math.log(v[t][0]) - self.usual(i, t)))
                num, den = num + y * d, den + d * d
        return max(0.0, min(1.5, num / den)) if den else 0.0

    def value(self, i, t):
        """The price the peers suggest, or None for a tier nobody has."""
        if t not in self.base:
            return None
        return math.exp(self.usual(i, t) + self.slope[t] * self.dear(i, skip=t)[0])


def shrink(level, n, peer, tier, weight=None):
    """The town's own level pulled toward its peers, on the log scale."""
    if peer is None or not level:
        return level
    k = PEER_WEIGHT[tier] if weight is None else weight
    w = n / (n + k)
    return math.exp(w * math.log(level) + (1 - w) * math.log(peer))


def own_share(n, tier):
    """How much of the published price the town's own properties carry, 0 to 1."""
    return n / (n + PEER_WEIGHT[tier])
