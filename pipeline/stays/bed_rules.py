"""What counts as a measured bed price, and which bed figures are doubtful (D10, wave 1 item 0.1).

One rule, imported by every caller: build_stays and apply_stays (clean the
figures), the D2 scorecard and the publish guard (count measured places) and
the launch gate (the beds row). Two paths that each kept their own idea of a
bed rule is how the box master kept 3,544 pre-T1021 "modelled" blocks without
anyone noticing (`.work/2026-11-19-fix-data-w1/cause.md`).

Pure and stdlib only, so the box, CI and the scorecard can import it by path.
"""
import hashlib
import json


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def is_scraped(acc):
    """True for a block the current scrape build wrote.

    `captured` is required: the builder since T1021 always sets it, and a
    legacy block (pre-T1021 ladder, q "measured" but captured null) is not a
    measurement we can date, whatever its q says.
    """
    if not isinstance(acc, dict):
        return False
    return acc.get("q") == "measured" and bool(acc.get("beds")) and bool(acc.get("captured"))


def is_measured(acc):
    """True when the current scrape measured at least one kind of bed here.

    `est` names the kinds whose price is an estimate (apply_stays.compact). A place with
    nothing but estimates has prices and no measured one, so it does not count (D10).
    """
    return is_scraped(acc) and bool(set(acc["beds"]) - set(acc.get("est") or ()))


def fingerprint(acc):
    """A checksum of what a bed block says about price. Not of its texts: the wire writes a neighbourhood's name a little differently."""
    said = [acc.get("beds"), acc.get("month"), acc.get("q"), acc.get("captured"), sorted(acc.get("est") or [])]
    return hashlib.sha256(json.dumps(said, sort_keys=True).encode()).hexdigest()[:16]


def same_beds(dests, marks):
    """True when every place carries exactly the bed block that `marks` {place: fingerprint} names, and no other place has one."""
    return bool(marks) and all(marks.get(i) == (fingerprint(d["accommodation"]) if d.get("accommodation") else None)
                               for i, d in dests.items())


def dorm_above_hotel3(beds):
    """A dorm bed dearer than a 3-star room: one of the two figures is wrong."""
    if not isinstance(beds, dict):
        return False
    dorm, hotel3 = beds.get("dorm"), beds.get("hotel3")
    return _num(dorm) and _num(hotel3) and dorm > hotel3


def clean_beds(beds, month=None):
    """(beds, month, dropped): drop the dorm figure when it is above hotel3.

    The dorm figure is the doubtful one: Hostelworld lists few dorms in small
    places, and a handful of dear ones set the median, while the 3-star
    median rests on Booking's much larger sample.
    """
    if not dorm_above_hotel3(beds):
        return beds, month, []
    beds = {k: v for k, v in beds.items() if k != "dorm"}
    if isinstance(month, dict) and "dorm" in month:
        month = {k: v for k, v in month.items() if k != "dorm"}
    return beds, month, ["dorm"]


def bed_stats(dests):
    """Counts over places a traveller can open (gateways are skipped).

    `dests` is the master's destinations dict (or any iterable of records).
    """
    rows = dests.values() if isinstance(dests, dict) else dests
    places = measured = scraped = dorm = legacy = ooo = floor = 0
    for d in rows:
        if d.get("gateway_of"):
            continue
        places += 1
        acc = d.get("accommodation")
        if is_scraped(acc):
            scraped += 1
            measured += is_measured(acc)
        elif isinstance(acc, dict) and acc.get("beds"):
            legacy += 1
        if isinstance(acc, dict) and dorm_above_hotel3(acc.get("beds")):
            dorm += 1
        if isinstance(acc, dict):
            ooo += bool(order_violations(acc.get("beds")))
            floor += bool(under_floor(acc.get("beds")))
    return {"places": places, "measured": measured,
            "measured_share": round(measured / places, 4) if places else 0.0,
            "scraped": scraped, "scraped_share": round(scraped / places, 4) if places else 0.0,
            "dorm_above_hotel3": dorm, "legacy": legacy,
            "out_of_order": ooo, "under_floor": floor}


# ---------------------------------------------------------------------------
# D10 (wave 2, 1.4): bed sanity beyond dorm against hotel3. One function,
# clean_all, runs in build_stays.build() and in apply_stays.apply_build(), so
# the build and the master cannot disagree about which tier is doubtful.
# ---------------------------------------------------------------------------

FLOOR_EUR = 10          # a bed or room under this is a parse error, not a price
MIN_PROPS = 3           # properties behind a tier; fewer is a thin sample
OUTLIER_X = 3.0         # a tier this many times the country median is wrong
WELL, WELL_X = 8, 2     # see DORM_PAIRS below
# A private room is under twice the 3-star in all 48 places where 8 or more properties
# price it. A whole home over twice a hotel room is a house for a group (Conwy: 566 beside 44).
ROOM_X = HOME_X = 2.0
# Close under that bound a home needs a room we found to stand beside: where the room is an estimate
# itself, the home reads as one too. Below it an estimated room confirms as well as a found one
# (within a quarter of Airbnb's price at 59 of 73 towns, against 38 of 45; 2026-12-26).
HOME_NEAR_X = 1.7
# What a home is held against, the first the place has.
HOME_ROOMS = ("hotel3", "hotel2", "private", "hotel4")
# A 4-star class on fewer than FEW_STARS hotels and over THIN_STAR_X times the place's own 3-star is
# one dear house, not the class (Munich: 3 hotels). In the large cities the two stand 1.4 apart.
FEW_STARS, THIN_STAR_X = 5, 1.9
MIN_COUNTRY_PLACES = 5  # no country median from fewer places
STARS = ("hotel2", "hotel3", "hotel4", "hotel5")
# The dorm figure is the doubtful one against these (wave 1: Hostelworld lists
# few dorms in small places and a handful of dear ones set the median), so
# only the dorm goes. Two star tiers out of order drop both, unless one rests on
# WELL properties and at least WELL_X times those of the other: then the thin one
# is the doubtful one. A private room is a room for two and can undercut
# a 2-star, so it is only held against the 4-star: a hostel room dearer than that is
# mostly one listing that sells a room for four or five (Andorra la Vella 886 euro).
# Without a 4-star it is held against ROOM_X times the 3-star: a "private room" of 250 euro
# beside a 3-star of 57 is a whole house (Koprivshtitsa).
# bnb_home is a whole home and is not ordered against hotels; group_home holds it against a room.
DORM_PAIRS = (("dorm", "private"), ("dorm", "hotel3"))


def _tier_value(v):
    """The euro figure of a tier: bnb_home is {"2": n, ...}, the rest a number."""
    if isinstance(v, dict):
        v = v.get("2")
    return v if _num(v) else None


def order_violations(beds):
    """[(cheaper tier, dearer tier)] where the cheaper one costs more (strict)."""
    if not isinstance(beds, dict):
        return []
    out = []
    for lo, hi in DORM_PAIRS:
        a, b = _tier_value(beds.get(lo)), _tier_value(beds.get(hi))
        if a is not None and b is not None and a > b:
            out.append((lo, hi))
    present = [t for t in STARS if _tier_value(beds.get(t)) is not None]
    for i, lo in enumerate(present):
        for hi in present[i + 1:]:
            if beds[lo] > beds[hi]:
                out.append((lo, hi))
    # Last, so a 4-star that goes itself takes no private room with it.
    a, b = _tier_value(beds.get("private")), _tier_value(beds.get("hotel4"))
    if a is not None and b is not None and a > b:
        out.append(("private", "hotel4"))
    three = _tier_value(beds.get("hotel3"))
    if a is not None and b is None and three is not None and a > ROOM_X * three:
        out.append(("private", "hotel3"))
    return out


def own_room(beds):
    """The price of the place's own room for two that its homes are held against, or None."""
    return next((v for v in (_tier_value((beds or {}).get(t)) for t in HOME_ROOMS) if v is not None), None)


def home_confirmed(rec):
    """True when a room of the place itself says its home price is one for two."""
    beds, src = rec["beds"], rec.get("src") or {}
    tier = next((t for t in HOME_ROOMS if _tier_value(beds.get(t)) is not None), None)
    if tier is None:
        return False
    return ((src.get(tier) or {}).get("q") != "modelled"
            or _tier_value(beds.get("bnb_home")) < HOME_NEAR_X * _tier_value(beds.get(tier)))


def group_home(beds, medians=None):
    """True when the home costs over HOME_X times a hotel room: the place's own, or without one the
    country's middle 3-star. The app then shows the place's hotel."""
    home, room = _tier_value(beds.get("bnb_home")), own_room(beds)
    if room is None:
        room = (medians or {}).get("hotel3")
    return bool(home and room and home > HOME_X * room)


def thin_dear_star(beds, src):
    """True when the 4-star price rests on a few hotels and stands far above the place's own 3-star."""
    three, four = _tier_value(beds.get("hotel3")), _tier_value(beds.get("hotel4"))
    n = ((src or {}).get("hotel4") or {}).get("n")
    return bool(three and four and _num(n) and n < FEW_STARS and four > THIN_STAR_X * three)


def under_floor(beds):
    """Tiers priced under FLOOR_EUR."""
    if not isinstance(beds, dict):
        return []
    return [t for t, v in beds.items() if _tier_value(v) is not None and _tier_value(v) < FLOOR_EUR]


def thin_tiers(src):
    """Tiers whose own record says fewer than MIN_PROPS properties priced them,
    unless the build already labels them q "modelled", which the app calls an
    estimate: in a village with two hotels those two are the price.
    Only the build's records carry `src` (the master block drops it), which is
    why the rule can only act where the sample size is still known."""
    if not isinstance(src, dict):
        return []
    return [t for t, s in src.items()
            if isinstance(s, dict) and _num(s.get("n")) and s["n"] < MIN_PROPS and s.get("q") != "modelled"]


def country_medians(beds_by_id, country_of):
    """{country: {tier: median}} over the places of each country that have the
    tier; a tier with fewer than MIN_COUNTRY_PLACES places has no median."""
    vals = {}
    for pid, beds in beds_by_id.items():
        cc = country_of.get(pid)
        if not cc or not isinstance(beds, dict):
            continue
        for t, v in beds.items():
            v = _tier_value(v)
            if v is not None:
                vals.setdefault(cc, {}).setdefault(t, []).append(v)
    out = {}
    for cc, tiers in vals.items():
        for t, xs in tiers.items():
            if len(xs) >= MIN_COUNTRY_PLACES:
                xs = sorted(xs)
                mid = len(xs) // 2
                out.setdefault(cc, {})[t] = xs[mid] if len(xs) % 2 else (xs[mid - 1] + xs[mid]) / 2
    return out


def clean_all(rec_or_beds, medians=None):
    """(cleaned, dropped): a record {"beds", "month", "src", ...} or a bare
    beds dict with every doubtful tier removed, `dropped` as [(tier, why)].

    In order: thin sample (from `src`, when the record has it), under the
    floor, above OUTLIER_X times `medians` (the country's {tier: median}),
    then tiers out of order (dorm_pairs and the star chain, see above) until
    nothing more drops, a thin 4-star far above the 3-star, and last a home far
    above a room, held against what is left. A
    dropped tier also leaves `month` and `src`. Pure: the input is not
    changed, and cleaning the output again drops nothing."""
    is_rec = isinstance(rec_or_beds, dict) and isinstance(rec_or_beds.get("beds"), dict)
    beds = dict(rec_or_beds["beds"]) if is_rec else dict(rec_or_beds or {})
    month = dict(rec_or_beds.get("month") or {}) if is_rec else {}
    src = dict(rec_or_beds.get("src") or {}) if is_rec else {}
    dropped = []

    def drop(tier, why):
        if tier in beds:
            beds.pop(tier)
            month.pop(tier, None)
            src.pop(tier, None)
            dropped.append((tier, why))

    for t in thin_tiers(src):
        drop(t, "thin")
    for t in under_floor(beds):
        drop(t, "floor")
    for t, m in (medians or {}).items():
        v = _tier_value(beds.get(t))
        if v is not None and _num(m) and m > 0 and v > OUTLIER_X * m:
            drop(t, "country_x3")
    before = None
    while before != len(dropped):       # a 4-star that goes leaves the private room to the 3-star
        before = len(dropped)
        for lo, hi in order_violations(beds):
            if lo not in beds or hi not in beds:
                continue        # an earlier pair already took one: the other is not in doubt
            if lo not in STARS:
                drop(lo, "order")
                continue
            n_lo, n_hi = ((src.get(t) or {}).get("n") or 0 for t in (lo, hi))
            if not (n_lo >= WELL and n_lo >= WELL_X * n_hi):
                drop(lo, "order")
            if not (n_hi >= WELL and n_hi >= WELL_X * n_lo):
                drop(hi, "order")
        if thin_dear_star(beds, src):
            drop("hotel4", "thin_dear")
    if group_home(beds, medians):
        drop("bnb_home", "group_home")
    if not is_rec:
        return beds, dropped
    out = dict(rec_or_beds)
    out["beds"] = beds
    if "month" in rec_or_beds:
        out["month"] = month
    if "src" in rec_or_beds:
        out["src"] = src
    return out, dropped


def clean_many(records, country_of):
    """({id: cleaned record}, {id: [(tier, why)]}) over a whole build.

    clean_all per record with the country medians, repeated until nothing
    more drops (a dropped outlier moves its country's median), so the build
    and the master apply, which both call this, end on the same figures.
    Records left without a tier stay in the result with empty `beds`; the
    caller decides what "Not available yet" means for them."""
    cur = {i: r for i, r in records.items()}
    why = {}
    for _ in range(6):
        med = country_medians({i: r["beds"] for i, r in cur.items() if isinstance(r.get("beds"), dict)}, country_of)
        changed = False
        for i, r in list(cur.items()):
            cleaned, dropped = clean_all(r, med.get(country_of.get(i)))
            if dropped:
                cur[i] = cleaned
                why.setdefault(i, []).extend(dropped)
                changed = True
        if not changed:
            break
    return cur, why
