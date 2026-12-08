# Golden program report (p15-fix-golden)

Status: in progress (waves 1 to 5 of 6 judged and pushed)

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

## For the merge (outside this branch's allowed paths)
- ROADMAP F6 status, HANDBOOK eval section and `docs/project-map.md` (`evals/golden/`, `scripts/eval/golden/`) need a line each when the owner merges.
- ROADMAP entries for two price findings (also in `RUN/requests.md`, 2026-12-07): leave fallback-tier beds out of the repair median in `continent-app/src/lib/costIndex.js` `countryStayMediansSteps` (logic); bed blocks marked measured are shared across hundreds of towns (data, l6).

## Undo
`git revert` the branch's commits; every file is new except three lines of `continent-app/scripts/eval/run.mjs`. No data migration, no schema change.
