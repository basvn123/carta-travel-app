# Judgement 1: waves 2 and 3 of ai4 (a12, a6, a7, t3)

Judged: commits 69afe57b4d, a4539a2c3b, 0844fc5d31 and 3ee03df4dd, on 2026-12-24. Uncommitted files were left out.

## Result: FAIL

The Ask limits, the quality counts and the guard pins are good enough. Five lines are not. The worst two: common phone formats now reach the model that were masked before, and a weekly run in which evals were skipped reports "all fine".

| # | Criterion | Score | Evidence |
|---|---|---|---|
| 1 | Booking import | **2** | Good: all 112 windows of 8 words from our own prompt are still caught, and so are the canary and a forged fence. Honest titles survive. **Personal data got worse:** `scrubPii` no longer masks international numbers written with dashes or dots. Of 21 phone shapes the old guard masked, 16 now pass through, for example `+31-6-1234-5678`, `+33.1.42.34.56.78`, `+32-470-12-34-56`, `+39-06-1234-5678`, `0044-20-7946-0958`, `Tel/+31612345678`. Cause: `NOT_DATE` (`aiGuard.mjs`, `PHONE_IN_RE`) takes `1-6-1234` or `3.1.42` for a date, and the look-behinds also bind the `+` form. The "25 of 25 still masked" is true, but all 25 are written with spaces. **Correct check-in dates are cleared:** `12-14 May 2027`, `12 to 14 May 2027`, `12. bis 14. Mai 2027`, `van 12 t/m 14 mei 2027`, `dal 12 al 14 maggio 2027` all lose the 12th. The dev set holds 0 of 162 documents with that shape, so "no gold value is cleared" could not show it. |
| 2 | Ask limits | **4** | Own probes, 40 new questions each: changing `x-forwarded-for`, `true-client-ip`, cookie and agent gave 20 written; a new address inside one /64 each time gave 20; a new forged token each time gave 20; no visitor secret gave 20 (in memory, nothing about the visitor in KV); no KV gave `503 nocap` and 0 model calls. KV holds only a hash. The view in `useAnswer.js` is made apart from the words, so the facts stay. The gap across isolates is stated in the file. Note: a signed-in free traveller gets 20 as a guest and 20 more as an account. |
| 3 | Bot check | **3** | Off by default, needs both secrets, and a forged, old or moved cookie fails (`tests/askLimits.test.mjs`). **But once on, it locks out accounts and Pass holders when the guest share is used up.** `askServer` sends the same one-time Turnstile token twice: first with `check`, then again with the account token after `guests`. `answer.js:145` and `:154` refuse through `fail()`, which drops `checked.setCookie`. My probe: first use accepted, second use refused, so `403 check`. That breaks "Pass holders never" in `w2/brief.md`. |
| 4 | Steady answers | **3** | 20,000 random streams, old module against new with the flag old: 0 differences. With the flag on: 0 sentences taken back, 0 failed ones shown. One change with the flag old, a fix that `docs/HANDBOOK.md` names: a broken line no longer closes a half sentence. **Half sentences still show as whole ones** when the stream ends without an error. Two cases, both flag settings: a stream that closes without `event: done`, and a text cut at the token limit. Shown: "In May Seville has 2." (from 27) and "Seville has 27 degrees in May and is.". A cut answer is also cached for a week. |
| 5 | Quality counts | **4** | The table takes a closed word list, a version of 1 to 4 digits, a feature list and a day. The browser sends only words from its own table, and the text after the colon is never read. No direct access for anon or authenticated. The down file drops all of it. Without 091 every caller is silent. I read the migration; I did not run Postgres. The test script covers up, down and up again, and `docs/owner/ai.md` AI-15 says 14 checks. |
| 6 | Weekly run | **2** | Lock, 12 hour wait, exit 75 without a ping, results outside the clone: good. **A missing run can read as "all fine".** `alert.mjs` never rings for `skipped`: three evals that had numbers and are now all skipped gave `alerts: []`, exit 0 and the plain ping. `any-question`, `golden-prices`, `golden-ranking` and `golden-ratings` report `skipped` when they have no number. The file's own rule says "no result is no pass". The same hole: a set that shrinks from 100 to 5 cases with 40% right stays quiet. **Memory was not measured:** the box has 4 GB, `carta-evals.service` has no `MemoryMax`, and `a7-t3-quality.md` says "Peak memory not verified". The script also sources the env file directly, so blank keys stay set to empty, the trap `load-env.sh` was written for. |
| 7 | Guard pins | **4** | Honest and narrow. Each exception is one file and one exact read. `askLimits.js` may call only `ai_status` and may not log; every other file still fails. The bot check pin is looser: it pins the cookie's name, not that only this cookie is used. |
| 8 | Docs and owner steps | **3** | AI-14 and AI-16 match the code, and `ARTICLE30.md` rows 5b and 13e are right. **The reading step of AI-15 cannot work:** `admin_guard` (062) needs a signed-in admin with a second factor, so the SQL editor answers `{"error":"forbidden"}` and `ai-quality.mjs` stops. **`ROADMAP.md` claims too much:** "every booking code, date and amount is checked against the document". A PDF or photo is not checked, as `docs/HANDBOOK.md` says. |

## Checks run
- `node --test` one file at a time, all green: bookingGround 11, askLimits 9, askRelease 5, aiQuality 6, evalAlert 5, pagesAuth 3, flags 5, aiGuard 66, askGenerate 15, goldenBooking 24, functionGuards 11, aiEvents 15.
- `node scripts/ai/test_import_logic.mjs`: all passed. `node scripts/ai/test_edge_exec.mjs`: 157 of 157 passed.
- `python -I infra/hetzner/cron/schedule.py --check --no-state`: exit 0.
- Own probes in a temp folder: phone shapes old against new, prompt leak windows, dates and amounts, limits, bot check order, 20,000 streams, alert histories.
- Not run: Postgres, the weekly script itself, build, browser, full CI.

## Required fixes
1. **Phone mask** (`supabase/functions/_shared/aiGuard.mjs`, copy to `continent-app/functions/_lib/aiGuard.js`, raise `GUARD_VERSION`).
   - `NOT_DATE` must match a real date only, after a space, with nothing going on behind it: `(?!(?<= )(?:0?[1-9]|[12]\d|3[01])[./-](?:0?[1-9]|1[0-2])[./-](?:20\d{2}|\d{2})(?![./-]?\d))`
   - Keep the look-behinds for the `00` form only. The `+` form gets just `(?<!\d)`.
   - Allow `00[ .-]?`.
   - Tried: 24 of 24 references kept, 25 of 25 numbers masked, 16 of 16 of the lost shapes masked (one of them new), 0 dev documents changed. Add those shapes to `MASK` in `tests/bookingGround.test.mjs`.
2. **Alert on a lost result** (`continent-app/scripts/eval/alert.mjs`, `judgeHistory`).
   - Ring when an eval is `skipped` now and its last run before had a number.
   - Ring when `cases.n` falls under half of the run before.
   - Ring when an eval without a gate goes to `error`.
   - Add the three cases to `tests/evalAlert.test.mjs`, and change the header line about skipped evals.
3. **Memory on the box.** Measure the peak of the full command once and write it down. Set `MemoryMax=` (for example 2G, above the measured peak) and `OOMPolicy=continue` in `infra/hetzner/cron/carta-evals.service`, so `/fail` is still sent after a kill. In `evals_weekly.sh:25` source `load-env.sh` instead of the env file.
4. **Bot check** (`continent-app/functions/api/ask/answer.js`). Send `checked.setCookie` on every refusal after line 139 (`visitor`, `guests`, `cap` and model errors). In `generate.js` drop `x-bot-check` from the retry that carries the account token, since the cookie now does that work. Test the order `check`, `guests`, account with a token that works once.
5. **Half sentences.**
   - `generate.js`: set `torn = true` when the server stream ends without `event: done`, or when `done` carries `cut: true`.
   - `answer.js`: send `cut: true` and do not cache when the model stopped on its token limit (`finish_reason: "length"`, or output tokens at `MAX_ANSWER_TOKENS`). Do the same for the on-device model.
   - Test both cases with the flag old and new.
6. **Date ranges** (`supabase/functions/parse-booking/ground.mjs`, `printedDates`). Read the first day of a range that shares its month and year: `-`, `to`, `until`, `bis`, `t/m`, `tot`, `au`, `al`, with an optional dot, `le` or `el`. Add the five shapes of line 1 to the test. In `currencyStands` also accept a lower-case code beside a number (`eur 100` and `100 gbp` are cleared today).
7. **AI-15** (`docs/owner/ai.md`, and the header of `scripts/eval/ai-quality.mjs`). Replace the reading step with a query that works in the SQL editor: `select jsonb_build_object('rows', jsonb_agg(s)) from (select date_trunc('week', day)::date as week, feature, prompt_version as version, metric, sum(n) as n from public.ai_quality_counts group by 1, 2, 3, 4) s;`
8. **`ROADMAP.md`, E3 row.** Say "for pasted text and links; a PDF or photo is not checked".

## Optional improvements
- Look at the shared Neuron count before booking the visitor: each refused guest at the ceiling now costs 2 KV writes (50 refusals, 100 writes).
- `docs/logic/ask.md` ASK-028: say that an account counts apart from its address, so one person can get 40.
- Migration 091: five made-up versions sent just after midnight lock the real one out for the day. Allow only the versions the app knows.
- `ARTICLE30.md`: the ePrivacy note covers rows 13 to 13d; add 13e.
- `tests/pagesAuth.test.mjs` lines 4 to 6 still say that no Pages Function reads a user token.
- `carta-logrotate`: add `evals.log`.

## Drift from the decision
There is no `decision.md` for these waves; I compared with the briefs.
- `w2/brief.md`: "Pass holders never" cut fails with the bot check on (fix 4).
- `w2/brief.md`: "25 of 25 real phone numbers still masked" holds only for numbers with spaces (fix 1).
- `w3/brief.md` asks for cost per good answer. `ai-quality.mjs` does not print it, and the docs do not say why.
