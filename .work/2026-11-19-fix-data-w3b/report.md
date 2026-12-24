# Report: data wave 3b (round 3), D7 trail names

Status: **done: judged three times, carried into wave 4, merged into `p15-fix-integrate` on 2026-12-23 (`8545d4890b`).** Three fresh judges scored R8 at 3. Each found a smaller defect class than the one before:
- judgement-1: a stray closing bracket, 4 names
- judgement-2: a dropped place, a dropped unit and code-only results, about 20 names
- judgement-3: 13 names that keep only a generic part, plus one stale doc counter

Crew stops at three judge loops per wave. The judgement-3 fixes become wave 4 step 0. Wave 4's judge scores R8 as a carried line, and D7 merges with wave 4 when it passes. Until then, `p15-fix-programs` keeps the wave 1 names version.

This wave answers: is no shipped trail name worse than today's wire? It is measured by the names replay and a whole-wire diff.

## What changed and why
- The rework is back from `p15-fix-data-d7` (`aa1b1455d4`).
- Joining words (bis, durch, zu, entlang, przy and more) no longer end a cut name. "Tappa 19 bis" stays, because there "bis" follows a number.
- A trailing bracket is dropped before a place is.
- `split_code` no longer leaves a stray closer.
- The lead code comes off before the cut.
- No bare number loses its unit.
- Quoted names pair up.
- `names.never_worse` is the last step of `wire_name` and dedupe.
- The replay counts `stray_bracket`, `unit_dropped`, `emptied` and `worse_than_wire`, all required 0.
- Real wire: ACCEPT, unclean 3,937 to 1,209, end losses 73, every required counter 0. The guard reverts 2 names.

## Checks
- pytest on the names, titles and launch gate tests: 127 passed.
- ruff: clean.
- drift: 0.
- The full suites were not run.

## Changed files
- `pipeline/trails/names.py`
- `scripts/quality/trail_names_replay.py`
- `tests/test_trail_difficulty_names.py`
- `tests/test_trail_titles.py`
- `docs/HANDBOOK.md`
- `ROADMAP.md`

## Undo
`git revert` the commits `aa1b1455d4`, `4b04292a0a`, `5c2e3b4718` and `308437f64c`.

## Next step
Wave 4 step 0: apply the judgement-3 fixes (`generic_only` reason and counter, the doc counter 371).
