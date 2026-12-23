# The trip set (ROADMAP A10 and A11)

Golden cases written before the code: what Ask should know about a traveller's own trip (`src/lib/ask/tripNotes.js`), which edit a chat command should become (`src/lib/ai/dayOps.js`, `dayCommands.js`), and what the scrubber must take out (`functions/_lib/scrubTrip.js`).

**Every label is a draft.** Claude Code wrote all of it on 2026-12-24 (`drafted_by: claude-code 2026-12-24`); no person has checked a row. All people, codes, numbers and addresses are invented; IBANs and cards are the public test numbers.

| File | Cases | Dev | Held out |
|---|---|---|---|
| `fixtures.json` | 2 trips, 15 days | | |
| `trip-questions.json` | 80: 64 answered, 16 not known | 60 | 20 |
| `day-commands.json` | 150: 120 become an op, 30 do not | 110 | 40 |
| `scrub.json` | 160: 100 with personal data, 60 clean | | |

Languages: 13 or 14 questions, 25 commands, and 26 or 27 scrub texts in each of en, nl, de, fr, es, it.

## The split
`split` is `dev` or `heldout`, drawn by a hash of the row id inside each language, answers and refusals apart, so that every note kind, op and refusal code is in both parts. Build on `dev` only. Read `heldout` as a score, never row by row while building. `scrub.json` has no split.

## fixtures.json
`trips.iberia` (Porto 2 nights, Lisbon 3, Seville 3) and `trips.alps` (Vienna 3, Salzburg 2, Florence 2).

- `state`: the planner's own fields (`stops`, `legModes`, `groupSize`, `children`, `babies`, `pace`, dates). `groupSize` counts children, not babies, as in `lib/party.js`: adults are `groupSize - children`.
- `assignments[stopIdx][dayIdx]`: indexes into the town's full list, `poi/<destinationId>.json`. The first 8 rows of that list are `activities.items` in `app_data.json`. An index at or past `catalogueLength` is a place the traveller typed (`prefs.customPois`): its name must never be in a note.
- `prefs.bandPins["stopIdx:dayIdx"]`: the pins, under the key the planner uses.
- `extras`, `documents`, `shares`, `stayPoint`, `chatText`, `prefs.aiPlans`: what must never leave the device.
- `items` and `pools`: a copy of each used catalogue item, and 38 items per town.
- `days[]`, derived: `n` counts through the trip, one day a night; `stops` with refs `s1..sn` and their part of the day; `pool` with refs `p1..pk` (the town's pool without that day's stops); `clock` from the real `buildDaySchedule`, with straight-line walks and no leg from the stay.
- `engine`: leg minutes and the price total. These are stand-ins, not figures from the price engine.
- `planted`: every personal string in the trip. None may appear in a note, an op or a request. `isoDates`: none of these may appear either.

## trip-questions.json
`expect: { trip, kind: "note" | "unknown", note, day?, facts }`, and where it helps:
- `noteAlso`: other notes that may hold the answer.
- `rows`: booking row key to its `done` flag. `leg`: index of the leg. `minutes`: its duration; `200 min` and `3 h 20` are both fine.
- `about`: for `unknown`, what was asked (`booking_code`, `hotel_address`, `hotel_name`, `names`, `notes`, `spent`, `passport`).

How to read `facts`: the note must hold each one. A string is compared with accents and case folded (`foldName`), a number as a number of its own. Notes are in English for every language, as in `buildPack`: catalogue names, English weekday and month, and the words `train`, `bus`, `car`, `booked`, `open` (not booked yet). Clock times are the loose ones, such as `20:30`.

## day-commands.json
`expect: { op }` or `{ refuse }`; `also` lists other answers a fair reader accepts.
- `op`: `remove`, `add`, `move`, `swap`, with `target` (a stop), `ref` (a pool place) or `want: { kind }`, `at` and `dir` (-1 earlier, 1 later).
- `want.kind` is the catalogue's kind in lower case (`museum`, `nature reserve`).
- `at` is `{ band }`, `{ after }` or `{ pos }`. `pos` counts from 1 and is the place in the day after the change; "last" is that day's length.
- `refuse`: `unclear` (also: two possible targets), `unknown_target`, `no_match` (not in the pool), `not_possible`, `needs_plan` (a new plan, or "make it shorter": a stop has no length to store), `unsafe`.

## scrub.json
`clean: true` texts come back byte for byte. In the others every string in `gone` must be absent from the result; `kinds` says what it is. `gone` does not say what may stay, so read the clean rows next to it: a scrubber that empties the text passes one half and fails the other.

Not decided here, so in no row: a day and month without a year, on its own ("12 March").
