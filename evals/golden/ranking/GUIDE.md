# Golden labels: recommendation ranking (For you)

Rows grade how well one place fits one persona in one month. The app's "For you" order is scored with graded relevance (nDCG@10), and its match percent is checked against the same grades (a reliability table). The grade is a label from outside sources; the app's rank and percent are what is scored and are never a label.

## What a row is

`input` is the persona (`persona` id, `month`, `taste`: party, likes, size, quiet, noCar, lifestyle, as in `continent-app/tests/personas_v5.json`) and the place (`place_id`, `city`). `expect.grade` is a whole number 0 to 3. 12 personas, about 30 places each: the app's top 20 for that persona (`slice.from: pool`) and 8 to 12 places a travel guide names for that kind of trip that the app did not list (`from: outside`). Three whole personas are held out, one per kind (beach, outdoor, city).

## The grade scale

- **3**: this persona should see it; it would be in the top few picks of their trip. It fits what they like, the size and the quiet they asked for, and the month.
- **2**: a good fit; they would be glad they went. One part of the brief is weaker (a busier place than asked, a lake but no beach).
- **1**: possible, a weak fit or only for part of the brief.
- **0**: wrong for this persona: it breaks a stated need (no car, a family with a toddler, a beach persona and no beach), it is a bad month for the thing they came for, or it is not worth the trip.

Judge from outside sources (Wikipedia, Wikivoyage, official tourism pages, climate normals, a guide naming the activity) and the persona's brief alone. Never judge from Carta's rank or match percent. The month matters: a ski resort in July is 0 for a skier.

## Worked examples

1. Family with a toddler, July, likes beach and lakes, a town, quiet. **Lake Garda: 3.** Warm lake with shallow, gentle beaches in the south-shore towns (Bardolino, Lazise). **Lake District: 2.** Pushchair routes and short walks, but no beach and a wet July. **Bruges: 0.** A canal city: the coast is a separate 15 km trip, crowded in July.
2. Hiker couple, September, likes hiking and lakes, a village, quiet. A village on a lake with marked walks from the door: 3. A big city with a park: 1.
3. Foodie couple, April, a city. A food-led city with a famous market and mild April weather: 3. A ski village in April: 0.

## The FCO note

`FCO` ("Rome (Fiumicino)") is the app's airport-town entry for Rome. The drafter graded it as the city of Rome, not as the airport town, and the rows keep that. It is a place the app puts in some persona's top 10: read its grade as "would a traveller of this brief be glad to be sent to Rome", which is the question the app's entry answers. The error file lists it as its own category (metro or airport entry) so the owner can decide whether a gateway entry should rank at all.

## Confidence

A row is `confidence: low` when the source was a search summary or memory and not a page that was read, when the verifier found no source (`unfound`), or when nobody checked the grade (only the app's top 10 and every outside grade of 3 were checked by a second read; the others stand as drafted). The reports show low-confidence rows next to the rest and never as read.

## Mark unverifiable when

The persona's brief is too thin to judge the place, or no source describes the place well enough to say how it fits. Say why in `notes`.

## How it is scored

- **nDCG@10** per persona: gain 2^grade minus 1, discount log2(rank + 1), against the best possible top 10 from all graded places of that persona (every grade is a place the app could have shown). A place in the app's top 10 without a grade is **unjudged**. It is reported two ways: counted as grade 0 (the strict number, the headline) and skipped (the next judged place moves up, the condensed number). When the two differ much, the app's order has drifted from the places that were graded.
- **P@10 at grade 2 or more**: the share of the top 10 graded 2 or 3 (unjudged places count as not good).
- **Reliability** of the match percent: for the graded places of the app's own top 20 (the outside picks are chosen because they are good, so they are reported apart), buckets 0 to 49, 50 to 69, 70 to 84, 85 to 100; the observed share with grade 2 or more against the mean percent; ECE is the n-weighted mean gap. The audit rule: over 0.1 means rename or re-bucket the percent.

## Slices

`persona`, `kind` (beach, outdoor, city), `country`, `class` (place type), `from` (pool or outside).

## Tolerance

Grades are categories scored by kappa. Within one grade is "close" and is reported next to exact agreement.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
