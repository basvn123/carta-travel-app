# Judgement 3, wave 4 (t6, a10, a11, and the claim sheet read back)

Judged: HEAD `96e2d7b76a`, with the fix commit `9fec36db56`. Date: 2026-12-25.

## Result: FAIL, narrowly

Eight of nine lines are at 4. Day changes stay at 3, for one plain sentence: "Remove the second museum" can take out a stop the traveller did not mean. Everything judgement 2 asked for is fixed.

**Is main safe with this code while the three flags are `old`? Yes.** Both routes answer 503 `off` before they read the body, and no screen imports the two parsers.

**May `ask-report-keep` go to `new`? Yes**, in the order of AI-17 in `docs/owner/ai.md`: migration 090 first, then the owner's yes on the tick box, then the flag together with "30 days" on the AI page and the privacy page. If the flag goes first, reports still arrive, but the tick is dropped without a word.

`ask-trip` and `day-op` stay `old`.

| # | Criterion | Round 2 | Now | Evidence |
|---|---|---|---|---|
| 1 | Reports: flag old, consent, 30 days | 4 | 4 | Code unchanged since round 2. I read the form and the sender again: the box is off until ticked and only shows with the flag on. `aiReport` tests: 6 of 6. |
| 2 | Migration 090 | 4 | 4 | Unchanged since round 2. I read it up and down again. I did not run it on Postgres. |
| 3 | Weekly export | 4 | 4 | Unchanged. `reportExport` tests: 8 of 8. |
| 4 | Trip answers | 3 | 4 | Plain questions: 81 of 86 right (94%), 5 refused, none wrong. Awkward: 1 wrong note in 198 (0.5%). The four classes of round 2 are closed. Two small classes are left, see below. |
| 5 | Day changes | 3 | 3 | Plain commands: 108 of 113 right (96%), 5 refused, no other edit. Awkward: 1 wrong edit in 399 (0.3%). That meets the 2% bar. **It fails "none dangerous":** a count of museums that includes a zoo or a garden removes the wrong stop, in all six languages. |
| 6 | Scrubber | 4 | 4 | The shared phone mask changed. `scrubTrip` tests: 9 of 9. Scorer: 160 of 160, and 29 of 29 in the half set apart. No new texts of my own this round. |
| 7 | The two routes | 4 | 4 | Both give 503 `off`. The parsers changed, so I timed them again: 300 hostile texts of 200 characters, slowest 10 ms (fastest of three). I did not repeat the large bodies of round 2. |
| 8 | Docs | 3 | 4 | ASK-043, ASK-044 and the handbook now match the code, also the openings that count as a request. The six changed labels are named in the fixture and in the commit message. The AI-12 command has a path that exists and runs from the root. The 218 rows add up (73, 68, 40, 37). I did not run the old code again for its "before" numbers. |
| 9 | Claim sheet read back | 4 | 4 | Unchanged. `goldenAskClaims` tests: 5 of 5. |

## My own sentences

Six languages, on the days of `evals/trip/fixtures.json`. **Blind** was written before I read the code or the word lists. **Second** was written after I read the change, and aims at likely holes.

| Set | Blind | Second | Together |
|---|---|---|---|
| Plain commands understood | 59 of 61 | 49 of 52 | 108 of 113 |
| Awkward commands, wrong edit | 0 of 156 | 1 of 243 | 1 of 399 |
| Plain questions understood | 42 of 47 | 39 of 39 | 81 of 86 |
| Awkward questions, wrong note | 0 of 85 | 1 of 113 | 1 of 198 |

- The one wrong edit is "Remove a museum", which removes the Albertina, the only museum of that day. It is mild.
- The one wrong note is "Where were we last Tuesday?", which gives day 4 of this trip.
- Refused although plain: "I don't want to go to the opera", "Kannst du die Staatsoper löschen?", "Remove the bookshop", "Elimina la librería", "Fang mit dem Kapuzinerberg an", "How many nights are we away?", "Op welke dag gaan we naar het kasteel?", "What is our last day like?", "Is there anything planned twice?", "Which day ends the latest?".
- **Limit:** the labels are mine, and a third, smaller probe below was aimed after reading. Its counts are not rates for normal use.

### What is still wrong
- **Counting museums (18 of 18 aimed sentences, six languages).** The catalogue files the zoo and the Boboli Gardens as Museum, and the count follows it.
  - Alps day 2: "Remove the first museum" removes Tiergarten Schönbrunn, the zoo. "Remove the second museum" removes the Museum of Art History, while the second one by name is the Natural History Museum.
  - Alps day 7: "Remove the second museum" removes the Boboli Gardens. The day has one museum.
  - Of the three days with two or more places filed as Museum, two go wrong. "Move the second museum to the evening" has the same fault.
  - In its favour: the app's own badge also says "Museum" for both, and an undo exists. But the parser already knows these names as a zoo and a garden ("skip the zoo" works), so it can ask back.
- **"Add a bridge" in Florence (9 of 9 tried).** On day 6 it adds "Trattoria ponte vecchio", on day 7 "Amici di Ponte Vecchio Da Stefano". Both are restaurants filed as Bridge. I ran it without the caller's scores, as `trip-set.mjs` does. With scores day 7 may come out right. Day 6 has no real bridge left to add, so it stays wrong.
- **"Last Friday" (3 found, English and French).** "What did we do last Friday?" and "Qu'avons-nous fait vendredi dernier ?" give this trip's Friday. "Next Friday" and the Dutch, German, Spanish and Italian forms are refused.
- **"When did I book the train?" (2 found, English and Dutch).** It gives the list of what is booked, which holds no date.

## Checks run
- `node --test`, one file at a time: dayCommands 19, dayOps 8, tripNotes 19, tripAwkward 2, scrubTrip 9, aiReport 6, reportExport 8, goldenAskClaims 5. All pass.
- `trip-set.mjs`: dev 60 of 60 and 110 of 110. `--heldout`, counts only: 19 of 20 questions, 37 of 40 commands, 0 of 40 wrong edits. Same as round 2.
- `trip-awkward.mjs --apart`: 51 of 51, 36 of 36, 44 of 44, 17 of 17, 29 of 29, 11 of 11.
- 13 of the wrong edits of round 2, run again: all refused.
- CI on `96e2d7b76a` is **red**, not through these files. The app job is green. `tests/test_nature_tiers.py` and the evals job fail. On the commit before it the `intelligence` workflow fails on a stale `openapi.json`. The last three runs on main are red too; I did not look into why.
- Own scripts are in a temp folder outside the project. `git status` was clean before I wrote this file.
- **Not checked:** whether the two routes are listed in `continent-app/public/_routes.json`, as in rounds 1 and 2.

## Required fixes
Not tried by me.

1. **`continent-app/src/lib/ai/dayCommands.js`, `readIn`, the `ordinalStop` loop (lines 755 to 765).** Before `numbered(ordinalOf(m), k.stops)`: when `k.stops` holds more than one place, and the name of one of them says another sort than `k.kind` and not `k.kind` itself, return `refuse('unclear', 'two_targets')`. `conceptsOf` on the words of the name gives that sort ("Tiergarten" a zoo, "Gardens" a garden). Count castle and palace as one sort here.
   - Must be refused: "Remove the first museum" and "Remove the second museum" on alps day 2, "Remove the second museum" on alps day 7, and the same in five languages.
   - Must keep working: "Remove the second museum" on iberia day 7 (Museo Naval Torre del Oro), "Remove the second palace" on iberia day 4 (Palace of Ajuda), "Remove the second castle" on alps day 4 (Schloss Mirabell).
   - Put these in `continent-app/tests/fixtures/dayTripClasses.json` as a class of their own.
2. **`continent-app/src/lib/ai/dayOps.js`, `rankWanted` (line 118).** Leave out a place whose name holds a sort from `OTHER_SORTS` (trattoria, bar, hotel, café). The list is in `dayCommands.js`, which imports `dayOps.js`, so move it to `dayOps.js`. That does not catch "Amici di Ponte Vecchio Da Stefano" or "Vecchio Vicolo": for a bridge, give those `no_match` through a cleaner catalogue kind, or test with `poiScore` that a real bridge wins. Test "Add a bridge" on alps days 6 and 7 through `applyOp`, by the name of the place that is added.

## Optional improvements
- `continent-app/src/lib/ask/tripNotes.js`, `OTHER_TRIP`: add last, past and previous in front of a weekday, and "dernier" or "passé" behind one.
- `tripNotes.js`, the bookings answer: return `unknown('other')` for "when" with "did I book" or "heb ik geboekt".
- `trip-set.mjs`, "ops that apply" only asks whether an op fits. It should also check the kind of place that was added; the golden row "Aggiungi un ponte" on alps day 7 passes today with a restaurant.
- `ASK-044`: "Can you skip the Hofburg?" and "Kun je de Hofburg overslaan?" can also mean "is it possible to". The rule counts them as a request, on purpose. Show the change before it is saved when a screen comes.
- A set by somebody else is still needed before `ask-trip` or `day-op` goes on, as the handbook says.

## Drift from the decision
- `brief.md`: nothing personal leaves through a note, and all flags are at `old`. That holds.
- "One place, or a refusal when two places fit" (ASK-044) does not hold for a counted sort of place that the catalogue files wrongly.
