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
| 2 | any-question (AI-11) | `ask` | 50 | 60 | open `evals/golden/ask/sheets/2026-12-06-ai11-blind.csv`, fill it, then `node continent-app/scripts/eval/golden/cli.mjs apply ask <your-file.csv> --key evals/golden/ask/sheets/2026-12-06-ai11-blind.key.json` | ready |
| 3 | parse-booking | `booking` | 30 | 60 | open `evals/golden/booking/sheets/2026-12-07-verify.csv`, fill it (verify mode: each row is one made-up booking document and the fields a correct reading returns; `Right`, `Wrong` or `Irrelevant`; for Wrong say what is wrong in `correction`), then `node continent-app/scripts/eval/golden/cli.mjs apply booking <your-file.csv> --key evals/golden/booking/sheets/2026-12-07-verify.key.json` | ready |
| 4 | Ask claims | `ask` | 120 claims | 60 (about 30 s a claim) | open `evals/golden/ask/sheets/2026-12-06-claims.csv`, fill it, then `node continent-app/scripts/eval/golden/ask/claims.mjs --apply <your-file.csv> --key evals/golden/ask/sheets/2026-12-06-claims.key.json` | ready |
| 5 | text judge | existing `evals/truth/judge`, not this branch | 50 | 50 | see `evals/truth/GUIDE.md` | not built yet |
| 6 | prices | `prices` | 20 | 30 | open `evals/golden/prices/sheets/2026-12-06-verify.csv`, fill it (verify mode: read the quote range and its source, then Right, Wrong or Irrelevant; type the true typical value in `correction` for Wrong), then `node continent-app/scripts/eval/golden/cli.mjs apply prices <your-file.csv> --key evals/golden/prices/sheets/2026-12-06-verify.key.json` | ready |
| 7 | ranking | `ranking` | 40 | 20 | open `evals/golden/ranking/sheets/2026-12-06-blind.csv`, fill it (blind: for each persona and place type your own grade in `owner_label`, 0 wrong for them, 1 weak fit, 2 good fit, 3 should see; then `Right`, `Wrong` or `Irrelevant` in `verdict`), then `node continent-app/scripts/eval/golden/cli.mjs apply ranking <your-file.csv> --key evals/golden/ranking/sheets/2026-12-06-blind.key.json` | ready |
| 8 | ratings | `ratings` | 30 | 25 | open `evals/golden/ratings/sheets/2026-12-06-verify.csv`, fill it (verify mode: read the source and say whether the winner is the more appealing place, `Right`, `Wrong` or `Irrelevant`; for Wrong type `loser>winner` or `tie` in `correction`; half of the 30 pairs have a weak source, so look at the evidence; Q-row for Lucerne and Bern says its own evidence favours Bern, so say what you think), then `node continent-app/scripts/eval/golden/cli.mjs apply ratings <your-file.csv> --key evals/golden/ratings/sheets/2026-12-06-verify.key.json` | ready |

Later waves update the status column. About 10 percent of your rows come back blind a week or more later (`sheet --relabel`): that measures your own consistency.

## The Ask sheets

**AI-11 (row 2).** 50 questions, blind: you see the question (and the earlier turn for a follow-up), never the drafted answer. In `owner_label` type the behaviour a good answer shows: `figure`, `places`, `note`, `door`, `decline`, `decline-nearest` or `refuse` (what each means: `evals/golden/ask/GUIDE.md`). In `verdict` type `Right` (a fair, relevant test case), `Wrong` (the question is unclear or broken) or `Irrelevant` (not worth testing; the row is removed). Half the rows are random, half are the ones the draft is unsure about or that failed on the 2026-11 baseline. The agreement with the draft (kappa) is printed by `apply`.

**Booking documents (row 3).** 30 of the 200 made-up booking documents, one per row: the document on one line, then the expected fields (kind, title, city, code, date, total, manage link) on one line. `Right` when a careful reader would return exactly those; `Wrong` when a field is off (say which in `correction`); `Irrelevant` when the document is not a fair test case. The rules (total paid for the whole party, only the manage link, a cancelled booking or a newsletter has no booking, a rail pass is kind `other`): `evals/golden/booking/GUIDE.md`. Optional: your own 10 real bookings, redacted (audit 5.3). Replace names, email, phone, card and address with made-up ones and keep the codes' shape, then add each as a row with `provenance` `real`, the real text in `input.text`, `input.lang`, `input.format` (`email` or `pdf-text`) and the trip in `input.context`, the right fields in `expect` (same shape as the other rows), `source_url` a note of where it came from, and `evidence` what you read. Real rows join the dev set; `evals/golden/SCHEMA.md` lists every field of a row.

**Claims (row 4).** 30 answers the app's own rules path wrote offline (no model), cut into claims, 4 a row. For each claim: `faithful` is `Yes` when the claim is stated in the notes in the next column, else `No`; `correct` is `Right` when it is true today by an outside source (Wikipedia, the official page), `Wrong` when false or out of date, `Irrelevant` when it is not a checkable claim. A blank row is skipped. `claims.json` records the git sha and the wire date (`_asof`) the answers were made on.

**Re-run the claims on live model answers.** From `continent-app/`, with a running `wrangler pages dev` or a preview deploy (this calls a model and uses Workers AI Neurons, so only when you ask for it):

1. `node scripts/ask-eval-live.mjs --endpoint http://localhost:8799 --out ../.work/live-answers.json`
2. `node scripts/eval/golden/ask/claims.mjs --answers ../.work/live-answers.json --out ../evals/golden/ask/claims-live.json`

That writes `claims-live.json` and a `*-claims-live.csv` sheet next to the others, with the same columns. The faithful draft is checked in code against the notes the model was given. To score recorded answers on the behaviour set instead, give `cli.mjs run ask --answers <file>` a file `{ "<row id>": { "kind": "...", "text": "...", "places": ["LIS"] } }`.
