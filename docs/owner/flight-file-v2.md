# Flight file v2 (logic wave 4, E4d, B-12 and B-13)

The app already reads the flight file as v1 and v2. v2 changes only the day value, additively:

- a fare day: `[price, airline, dep, arr, stops, checkedMinute, tier]` with `tier` one of `n` (near), `f` (far), `l` (late), the sweep tier that checked it. With flag `E4` on, the app holds a fare to its tier's age limit (`flights.max_age_days`) and no longer to how far ahead the day is, which closes the gap just before day 90, where the app switches to the late limit (`late_after_days`).
- a no-flight day: `[null, null, null, null, null, checkedMinute, tier]` instead of a plain `null`. With `E4` on, it counts as "no flight" for as long as a fare of that tier would and is unknown again after that. A v1 `null` (no check time) never ages, as before.

Steps (owner, nothing here runs without you):
1. `workers/flight-sweep/src/publish.mjs`: write the tier as the 7th element of a fare day and publish null days as the 6-element array above (the Worker change, a code change in `workers/`, not made by the logic program).
2. Box: run the sweep publish for one home airport, check `data/flights/BRU.json` days have 7 elements, then publish all.
3. `node scripts/eval/run.mjs logic-engines --check` still passes; `E4-pick-late-tier` and `E4-pick-null-fresh-v2` in `tests/fixtures/logic-golden/way.json` describe the shapes.
4. B-15 (`continent-app/functions/api/flightSearch.mjs`: apply the traveller's preferences before the 12-cheapest cut, `priceOk` on live fares) is the ai program's: requested in the run's `requests.md` 2026-11-24, not edited here.
