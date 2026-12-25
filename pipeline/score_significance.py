"""score_significance.py - composite POI significance -> recalibrated rate.

Tier: Scheduled (run_pipeline task poi_significance)

Replaces blind trust in the harvest-time `rate` (OpenTripMap's generous 0-3,
Overture's cap-2, sitelink backfills) with a composite score built from
independent open signals, per the 2026-08 open-data playbook:

  s_views      log avg daily Wikipedia pageviews (attention), z-scored
  s_sitelinks  log Wikidata sitelink count (language-neutral notability)
  s_heritage   heritage designation (Wikidata P1435 or the OTM register flag)
  s_wv         Wikivoyage See/Do listing membership, weighted by how early
               the editor placed it (expert curation, counters popularity bias)
  s_prior      RETIRED (E11, C-2): the old rate as a weak prior. Since T761
               the rate is derived from the label, and the label from this
               very score, so it fed the score its own last answer. It is
               left out as soon as the frozen reference is recalibrated (see
               compute); until then the old breakpoints still expect it

2026-09 (A2): POIs without a wiki URL - 84% of the catalogue - used to fall
through to prior-plus-heritage only, which collapsed them into six giant tie
blocks and made the destination rating's highlights component nearly modal.
They now pick up sitelink evidence from cache/wikidata_landmarks.json (the
backfill_landmarks WDQS box harvest: every entity with >= 10 sitelinks near
each destination): an item matches a landmark row by shared name token within
160 m, or within 70 m regardless of name, blacklisted types and
settlement-describing shortdescs excluded. Unmatched no-wiki POIs still score
prior-only - unmeasured stays low; it just no longer drags measured places
into its tie block.

  blend = 0.6 * per-destination percentile + 0.4 * catalogue-wide percentile

Per-city normalisation is the playbook's key trick: the best sight of a small
town keeps its local tier-1 even though Paris would crush it globally.

New rate is assigned by LOCAL quota so the "top sight" tier discriminates
again (the audit found 29% of the whole catalogue at rate-3, and 192 dests
where over 45% of the list was "top"):

  rate 3   top ~12% of the dest's live items (min 1 for dests with >= 6
           items, max 12), corroboration required (wiki/heritage/WV listing)
  rate 2   next ~28%
  rate 1   the rest
  rate 0   untouched (noise demotions stay demoted)

dup-tagged and noise-tagged items are excluded from quotas and never scored.

Modes:
    python score_significance.py             # report + validation, no writes
    python score_significance.py apply       # gate must pass, then write
                                             # it.rate, it.sig (+ it.pop)
    python score_significance.py --recalibrate --version v5.x
                                             # measure the zlog mean/spread
                                             # and the percentile breakpoints
                                             # on today's catalogue into the
                                             # frozen reference (T754); needs
                                             # a version bump in
                                             # continent-app/config/rating.json
    python score_significance.py apply --sig-only
                                             # write ONLY it.sig - the absolute
                                             # 0-3 significance (catalogue-wide
                                             # percentile of the composite
                                             # score) the destination rating's
                                             # highlights component reads.
                                             # Leaves the town-relative rate,
                                             # and everything downstream of it
                                             # (planner deck, place.depth),
                                             # untouched.
Artifacts:
    cache/poi_significance.json      compact per-POI ledger [i, old, new, blend]
    logs/significance_report.json    distributions, movers, validation
"""
import argparse
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "pois"))  # dedupe_pois (T1207)
from pipeline_io import atomic_write_json, load_json
from provenance import fingerprints, touch_changed  # T1214: activities is edited in place
import rating_config
from rating_config import cfg, section
from dedupe_pois import name_core, haversine_km
from backfill_landmarks import TYPE_BLACKLIST, BAD_DESC_RE, names_a_sight, tokens
import poi_labels

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "app_data" / "app_data.json"
ENRICH_CACHE = ROOT / "app_data" / "enrich_cache.json"
WD_CACHE = ROOT / "cache" / "poi_wikidata.json"
LM_CACHE = ROOT / "cache" / "wikidata_landmarks.json"
WV_CACHE = ROOT / "cache" / "wikivoyage_listings.json"
OUT_LEDGER = ROOT / "cache" / "poi_significance.json"
OUT_REPORT = ROOT / "logs" / "significance_report.json"

# T754: every number here comes from continent-app/config/rating.json
# (significance). "docum" (2026-09, A2) is documentation presence - the
# enrichers found a Commons image and/or a Wikipedia description for this POI
# by geosearch + name match. Weak but INDEPENDENT evidence that the sight is
# documentable at all, and the only signal that varies inside the no-wiki
# mass (84% of POIs), which otherwise collapses into six giant
# prior-x-heritage tie blocks. Kept small so it can break ties without ever
# outranking sitelinks or pageviews.
WEIGHTS = section("significance.weights")
LOCAL_BLEND = cfg("significance.local_blend")   # vs catalogue-wide percentile
RATE3_SHARE = cfg("significance.rate3_share")
RATE2_SHARE = cfg("significance.rate2_share")
RATE3_MIN_ITEMS = cfg("significance.rate3_min_items")  # smaller: no forced 3
RATE3_CAP = cfg("significance.rate3_cap")
WV_MATCH_KM = cfg("significance.wv_match_km")   # listing-to-POI geo tolerance

# Validation gate (playbook: tier precision >= ~0.8 on a gold set).
GATE_MIN_ANCHOR_RECALL = cfg("significance.gate_min_anchor_recall")


def zlog_stats(values):
    """(mean, sd) of log1p(values): what zlog() is measured against."""
    logs = [math.log1p(max(0.0, v)) for v in values]
    n = len(logs)
    if not n:
        return 0.0, 1.0
    mean = sum(logs) / n
    var = sum((x - mean) ** 2 for x in logs) / n
    return mean, (math.sqrt(var) or 1.0)


def zlog(values, stats):
    """log1p then z-score on FROZEN (mean, sd); zeros stay meaningfully low.

    T754 (closes T321-b with the breakpoints): the mean and spread used to be
    measured on the catalogue of the day, so ingesting places moved every
    POI's composite score and, through it, every sig - the frozen breakpoints
    below were being read with a ruler that moved. Both now come from the
    reference, so a POI's significance depends on its own evidence only.
    """
    mean, sd = stats
    return [(math.log1p(max(0.0, v)) - mean) / sd for v in values]


SIG_ANCHOR_KNOTS = cfg("significance.knots")

# The signals of the composite, as a recalibration stamps them on the reference.
INPUTS = ("views", "sitelinks", "heritage", "wv", "docum")


def build_knots(scores, n_knots=SIG_ANCHOR_KNOTS):
    """Percentile breakpoints [[score, pct], ...] of one catalogue's POIs."""
    ordered = sorted(scores)
    knots = []
    for k in range(n_knots):
        idx = round(k * (len(ordered) - 1) / (n_knots - 1))
        knots.append([round(ordered[idx], 6), k / (n_knots - 1)])
    for i in range(1, len(knots)):
        if knots[i][0] < knots[i - 1][0]:
            knots[i][0] = knots[i - 1][0]
    return knots


def _euro_percentiles(scores, knots):
    """Catalogue-wide percentile per score, from FROZEN breakpoints.

    The breakpoints are the sorted composite scores of the reference cohort,
    sampled at SIG_ANCHOR_KNOTS points (the "significance" part of the
    frozen reference). A score's percentile is its position on that fixed
    curve, so a POI's significance depends on its own evidence and never on
    how many places the catalogue happens to hold.
    """
    out = []
    for v in scores:
        if v <= knots[0][0]:
            out.append(knots[0][1])
            continue
        if v >= knots[-1][0]:
            out.append(knots[-1][1])
            continue
        lo, hi = 0, len(knots) - 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if knots[mid][0] <= v:
                lo = mid
            else:
                hi = mid
        x0, y0 = knots[lo]
        x1, y1 = knots[hi]
        out.append(y0 if x1 == x0 else y0 + (y1 - y0) * (v - x0) / (x1 - x0))
    return out


def percentile_ranks(values):
    """value list -> percentile 0..1, average rank on ties."""
    order = sorted(range(len(values)), key=lambda i: values[i])
    pct = [0.0] * len(values)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
            j += 1
        avg = (i + j) / 2.0 / max(1, len(order) - 1)
        for k in range(i, j + 1):
            pct[order[k]] = avg
        i = j + 1
    return pct


def build_wv_index(wv):
    """dest id -> (qid set, [(name_core, lat, lon, weight)], status)."""
    out = {}
    for did, rec in wv.items():
        listings = rec.get("listings") or []
        if not listings and not rec.get("status"):
            continue
        n = len(listings) or 1
        qids = {}
        named = []
        for L in listings:
            # earlier in the See/Do section = more prominent (playbook B):
            # first listing weight 1.0, tail approaches 0.5
            w = 1.0 - 0.5 * (L.get("order", 0) / max(1, n - 1) if n > 1 else 0)
            if L.get("qid"):
                qids[L["qid"]] = max(w, qids.get(L["qid"], 0))
            for nm in filter(None, (L.get("name"), L.get("alt"))):
                core = name_core(nm)
                if core:
                    named.append((core, L.get("lat"), L.get("lon"), w))
        out[did] = (qids, named, rec.get("status"))
    return out


def wv_weight_for(item, qid, wv_entry):
    if not wv_entry:
        return 0.0
    qids, named, _status = wv_entry
    if qid and qid in qids:
        return qids[qid]
    core = name_core(item.get("name"))
    if not core:
        return 0.0
    best = 0.0
    for lcore, lat, lon, w in named:
        if lcore != core:
            continue
        if lat is not None and isinstance(item.get("lat"), (int, float)):
            if haversine_km(item["lat"], item["lon"], lat, lon) > WV_MATCH_KM:
                continue
        best = max(best, w)
    return best


LM_MATCH_M = 0.160     # km: shared-name-token acceptance radius
LM_TIGHT_M = 0.070     # km: same-place acceptance radius, name or not


def build_lm_index(lm, by_noun=True):
    """dest id -> [(qid, lat, lon, sl, art, label_tokens)] worth matching.
    ``by_noun`` reads the description properly (names_a_sight, E11); without it
    the old word search, which loses every "church in Warsaw" to "war", is kept
    for a reference that was measured with it."""
    out = {}
    for did, rows in lm.items():
        keep = []
        for row in rows:
            try:
                qid, lat, lon, sl, _img, art, label, sdesc, types = row
            except (TypeError, ValueError):
                continue
            if by_noun:
                if not names_a_sight(types, label, sdesc):
                    continue
            elif (any(t in TYPE_BLACKLIST for t in types or ())
                    or BAD_DESC_RE.search(sdesc or "")
                    or BAD_DESC_RE.search(label or "")):
                continue
            keep.append((qid, lat, lon, sl, art, tokens(label or "")))
        if keep:
            out[did] = keep
    return out


def lm_match(item, lm_rows):
    """Best landmark row for one POI: (sitelinks, article) or (0, None).

    Shared name token within LM_MATCH_M, or LM_TIGHT_M on distance alone -
    the same acceptance rule backfill_landmarks uses to decide two records
    are the same place, so join and harvest cannot drift apart.
    """
    ilat, ilon = item.get("lat"), item.get("lon")
    if not isinstance(ilat, (int, float)) or not lm_rows:
        return 0, None
    itoks = tokens(item.get("name") or "")
    best = (0, None)
    for qid, lat, lon, sl, art, ltoks in lm_rows:
        km = haversine_km(ilat, ilon, lat, lon)
        if km > LM_MATCH_M:
            continue
        if (itoks & ltoks) or km <= LM_TIGHT_M:
            if sl > best[0]:
                best = (sl, art)
    return best


def compute(data, ref=None):
    """Score every live POI. ``ref`` is the frozen "significance" reference
    ({zlog: {views, sitelinks}, knots, inputs}); a recalibration passes its own.

    ``inputs`` names the signals the breakpoints were measured on. The prior
    (it.rate) is not among them any more (INPUTS), but a reference from before
    E11 has no such list and was measured with it: dropping the signal while
    reading the old breakpoints would push every rated sight down at once. So
    the recalibration is the switch, and it is the owner's to run.
    REQUEST to logic4: significance.weights.prior 0.10 -> 0 in rating.json, in
    the commit that bumps reference_versions.significance to v5.1.
    """
    if ref is None:
        ref = rating_config.reference("significance")
    use_prior = "prior" in ref.get("inputs", ("prior",))
    pop = (load_json(ENRICH_CACHE).get("pop")) or {}
    wd = load_json(WD_CACHE)
    lm_index = build_lm_index(load_json(LM_CACHE) if LM_CACHE.exists() else {},
                              by_noun=not use_prior)
    wv_index = build_wv_index(load_json(WV_CACHE))

    rows = []                      # one per live POI
    for did, d in data["destinations"].items():
        items = (d.get("activities") or {}).get("items_full") or []
        wv_entry = wv_index.get(did)
        for i, it in enumerate(items):
            if it.get("dup") or it.get("noise"):
                continue
            url = it.get("wiki")
            wrec = wd.get(url) or {} if url else {}
            qid = wrec.get("qid")
            views = pop.get(url) or 0
            sl = wrec.get("sitelinks") or 0
            lm_hit = False
            if not sl:
                # no direct Wikidata identity: try the landmark box harvest
                sl, lm_art = lm_match(it, lm_index.get(did))
                if sl:
                    lm_hit = True
                    if not views and lm_art:
                        views = pop.get(lm_art) or 0
            heritage = bool(wrec.get("heritage") or it.get("heritage"))
            # An article about an admin area / settlement / railway station
            # lends the POI the TOWN's fame, not the sight's: a district
            # filed as a sight, or a statue whose link resolves to the city
            # article, would inherit 100+ sitelinks. Zero the attention
            # signals and do not let the link count as corroboration.
            misattributed = bool(wrec.get("admin") or wrec.get("station"))
            if misattributed:
                views = 0
                sl = 0
            wvw = wv_weight_for(it, qid, wv_entry)
            visitors = wrec.get("visitors") or 0
            docum = 0.5 * bool(it.get("img")) + 0.5 * bool(it.get("desc"))
            rows.append({
                "did": did, "i": i, "it": it, "mis": misattributed,
                "views": views, "sl": sl, "heritage": heritage,
                "wv": wvw, "visitors": visitors, "docum": docum,
                "prior": (it.get("rate") or 0) / 3.0 if use_prior else 0.0,
                "corroborated": bool((url and not misattributed)
                                     or heritage or wvw > 0 or lm_hit),
                # the label's own reading of the same flag (poi_labels.py)
                "own_article": bool(url and not poi_labels.borrowed_fame(it, wrec)),
            })

    zs_views = zlog([r["views"] for r in rows], ref["zlog"]["views"])
    zs_sl = zlog([r["sl"] for r in rows], ref["zlog"]["sitelinks"])
    for r, zv, zs in zip(rows, zs_views, zs_sl):
        her = 1.0 if r["heritage"] else 0.0
        if r["visitors"] > 0:      # direct visitor counts are rare but decisive
            her = max(her, min(1.5, 0.5 + math.log10(r["visitors"]) / 6))
        r["score"] = (WEIGHTS["views"] * zv
                      + WEIGHTS["sitelinks"] * zs
                      + WEIGHTS["heritage"] * her
                      + WEIGHTS["wv"] * r["wv"]
                      + WEIGHTS["prior"] * r["prior"]
                      + WEIGHTS["docum"] * r["docum"])

    # percentiles: catalogue-wide and per destination.
    #
    # FROZEN (2026-09-04): euro_pct used to be the rank of a POI within
    # whatever the catalogue held that day, so ingesting destinations
    # re-normalised `sig` for every existing sight and moved highlights - and
    # therefore ratings - across the whole catalogue. Vranje's highlights went
    # 0.383 -> 0.615 on an ingest that touched nothing of Vranje's. An
    # absolute significance cannot work that way, so the percentile
    # breakpoints are fitted once, stored, and looked up thereafter.
    # Re-freezing is a deliberate model revision: --recalibrate, which
    # demands a version bump (T754).
    euro = _euro_percentiles([r["score"] for r in rows], ref["knots"])
    for r, e in zip(rows, euro):
        r["euro_pct"] = e
        # Absolute significance, 0-3: where this sight stands against every
        # live POI in Europe, on the same composite evidence the quota tiers
        # read. This is the signal `rate` deliberately is NOT: rate answers
        # "top of THIS town?" for the day planner's deck, sig answers "how
        # big a deal is this anywhere?" for the destination rating. The
        # rating's highlights component (rating_layer.highlights01) collapsed
        # to a constant precisely because it read the town-relative rate as
        # if it were this number.
        r["sig"] = round(3.0 * e, 3)
    by_dest = defaultdict(list)
    for r in rows:
        by_dest[r["did"]].append(r)
    for did, rs in by_dest.items():
        local = percentile_ranks([r["score"] for r in rs])
        for r, L in zip(rs, local):
            r["blend"] = LOCAL_BLEND * L + (1 - LOCAL_BLEND) * r["euro_pct"]

    # local quota re-tiering
    for did, rs in by_dest.items():
        n = len(rs)
        rs_sorted = sorted(rs, key=lambda r: -r["blend"])
        n3 = min(RATE3_CAP, max(1 if n >= RATE3_MIN_ITEMS else 0,
                                round(RATE3_SHARE * n)))
        n2 = round(RATE2_SHARE * n)
        given3 = 0
        for r in rs_sorted:
            if given3 < n3 and r["corroborated"]:
                r["new_rate"] = 3
                given3 += 1
            else:
                r["new_rate"] = None
        rest = [r for r in rs_sorted if r["new_rate"] is None]
        for k, r in enumerate(rest):
            r["new_rate"] = 2 if k < n2 else 1

    # Expert-designation floor (playbook: weight heritage alongside
    # popularity so quotas in POI-dense cities cannot bury a designated,
    # internationally notable monument - e.g. a UNESCO ensemble ranking
    # 60th in Brussels' 150-item list).
    HERITAGE_FLOOR_SL = cfg("significance.heritage_floor_sitelinks")
    for r in rows:
        if (r["heritage"] and r["sl"] >= HERITAGE_FLOOR_SL
                and r["new_rate"] < 2):
            r["new_rate"] = 2
    return rows, by_dest


def validate(rows):
    """Anchor checks standing in for a hand-labelled gold set.

    Read on the LABELS (E11, C-17), so call it after poi_labels.label_all: the
    labels are what a traveller sees, and the quota rate this used to read is
    overwritten by them. The quota passed 1,664 of 1,664 famous monuments while
    227 of them shipped as "worth a look".
    """
    checks = {}

    def picked(r):
        return r["it"].get("label") in ("must_see", "recommended")

    # 1. Unmissable anchors: heritage-designated AND >= 25 sitelinks (a
    #    world-famous protected monument) must be must-see or recommended.
    anchors = [r for r in rows if r["heritage"] and r["sl"] >= 25]
    ok = sum(1 for r in anchors if picked(r))
    checks["famous_heritage_recommended"] = {
        "total": len(anchors), "pass": ok,
        "recall": round(ok / len(anchors), 3) if anchors else None}
    # 2. Wikivoyage editors' top picks (first third of See listings), the same.
    picks = [r for r in rows if r["wv"] >= 0.85]
    ok2 = sum(1 for r in picks if picked(r))
    checks["wv_top_listings_recommended"] = {
        "total": len(picks), "pass": ok2,
        "recall": round(ok2 / len(picks), 3) if picks else None}
    # 3. Anti-noise: nothing without evidence of its own may be a must-see.
    bad3 = sum(1 for r in rows if r["it"].get("label") == "must_see"
               and not (r["corroborated"] or r["own_article"]))
    checks["uncorroborated_must_see"] = {"count": bad3, "pass": bad3 == 0}
    # gate
    recalls = [c["recall"] for c in
               (checks["famous_heritage_recommended"],
                checks["wv_top_listings_recommended"]) if c["recall"] is not None]
    checks["gate_passed"] = (bool(recalls)
                             and min(recalls) >= GATE_MIN_ANCHOR_RECALL
                             and bad3 == 0)
    return checks


def spearman(old, new):
    if len(old) < 3:
        return None
    ro, rn = percentile_ranks(old), percentile_ranks(new)
    mo, mn = sum(ro) / len(ro), sum(rn) / len(rn)
    num = sum((a - mo) * (b - mn) for a, b in zip(ro, rn))
    da = math.sqrt(sum((a - mo) ** 2 for a in ro))
    db = math.sqrt(sum((b - mn) ** 2 for b in rn))
    return num / (da * db) if da and db else None


def recalibrate(data, version):
    """Measure the "significance" part of the reference on ``data``.

    Two passes: the first measures the zlog mean and spread of the live POIs,
    the second scores them with those stats and samples the breakpoints.
    """
    probe = {"zlog": {"views": (0.0, 1.0), "sitelinks": (0.0, 1.0)},
             "knots": [[0.0, 0.0], [1.0, 1.0]], "inputs": list(INPUTS)}
    rows, _ = compute(data, probe)
    stats = {"views": zlog_stats([r["views"] for r in rows]),
             "sitelinks": zlog_stats([r["sl"] for r in rows])}
    ref = {"zlog": {k: [round(m, 6), round(sd, 6)] for k, (m, sd)
                    in stats.items()},
           "knots": [[0.0, 0.0], [1.0, 1.0]], "inputs": list(INPUTS)}
    rows, _ = compute(data, ref)
    ref["knots"] = build_knots([r["score"] for r in rows])
    ref["n_reference_pois"] = len(rows)
    ref["why"] = ("catalogue-wide z-scores and percentiles re-normalised sig "
                  "on every ingest, moving highlights and ratings for places "
                  "whose own evidence had not changed; both are measured "
                  "once here and looked up thereafter")
    path = rating_config.write_part("significance", ref, version)
    print(f"significance reference {version}: {len(rows)} POIs, zlog "
          f"{ref['zlog']} -> {path}")


def put_back(data, rows, sig_only=False):
    """Write sig, pop and the labels of ``rows`` into ``data`` (in memory).
    Returns (n sig changed, n pop set, {class: Counter(label)})."""
    pop = (load_json(ENRICH_CACHE).get("pop")) or {}
    n_sig = n_pop = 0
    for r in rows:
        it = r["it"]
        if it.get("sig") != r["sig"]:
            it["sig"] = r["sig"]
            n_sig += 1
        if sig_only:
            continue
        url = it.get("wiki")
        if r["mis"]:
            # town/station article fame is not this POI's fame; the UI
            # orders same-rate sights by pop, so a poisoned value would
            # float the knockoffs.
            it.pop("pop", None)
        elif url and url in pop and it.get("pop") != int(pop[url]):
            it["pop"] = int(pop[url])
            n_pop += 1
    # v5 (T761): the labels (must-see, recommended, worth a look, capped per
    # place class) decide what the traveller sees, and `rate` is derived from
    # them until the app reads the label (R4). The quota rate stays in the
    # report and the ledger only.
    return n_sig, n_pop, {} if sig_only else poi_labels.label_all(data)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", nargs="?", default="report",
                    choices=["report", "apply"])
    ap.add_argument("--sig-only", action="store_true",
                    help="apply: write it.sig only; never touch rate or pop")
    ap.add_argument("--recalibrate", action="store_true",
                    help="measure the frozen significance reference on the "
                         "current catalogue (needs --version)")
    ap.add_argument("--version",
                    help="with --recalibrate: the new version, which must "
                         "already be in continent-app/config/rating.json")
    args = ap.parse_args()

    data = json.loads(DATA.read_text(encoding="utf-8"))
    if args.recalibrate:
        if not args.version:
            sys.exit("REFUSED: --recalibrate needs --version")
        recalibrate(data, args.version)
        return
    rows, by_dest = compute(data)
    # Write into the loaded copy first and label it, so the gate below judges the
    # labels a traveller would get; the file is written only after it passed.
    before = fingerprints(data["destinations"], "activities")
    for r in rows:
        r["old_rate"] = r["it"].get("rate") or 0
    n_sig, n_pop, by_class = put_back(data, rows, args.sig_only)
    n_rate = sum((r["it"].get("rate") or 0) != r["old_rate"] for r in rows)
    checks = validate(rows)

    old_dist = defaultdict(int)
    new_dist = defaultdict(int)
    movers = []
    cors = []
    for did, rs in by_dest.items():
        cor = spearman([r["old_rate"] for r in rs],
                       [r["new_rate"] for r in rs])
        if cor is not None:
            cors.append((did, round(cor, 3)))
    for r in rows:
        old = r["old_rate"]
        old_dist[old] += 1
        new_dist[r["new_rate"]] += 1
        if abs(old - r["new_rate"]) >= 2:
            movers.append((r["did"], r["it"].get("name"), old, r["new_rate"],
                           round(r["blend"], 3)))
    movers.sort(key=lambda m: -abs(m[2] - m[3]))
    cors.sort(key=lambda c: c[1])

    n = len(rows)
    print(f"{n} live POIs scored ({len(by_dest)} dests)")
    print(f"old rate dist: {dict(sorted(old_dist.items()))}")
    print(f"new rate dist: {dict(sorted(new_dist.items()))}")
    print(f"rate-3 share: {old_dist[3] / n:.1%} -> {new_dist[3] / n:.1%}")
    print("validation:")
    for k, v in checks.items():
        print(f"   {k}: {v}")
    med = sorted(c for _d, c in cors)[len(cors) // 2] if cors else None
    print(f"median per-dest Spearman(old,new): {med}")
    print(f"least-agreeing dests: {cors[:8]}")
    print(f"biggest movers ({len(movers)} with |delta| >= 2), sample:")
    for m in movers[:12]:
        print(f"   {m[0]}: '{m[1]}' {m[2]} -> {m[3]} (blend {m[4]})")

    report = {"checks": checks,
              "old_dist": dict(old_dist), "new_dist": dict(new_dist),
              "median_spearman": med,
              "movers_sample": movers[:200],
              "least_agreeing": cors[:50]}
    OUT_REPORT.parent.mkdir(exist_ok=True)
    atomic_write_json(OUT_REPORT, report)
    ledger = defaultdict(list)
    for r in rows:
        ledger[r["did"]].append([r["i"], r["old_rate"],
                                 r["new_rate"], round(r["blend"], 4)])
    atomic_write_json(OUT_LEDGER, ledger, indent=None, separators=(",", ":"))
    print(f"report -> {OUT_REPORT}\nledger -> {OUT_LEDGER}")

    if args.mode == "apply":
        if not checks["gate_passed"]:
            print("GATE FAILED: not writing the master.")
            sys.exit(1)
        for cls, c in sorted(by_class.items()):
            print(f"  labels {cls}: " + ", ".join(f"{k} {c[k]:,}" for k in poi_labels.LABELS))
        n_touched = touch_changed(data["destinations"], "activities", before)
        print(f"  provenance: {n_touched} activities blocks re-dated")
        atomic_write_json(DATA, data)
        print(f"applied: {n_rate} rates rewritten, {n_pop} pop set, "
              f"{n_sig} sig written -> {DATA}")


if __name__ == "__main__":
    main()
