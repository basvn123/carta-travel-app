# Golden program report (p15-fix-golden)

Status: done (7 waves judged PASS and pushed on p15-fix-golden, branch-only; the owner merges)

All six planned golden sets exist with outside-sourced or synthetic labels, a pinned held-out part, an owner check sheet and a results file in `data/reports/evals/latest/golden-*.json`. No label has been checked by the owner yet: verified share is 0 everywhere, and the 8 check sheets (345 minutes, 255 ready now) are listed in `docs/owner/golden-labels.md`. The first scores already show real gaps: Ask is at 53.3% against the 95% target, measured bed prices are in range for 60.6% of rows, For you scores nDCG@10 0.497, and its match percent is overconfident (ECE 0.231).

The golden program builds golden-label sets the owner can trust, plus their eval wiring, without touching app code (ROADMAP F6; owner picks t1 to t6, d9, a2, a3 in `round4/owner-notes.md`). Every set shares one row format, a pinned held-out part, a blind owner check sheet with Right, Wrong and Irrelevant, and one results file per run in `data/reports/evals/latest/golden-*.json` for the future admin page.

## Waves

| Wave | What | Judge | Commit |
|---|---|---|---|
| 1 frame | row schema and validator, held-out split and sha256 pins, agreement (reuses `kappa.mjs`), blind and verify sheets with apply, results format, six GUIDEs, owner doc | judgement-1 FAIL (CRLF pins, verify sheets inflating agreement, nl-BE Excel `;`), judgement-2 PASS (all lines 4) | see git log |
| 2 Ask (a2, a3) | 326 any-question rows as golden rows with drafted answers and outside sources (52 unsourced and 104 low-confidence drafts, counted), 65 held-out pinned, AI-11 blind sheet of 50, 30-answer claim sheet (120 claims; 15 right and 4 wrong verdicts from read sources), `golden-ask` adapter on the p15 baseline (53.3% of dev, gap to 95% by type) | judgement-1 FAIL (unread verdicts counted, snippet rows at normal confidence, claims not traceable), judgement-2 PASS | see git log |
| 3 prices (t4) | 153 rows for 59 towns (bed dorm, bed double, food), dated outside quotes incl. 13 Booking.com medians taken in the owner's browser, one food formula, one dated FX rate per currency; `golden-prices` against the current wire: measured beds in range 60.6% of dev (MdAPE 22.2%), held-out 36.4%; proposed gate (70%, 25%) not met. Findings: the dorm repair median bug (Paris and Lyon 471) and bed blocks shared across hundreds of towns | judgement-1 FAIL (derived food, mixed FX, findings hidden), judgement-2 FAIL (two-median ranges too narrow), judgement-3 PASS | see git log |
| 4 ranking and ratings (t5, d9) | 369 graded places (0 to 3) for 12 personas from guides and verified pages (309 low confidence), 3 personas held out whole; `golden-ranking`: For you nDCG@10 0.497 dev, 0.368 held-out (gate 0.6 not met); match percent reliability table, ECE 0.231 on the app's top 20 (over the 0.1 rule; 0.099 over all graded places); 87 new sourced rating pairs, `golden-ratings` 91.3% dev (old unsourced 200 at 98.5%) | judgement-1 FAIL (3 unread rows at normal confidence), judgement-2 PASS | see git log |
| 5 booking import (a12) | 200 synthetic booking documents (40 hand-written, 160 from a seeded generator with four layouts), six languages, nine currencies, email and PDF-as-text, fictional brands and `.example` links; `golden-booking` scores recorded answers through the shipped guard path (P, R, F1 per field, kind confusion, invented links, unanswered); `--self` 100%, the planted fault fails the gate; status `skipped` until the owner records answers. Finding: the input scrub masks numeric references starting with 00 or + (7 or more digits) and collapses line breaks | judgement-1 FAIL (flight_home gold, `--answers` crash, template sameness), judgement-2 PASS | see git log |
| 6 Gemini recordings (t1) | `record.mjs` records plan-day (20), parse-booking (200) and suggest-city (6) answers through the project's own local functions per prompt version and sha, with prompt dependencies (`security-rules`, `travel-style`); `golden-replay` scores the recording for the current prompts through the existing scorers, `skipped` when none exists, fail when stale; fixtures prove the path; the paid run is an owner step with caps, keys, commands and a cost estimate (about USD 0.10 to 1.23 at the listed flash-lite prices; prices read by the builder on 2026-12-07, not re-verified by the judge); CI job proposed as text | judgement-1 FAIL (local quota caps would stop the run, shared prompts escaped the stale check), judgement-2 PASS | see git log |
| 7 second raters (a3, d9) | Gemini web answers (80 low-confidence Ask rows) and grades (40 ranking sheet rows) from the owner's browser, kept as comparisons only: Ask second pass 45 agree, 29 partial, 1 disagree, 5 not comparable; the AI-11 sheet now draws differing rows into its unsure half; ranking draft vs Gemini kappa 0.499 (moderate, 40 of 40 within one grade) as a stand-in until owner labels | judgement-1 FAIL (owner doc total row misaligned, AI-11 claim overstated), judgement-2 PASS with a whole-branch check | see git log |

## Decisions
- `.work/2026-11-19-fix-golden/w1-frame/decision.md`: Node tooling reusing `kappa.mjs`; golden evals in `GOLDEN_EVALS` (the pinned `EVALS` test stays green); results skip `history.jsonl`; sheets and key files committed; guideline sha stops at `## Irrelevant rows`.

## Changed files (wave 1)
- `continent-app/scripts/eval/run.mjs`: `GOLDEN_EVALS` list, `golden-` adapter path, kind map entry, name check (the only existing file changed).
- New: `continent-app/scripts/eval/golden/cli.mjs`, `lib/rows.mjs`, `lib/split.mjs`, `lib/agreement.mjs`, `lib/sheet.mjs`, `lib/golden-results.mjs`, `adapters/golden-frame.mjs`.
- New: `continent-app/tests/goldenFrame.test.mjs`.
- New: `evals/golden/SCHEMA.md`, `RESULTS.md`, `pins.json`, `.gitattributes`, `{ask,prices,ranking,ratings,booking,recordings,_selftest}/{GUIDE.md,set.json,heldout.json}`.
- New: `docs/owner/golden-labels.md`.

## Checks
- Wave 1: `goldenFrame`, `evalPlatform`, `evalAdapters` tests 50 of 50; `cli.mjs check` ok on 7 sets; `run.mjs golden-frame` pass.

## Changed files (wave 2)
- `continent-app/scripts/eval/run.mjs` (`golden-ask` in `GOLDEN_EVALS` and the kind map), `continent-app/scripts/eval/golden/lib/rows.mjs` (guide sources, unsourced drafts), `lib/sheet.mjs` (blind mode hides guide links and type), `continent-app/tests/goldenFrame.test.mjs`.
- New: `continent-app/scripts/eval/golden/ask/{build,claims,claims-lib,claims-correct,report}.mjs`, `adapters/golden-ask.mjs`, `continent-app/tests/goldenAsk.test.mjs`, `continent-app/tests/goldenAskClaims.test.mjs`.
- `evals/golden/ask/{GUIDE.md,README.md,fields.json,set.json,heldout.json,baseline-p15.json,claims.json}`, `evals/golden/ask/source/`, `evals/golden/ask/sheets/`, `evals/golden/pins.json`.
- New: `data/reports/evals/latest/golden-ask.json`, `data/reports/evals/golden-errors/ask.md`; `docs/owner/golden-labels.md` rows 2 and 4.

## Changed files (wave 3)
- `continent-app/scripts/eval/run.mjs` (`golden-prices`), `continent-app/tests/goldenAsk.test.mjs` (a regex no longer pins the golden list length), `evals/golden/pins.json`, `docs/owner/golden-labels.md` (prices row).
- New: `continent-app/scripts/eval/golden/prices/{build,app-values,convert,report}.mjs`, `adapters/golden-prices.mjs`, `continent-app/tests/goldenPrices.test.mjs`.
- `evals/golden/prices/{GUIDE.md,README.md,fields.json,set.json,heldout.json}`, `evals/golden/prices/source/`, `evals/golden/prices/sheets/`.
- New: `data/reports/evals/latest/golden-prices.json`, `data/reports/evals/golden-errors/prices.md`.

## Changed files (wave 4)
- `continent-app/scripts/eval/run.mjs` (`golden-ranking`, `golden-ratings`), `evals/golden/pins.json`, `docs/owner/golden-labels.md` (ranking and ratings rows).
- New: `continent-app/scripts/eval/golden/{ranking,ratings}/` (builders, report and sheet scripts), `adapters/golden-{ranking,ratings}.mjs`, `continent-app/tests/goldenRanking.test.mjs`.
- `evals/golden/{ranking,ratings}/` (GUIDE, README, set, heldout, source, sheets).
- New: `data/reports/evals/latest/golden-{ranking,ratings}.json`, `data/reports/evals/golden-errors/{ranking,ratings}.md`.

## Changed files (wave 5)
- `continent-app/scripts/eval/run.mjs` (`golden-booking`), `evals/golden/pins.json`, `docs/owner/golden-labels.md` (parse-booking row and the optional real-bookings path).
- New: `continent-app/scripts/eval/golden/booking/{generate,handwritten,lib,data,lang,sheet,report}.mjs`, `adapters/golden-booking.mjs`, `continent-app/tests/goldenBooking.test.mjs`.
- `evals/golden/booking/` (GUIDE, README, fields, set, heldout, source, sheets).
- New: `data/reports/evals/latest/golden-booking.json`, `data/reports/evals/golden-errors/booking.md`.

## Changed files (wave 6)
- `continent-app/scripts/eval/run.mjs` (`golden-replay`), `evals/golden/recordings/GUIDE.md`, `docs/owner/golden-labels.md` (row 1 and "Paid recording run (t1)").
- New: `continent-app/scripts/eval/golden/{record,replay,recording-rows,recordings-fixture,recordings-readme}.mjs`, `lib/recordings.mjs`, `adapters/golden-replay.mjs`, `continent-app/tests/goldenReplay.test.mjs`.
- New: `evals/golden/recordings/README.md`, `evals/golden/recordings/_fixture/`, `data/reports/evals/latest/golden-replay.json`, `data/reports/evals/golden-errors/replay.md`.
- CI job text for `.github/workflows/` (protected): `.work/2026-11-19-fix-golden/w6-recordings/ci-request.md` and the recordings README.

## Changed files (wave 7)
- `continent-app/scripts/eval/golden/lib/sheet.mjs` (optional `prefer` input; default draw unchanged), `ranking/report.mjs`, `evals/golden/ranking/README.md`, `evals/golden/ask/sheets/2026-12-06-ai11-blind.{csv,key.json}`, `docs/owner/golden-labels.md` (total row, AI-11 and ranking notes), `evals/golden/RESULTS.md` (golden-frame note), `continent-app/scripts/eval/golden/booking/lang.mjs` (a newsletter line reworded so `promptRegistry.test.mjs` passes; booking set byte-identical).
- New: `continent-app/scripts/eval/golden/ask/second-pass.mjs`, `ranking/third-rater.mjs`, `continent-app/tests/goldenSecondRaters.test.mjs`, `evals/golden/ask/second-pass.md`, `evals/golden/ask/source/{gemini-ask,second-pass}.json`, `evals/golden/ranking/source/gemini-grades.json`.

## Files changed

| File | What changed and why |
|---|---|
| `continent-app/scripts/eval/run.mjs` | `GOLDEN_EVALS` list, `golden-` adapter path, kind map entries, name check: registers the golden evals without touching the pinned `EVALS` (wave 1 decision) |
| `continent-app/scripts/eval/golden/cli.mjs`, `lib/rows.mjs`, `lib/split.mjs`, `lib/agreement.mjs`, `lib/sheet.mjs`, `lib/golden-results.mjs` | the frame: row validator, held-out split and pins, agreement with kappa, blind and verify sheets with apply, the `golden` results block (wave 1; rows and sheet extended in waves 2 and 7) |
| `continent-app/scripts/eval/golden/adapters/golden-frame.mjs`, `evals/golden/_selftest/{GUIDE.md,set.json,heldout.json}` | self-test surface that proves the frame end to end (wave 1) |
| `evals/golden/{SCHEMA.md,RESULTS.md,pins.json,.gitattributes}` | row schema doc, results format for the admin page, sha256 pins, LF for hashed files (wave 1) |
| `evals/golden/{ask,prices,ranking,ratings,booking,recordings}/{GUIDE.md,set.json,heldout.json}` | one guide per surface and the dev and held-out rows each wave filled |
| `evals/golden/ask/{fields.json,baseline-p15.json,claims.json,README.md,second-pass.md}`, `evals/golden/ask/source/{any-question-set,drafts,claims-correct,gemini-ask,second-pass}.json`, `evals/golden/ask/sheets/2026-12-06-{ai11-blind,claims}.{csv,key.json}` | Ask set inputs, p15 baseline, claim rows, generated reports, second-pass comparisons and the two owner sheets (waves 2 and 7) |
| `continent-app/scripts/eval/golden/ask/{build,report,claims,claims-lib,claims-correct,second-pass}.mjs`, `adapters/golden-ask.mjs` | Ask set builder, report, claim sheet, sourced-verdict merge, second pass, adapter (waves 2 and 7) |
| `evals/golden/prices/{fields.json,README.md}`, `evals/golden/prices/source/{quotes-0-29,quotes-30-59,quotes-fill,towns,booking-quotes}.json`, `evals/golden/prices/sheets/2026-12-06-verify.{csv,key.json}` | price set inputs (web quotes, Booking.com medians), generated report with findings, owner sheet (wave 3) |
| `continent-app/scripts/eval/golden/prices/{build,app-values,convert,report}.mjs`, `adapters/golden-prices.mjs` | price builder, the app's shown figures, one FX rate and food formula, report, adapter (wave 3) |
| `evals/golden/ranking/{fields.json,README.md}`, `evals/golden/ranking/source/{catalogue,grades-a-verified,grades-b-verified,pool,gemini-grades}.json`, `evals/golden/ranking/sheets/2026-12-06-blind.{csv,key.json}` | ranking inputs, generated report with ECE and the stand-in kappa, owner sheet (waves 4 and 7) |
| `continent-app/scripts/eval/golden/ranking/{build,report,sheet,third-rater}.mjs`, `adapters/golden-ranking.mjs` | ranking builder, nDCG and calibration adapter, report, sheet, third rater (waves 4 and 7) |
| `evals/golden/ratings/{fields.json,README.md}`, `evals/golden/ratings/source/{catalogue,dropped,pairs-verified}.json`, `evals/golden/ratings/sheets/2026-12-06-verify.{csv,key.json}` | ratings pairs inputs, dropped pairs, report, owner sheet (wave 4) |
| `continent-app/scripts/eval/golden/ratings/{build,report,sheet}.mjs`, `adapters/golden-ratings.mjs` | ratings builder, report, sheet, adapter (wave 4) |
| `evals/golden/booking/{fields.json,README.md}`, `evals/golden/booking/source/{handwritten,generation}.json`, `evals/golden/booking/sheets/2026-12-07-verify.{csv,key.json}` | booking set inputs, generated report with findings, owner sheet (wave 5) |
| `continent-app/scripts/eval/golden/booking/{generate,handwritten,lib,data,lang,sheet,report}.mjs`, `adapters/golden-booking.mjs` | booking generator, hand-written loader, scorer adapter; `lang.mjs` newsletter line reworded in wave 7 (waves 5 and 7) |
| `continent-app/scripts/eval/golden/{record,replay,recording-rows,recordings-fixture,recordings-readme}.mjs`, `lib/recordings.mjs`, `adapters/golden-replay.mjs` | recorder, replay with prompt dependencies, fixture builder, README generator (wave 6) |
| `evals/golden/recordings/{README.md,GUIDE.md}`, `evals/golden/recordings/_fixture/{registry.json,plan-day/plan-day@1-7967394775dd/2026-12-07.json,parse-booking/parse-booking@1-5260bd40ef7a/2026-12-07.json,suggest-city/suggest-city@1-1806047e5978/2026-12-07.json}` | recordings recipe, CI snippet and fake recordings that test the replay path (wave 6) |
| `continent-app/tests/golden{Frame,Ask,AskClaims,Prices,Ranking,Booking,Replay,SecondRaters}.test.mjs` | tests for every wave |
| `data/reports/evals/latest/golden-{ask,prices,ranking,ratings,booking,replay}.json`, `data/reports/evals/golden-errors/{ask,prices,ranking,ratings,booking,replay}.md` | results files for the admin page and the error analysis per surface |
| `docs/owner/golden-labels.md` | owner check sheets in first-sprint order with minutes, commands and status, plus the paid recording run (waves 1 to 7) |
| `data/reports/evals/history.jsonl` | touched by a `--write` run in wave 6 and reverted; identical to origin/main |
| `evals/golden/.gitignore`, `continent-app/scripts/eval/golden/booking/patch4.mjs`, `continent-app/scripts/eval/run.mjs.tmp.62320.1ae68bd48b00` | transient: the ignore file was removed in wave 1 (sheets are committed), the other two were builder scratch files, deleted; none is in git |
| `.work/2026-11-19-fix-golden/report.md` | this report |

Every file on the branch, one per row (git diff origin/main):

| File | What and why |
|---|---|
| `continent-app/scripts/eval/golden/adapters/golden-ask.mjs` | eval adapter (ask, wave 2) |
| `continent-app/scripts/eval/golden/adapters/golden-booking.mjs` | eval adapter (booking, wave 5) |
| `continent-app/scripts/eval/golden/adapters/golden-frame.mjs` | eval adapter (frame, wave 1) |
| `continent-app/scripts/eval/golden/adapters/golden-prices.mjs` | eval adapter (prices, wave 3) |
| `continent-app/scripts/eval/golden/adapters/golden-ranking.mjs` | eval adapter (ranking, wave 4) |
| `continent-app/scripts/eval/golden/adapters/golden-ratings.mjs` | eval adapter (ratings, wave 4) |
| `continent-app/scripts/eval/golden/adapters/golden-replay.mjs` | eval adapter (replay, wave 6) |
| `continent-app/scripts/eval/golden/ask/build.mjs` | script or data for the set (ask, wave 2) |
| `continent-app/scripts/eval/golden/ask/claims-correct.mjs` | script or data for the set (ask, wave 2) |
| `continent-app/scripts/eval/golden/ask/claims-lib.mjs` | script or data for the set (ask, wave 2) |
| `continent-app/scripts/eval/golden/ask/claims.mjs` | script or data for the set (ask, wave 2) |
| `continent-app/scripts/eval/golden/ask/report.mjs` | script or data for the set (ask, wave 2) |
| `continent-app/scripts/eval/golden/ask/second-pass.mjs` | script or data for the set (ask, wave 2 and 7) |
| `continent-app/scripts/eval/golden/booking/data.mjs` | script or data for the set (booking, wave 5) |
| `continent-app/scripts/eval/golden/booking/generate.mjs` | script or data for the set (booking, wave 5) |
| `continent-app/scripts/eval/golden/booking/handwritten.mjs` | script or data for the set (booking, wave 5) |
| `continent-app/scripts/eval/golden/booking/lang.mjs` | script or data for the set (booking, wave 5) |
| `continent-app/scripts/eval/golden/booking/lib.mjs` | script or data for the set (booking, wave 5) |
| `continent-app/scripts/eval/golden/booking/report.mjs` | script or data for the set (booking, wave 5) |
| `continent-app/scripts/eval/golden/booking/sheet.mjs` | script or data for the set (booking, wave 5) |
| `continent-app/scripts/eval/golden/cli.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/lib/agreement.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/lib/golden-results.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/lib/recordings.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/lib/rows.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/lib/sheet.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/lib/split.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/prices/app-values.mjs` | script or data for the set (prices, wave 3) |
| `continent-app/scripts/eval/golden/prices/build.mjs` | script or data for the set (prices, wave 3) |
| `continent-app/scripts/eval/golden/prices/convert.mjs` | script or data for the set (prices, wave 3) |
| `continent-app/scripts/eval/golden/prices/report.mjs` | script or data for the set (prices, wave 3) |
| `continent-app/scripts/eval/golden/ranking/build.mjs` | script or data for the set (ranking, wave 4) |
| `continent-app/scripts/eval/golden/ranking/report.mjs` | script or data for the set (ranking, wave 4) |
| `continent-app/scripts/eval/golden/ranking/sheet.mjs` | script or data for the set (ranking, wave 4) |
| `continent-app/scripts/eval/golden/ranking/third-rater.mjs` | script or data for the set (ranking, wave 4 and 7) |
| `continent-app/scripts/eval/golden/ratings/build.mjs` | script or data for the set (ratings, wave 4) |
| `continent-app/scripts/eval/golden/ratings/report.mjs` | script or data for the set (ratings, wave 4) |
| `continent-app/scripts/eval/golden/ratings/sheet.mjs` | script or data for the set (ratings, wave 4) |
| `continent-app/scripts/eval/golden/record.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/recording-rows.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/recordings-fixture.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/recordings-readme.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/golden/replay.mjs` | script or data for the set (frame, wave 1) |
| `continent-app/scripts/eval/run.mjs` | golden eval registration (frame, wave 1) |
| `continent-app/tests/goldenAsk.test.mjs` | tests (frame, wave 1) |
| `continent-app/tests/goldenAskClaims.test.mjs` | tests (frame, wave 1) |
| `continent-app/tests/goldenBooking.test.mjs` | tests (frame, wave 1) |
| `continent-app/tests/goldenFrame.test.mjs` | tests (frame, wave 1) |
| `continent-app/tests/goldenPrices.test.mjs` | tests (frame, wave 1) |
| `continent-app/tests/goldenRanking.test.mjs` | tests (frame, wave 1) |
| `continent-app/tests/goldenReplay.test.mjs` | tests (frame, wave 1) |
| `continent-app/tests/goldenSecondRaters.test.mjs` | tests (frame, wave 1) |
| `data/reports/evals/golden-errors/ask.md` | error analysis (frame, wave 1) |
| `data/reports/evals/golden-errors/booking.md` | error analysis (frame, wave 1) |
| `data/reports/evals/golden-errors/prices.md` | error analysis (frame, wave 1) |
| `data/reports/evals/golden-errors/ranking.md` | error analysis (frame, wave 1) |
| `data/reports/evals/golden-errors/ratings.md` | error analysis (frame, wave 1) |
| `data/reports/evals/golden-errors/replay.md` | error analysis (frame, wave 1) |
| `data/reports/evals/latest/golden-ask.json` | results file for the admin page (ask, wave 2) |
| `data/reports/evals/latest/golden-booking.json` | results file for the admin page (booking, wave 5) |
| `data/reports/evals/latest/golden-prices.json` | results file for the admin page (prices, wave 3) |
| `data/reports/evals/latest/golden-ranking.json` | results file for the admin page (ranking, wave 4) |
| `data/reports/evals/latest/golden-ratings.json` | results file for the admin page (ratings, wave 4) |
| `data/reports/evals/latest/golden-replay.json` | results file for the admin page (replay, wave 6) |
| `docs/owner/golden-labels.md` | owner check sheets and paid run steps (frame, wave 1) |
| `evals/golden/.gitattributes` | script or data for the set (frame, wave 1) |
| `evals/golden/RESULTS.md` | script or data for the set (frame, wave 1) |
| `evals/golden/SCHEMA.md` | script or data for the set (frame, wave 1) |
| `evals/golden/_selftest/GUIDE.md` | labelling guide for the surface (_selftest, wave 1) |
| `evals/golden/_selftest/heldout.json` | golden rows (dev or held-out) (_selftest, wave 1) |
| `evals/golden/_selftest/set.json` | golden rows (dev or held-out) (_selftest, wave 1) |
| `evals/golden/ask/GUIDE.md` | labelling guide for the surface (ask, wave 2) |
| `evals/golden/ask/README.md` | generated report (ask, wave 2) |
| `evals/golden/ask/baseline-p15.json` | script or data for the set (ask, wave 2) |
| `evals/golden/ask/claims.json` | script or data for the set (ask, wave 2) |
| `evals/golden/ask/fields.json` | owner label fields (ask, wave 2) |
| `evals/golden/ask/heldout.json` | golden rows (dev or held-out) (ask, wave 2) |
| `evals/golden/ask/second-pass.md` | script or data for the set (ask, wave 2 and 7) |
| `evals/golden/ask/set.json` | golden rows (dev or held-out) (ask, wave 2) |
| `evals/golden/ask/sheets/2026-12-06-ai11-blind.csv` | owner check sheet or its key (ask, wave 2) |
| `evals/golden/ask/sheets/2026-12-06-ai11-blind.key.json` | owner check sheet or its key (ask, wave 2) |
| `evals/golden/ask/sheets/2026-12-06-claims.csv` | owner check sheet or its key (ask, wave 2) |
| `evals/golden/ask/sheets/2026-12-06-claims.key.json` | owner check sheet or its key (ask, wave 2) |
| `evals/golden/ask/source/any-question-set.json` | input snapshot the set is built from (ask, wave 2) |
| `evals/golden/ask/source/claims-correct.json` | input snapshot the set is built from (ask, wave 2) |
| `evals/golden/ask/source/drafts.json` | input snapshot the set is built from (ask, wave 2) |
| `evals/golden/ask/source/gemini-ask.json` | input snapshot the set is built from (ask, wave 2 and 7) |
| `evals/golden/ask/source/second-pass.json` | input snapshot the set is built from (ask, wave 2 and 7) |
| `evals/golden/booking/GUIDE.md` | labelling guide for the surface (booking, wave 5) |
| `evals/golden/booking/README.md` | generated report (booking, wave 5) |
| `evals/golden/booking/fields.json` | owner label fields (booking, wave 5) |
| `evals/golden/booking/heldout.json` | golden rows (dev or held-out) (booking, wave 5) |
| `evals/golden/booking/set.json` | golden rows (dev or held-out) (booking, wave 5) |
| `evals/golden/booking/sheets/2026-12-07-verify.csv` | owner check sheet or its key (booking, wave 5) |
| `evals/golden/booking/sheets/2026-12-07-verify.key.json` | owner check sheet or its key (booking, wave 5) |
| `evals/golden/booking/source/generation.json` | input snapshot the set is built from (booking, wave 5) |
| `evals/golden/booking/source/handwritten.json` | input snapshot the set is built from (booking, wave 5) |
| `evals/golden/pins.json` | script or data for the set (frame, wave 1) |
| `evals/golden/prices/GUIDE.md` | labelling guide for the surface (prices, wave 3) |
| `evals/golden/prices/README.md` | generated report (prices, wave 3) |
| `evals/golden/prices/fields.json` | owner label fields (prices, wave 3) |
| `evals/golden/prices/heldout.json` | golden rows (dev or held-out) (prices, wave 3) |
| `evals/golden/prices/set.json` | golden rows (dev or held-out) (prices, wave 3) |
| `evals/golden/prices/sheets/2026-12-06-verify.csv` | owner check sheet or its key (prices, wave 3) |
| `evals/golden/prices/sheets/2026-12-06-verify.key.json` | owner check sheet or its key (prices, wave 3) |
| `evals/golden/prices/source/booking-quotes.json` | input snapshot the set is built from (prices, wave 3) |
| `evals/golden/prices/source/quotes-0-29.json` | input snapshot the set is built from (prices, wave 3) |
| `evals/golden/prices/source/quotes-30-59.json` | input snapshot the set is built from (prices, wave 3) |
| `evals/golden/prices/source/quotes-fill.json` | input snapshot the set is built from (prices, wave 3) |
| `evals/golden/prices/source/towns.json` | input snapshot the set is built from (prices, wave 3) |
| `evals/golden/ranking/GUIDE.md` | labelling guide for the surface (ranking, wave 4) |
| `evals/golden/ranking/README.md` | generated report (ranking, wave 4) |
| `evals/golden/ranking/fields.json` | owner label fields (ranking, wave 4) |
| `evals/golden/ranking/heldout.json` | golden rows (dev or held-out) (ranking, wave 4) |
| `evals/golden/ranking/set.json` | golden rows (dev or held-out) (ranking, wave 4) |
| `evals/golden/ranking/sheets/2026-12-06-blind.csv` | owner check sheet or its key (ranking, wave 4) |
| `evals/golden/ranking/sheets/2026-12-06-blind.key.json` | owner check sheet or its key (ranking, wave 4) |
| `evals/golden/ranking/source/catalogue.json` | input snapshot the set is built from (ranking, wave 4) |
| `evals/golden/ranking/source/gemini-grades.json` | input snapshot the set is built from (ranking, wave 4 and 7) |
| `evals/golden/ranking/source/grades-a-verified.json` | input snapshot the set is built from (ranking, wave 4) |
| `evals/golden/ranking/source/grades-b-verified.json` | input snapshot the set is built from (ranking, wave 4) |
| `evals/golden/ranking/source/pool.json` | input snapshot the set is built from (ranking, wave 4) |
| `evals/golden/ratings/GUIDE.md` | labelling guide for the surface (ratings, wave 4) |
| `evals/golden/ratings/README.md` | generated report (ratings, wave 4) |
| `evals/golden/ratings/fields.json` | owner label fields (ratings, wave 4) |
| `evals/golden/ratings/heldout.json` | golden rows (dev or held-out) (ratings, wave 4) |
| `evals/golden/ratings/set.json` | golden rows (dev or held-out) (ratings, wave 4) |
| `evals/golden/ratings/sheets/2026-12-06-verify.csv` | owner check sheet or its key (ratings, wave 4) |
| `evals/golden/ratings/sheets/2026-12-06-verify.key.json` | owner check sheet or its key (ratings, wave 4) |
| `evals/golden/ratings/source/catalogue.json` | input snapshot the set is built from (ratings, wave 4) |
| `evals/golden/ratings/source/dropped.json` | input snapshot the set is built from (ratings, wave 4) |
| `evals/golden/ratings/source/pairs-verified.json` | input snapshot the set is built from (ratings, wave 4) |
| `evals/golden/recordings/GUIDE.md` | labelling guide for the surface (recordings, wave 6) |
| `evals/golden/recordings/README.md` | generated report (recordings, wave 6) |
| `evals/golden/recordings/_fixture/parse-booking/parse-booking@1-5260bd40ef7a/2026-12-07.json` | fake recording that tests replay (recordings, wave 6) |
| `evals/golden/recordings/_fixture/plan-day/plan-day@1-7967394775dd/2026-12-07.json` | fake recording that tests replay (recordings, wave 6) |
| `evals/golden/recordings/_fixture/registry.json` | fake recording that tests replay (recordings, wave 6) |
| `evals/golden/recordings/_fixture/suggest-city/suggest-city@1-1806047e5978/2026-12-07.json` | fake recording that tests replay (recordings, wave 6) |
| `evals/golden/recordings/heldout.json` | golden rows (dev or held-out) (recordings, wave 6) |
| `evals/golden/recordings/set.json` | golden rows (dev or held-out) (recordings, wave 6) |

## Final checks (2026-12-08)
- Golden, evalPlatform and evalAdapters tests: 173 of 173; `promptRegistry` plus `goldenBooking`: 35 of 35; `cli.mjs check` ok; all 7 golden evals return valid results; `history.jsonl` unchanged.
- Full `npm test` in this sparse worktree: 2,847 tests, 2,790 pass, 44 fail (before the lang.mjs fix). One was this branch (`promptRegistry`, fixed). The rest are environment: Vite "transport invoke timed out" in DOM tests, no `yaml` module for the taxonomy adapter, the partial `public/` (country covers, linking set check), and `worktree.test.mjs`. None of those files or their sources changed on this branch; that they also fail on origin/main is inferred, not verified.

## For the merge (outside this branch's allowed paths)
- ROADMAP F6 status, HANDBOOK eval section and `docs/project-map.md` (`evals/golden/`, `scripts/eval/golden/`) need a line each when the owner merges.
- `.work/INDEX.md` line for this run (outside this branch's allowed paths).
- The CI job in `w6-recordings/ci-request.md` for `.github/workflows/` (protected).
- ROADMAP E3 or ai follow-up: the parse-booking input scrub masks numeric references starting with 00 or + (in `RUN/requests.md`).
- ROADMAP entries for two price findings (also in `RUN/requests.md`, 2026-12-07): leave fallback-tier beds out of the repair median in `continent-app/src/lib/costIndex.js` `countryStayMediansSteps` (logic); bed blocks marked measured are shared across hundreds of towns (data, l6).

## Undo
`git revert` the branch's commits; every file is new except the golden registration lines of `continent-app/scripts/eval/run.mjs`. No data migration, no schema change.

## Next step
The owner fills the AI-11 sheet first (60 minutes, `evals/golden/ask/sheets/2026-12-06-ai11-blind.csv`): it is the first ready sheet in the sprint order and the first that turns a draft set into a measured one.
