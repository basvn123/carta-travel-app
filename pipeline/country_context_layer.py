"""Country context (A6, 2026-09): where a place stands in ITS country.

Tier: Scheduled (run_pipeline task country_context)

The absolute 0-10 score stays absolute - that is the product's spine, and it
must never become "good for Latvia". But a browsing user is going SOMEWHERE,
and inside that somewhere the absolute scale goes quiet: fourteen countries
had three or fewer labelled destinations of any kind, so a user filtering to
Finland saw an unbroken wall of unlabelled cards and read it as "not worth
visiting" when what they were looking at was a curation backlog.

Adds to every destination (and mirrors onto the served copy):

  country_rank        1-based position within its country by rating.score
  country_n           how many ranked slots the country holds
  country_top_pct     1-100, the honest n of "top n%" in the country: the
                      share of slots scoring at least as high, rounded up, so
                      a tie group shares the lower claim (standing.py, E11)
  country_tied        how many slots hold this score (1 = alone)
  country_percentile  0-100, higher is better; gives a tie group its best
                      position, so never a "top n%": kept one release for old
                      readers
  country_badge       "top_of_country"  - the country's highest-scoring slot
                      "best_of_country" - the rest of the top
                                          max(3, round(0.08 x slots))
                      null              - everyone else
  class_percentile    0-100 within its place class across the whole
                      catalogue, so "one of the best villages in Europe"
                      is expressible too (same tie caveat; the honest
                      figure is rating.class_rank.top)

Multi-airport cities hold ONE slot (same convention as fame percentiles and
the beauty layer): London is a city, not four competitors, and its airports
share the slot's rank and badge. Ties share a rank, so equal scores never
get an arbitrary order.

No absolute score changes here, ever - the layer only reads rating.score.
apply prints a before/after digest of every score so a violation is loud.

Usage:
    python country_context_layer.py          # patches master + served copy
"""

import json
import sys
from pathlib import Path

import city_slot
import standing
from pipeline_io import atomic_write_json
from wire_stamp import build_stamp

if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parents[1]
TARGETS = [
    ROOT / "app_data" / "app_data.json",
    ROOT / "continent-app" / "public" / "app_data.json",
]

TOP_SHARE = 0.08
MIN_BADGED = 3

FIELDS = ("country_rank", "country_n", "country_top_pct", "country_tied",
          "country_percentile", "country_badge", "class_percentile")

COUNTRY_CONTEXT_MODEL = {
    "version": "country_context_v1",
    "rank": "1-based within country by rating.score; multi-airport cities "
            "hold one slot; ties share a rank",
    "badge_rule": f"rank 1 = top_of_country; rank <= max({MIN_BADGED}, "
                  f"round({TOP_SHARE} x slots)) = best_of_country; else null",
    "country_top_pct": "ceil(100 x slots scoring at least as high / slots): "
                       "a tie group shares the lower claim (standing.py); "
                       "rating.class_rank.top is the same within the class",
    "class_percentile": "0-100 within the place class, whole catalogue",
    "never_moves_scores": "the absolute scale is the spine; this layer only "
                          "answers where a place stands within the country "
                          "the user is actually going to",
}


def compute(dests):
    # One slot per city; a gateway row is not a slot, its city holds the rank.
    slots = [head for head in city_slot.slots(dests)]
    slot_score = [dests[i]["rating"]["score"] for i in slots]
    slot_country = [dests[i].get("country") for i in slots]
    slot_class = [(dests[i].get("place") or {}).get("class") for i in slots]

    # per-country shared ranks over slots
    by_country = {}
    for si, c in enumerate(slot_country):
        by_country.setdefault(c, []).append(si)
    out = {}
    badged_per_country = {}
    for country, sis in by_country.items():
        scores = [slot_score[si] for si in sis]
        ranks = standing.shared_ranks(scores)
        n = len(sis)
        top_k = max(MIN_BADGED, round(TOP_SHARE * n))
        badged = 0
        for local_i, si in enumerate(sis):
            rank = ranks[local_i]
            if rank == 1:
                badge = "top_of_country"
            elif rank <= top_k:
                badge = "best_of_country"
            else:
                badge = None
            if badge:
                badged += 1
            pctl = round(100.0 * (n - rank) / max(1, n - 1)) if n > 1 else 100
            out[slots[si]] = {
                "country_rank": rank, "country_n": n,
                "country_top_pct": standing.top_share(slot_score[si], scores),
                "country_tied": standing.tied(slot_score[si], scores),
                "country_percentile": pctl, "country_badge": badge}
        badged_per_country[country] = badged

    # class percentile across the whole catalogue, slot-unified
    by_class = {}
    for si, cls in enumerate(slot_class):
        by_class.setdefault(cls, []).append(si)
    for cls, sis in by_class.items():
        scores = [slot_score[si] for si in sis]
        ranks = standing.shared_ranks(scores)
        n = len(sis)
        for local_i, si in enumerate(sis):
            pctl = (round(100.0 * (n - ranks[local_i]) / max(1, n - 1))
                    if n > 1 else 100)
            row = out[slots[si]]
            row["class_percentile"] = pctl
            # Schema v19 (T762): the same rank as part of the rating. `top` is
            # the n of "Top n% of villages in Europe" (E11); `pct` rides along
            # one release and must not be turned into a "top n%".
            row["_class_rank"] = {
                "class": cls, "pct": pctl, "scope": "europe",
                "top": standing.top_share(slot_score[si], scores)}
    for did in dests:
        if did not in out:              # a gateway
            out[did] = {f: None for f in FIELDS}
    return out, badged_per_country


def put_context(dest, fields):
    """Write one row's context: the class rank into rating.class_rank (schema
    v19, T762), the rest on the row. `fields` stays whole: the master and the
    served copy are written from the same dict, and taking the rank out of it
    at the master left the served copy without one until the next sync (E11)."""
    dest.update({f: fields[f] for f in FIELDS})
    rank = fields.get("_class_rank")
    if dest.get("rating") is not None:
        if rank is None:
            dest["rating"].pop("class_rank", None)
        else:
            dest["rating"]["class_rank"] = rank


def main():
    master = TARGETS[0]
    data = json.loads(master.read_text(encoding="utf-8"))
    dests = data["destinations"]

    before = {did: (d.get("rating") or {}).get("score")
              for did, d in dests.items()}
    ctx, badged = compute(dests)
    for did, d in dests.items():
        put_context(d, ctx[did])
    after = {did: (d.get("rating") or {}).get("score")
             for did, d in dests.items()}
    moved = [did for did in before if before[did] != after[did]]
    if moved:
        raise SystemExit(f"ABSOLUTE SCORES MOVED ({len(moved)}): {moved[:5]} "
                         "- this layer must never touch rating.score")

    # A country cannot badge more destinations than it holds: the "at least
    # three" floor reads min(3, held) for a Liechtenstein-sized catalogue,
    # where the single destination IS the top of the country.
    held = {}
    for d in dests.values():
        held[d.get("country")] = held.get(d.get("country"), 0) + 1
    thin = {c: n for c, n in badged.items() if n < min(MIN_BADGED, held[c])}
    if thin:
        raise SystemExit(f"countries badged below min({MIN_BADGED}, held): {thin}")

    data["meta"]["country_context_model"] = COUNTRY_CONTEXT_MODEL
    # A weekly writer of the master stamps it: the age rule is 16 days and the
    # monthly rating run alone would leave it stale from day 17 (D3, D12).
    data["meta"]["generated_at"] = build_stamp()
    atomic_write_json(master, data)
    print(f"{master.name}: context on {len(ctx)} dests, "
          f"{sum(badged.values())} badges across {len(badged)} countries, "
          f"0 absolute scores moved")

    served_path = TARGETS[1]
    served = json.loads(served_path.read_text(encoding="utf-8"))
    n = 0
    for did, d in served.get("destinations", {}).items():
        if did in ctx:
            put_context(d, ctx[did])
            n += 1
    served["meta"]["country_context_model"] = COUNTRY_CONTEXT_MODEL
    served["meta"]["generated_at"] = data["meta"]["generated_at"]
    atomic_write_json(served_path, served, indent=None, separators=(",", ":"))
    print(f"{served_path.name}: mirrored context onto {n} dests")


if __name__ == "__main__":
    main()
