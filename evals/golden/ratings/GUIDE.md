# Golden labels: place appeal ratings (pairs)

Rows are pairs of places with a winner: the one a traveller would find more worth the trip, from outside evidence. The place rating (`rating.score` on the wire) is scored on pairwise order accuracy. These pairs are sourced and are new; the 200 older pairs in `tests/golden_ratings.json` have no source and are reported next to them, labelled as the old unsourced set.

## The pair rule

A pair is right when the winner's `rating.score` is strictly greater than the loser's. A tie fails: an order the model cannot express is an order it got wrong. No absolute value is ever asserted, so the set survives a recalibration. A gateway airport is rated as its city (as in `tests/test_golden_ratings.py`).

## What a row is

`input` has `winner`, `loser` (place ids), `kind` and the two names. `expect.order` is `winner>loser`. "More appealing" means: which would more independent travellers rank higher as a reason to go, on its own merit, from outside evidence: UNESCO or national heritage status, visitor numbers, Wikipedia page views and language editions, the number and quality of listed sights in Wikivoyage, tourism board pages. A row needs a source that supports the order; the evidence line says what the source shows, with its numbers and date.

Kinds: `same-country` (two places of one country), `cross-country`, `gem` (a small place against a bigger or better known one).

## Confidence

- A **confirmed** pair has a source that was read and supports the order.
- A **weak** pair is kept as `confidence: low`, `relevance: hard`: the order is plausible, but the verifier found no source that supports it (or only one that points the other way, such as a UNESCO site on the loser's side). The owner sheet puts half of its pairs from this group.
- An **unfound** pair (no source at all) is not a row. The README lists the dropped pairs and why.
- Evidence from a search snippet or memory is never shown as read: the row is low confidence and the evidence says so.

## Worked examples

1. `winner` Granada, `loser` Elche. Winner right: the Alhambra, Generalife and Albaicin are a UNESCO site (1984) with about 2.7 million visits in 2019; Elche's palm grove is a minor draw. A confirmed pair.
2. `winner` Cadiz, `loser` Elche. Weak: Cadiz is one of Europe's oldest cities, but Elche has a UNESCO site and Cadiz has none, so the UNESCO list does not support the order. Kept as low confidence, hard.
3. A pair of two fishing villages with no distinguishing source: not a row. Do not invent a winner.

## Mark unverifiable when

You cannot find an outside source for one of the places, or the pair compares things with no common ground (a ski resort in July against a beach town in July). Say why in `notes`.

## Tolerance

Category labels, scored by kappa; `tie` or the reverse order against `winner>loser` is a disagreement.

## Slices

`kind`, `country` (of the winner), confidence.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
