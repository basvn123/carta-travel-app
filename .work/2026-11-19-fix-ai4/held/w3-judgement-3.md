# Judgement 3: waves 2 and 3 of ai4 (a12, a6, a7, t3)

Judged: commit 96e2d7b76a, with the fixes in 25d3a78fd6, on 2026-12-25. Bar: 4 on each line.

## Result: FAIL

Seven of the eight lines pass. The booking import goes from 2 to 3. Both fixes from judgement 2 are in and do what was asked. But an import still clears a correct check-in date for several common printed ranges, and one test says a range works that does not work in the real import. No wrong date is accepted because of an eaten text, and the phone mask is now safe for dates. The rest is a short fix, which I tried.

| # | Criterion | Score | Evidence |
|---|---|---|---|
| 1 | Booking import | **3** | See below. |
| 2 | Ask limits | **4** | Code unchanged since judgement 2. `askLimits` 10 of 10. |
| 3 | Bot check | **4** | Unchanged. Still never tried against the real Cloudflare widget. |
| 4 | Steady answers | **4** | 4,000 random streams through `answer.js` and `generate.js`, cut at random bytes, in three line shapes and nine normal endings (with `[DONE]`, with `finish_reason` only, without a last newline, with CRLF). 3,000 normal: 0 called cut, 3,000 kept, 0 changed. 1,000 broken off: 0 kept, 0 half sentences shown. |
| 5 | Quality counts | **4** | `ai-quality.mjs` reads the wrapped cell and the bare one to the same line, and refuses an empty or foreign file with exit 2. The Postgres tests were not run again (nothing changed there). |
| 6 | Weekly run | **4** | `evalAlert` 6 of 6. The service comment and the log rotation are now right. Not run on the box. |
| 7 | Guard pins | **4** | `pagesAuth` 3 of 3, its header comment is now true. |
| 8 | Docs and owner steps | **4** | HANDBOOK item 11 names skipped and half-size evals. AI-15 reads well and its query works with "Copy as JSON". AI-15 step 2 still tells the owner to deploy `parse-booking`: hold that until fix 1. |

### Line 1, booking import
I wrote 337 new snippets in six languages: 136 for the mask, 136 for dates, 65 for prices and codes. Dates and prices went through the same steps as a real import (`cleanText`, `guardBookingInput`, `groundBookings`).

**Good**
- Every time, ISO date, time zone, calendar stamp and price that stands before a date stays whole (46 of 47; the one that goes, `23:00 +1 1234567`, does look like a phone number).
- Phone numbers beside dates in digits: 11 of 11 masked with the date kept. The live site loses some of those dates.
- The new readings work: `12-14.05.2027`, `03/07 - 06/07/27`, `du sam. 3 au mar. 6 juil. 2027`, `da sabato 3 a martedì 6 luglio 2027`.
- An amount, code or currency that is not in the text is cleared, apart from two far-fetched currency readings (`Fr. 12. Mai` as Swiss francs).

**Wrong**
1. **The real import breaks the dash that the test covers.** `cleanText` turns an en dash that does not stand between two digits into a comma, before the dates are read. So `12.` en dash `14. Mai 2027`, the standard German form, becomes `12., 14. Mai 2027` and 12 May is cleared. The same for `12.` en dash `14.05.2027`, `Fri 12` en dash `Sun 14 May 2027`, `ven. 12` en dash `dim. 14 mai 2027` and `vr 12` en dash `zo 14 mei 2027`. `bookingGround.test.mjs` is green because it calls `printedDates` on the raw text.
2. **A word between two dates in digits loses the check-in day:** `vom 03. bis 06.07.2027`, `du 03 au 06/07/2027`, `dal 3 al 6/7/2027`, `del 3 al 6/07/2027`, `3 t/m 6-7-2027`. Also `3 tot en met 6 juli 2027`.
3. **New with 25d3a78fd6:** `03/07/27-06/07/27` loses the second date, and so does `03/07/27` en dash `06/07/27`, because `cleanText` closes that gap. 12b37274bb read both days.
4. **An hour after a date without a year is read as the year:** `sam. 3 juil. 15h00` and `3. Juli 15 Uhr` become 2015, so the right date is cleared.
5. Also cleared: `03/JUL/2027` and `1° luglio 2027`.
6. **A date, time or price right after a phone number loses its first digits,** and `cleanText` puts the next line right after it: `Tel +49 30 901820` and then `3. Juli 2027` gives `[phone]. Juli 2027`; `+34 912 345 678` and then `180,00 €` gives `[phone],00 €`. The live site has the same fault. The dev set holds no phone number at all, so it cannot show this.
7. **Small privacy step back:** `Tél/0033 6 12 34 56 78`, `GSM/0032 ...`, `Handy/0049 ...`, `Mobiel-0031 ...` and `PHONE/0044 ...` are not masked. The live site masks them. Rare.

Why 3 and not 2: a lost date comes back empty and the sheet asks the traveller to check it. Why not 4: the live site has no such check today, so points 1, 2 and 4 would take away dates that visitors get right now.

## Checks run
- `node --test`, one file at a time, all green: bookingGround 15, askGenerate 16, goldenBooking 24, aiGuard 66, askRelease 5, pagesAuth 3, askLimits 10, aiQuality 6, evalAlert 6.
- The two copies of `aiGuard` are identical.
- CI on 96e2d7b76a: job `app` (lint, all tests, build) is green, so the `design-lint` fault of judgement 2 is gone. Red: `python` (`test_nature_tiers`) and `evals` (`data-quality`), both known on main.
- Not run: build, browser, box, Postgres, any paid call.

## Required fixes

1. **Dates of a range** (`supabase/functions/parse-booking/`).
   - `index.ts`, lines 116, 156 and 171: give `cleanText` a plain hyphen, so a range stays a range: `cleanText(String(body.text ?? '').replace(/[\u2013\u2014]/g, '-'), 20000)`, and the same for `raw` and `decodeTextFile(f.data)`. Best as one small function in `logic.mjs` that the test can call too. Leave the shared `cleanText` alone.
   - `ground.mjs`, `NUMERIC_RE`: replace `(?![./-]\d)` with `(?![./-]\d(?!\d?[./-]\d{1,2}[./-]\d{2}(?!\d)))`. A full second date may follow a year of two digits.
   - `ground.mjs`, `NUMERIC_RANGE_RE`: `/(?<![\d.,/-])(\d{1,2})\.? ?(?:[-\u2013]|bis(?: zum)?|und|t\/m|tot en met|tot|au|et|al|hasta|to|until|y|e) ?(\d{1,2})([./]|(?<=[a-z] ?\d{1,2})-)(\d{1,2})\3(\d{4})(?!\d)/g`
   - `ground.mjs`, `RANGE_RE`: add `tot en met` before `tot`, and `°` to the marks after the first day.
   - `ground.mjs`, `DAY_MONTH_RE`: add `°` to the marks after the day, use `[-/] ?` in place of `- ?` before the month and before the year, and add to the look-ahead after the two-digit year: `| ?(?:h|uhr|uur|am|pm|ore|horas?|heures?)(?![a-z])| ?h\d`
   - Tests: run every range of "the first day of a range that shares its month is a date too" through the real steps, and add the forms of points 1 to 5.
   - Tried together on a copy: points 1 to 5 all read, 15 of 15 tests of `bookingGround.test.mjs` pass (the dev set and the planted faults among them), no date lost that is read today, no new wrong date.

2. **The phone mask** (`supabase/functions/_shared/aiGuard.mjs`, copy to `continent-app/functions/_lib/aiGuard.js`, `GUARD_VERSION` to 5).
   - `NOT_DATE`, two more cases inside its group: a time or price, `(?<= )\d{1,3}[.,:]\d{2}(?![ .,/-]?\d)`, and a day before a month name in the six languages, `(?<= )(?:0?[1-9]|[12]\d|3[01])\.? (?:de )?(?:<month beginnings>)`.
   - The phone words before a slash or dash: add `[Tt]él|TÉL|PHONE|[Mm]obile|[Mm]obiel|[Mm]obil|[Hh]andy|GSM|[Mm]óvil|[Tt]fno`.
   - Tried on a copy: all cases of points 6 and 7 are right, except a price with a space after a number (`+420 224 123 456 2 450 Kč`). No phone number that is masked today is left open, 15 of 15 tests pass.

## Optional improvements
- `Jul 3 - 6, 2027` and `2027-07-03/06` lose the second day. The first day, which the import saves for a stay, stands.
- `ground.mjs` `SYMBOL`: currency words in the other languages are cleared: `Pfund`, `pond`, `libras`, `sterline`, `dólares`, `dollari`, `franchi`, `francos`, `Kronen`, `dinara`, and `98€50`.
- `printedDates` lets an ISO date stand with day and month swapped: `2027-07-03` also accepts 2027-03-07. A model hardly makes that mistake, but an ISO date has one reading. Skip `NUMERIC_RE` inside an ISO match.
- A Belgian number in date form, `+32 470 12.10.27`, is not masked. The live site masks it. Rare.
- `Kundennummer: 0045 1234 5678`, `Customer no.` and `Vertragsnr.` are masked as phone numbers, as on the live site.

## May it go out
- **`plan-day` and `suggest-city`:** yes. They use only the mask, and it is better than the live one. Migration 091 first, as AI-15 says.
- **`parse-booking`:** not yet. After fix 1 yes, best together with fix 2 so the guard changes once.
- **`ask-stream` to `new`, on logic:** yes. The last hole of judgement 2 is closed. Look at it once on screen.
- Main needs none of these deploys to be safe.

## Drift from the decision
There is no `decision.md`; I compared with `w3/brief.md` (`w2/brief.md` read too).
- "A booking keeps every fact" does not hold yet, see line 1.
- "Cost per good answer" is still not printed by `ai-quality.mjs`, and I found no reason for that in the docs (same as judgement 2).
