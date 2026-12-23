# Golden results file (for the admin page)

Each golden eval writes one JSON file per run. It is a normal `carta-eval/1` result (`continent-app/scripts/eval/lib/results.mjs`) with one extra top-level block, `golden`. The builder is `continent-app/scripts/eval/golden/lib/golden-results.mjs` (`buildGoldenResult`, `validateGolden`, `writeGoldenResult`).

## Where the files are

Under `data/reports/evals/`, or `CARTA_EVAL_OUT`:

| Path | What |
|---|---|
| `latest/golden-<surface>.json` | the last result of each golden eval (the `golden-frame` self-test writes `golden-frame.json` only when run with `--write`; none is committed, since it scores a fixture, not the product) |
| `golden-errors/<surface>.md` | up to 50 failing rows with a `category` column, for error analysis |
| `history.jsonl` | one small line per run, appended only by `node continent-app/scripts/eval/run.mjs <eval> --write` (the owner's runner). `writeGoldenResult` never writes it |

## The `golden` block

| Field | Meaning |
|---|---|
| `format` | always `viantra-golden/1` |
| `surface` | `ask`, `prices`, `ranking`, `ratings`, `booking`, `recordings` (`_selftest` for the fixture) |
| `set_version` | the version in `set.json` (bumped when held-out changes) |
| `set_sha256` | sha256 of `set.json` bytes followed by `heldout.json` bytes: which exact set was scored |
| `date` | YYYY-MM-DD of the run |
| `score` | `{ key, value, label, higher_is_better }`: the one number; `value` is 0 to 1 or null; equals the result's `headline` |
| `n` | `{ rows, dev, heldout, scored }`: all rows, dev rows, held-out rows, dev rows scored |
| `verified_share` | share of all rows labelled `verified` or `adjudicated`; null with no rows |
| `real_share` | share with provenance `real`; show it next to the score, a synthetic set can flatter |
| `provenance` | `{ real, drafted, synthetic }` counts |
| `relevance` | `{ common, hard, edge }` counts (target about 60/30/10) |
| `labels` | `{ draft, checked, verified, adjudicated, unverifiable }` counts |
| `slices` | `[{ key: 'country=PT', n, score }]`, worst first, only slices with 3 or more scored rows |
| `worst_slice` | the first slice, or null |
| `heldout_score` | the score on held-out rows, or null; reported, never tuned on |
| `agreement` | null, or the owner agreement summary: `{ status, matched, fields, overall, kappa, decision, self_agreement }`; `status: 'no owner rows yet'` until the owner has labelled rows. `decision` is `gate_ok`, `gate_with_fixes` or `ill_defined` (null under 20 rows) |
| `errors_file` | path of the errors markdown, relative to the results folder, or null |
| `failures` | up to 50 `{ id, split, category, input, expected, got, why }`, the same rows as the errors file |

The top-level `metrics` holds the same numbers flattened (`score`, `n.rows`, `verified_share`, `worst_slice_score`, ...) so the existing dashboard can trend them. `status` is `pass`, or `skipped` while a surface has no scored rows. Golden evals are `gated: false` until the labels are verified.

## What the admin page should show

Per surface: the score with `n.scored`, `set_version` and `date`; `verified_share` and `real_share` beside it (never a score alone); the worst slice; the held-out score; the agreement decision; a link to the errors file.

## Example (shortened)

```json
{
  "schema": "carta-eval/1",
  "eval": "golden-frame",
  "title": "Golden frame self-test",
  "kind": "data",
  "status": "pass",
  "gated": false,
  "headline": { "key": "selftest_exact", "value": 0.6667, "label": "Self-test: toy model exact answers on dev rows", "higher_is_better": true },
  "golden": {
    "format": "viantra-golden/1",
    "surface": "_selftest",
    "set_version": 1,
    "set_sha256": "<64 hex>",
    "date": "2026-12-06",
    "score": { "key": "selftest_exact", "value": 0.6667, "label": "Self-test: toy model exact answers on dev rows", "higher_is_better": true },
    "n": { "rows": 12, "dev": 9, "heldout": 3, "scored": 9 },
    "verified_share": 0,
    "real_share": 0,
    "provenance": { "real": 0, "drafted": 0, "synthetic": 12 },
    "relevance": { "common": 7, "hard": 3, "edge": 2 },
    "labels": { "draft": 12, "checked": 0, "verified": 0, "adjudicated": 0, "unverifiable": 0 },
    "slices": [ { "key": "country=ES", "n": 3, "score": 0 }, { "key": "country=FR", "n": 3, "score": 1 } ],
    "worst_slice": { "key": "country=ES", "n": 3, "score": 0 },
    "heldout_score": 0.6667,
    "agreement": null,
    "errors_file": "golden-errors/_selftest.md",
    "failures": [ { "id": "selftest-es-02", "split": "dev", "category": "wrong in region ES", "input": { "x": 6, "region": "ES" }, "expected": { "double": 12 }, "got": { "double": 13 }, "why": "the toy model adds 1 in region ES" } ]
  }
}
```
