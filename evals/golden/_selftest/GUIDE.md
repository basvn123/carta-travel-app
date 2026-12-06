# Golden self-test: the fixture guide

This is not a product surface. It is 12 synthetic rows with a known answer key, used by `continent-app/tests/goldenFrame.test.mjs` and `node continent-app/scripts/eval/run.mjs golden-frame` to prove the golden frame works end to end: validate, split, score, slices, worst slice, write.

## What "right" means

The input is `{ x, region }`. The right answer is `expect.double = 2 * x`. The toy model in `scripts/eval/golden/adapters/golden-frame.mjs` returns `2 * x + 1` in the region `ES` and `2 * x` everywhere else, so the known answer is: dev score 6 of 9, worst slice `country=ES` at 0.

## Tolerance

None. The answer is a whole number and must match exactly.

## Worked examples

1. `{ x: 4, region: 'PT' }` gives 8. The toy model says 8: right.
2. `{ x: 3, region: 'ES' }` gives 6. The toy model says 7: wrong, category "wrong in region ES".
3. `{ x: 7, region: 'FR' }` gives 14. The toy model says 14: right.

## When to mark a row unverifiable

Never here: every answer follows from the rule. A real surface marks a row `unverifiable` when no outside source settles it within a few minutes.

## Irrelevant rows

Rows the owner called not a fair test case, appended by `cli.mjs apply`:
