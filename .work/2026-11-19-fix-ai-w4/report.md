# Run report · AI fix program wave 4: figures and places must sit in a cited note (E1, E7)
Status: built on p15-fix-ai (4adc04c87d characterisation, 0ffd7089e4 change), judged by the program session before merge. Item A3. Spec: north-star decision 2.1, 2.2, 7.3 (E-plant, E-verify).

## Result
The verifier now checks each sentence against the notes it cites, not the whole pack. On 6,138 planted errors over 420 packs it drops 6,127, a true drop share of 99.8% (was 71.0%). Of the 11 survivors, 4 are fair residual (Seville against "Séville" in the question) and 7 are misses: real wrong facts that would show, such as "35° by day" on a note that holds 35 mm, because the verifier compares bare numbers (0.11%, 95% 0.06 to 0.24%). With those two stated limits apart the bar share is 100% of 6,127, nothing else survived. Hand plants 100 of 100.

Corrected 2026-12-23 after the judgement: an earlier version called all 11 explained and reported 0 unexplained misses. The rules are also **not live**: shipped answers run the old rules until AI-12 passes (`ASK_CITED_NOTES_LIVE` in `continent-app/src/lib/ask/verify.js`).

The cost is open: no recorded live answers exist, and on a deliberately hard stand-in (a sentence naming a place while citing a row that never names it) answers kept fell from 100% to 26.9%. The live non-inferiority run (n about 470) is owner step AI-12; it decides whether the rules go live or the prompt must change again (prompt `ask` v3 already carries the place rule). The rule is never loosened (decision 2.1). Details: `results.md`, `s5.md`, `errors.md`.

## What changed
- `continent-app/src/lib/ask/verify.js`: figures and places per cited note (`figure-uncited`, `place-uncited`), the question's own figures and places allowed, `noFigures` option (`figure-free`, not switched on yet).
- `continent-app/scripts/eval/planted/plant.mjs` (value cut fixed), `golden.mjs`, `score.mjs`, `errors.mjs` (new), `keep.mjs`; `continent-app/scripts/eval/adapters/plant.mjs` (new gated E-plant eval); `run.mjs`; `ask-eval.mjs` (S5 diagnostics).
- Tests: `continent-app/tests/askVerify.test.mjs` (new), `evalPlantGate.test.mjs` (new), `evalPlatform.test.mjs`; fixtures `plantedGolden.json`, `verifyBefore.mjs` (frozen old verifier).
- Docs: HANDBOOK Ask Carta, `docs/logic/ask.md`, ROADMAP E1 and E7, `docs/reference/evals.md`, `docs/owner/ai.md` AI-12.

## S5 (the measurement that picks A16)
On the rules path 506 of 868 labelled places are missed: filter 222 (44%), rank 190 (38%), parse 94 (19%), pool 0. Dense, hybrid and sparse end within 1 point of the rules path. Dutch is worst (45 of its 81 misses at the filter, 56%); German has 29 of 68. (Corrected 2026-12-23: the first version quoted the hybrid row, 500 misses, as the rules path.) The one fix it points at: parser tables, Dutch then German (A16).

## Checks
187 tests pass on the touched areas; lint clean; `run.mjs ask any-question plant --check` pass with `CARTA_PUBLIC`, `plant --seed-drop` fails as it must; docs checks pass. CI: see the judgement.

## Notes
`functions/api/ask/answer.js` runs the output guard on cache hits, not verify.js; the browser runs verify.js on every stored answer it shows, so cached text is still verified before it shows.

## Fixes after the judgement (2026-12-23, on p15-fix-integrate)
The judge failed the wave on four lines; the five required fixes are in `92da034aaa` (the pinned prompt test follows in `c034daa61f`). A second judge on 2026-12-24 found the code right and the grounding check of AI-12 step 4 unable to decide: the citation marks no longer count as figures, the rest is an open row of ROADMAP E1. `results.md`, `s5.md` and `errors.md` were never committed and still hold the old wording; this report and `docs/reference/evals.md` are the corrected numbers.

## Undo
`git revert 92da034aaa 0ffd7089e4 4adc04c87d`, then take the `askV3` helper out of `continent-app/tests/aiStyle.test.mjs` (`c034daa61f` also holds three unrelated gates, so do not revert it whole). No data, schema or migration change.
