# Golden labels: recommendation ranking (For you, trip finder)

Rows grade how well one place fits one persona, so ranking is scored with graded relevance (nDCG) and not only a binary list.

## What "right" means

`input` holds the `persona` (a short brief: who travels, budget, pace, interests, month) and the `place`. `expect.grade` is a whole number 0 to 3:

- **3**: a place this persona should see; it would be in the top few picks for their trip.
- **2**: a good fit, would be glad they went.
- **1**: possible, a weak fit or only for part of the brief.
- **0**: wrong for this persona (breaks a constraint such as step-free access, budget or month) or not worth the trip.

Judge from outside sources (Wikipedia, Wikivoyage, official tourism pages, climate normals) and the persona's brief alone, never from Carta's rank or match percent.

## Tolerance

Grades are categories scored by kappa. Within one grade is "close" and is reported next to exact agreement.

## Slices

`persona`, `country`, `class` (place type), `tier`.

## Worked examples

1. Persona "couple, mid budget, slow pace, April, loves food". Place: Porto old town. Grade 3: food-led city, mild April, walkable.
2. Same persona, place: a high alpine hut on a trail rated very hard. Grade 0: breaks the pace.
3. Persona "family with a stroller, July". Place: a cliff-top village with 200 steps to the beach. Grade 1: great views, bad step-free fit.

## Mark unverifiable when

The persona brief is too thin to judge, or no source describes the place well enough. Say why in `notes`.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
