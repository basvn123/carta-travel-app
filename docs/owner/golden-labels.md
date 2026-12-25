# Golden labels: your check sheets

The golden sets are small, carefully labelled test cases for each feature (Ask, prices, ranking, ratings, booking, recorded Gemini answers). A Claude Code session drafts the labels from outside sources; you check a sample on a sheet, and the agreement between your answers and the draft decides how far the draft is trusted. How the rows look: `evals/golden/SCHEMA.md`.

**State on 2026-12-24: drafts accepted by the owner, not checked one by one.** The owner takes the drafted answers as they are, so work may go on from them. A row stays `draft` in the files, and no report may call it checked: only a filled sheet makes a row verified. The sheets below are optional now.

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
| 1 | plan-day labels | `recordings` | 20 | 40 | waits on the recording: after the paid run below, `node continent-app/scripts/eval/golden/recording-rows.mjs <the plan-day recording> --write`, then `node continent-app/scripts/eval/golden/cli.mjs sheet recordings --n 20 --mode blind` (details in "Paid recording run (t1)") | waits on the recording |
| 2 | any-question (AI-11) | `ask` | 50 | 60 | open `evals/golden/ask/sheets/2026-12-06-ai11-blind.csv`, fill it, then `node continent-app/scripts/eval/golden/cli.mjs apply ask <your-file.csv> --key evals/golden/ask/sheets/2026-12-06-ai11-blind.key.json`; most of the sheet's unsure half is rows where a Gemini web second draft differs from the first draft (`evals/golden/ask/second-pass.md`); the sheet is shuffled and blind, so they are not marked | ready |
| 3 | parse-booking | `booking` | 30 | 60 | open `evals/golden/booking/sheets/2026-12-07-verify.csv`, fill it (verify mode: each row is one made-up booking document and the fields a correct reading returns; `Right`, `Wrong` or `Irrelevant`; for Wrong say what is wrong in `correction`), then `node continent-app/scripts/eval/golden/cli.mjs apply booking <your-file.csv> --key evals/golden/booking/sheets/2026-12-07-verify.key.json` | ready |
| 4 | Ask claims | `ask` | 118 claims | 60 (about 30 s a claim) | open `evals/golden/ask/sheets/2026-12-24-claims.csv`, fill it, then `node continent-app/scripts/eval/golden/ask/claims.mjs --apply <your-file.csv> --key evals/golden/ask/sheets/2026-12-24-claims.key.json` | ready |
| 5 | text judge | existing `evals/truth/judge`, not this branch | 50 | 50 | see `evals/truth/GUIDE.md` | not built yet |
| 6 | prices | `prices` | 20 | 30 | open `evals/golden/prices/sheets/2026-12-06-verify.csv`, fill it (verify mode: read the quote range and its source, then Right, Wrong or Irrelevant; type the true typical value in `correction` for Wrong), then `node continent-app/scripts/eval/golden/cli.mjs apply prices <your-file.csv> --key evals/golden/prices/sheets/2026-12-06-verify.key.json` | ready |
| 7 | ranking | `ranking` | 40 | 20 | open `evals/golden/ranking/sheets/2026-12-06-blind.csv`, fill it (blind: for each persona and place type your own grade in `owner_label`, 0 wrong for them, 1 weak fit, 2 good fit, 3 should see; then `Right`, `Wrong` or `Irrelevant` in `verdict`), then `node continent-app/scripts/eval/golden/cli.mjs apply ranking <your-file.csv> --key evals/golden/ranking/sheets/2026-12-06-blind.key.json`; a draft vs Gemini web kappa already exists as a stand-in until your labels (`evals/golden/ranking/README.md`, Findings) | ready |
| 8 | ratings | `ratings` | 30 | 25 | open `evals/golden/ratings/sheets/2026-12-06-verify.csv`, fill it (verify mode: read the source and say whether the winner is the more appealing place, `Right`, `Wrong` or `Irrelevant`; for Wrong type `loser>winner` or `tie` in `correction`; half of the 30 pairs have a weak source, so look at the evidence; Q-row for Lucerne and Bern says its own evidence favours Bern, so say what you think), then `node continent-app/scripts/eval/golden/cli.mjs apply ratings <your-file.csv> --key evals/golden/ratings/sheets/2026-12-06-verify.key.json` | ready |
| | total (8 sheets) | | | 345 (about 5 h 45 min) | in this order, the first sprint of eval-audit 5.3; the plan-day sheet and the text judge wait on other work, so the 255 minutes of ready sheets come first | 6 ready, 2 waiting |

Later waves update the status column. About 10 percent of your rows come back blind a week or more later (`sheet --relabel`): that measures your own consistency.

## Expected answers a session changed, for you to confirm

An expected answer is never changed to win points. When a label turns out wrong, it is listed here with its source and both values; say so if you disagree and it goes back.

| Date | Case | Was | Now | Why, and the source |
|---|---|---|---|---|
| 2026-12-24 | `E4-pick-null-v1` (`continent-app/tests/fixtures/logic-golden/way.json`) | no flight that day | not checked | An empty day in an old flight file was not proof. We asked Google again for 35 such days: 18 were really empty, 10 gave no answer, 5 had a flight, 2 failed. Effect on the score: none, the case passed before and passes now (the app changed with it). |

## The Ask sheets

**AI-11 (row 2).** 50 questions, blind: you see the question (and the earlier turn for a follow-up), never the drafted answer. In `owner_label` type the behaviour a good answer shows: `figure`, `places`, `note`, `door`, `decline`, `decline-nearest` or `refuse` (what each means: `evals/golden/ask/GUIDE.md`). In `verdict` type `Right` (a fair, relevant test case), `Wrong` (the question is unclear or broken) or `Irrelevant` (not worth testing; the row is removed). Half the rows are random, half are the ones the draft is unsure about or that failed on the 2026-11 baseline. The agreement with the draft (kappa) is printed by `apply`.

**Booking documents (row 3).** 30 of the 200 made-up booking documents, one per row: the document on one line, then the expected fields (kind, title, city, code, date, total, manage link) on one line. `Right` when a careful reader would return exactly those; `Wrong` when a field is off (say which in `correction`); `Irrelevant` when the document is not a fair test case. The rules (total paid for the whole party, only the manage link, a cancelled booking or a newsletter has no booking, a rail pass is kind `other`): `evals/golden/booking/GUIDE.md`. Optional: your own 10 real bookings, redacted (audit 5.3). Replace names, email, phone, card and address with made-up ones and keep the codes' shape, then add each as a row with `provenance` `real`, the real text in `input.text`, `input.lang`, `input.format` (`email` or `pdf-text`) and the trip in `input.context`, the right fields in `expect` (same shape as the other rows), `source_url` a note of where it came from, and `evidence` what you read. Real rows join the dev set; `evals/golden/SCHEMA.md` lists every field of a row.

**Claims (row 4).** 30 answers the app's own rules path wrote offline (no model), cut into claims, 4 a row. For each claim: `faithful` is `Yes` when the claim is stated in the notes in the next column, else `No`; `correct` is `Right` when it is true today by an outside source (Wikipedia, the official page), `Wrong` when false or out of date, `Irrelevant` when it is not a checkable claim. A blank row is skipped. `claims.json` records the git sha and the wire date (`_asof`) the answers were made on.

**Re-run the claims on live model answers.** From `continent-app/`, with a running `wrangler pages dev` or a preview deploy (this calls a model and uses Workers AI Neurons, so only when you ask for it):

1. `node scripts/ask-eval-live.mjs --endpoint http://localhost:8799 --out ../.work/live-answers.json`
2. `node scripts/eval/golden/ask/claims.mjs --answers ../.work/live-answers.json --out ../evals/golden/ask/claims-live.json`

That writes `claims-live.json` and a `*-claims-live.csv` sheet next to the others, with the same columns; another `--out` gives another sheet. Read a filled one back with `node scripts/eval/golden/ask/claims.mjs --apply ../evals/golden/ask/sheets/<sheet>.csv`: it goes into the file it was made from and prints the shares with their 95% interval. The faithful draft is checked in code against the notes the model was given. To score recorded answers on the behaviour set instead, give `cli.mjs run ask --answers <file>` a file `{ "<row id>": { "kind": "...", "text": "...", "places": ["LIS"] } }`.

## Paid recording run (t1)

Status: waits on you. Nothing here ran; no model has been called for wave 6. The recorder calls only the project's own functions, which call Gemini. Never the Claude API.

**What you get.** One recording per feature on the current prompt. CI then replays it with no model (`node scripts/eval/run.mjs golden-replay`), so a prompt or model change is scored on real Gemini answers. Until you record, the replay says `skipped`. After a prompt change without a new recording, it fails as `stale`.

**Calls and cost** (numbers from `record.mjs <feature> --estimate`, repeated in `evals/golden/recordings/README.md`):

| Feature | Calls | Why |
|---|---|---|
| plan-day | 20 | the 20 cases of `plan-day/cases.json`. The 40 plans of `sample.json` are the same 20 cases with faults added, so recording them again would return the cached answer; unique requests are 20, not 60 |
| parse-booking | 200 | the golden booking set: 162 dev and 38 held-out documents, text imports |
| suggest-city | 6 | the 6 existing decks. The audit's 30-deck set is not built yet |

Estimated cost, input counted as characters of the built prompt divided by 4, output sized from the reference answers, plus the same with 2000 thinking tokens per call in brackets. Prices from https://ai.google.dev/gemini-api/docs/pricing (redirects to https://aistudio.google.com/docs/pricing), read 2026-12-07, standard paid tier: `gemini-3.5-flash-lite` $0.30 in and $2.50 out per 1M tokens, `gemini-3.1-flash-lite` $0.25 in and $1.50 out. All 226 calls: $0.10 ($1.23) at the first and $0.07 ($0.75) at the second. The chain's first model, `gemini-flash-lite-latest`, and `gemini-flash-latest` are aliases not on that page: price not verified for them. Whether the free tier covers your key: not verified. Expect cents to about a dollar.

**Steps.**

1. Start the local stack and serve the functions. `supabase start`. Put these two lines in `supabase/.env.local`: `GEMINI_API_KEY=<your key>` and `AI_GLOBAL_DAILY_CAP=1000` (the global daily cap defaults to 200 and the run makes 226 calls). Then one terminal: `supabase functions serve --env-file supabase/.env.local` (it serves all three functions).
2. Lift the per-user cap on the LOCAL database only. Every call spends one plan unit, and the free tier holds 2 plans that never refill (`plan_tiers.ai_plans` for `tier = 'free'`, `supabase/migrations/007_passes.sql`, set to 2 by `044_payments_quota.sql`). Run: `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -c "update public.plan_tiers set ai_plans = 1000 where tier = 'free';"`. Never run this against the hosted project: it would give every free traveller 1000 plans. `supabase db reset` puts the 2 back.
3. Get the two keys. `SUPABASE_ANON_KEY`: run `supabase status` and copy the anon key (the publishable key on a newer CLI). `CARTA_JWT`: sign up a local test user (local sign-up is on and email confirmation is off in `supabase/config.toml`, so the answer holds the token): `curl -s -X POST http://127.0.0.1:54321/auth/v1/signup -H "apikey: $SUPABASE_ANON_KEY" -H "content-type: application/json" -d '{"email":"rec@example.test","password":"<a password of 8 or more characters>"}'`, then copy `access_token` from the JSON. The token lasts 1 hour (`jwt_expiry`); to get a new one for the same user, sign in: the same call to `http://127.0.0.1:54321/auth/v1/token?grant_type=password`. Export both: `export SUPABASE_ANON_KEY=...` and `export CARTA_JWT=...`.
4. From `continent-app/`, with both variables set, look first without spending anything: `node scripts/eval/golden/record.mjs plan-day --dry-run` (and the same for `parse-booking --set all`, `suggest-city`).
5. Record: `node scripts/eval/golden/record.mjs plan-day`, `node scripts/eval/golden/record.mjs parse-booking --set all`, `node scripts/eval/golden/record.mjs suggest-city`. Each writes `evals/golden/recordings/<feature>/<prompt-id>@<version>-<sha12>/<date>.json` and prints models seen, failed and cached cases. A cached answer is not a fresh call: clear it and record again. Start with `--limit 3` if you want to see one work first. If a case fails with `user_cap` or `global_cap`, that is a quota limit, not a model failure: the recorder stops at the first one; redo step 1 or 2, then record again. A stale recording (a prompt it depends on changed, including `security-rules` and, for plan-day, `travel-style`) fails the replay: record again.
6. Replay: `node scripts/eval/run.mjs golden-replay`, then commit the three recording files.

**The plan-day check sheet** (row 1, about 40 minutes for 20 plans; the brief asked for 40 plans, but one recording gives 20). Waits on the recording: `node continent-app/scripts/eval/golden/recording-rows.mjs evals/golden/recordings/plan-day/<folder>/<date>.json --write` adds one draft row per recorded plan (the draft verdict is the plan-day rule checks), then `node continent-app/scripts/eval/golden/cli.mjs sheet recordings --n 20 --mode blind`. Fill it as in "How to fill a sheet": read the plan next to its request, give pass or fail in `owner_label`, see `evals/golden/recordings/GUIDE.md`. Apply it with `cli.mjs apply recordings <your-file.csv> --key <the key file>`.
