# Golden labels: place appeal ratings (pairs)

Rows are pairs of places. The label says which one a traveller would find more worth the trip, so the appeal score is scored on pairwise order accuracy.

## What "right" means

`input` holds `a` and `b` (two places, each with `name` and `country`). `expect.winner` is `a`, `b` or `tie`. "More appealing" means: which would more independent travellers rank higher as a reason to go, on its own merit, from outside evidence: Wikipedia page views and language editions, UNESCO or national heritage status, the number and quality of listed sights in Wikivoyage, tourism board pages.

Use `tie` only when the evidence is genuinely level. Hidden controls (a pair with an obvious winner) are included by the build to check the labeller, so do not skip the obvious ones.

## Tolerance

Category labels, scored by kappa; a `tie` against a winner is a disagreement.

## Slices

`country` (of the pair's first place), `class` (pair type: city vs city, city vs village, nature vs city), `tier` (a place's size band).

## Worked examples

1. `a` Sintra, `b` a small inland town with one church. Winner `a`: UNESCO landscape, a dozen listed sights.
2. `a` Porto, `b` Braga. Winner `a`, but `confidence: low`: Braga has strong heritage pages too.
3. `a` and `b` two similar fishing villages, no distinguishing source. `tie`, or `unverifiable` if you cannot find any source for one of them.

## Mark unverifiable when

You cannot find an outside source for one of the places, or the pair compares things with no common ground (a ski resort in July against a beach town in July).

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
