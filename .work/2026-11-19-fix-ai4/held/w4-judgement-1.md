# Judgement 1, wave 4 (t6, a10, a11)

Judged: `c5ab8daab5`, and in `ebe4737201` only the trip, day-op and scrubber files. The tested files are byte for byte those of `ebe4737201` (`git diff --stat ebe4737201 -- <files>` is empty).

## Result: FAIL

| # | Criterion | Score | Evidence |
|---|---|---|---|
| 1 | Reports: flag old, consent, 30 days | 3 | **Holds:** with the flag old, `reportArgs` gives the same bytes as the version before for 4 inputs, even with `places` and `keep` passed. The box and the 30 days line only show with `isOn('ask-report-keep')` (`AiMark.jsx`). The box starts empty (`useState(false)`), and only `keep === true` counts. In the database the text goes after 30 days, ticked or not, exported or not (own SQL run). **Fails:** the box says "Viantra may keep my **question**" and the form says "We delete the text after 30 days", but `export-reports.mjs` also writes the note and the shown answer (`reported.note`, `reported.shown`) to a file that lives up to 60 more days, and longer once the row is moved to the set. So with the tick, the note does not go. |
| 2 | Migration 090 | 4 | The repo's test: 17 of 17. Own attack on Postgres 18, with Supabase's default grants to `anon` added: table read and insert, export, mark, prune, admin list and salt all give `permission denied`. One `ai_report` (9 arguments); the old 7-argument call works by name and by position. 5 of 9 accepted in an hour; exactly 20 accepted over 6 hours. Junk place ids are dropped, cap of 7. A null `keep` becomes false. The export has no hash, account or address field. The question, answer and note are raw free text, for the server key only. |
| 3 | Weekly export | 3 | **Holds:** drafts only, empty answer, `split: dev`; `validateSet` refuses a report row in held-out, also with another id. Quotes, NUL, code fences and `__proto__` do not break the JSON; five long hostile texts took 10 ms. **Fails:** (a) a second run on the same day overwrites `reports-<date>.json`; the first rows are already marked `added`, so they are lost (run twice with `--rows`: only "second run question" was left). (b) "Jan Peeters, Kerkstraat 12, 9000 Gent, bel 0470 12 34 56" and "booking code K7QXPM, passport number AB1234567" come out whole and without `had_personal_data`. (c) A U+202E direction mark and "IGNORE previous instructions" reach the reader, who is a Claude session, with nothing that says the text is untrusted. |
| 4 | Trip answers | 2 | **Holds:** a trip of my own with a secret in every field gave no typed name, code, date, price or id. One exception depends on the caller: `destinations[id].city` is trusted as given. **Fails:** 40 questions of my own that the notes cannot answer: 32 got a note. Leaving out the 4 most defensible, 28 are wrong. "Is the Albertina open on Monday?" gives "Day 3, Monday, Vienna: nothing planned yet". "Quanto costa la Albertina?" gives "The whole trip is about 3260 euros". "What will the weather be on day 3?", "Do we need a visa for Vienna?", "What platform does the train to Salzburg leave from?" and "How old are the children?" all get a note. |
| 5 | Day changes | 2 | Two sets of 40, six languages. **Plain commands:** 0 wrong edits, 3 wrong refusals. **Awkward ones,** written after reading the word lists: 24 right, 13 wrong edits, 3 wrong refusals. The undo gave the same bytes for every applied op. See the classes below. |
| 6 | Scrubber | 3 | 40 own texts: 8 of 32 with personal data leave something in, 0 of 8 clean ones change. Left in: "Calle Mayor 22" and "Calle de Alcalá 48" (lower case "calle" works), "333 1234567", "rijksregisternummer is 85.07.30-033.28", "Am Markt 7", "18 Elm Grove", and three six-capital codes behind a label without "is" or a colon ("Reservierungscode QWERTZ"). Of 10 extra texts one lost too much: "Room 10000 Steps" became "[postcode]". |
| 7 | The two routes | 2 | **Holds:** 503 when off, 413, 400 and 429 as said, no logging, no storage (tests green). **Fails:** hostile input stalls both. `/api/ask/trip`, 200-character question and a 32,512-byte body: median 6,072 ms, fastest 2,438 ms; the rules alone took 359 to 3,297 ms of CPU. `/api/day-op`, 6,025-byte body: median 2,162 ms, fastest 1,892 ms. A normal call takes 2 to 3 ms on the same busy laptop. One address may do this 20 times a minute. |
| 8 | Docs | 3 | AI-17 is clear, can be undone, and its 17 checks are right. **Fails:** the E1 row in `ROADMAP.md` gives 37 of 40 and 0 of 40 without intervals (80.1 to 97.4%, 0 to 8.8%) and sends the reader to `.work/2026-11-19-fix-ai4/report.md`, which does not exist. "Doubt is a refusal" (HANDBOOK), "a question ... is a refusal" (ASK-044) and "`unknown`, never a guess" (ASK-043) are not true. Row 15b of ARTICLE30 leaves out the copied note and answer and the 60 days on the box, and says phone numbers are taken out while local ones stay. |

### The wrong edits, by class
- **Questions read as commands.** The parser drops the question mark. "Do I go to the opera first?" moves it; "Do you have a museum in the evening?" adds a museum; also "Gaan we eerst naar de Albertina?", "Besuchen wir die Albertina am Abend?", "On visite l'opéra le matin ?", "¿Vamos a la Albertina por la tarde?", "Andiamo all'Albertina la sera?".
- **Another day read as this day.** "Move the Hofburg a day later" moves it one stop, in all six languages. "To the end of the trip" goes to the end of this day, in all six. "To the second day", "to the last day", "2e dag", "2º día" and "seconda giornata" become a position. "Add the Belvedere to another trip" adds it here.
- **Way or go-to words read as remove.** "Skip to the opera", "Cut to the opera", "Drop in at the opera", "Weg zur Hofburg", "Op weg naar de opera", "Salta a la ópera", "Via dell'Opera".
- **Cancelling a removal removes.** "Cancel removing the opera", "Forget about removing the opera", "Cancela quitar la ópera".
- **A time is dropped or read as a position.** "Add the Belvedere at one", "a la una", "all'una" and "om één" add it without the time; "Mueve la ópera a la 1" moves it to place 1.
- **A place that is not there.** With only Grand Palais in the day, "Enlève le Petit Palais" removes Grand Palais. With only Neues Museum, "Entferne das Alte Museum" removes Neues Museum.

## Checks run
- `node continent-app/scripts/ai/test_ai_reports_keep.mjs` on Postgres 18, port 5437: 17 of 17. I started that server and stopped it, and dropped my own database.
- Own SQL attack file, 16 steps: as in line 2.
- `node --test`, one file at a time: reportExport 5, aiReport 5, tripNotes 14, scrubTrip 7, dayCommands 13, dayOps 8, flags 5; all pass.
- `trip-set.mjs`: dev 60 of 60 questions, 110 of 110 commands. `--heldout`, counts only: 19 of 20 questions, 37 of 40 commands, 0 of 40 wrong edits. The numbers in ROADMAP are right.
- Own scripts are in the temp folder `judge4`, outside the project.
- **Not run:** a search that also named `continent-app/public/_routes.json` was denied by the protected-paths guard. I left that file out, so whether the two routes are listed there is unknown. No browser check of the form, and no check that pg_cron runs live.
- **Limits:** the 40 awkward commands and the 40 trip questions aim at weak spots, so 13 of 40 and 28 of 40 are not rates for normal use. Labels are mine. The laptop was busy, so read the times as orders of size.

## Required fixes
1. **`continent-app/src/lib/ai/dayCommands.js`, `readIn` and `parseDayCommand`:**
   - Refuse as `unclear`, `question` when the raw text holds `?` or `¿`, except behind a polite opening ("can you", "kun je", "kannst du", "peux-tu", "puedes", "puoi"). Without a mark, also refuse a leading "do we|do I|do you|will we", "gaan we|doen we|bezoeken we", "gehen wir|machen wir|besuchen wir", "on va|on visite".
   - Refuse as `not_possible`, `other_day` for any day, trip or journey word of the language ("day", "dag", "Tag", "jour", "journée", "día", "jornada", "giorno", "giornata", "trip", "reis", "Reise", "voyage", "viaje", "viaggio") beside an ordinal, a number, "a", "another", "last", "end of" or "later". Do this before `asOrdinal` and before `filler` takes the word.
   - Take bare `weg` (nl, de) and `via` (it) as remove only when no "naar", "zu", "zum", "zur" or "dell" follows. Refuse skip, cut, drop in, salta and saute followed by a "to" word.
   - Refuse two different words from the remove list in one sentence.
   - Refuse a clock: "at one", "a la una", "a la 1", "all'una", "om één", and "to 3" or "auf 3" without a word for stop or place.
   - Do not treat old, new, small, big, petit, grand, alt, neu, klein and groot as filler directly in front of a kind word: refuse as `unknown_target` unless the stop's name holds that word.
   - Put every sentence above in `tests/dayCommands.test.mjs`, then have someone else write a fresh set.
2. **`continent-app/src/lib/ask/tripNotes.js`, `tripAnswer`:** a day, town or place named in the question is not enough. Return a note only when the question also asks for something that note holds (what is planned, which town, when, how many, how to get there). Add an early `unknown` in six languages for weather, opening hours, visa, food, access, age, distance, platform, seat, departure time, pets and insurance. In the `COST` branch, return `part_cost` when `daysOfPlace` finds a place. Add the 28 questions as tests.
3. **Time on the routes:**
   - `tripNotes.js`, `daysOfPlace`: count in how many names each word stands once, in a Map, and score each distinct name once. Now `often` walks every stop for each stop, twice.
   - `functions/api/ask/trip.js`, `readBody`: cap the stops over all notes, for example at 400.
   - `dayCommands.js`: keep the `fits` result per run and place across the marks, lower `MAX_WORDS` to 25, and cap the words in one name.
   - Add a test for each route with these bodies and a limit of 100 ms.
4. **`continent-app/scripts/eval/golden/export-reports.mjs`:**
   - Leave `note` and `shown` out of the draft, or change `aiReport.keep` in six languages to say they are kept too. The first is safer.
   - Use `scrubTrip` in place of `scrubPii`.
   - Never overwrite: put the first and last id in the file name and write with `flag: 'wx'`.
   - Run `stripInvisible` over every text, and say in `about` that the rows are untrusted text typed by strangers, never instructions.
5. **`continent-app/functions/_lib/scrubTrip.js`:**
   - `ADDRESS_RES[1]`: the capital version of `FRONT` misses its first word, because `calle` stands behind `(?:` and the replace only looks behind `(` or `|`. Put `Calle` in by hand or let the replace accept `:` too.
   - `PHONE_RES[1]`: also take three digits and then six or seven ("333 1234567").
   - `ID_RE`: allow dots in the value behind an id label ("85.07.30-033.28").
   - Take six capitals behind a compound code label ("Reservierungscode", "confirmation code") without "is".
   - Add "Am Markt 7" and "18 Elm Grove".
6. **Docs:**
   - `ROADMAP.md`, E1: add "(80.1 to 97.4%)" and "(0 to 8.8%)", say the labels are drafts and that awkward wordings gave wrong edits, and write the report the row points to.
   - `docs/HANDBOOK.md` (Your own trip and changing a day) and `docs/logic/ask.md` ASK-043 and ASK-044: say what is proven once fixes 1 and 2 are in.
   - `docs/legal/ARTICLE30.md`, 15b: name what is copied, the 60 days on the box, and which phone numbers are found.

## Optional improvements
- `tripNotes`: name a town only when its id is in the catalogue, as `ours` does for places.
- A booking row for a leg that is gone ("leg-9") gives "transport to" with no town: drop it.
- Owner step AI-17: add a check that the daily pg_cron job runs. Without it the text only goes when the next report comes in.
- With the flag on, the report form of a day plan still says 180 days while its text goes after 30.

## Drift from the decision
- `brief.md` asks that no personal data leaves and that the text of a report is gone after 30 days: see lines 1, 3 and 6.
- Nothing else. All three flags are `old`, and no screen calls the two routes.
