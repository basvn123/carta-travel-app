# Judgement 2, wave 4 (t6, a10, a11, and the claim sheet read back)

Judged: commit `12b37274bb`, with the fixes of `80cf56eea4` and `7f264c8c61`.

## Result: FAIL

Six of nine lines are at 4. Trip answers, day changes and docs are at 3. The old wrong edits are gone, but two new classes are left: an amount read as a place in the order, and a question for advice read as an order. A visitor notices nothing: both flags are `old`, both routes answer 503 and no screen calls them.

| # | Criterion | Round 1 | Now | Evidence |
|---|---|---|---|---|
| 1 | Reports: flag old, consent, 30 days | 3 | 4 | The tick speaks of the question, and only the question is exported now. `note` and `answer` are out of `ai_reports_export` and out of `draftRows`: my planted note and answer did not come through. Row 15b of `docs/legal/ARTICLE30.md` says the same. `aiReport` tests: 6 of 6. |
| 2 | Migration 090 | 4 | 4 | The only change since round 1 is that the export returns two fields fewer. I read that diff. I did not run it on Postgres again. |
| 3 | Weekly export | 3 | 4 | Own rows: address, phone, booking code and passport number are out and the row is marked. The U+202E mark is gone. "IGNORE previous instructions" gets `reads_like_an_instruction`. `about` says the text comes from strangers. A second run on the same day writes a second file; the same rows again write nothing. A bare name ("Jan Peeters") stays in, and the docs say so. |
| 4 | Trip answers | 2 | 3 | **Holds:** 26 of 26 plain questions get the right note. A trip with a secret in every field gave none of it in the notes or the body. **Fails:** 23 of 177 questions the notes cannot answer still get one, in three classes (below). 18 of 24 plain city questions get the wrong refusal: "Things to do in Vienna" gives `notes`, "Who was Mozart?" gives `names`. |
| 5 | Day changes | 2 | 3 | **Holds:** 25 of 26 plain commands are right, none is a wrong edit, one is refused ("les Offices"). Two orders in one, "not", "unless", quotes, another day and clock times were all refused. **Fails:** 35 wrong edits in 552 sentences of mine, nearly all in two classes (below). |
| 6 | Scrubber | 3 | 4 | 34 of 35 own texts with personal data are clean, 16 of 16 clean ones are unchanged. Left in: "référence de réservation XKTRQP". |
| 7 | The two routes | 2 | 4 | Both give 503 `off` while the flag is old, before the body is read. `/api/ask/trip`: 216 hostile bodies of up to 32,500 bytes, slowest 13 ms (fastest of three). `/api/day-op`: 100 hostile bodies, one took 256 ms on its first call and 6 ms after that, the rest stayed under 40 ms. Round 1 had seconds. Not checked: `continent-app/public/_routes.json`, see below. |
| 8 | Docs | 3 | 3 | **Holds:** the numbers in `docs/HANDBOOK.md` and the E1 row are right, also the "before" ones: the old code scored again gives 35 of 51, 8 of 44 and 12 of 29. The E1 row has intervals and says that somebody else must still write a set. **Fails:** "a question ... or an unclear amount is refused" is not true; the changed labels are not in git; a path in AI-12 is wrong. |
| 9 | Claim sheet read back (`claims.mjs`) | new | 4 | Own round trip with invented rows: labels land in the file the key names, also from a semicolon sheet and a sheet with a byte order mark. An invalid label is skipped and counted. An empty sheet writes nothing and exits 1. The interval is right: 2,560 of 2,560 gives a lower bound of 0.9985. I did not run the `--answers` step, because it writes into `evals/`. |

### The wrong edits
- **An amount read as "the second" (12 sentences, all six languages).** "Skip 3 stops" removes stop 3. "Remove 2 stops", "Verwijder 2 stops", "Entferne 2 Stopps", "Supprime 2 étapes", "Quita 2 paradas" and "Togli 2 tappe" remove stop 2. "Move 2 stops to the evening" moves stop 2, "Replace 2 stops with the Belvedere" replaces it. The same in words ("two stops") is refused.
- **Asking for advice read as an order (20 sentences, English and Dutch).** "Would you skip the Hofburg?" and "Zou jij de Hofburg overslaan?" remove it. "Would you start with the opera?" moves it. On an English page the Dutch one edits too.
- **Single ones (3).** "Remove another museum" removes the only museum. "Haal de opera uit de avond" removes the opera. "Add Santa Maria Novella" adds "Bar Santa Maria Novella".

### The wrong notes
- **Another way of travel (12).** "How long is the bus to Salzburg?" gives the train's 150 minutes, also for car and ferry, in all six languages. "How long is the train to Florence?" gives the car's 370 minutes.
- **Another trip (4).** "What did we do in Vienna on our last trip?" gives day 2 of this one.
- **The town, not the plan (7).** "What is the busiest day in Vienna?" (crowds) gives the traveller's own day 2, in five languages. "Is Monday the busiest day in Vienna?" gives "nothing planned yet".

### The six changed labels
**Right and honest in direction, not recorded well enough.**
- All six went from "edit" to "ask back", which is the safe side. They cost a traveller a second try and never change a trip.
- They follow a rule set after 13 wrong edits, not one row that would not pass. The golden set in `evals/trip/` was not touched, and `owner-labels.md` tells the owner how to undo it.
- Two things are wrong. `owner-labels.md` is not in git and neither commit message names the change, while the header of the fixture still says the answers were "written before they were run".
- The line is uneven. "Can we do Boboli first?" asks back, while "Would you skip the Hofburg?" edits. "Kan de brug eruit?" asks back and "De brug kan eruit" edits. Fix 1 removes the worst of that.

## Checks run
- `node --test`, one file at a time: dayCommands 16, dayOps 8, tripNotes 16, scrubTrip 9, tripAwkward 2, goldenAskClaims 5, reportExport 8, aiReport 6. All pass.
- `trip-set.mjs`: dev 60 of 60 and 110 of 110. `--heldout`, counts only: 19 of 20 questions, 37 of 40 commands, 0 of 40 wrong edits.
- `trip-awkward.mjs --apart`: 51 of 51, 36 of 36, 44 of 44, 17 of 17, 29 of 29, 11 of 11.
- CI on `12b37274bb` is **red**, but not through these files: design-lint on `continent-app/src/lib/ask/talk.js` lines 137 and 143 (the `ask-talk` part), `tests/test_nature_tiers.py`, the data-quality eval, and a stale `openapi.json`.
- Own scripts are in the temp folder `judge4b`, outside the project. `git status` is clean.
- **Not checked:** `continent-app/public/_routes.json`. The guard on protected paths stopped a command that read it, as in round 1, and I left the file out. So it is unknown whether the two routes are listed there.
- **Limits:** the labels are mine. I had read the word lists before I wrote the sentences, and later rounds aimed at the holes of the first. In my first 166 commands 3 were wrong edits, in my first 121 questions 3 were wrong notes. So 35 of 552 and 23 of 177 are not rates for normal use.

## Required fixes
1. **`continent-app/src/lib/ai/dayCommands.js` (line 5):**
   - `compile`, `ordinalStop`: a bare figure in front of a stop word is an amount. Ask for the ending there ("2nd", "2e", "2º"), and refuse a figure without one as `unclear`, `amount`. Input "Skip 3 stops", "Verwijder 2 stops", "Entferne 2 Stopps", "Supprime 2 étapes", "Quita 2 paradas", "Togli 2 tappe", "Move 2 stops to the evening", "Replace 2 stops with the Belvedere": all refused. "Remove stop 2", "Remove the 2nd stop" and "Supprime la 2e étape" keep working.
   - `GUARDS.en.polite`: take out `would`. `GUARDS.nl.polite`: take `zou` only when the sentence also holds "willen" or "kunnen". `asks` then refuses "Would you skip the Hofburg?", "Would you start with the opera?", "Zou jij de Hofburg overslaan?" and "Zou je de Belvedere toevoegen?" as `unclear`, `question`. No row of the two fixtures needs these words.
   - `readIn`, the `removes` branch: refuse as `unclear` when `m.more` is set ("Remove another museum", "Haal nog een brug weg").
   - `readIn`: refuse a Dutch "haal ... uit" in front of a part of the day ("Haal de opera uit de avond").
   - `inPool`: when `m.full` is false and the pool name holds a sort of place the traveller did not say (bar, trattoria, hotel, café), give `no_match`. Input "Add Santa Maria Novella" on alps day 6. "Add the Ponte Vecchio restaurant" keeps working.
   - Put every sentence above in `continent-app/tests/dayCommands.test.mjs`.
2. **`continent-app/src/lib/ask/tripNotes.js` (line 4):**
   - `noteFor`, each `answerLegs`: when the question names a way of travel and no leg found has it, return `unknown('other')`. Input "How long is the bus from Vienna to Salzburg?", "Wie lange fährt der Bus nach Salzburg?", "How long is the train to Florence?". Count "drive" as a car.
   - `noteFor`, before `LAST` and `FIRST` are read: last, first, previous, next or other in front of a word for a trip, holiday or time is another trip, in six languages: `unknown('other')`. Input "What did we do on day 1 of our last trip?", "Where did we go on our first trip?".
   - `onlyAsks`, case `day`: with a town in the question, `BUSIEST` and `QUIETEST` need an own word (`us`). With a day already picked, give `other`. Input "What is the busiest day in Vienna?", "Is Monday the busiest day in Vienna?". "What is our busiest day in Vienna?" keeps working.
   - `noteFor`, "what Ask must not know": return `notes`, `names`, `hotel_name` and `hotel_address` only when the question holds an own word (`us`), else `other`, so the normal Ask answers. Input "Things to do in Vienna", "Who was Mozart?", "Which hotels in Vienna are near the opera?", "What is the address of the Albertina?". Run `trip-set.mjs` after it.
   - Put every question above in `continent-app/tests/tripNotes.test.mjs`.
3. **Docs (line 8):**
   - `continent-app/tests/fixtures/day-command-wordings.json`, `_about`: say that six expected answers went from an edit to "ask back" on 2026-12-24, which six, and why. Name it in the commit message too.
   - `docs/HANDBOOK.md` (Your own trip and changing a day) and `docs/logic/ask.md` ASK-043 and ASK-044: true once fixes 1 and 2 are in. Until then, name the two open classes. Say in ASK-044 which openings count as a request.
   - `docs/owner/ai.md` AI-12 step 4: "All commands run from the repo root", but `--out ../evals/golden/ask/claims-live-1.json` from there writes beside the repo, outside git. Write `evals/golden/ask/claims-live-1.json`, and the full path of `claims.mjs`.

## Optional improvements
- `continent-app/functions/_lib/scrubTrip.js`: take six capitals behind "référence de réservation", as the other five languages do.
- `tripNotes`: a booking row for a leg that is gone still gives "transport to" with no town. Drop the row.
- `trip-awkward.json`: its set-apart half is now a normal test that prints its misses, so it is no longer unseen. A set by somebody else is still needed before either flag goes on, as the E1 row says.
- `claims.mjs --apply` without its key file prints a bare ENOENT. Say which file is missing.

## Drift from the decision
- `brief.md`: no personal data left through a note, and both flags stay at `old`. That holds.
- "Acts only when every word is understood" (commit `7f264c8c61`, E1 row) does not hold for a figure in front of "stops".
