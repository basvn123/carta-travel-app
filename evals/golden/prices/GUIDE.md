# Golden labels: place and stay prices

Rows hold a real, dated price quote for a town and tier, so the price engine is scored on accuracy against the outside world, not only on agreeing with itself.

## What "right" means

`input` names the town (`place`, `country`), the `tier` (`budget`, `mid`, `comfort`) and the party (`travellers`, `nights`). `expect` holds the real quote:

- `bed_per_night_eur`: the price of one bed per night for that tier, per person, in euro.
- `food_per_day_eur`: food and drink for one day at that tier, per person, in euro.
- `quote_date`: the date the source showed the price (YYYY-MM-DD). A quote older than 18 months goes stale: mark it `unverifiable` or refresh it.

Sources: a booking site's public listing page for that town and date, a hostel or hotel's own page, Numbeo or an official tourist board for food. Never Carta's own price. The source must show the price for the stated date range and party.

## Tolerance

Numbers agree within 25 percent (`rel: 0.25`). The metric is the median absolute percentage error plus the share of quotes inside the range the app shows.

## Slices

`country`, `class` (town size: capital, city, town, village), `tier`, `persona`.

## Worked examples

1. Lisbon, mid, 1 traveller, 2 nights in May: a three-star listing at 118 euro for 2 nights is `bed_per_night_eur: 59`, evidence "EUR 118 for 2 nights, 3-star, 2026-12-01".
2. A village with one guesthouse at 70 euro: `bed_per_night_eur: 70`, `relevance: edge`, `confidence: low` (one listing only).
3. A town with no listing for the date: `unverifiable`.

## Mark unverifiable when

The source shows no price for the date, only a "from" price with no date, or only Carta shows the place. One listing alone is allowed but set `confidence: low`.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
