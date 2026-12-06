# Golden program report (p15-fix-golden)

Status: in progress (wave 1 of 6 judged and pushed)

The golden program builds golden-label sets the owner can trust, plus their eval wiring, without touching app code (ROADMAP F6; owner picks t1 to t6, d9, a2, a3 in `round4/owner-notes.md`). Every set shares one row format, a pinned held-out part, a blind owner check sheet with Right, Wrong and Irrelevant, and one results file per run in `data/reports/evals/latest/golden-*.json` for the future admin page.

## Waves

| Wave | What | Judge | Commit |
|---|---|---|---|
| 1 frame | row schema and validator, held-out split and sha256 pins, agreement (reuses `kappa.mjs`), blind and verify sheets with apply, results format, six GUIDEs, owner doc | judgement-1 FAIL (CRLF pins, verify sheets inflating agreement, nl-BE Excel `;`), judgement-2 PASS (all lines 4) | see git log |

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

## For the merge (outside this branch's allowed paths)
- ROADMAP F6 status, HANDBOOK eval section and `docs/project-map.md` (`evals/golden/`, `scripts/eval/golden/`) need a line each when the owner merges.

## Undo
`git revert` the branch's commits; every file is new except three lines of `continent-app/scripts/eval/run.mjs`. No data migration, no schema change.
