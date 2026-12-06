# Golden labels: your check sheets

The golden sets are small, carefully labelled test cases for each feature (Ask, prices, ranking, ratings, booking, recorded Gemini answers). A Claude Code session drafts the labels from outside sources; you check a sample on a sheet, and the agreement between your answers and the draft decides how far the draft is trusted. How the rows look: `evals/golden/SCHEMA.md`.

## How to fill a sheet

1. A session makes the sheet: `node continent-app/scripts/eval/golden/cli.mjs sheet <surface> --mode blind` (or `--mode verify`). It writes a CSV under `evals/golden/<surface>/sheets/`.
2. Open the CSV in Excel. Row 2 starts with `#` and says what to type where. In a `blind` sheet you give your own answer in `owner_label` from the input and the source; in a `verify` sheet you read the claim and its evidence.
3. Fill `verdict` on each row: `Right`, `Wrong` or `Irrelevant` (not a fair test case). Add a `correction` for Wrong (verify sheets) and a `note` if you like. Leave a row blank to skip it. Save as CSV (Excel in your locale saves it with `;`: that is fine, the sheet is written with `;` and `apply` reads either `;` or `,`).
4. Run `node continent-app/scripts/eval/golden/cli.mjs apply <surface> <your-file.csv>`. Right rows become verified, Wrong rows keep the draft and store your answer, Irrelevant rows are removed and noted in the surface's `GUIDE.md`. It prints the agreement. If a held-out row changed, it bumps the held-out version and says so.

Only blind sheets count toward agreement (how far the draft is trusted). On a verify sheet you saw the claim, so Right there verifies the row but is not an independent label; a verify pass alone never promotes a set. Use blind for the agreement sample.

The `.key.json` file next to each sheet is private bookkeeping: you never open it, but keep it next to the CSV until you have applied it.

## Check sheets in order

| Order | Sheet | Surface | Rows | Minutes | Command | Status |
|---|---|---|---|---|---|---|
| 1 | plan-day labels | `recordings` | 40 | 80 | waits on the paid recording (wave 6) | not built yet |
| 2 | any-question (AI-11) | `ask` | 50 | 60 | wave 2 | not built yet |
| 3 | parse-booking | `booking` | 30 | 60 | wave 5 | not built yet |
| 4 | Ask claims | `ask` | 120 claims | 40 | wave 2 | not built yet |
| 5 | text judge | existing `evals/truth/judge`, not this branch | 50 | 50 | see `evals/truth/GUIDE.md` | not built yet |
| 6 | prices | `prices` | 20 | 30 | `cli.mjs sheet prices` once drafted | not built yet |
| 7 | ranking | `ranking` | 40 | 20 | `cli.mjs sheet ranking` once drafted | not built yet |
| 8 | ratings | `ratings` | 80 | 25 | `cli.mjs sheet ratings` once drafted | not built yet |

Later waves update the status column. About 10 percent of your rows come back blind a week or more later (`sheet --relabel`): that measures your own consistency.
