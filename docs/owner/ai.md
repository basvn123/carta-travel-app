# Owner steps: Viantra's AI (Gemini, Workers AI, Ask)

Everything about Viantra's AI that only the owner can do: live facts, dashboard checks, keys, labels, live runs, deploys and SQL pastes. Plan: `.work/2026-11-17-ai-north-star/decision.md` (approved 2026-11-17) and the baseline `.work/2026-11-17-gemini-rag/decision.md` S0 to S8; record `docs/decisions/0020-ai-cheapest-layer-first.md`. When a step is done, delete it here and write the answer where the step says (`docs/decisions/0003-open-items-owner-steps-and-roadmap.md`).

## What is known (lane 0 facts, public web, checked 2026-11-17)
Full table with sources: `.work/2026-11-17-ai-north-star/lane0-facts.md` (H = vendor page quoted, M = indirect, L = not found).
- **Workers AI and the EU:** no EU-only inference (Regional Services not supported, H). Cloudflare does not train on Workers AI content and does not keep inputs or outputs after the request (H). The Cloudflare DPA covers "all cloud-based solutions" without naming Workers AI (M). The owner rule T1135-d asks for a DPA, not EU residency.
- **Gemini API and the EU:** not EU-pinned (data "cached in any country", H). EEA travellers may only be served from Paid Services, a Cloud project with billing (H). Vertex `eu` is the only documented EU route (M).
- **Prices:** Workers Paid USD 5 a month (H); Workers AI 10,000 Neurons a day free, then USD 0.011 per 1,000 (H); Gemini 3.5 Flash-Lite USD 0.30 in, 2.50 out (thinking included), 0.03 cached per million (H). 3.1 Flash-Lite and 3.6 Flash prices in `continent-app/config/ai_models.json` `prices` are E-R3 figures marked `verified: false`.
- **Thinking:** `thinking_level` in `generation_config`, values lowercase; 3.5 and 3.1 Flash-Lite and 3.6 Flash accept `minimal` (H). The REST spelling `thinkingConfig.thinkingLevel` was not shown on the page (M): step AI-3 confirms it.
- **Turnstile:** free plan, unlimited verifications, 20 widgets (H); cookie and storage names NOT found (L): step AI-5.
- **AI Gateway:** caching and rate limiting free (H); whether a cache hit uses Neurons is not stated (M).
- **`-latest` aliases:** what `gemini-flash-latest` and `gemini-flash-lite-latest` point to is not published (L). Since wave 1 of the ai fix program no live chain uses them, so this only matters for the `trips` batch job and `GEMINI_MODEL` overrides.

## What wave 1 changed (2026-11-19, branch `p15-fix-ai`)
Live chains pinned to `gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite`, with thinking `minimal` on plan-day, suggest-city and parse-booking; the batch chain the same (the `trips` job keeps its chain until step AI-9). Telemetry records thinking, cached and grounded counts and prices them from one table in `ai_models.json`. Cache hits no longer spend `AI_GLOBAL_DAILY_CAP`; a per-user daily limit (20 plans, 10 grounded, the same for every tier) comes first; the shared ceiling then refuses free accounts only, never a Pass holder. Funnel steps `ask_answer` and `ask_to_plan` added. None of it is live until steps AI-1 and AI-2.

## Steps

1. **AI-1 · Apply migration 088** (wave 1; needs nothing else). Opens: telemetry columns, the capacity rule, the two Ask funnel steps. Paste `supabase/migrations/088_ai_hygiene.sql` in the SQL editor, or:
   ```
   supabase db query --linked -f supabase/migrations/088_ai_hygiene.sql
   ```
   Check: `select count(*) from pg_proc where proname = 'ai_consume_v2';` answers 1. Undo: `supabase/migrations/088_ai_hygiene_down.sql` (deletes the Ask funnel counts and any `day_cap` rows; says so in its header). Proven on a throwaway Postgres 18: `PGPORT=<port> PGUSER=postgres node continent-app/scripts/ai/test_ai_capacity.mjs` (37 checks).

2. **AI-2 · Deploy the changed Edge Functions** (after AI-1; the order is safe either way, the functions fall back to the old RPC and the old event row). Opens: pinned chains, thinking minimal, the capacity rule, truthful telemetry.
   ```
   supabase functions deploy plan-day
   supabase functions deploy suggest-city
   supabase functions deploy parse-booking
   ```
   Ask's Pages Function ships with the site (`node scripts/ship.mjs --live`, owner only). Check after a day: `select feature, model, thinking, count(*), sum(tokens_thought) from ai_model_events where kind = 'call' and created_at > now() - interval '1 day' group by 1, 2, 3;`. No row should name a `-latest` model.

3. **AI-3 · Confirm the thinking field with one live call** (S1; lane0 fact 5a). Opens: rubric line "thinking minimal" moves from coded to proven.
   ```
   curl -s -H "x-goog-api-key: $GEMINI_API_KEY" -H "Content-Type: application/json" "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent" -d '{"contents":[{"role":"user","parts":[{"text":"Say ok"}]}],"generationConfig":{"thinkingConfig":{"thinkingLevel":"minimal"}}}' | head -c 600
   ```
   A 200 with `usageMetadata` means the field is right: set `"verified": true` in `ai_models.json` `thinking`. A 400 naming the field: the code already retries without it and the events say `thinking = rejected`; tell a session the error text so it can fix the spelling.

4. **AI-4 · S0 facts (one hour).** Opens: every cost figure quoted outside the research runs (north-star 9.4).
   - The live `AI_GLOBAL_DAILY_CAP`: `supabase secrets list | grep AI_GLOBAL_DAILY_CAP` (absent means the config default, 200).
   - Ask's Neuron use: Cloudflare dashboard, Workers AI, Analytics, last 30 days; and the admin panel's Ask answers per day.
   - The alias targets, one call each:
     ```
     curl -s -H "x-goog-api-key: $GEMINI_API_KEY" https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest
     curl -s -H "x-goog-api-key: $GEMINI_API_KEY" https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest
     ```
   - The Gemini key is on a billed project (Paid Services, required for EEA travellers): `gcloud billing projects describe <PROJECT_ID>` shows `billingEnabled: true`.
   - The prices marked `verified: false` in `ai_models.json` `prices` (3.1 Flash-Lite, 3.6 Flash) against https://aistudio.google.com/docs/pricing, and the Workers Paid fee at https://developers.cloudflare.com/workers/platform/pricing/.
   Write the answers under this step; a session copies them into `ai_models.json` and reruns `node continent-app/scripts/ai/gen_ai_config.mjs`.

5. **AI-5 · Turnstile cookie names** (lane 6, the cookie page). Open the site with Turnstile on a preview, DevTools, Application, Cookies and Local Storage, and list every name Turnstile sets (or read the Turnstile Privacy Addendum). Opens: the cookie page row and lane 6 (A6).

6. **AI-6 · Cloudflare DPA acceptance (T1135-d).** Cloudflare dashboard, Manage Account, Configurations or Legal: confirm the Customer DPA is accepted for the account. Opens lanes 11 (Change this day) and 14 (trip-aware Ask) with the PII scrubber on. If you want EU-only processing instead, say so: those two lanes then use Gemini on Vertex `eu`.

7. **AI-7 · The 200 judge labels** (lane 2, about 3.5 hours; 200 more after launch). The labelling tool comes with wave 2 (A2); its exact command will be written here. Opens: the judge calibration (kappa lower bound) and every gate that leans on a judge.

8. **AI-8 · Key-backed recorded runs** (lanes 2, 3, 13). With `GEMINI_API_KEY` in `supabase/.env.local`, serve plan-day locally and record the eval cases (the header of `record.mjs` has the full recipe):
   ```
   supabase start
   supabase functions serve plan-day --env-file supabase/.env.local
   cd continent-app
   SUPABASE_ANON_KEY=<local anon key> CARTA_JWT=<local user token> node scripts/eval/plan-day/record.mjs --provider gemini --out ../evals/plans/gemini-3.5-flash-lite.json
   node scripts/eval/run.mjs plan-day --plans ../evals/plans/gemini-3.5-flash-lite.json
   ```
   Opens: E-plan and the model swap (A13). Waves 2 and later add the suggest-city and parse-booking recorders here.

9. **AI-9 · The `trips` batch job on Flash-Lite.** Run its golden set on the new chain before it moves (paid, about 40 calls, key needed): `python Trips/carta-unified/carta-unified/pipeline/golden_set.py run --live --model gemini-3.5-flash-lite --model gemini-3.1-flash-lite`, then `golden_set.py diff <run>`. When it passes, a session sets `TRIPS_CHAIN` and `generate_trip.py` `MODEL_CHAIN` to the batch chain.

10. **AI-10 · Capacity triggers** (`ai_models.json` `capacity.triggers`, checked by `aiCapacity.capacityTriggers`):
    - `gemini-free-cut`: `ai_cap_events` rows with reason `global_cap` on 3 of any 7 days. Then raise the ceiling: `supabase secrets set AI_GLOBAL_DAILY_CAP=<n>` after checking the Google Cloud budget alert.
    - `ask-workers-paid`: the 450-a-day Ask warning on 5 of any 7 days. Then turn on Workers Paid (USD 5 a month; confirm the fee first, AI-4) and raise Ask's 9,000-Neuron cap in step.


11. **AI-11 · Verify the any-question labels (G2; about 1 hour).** Opens: the baseline of the any-question eval (`evals/any-question/set.json`, 326 cases) moves from drafted to checked, and gives the kappa between the draft and you. Every case was written and labelled by a Claude Code session offline (`label: "draft"`); a draft is not a fact until you have read a sample.
   1. Make the sample sheet (50 cases, seeded, the same 50 each time): `node continent-app/scripts/eval/any-question-sheet.mjs --out any-question-sample.csv`. One row per case: the question, the language, the previous place for a follow-up, what the draft says a good answer is (`draft_kind`, and the places, country and months it expects), and empty columns `owner_kind` and `note`.
   2. For each row read the question and decide what kind of answer a good Ask answer is: `figure` (a number or table), `places` (a list of places), `note` (a cited note), `door` (a link into the app, a plan, a flight search), `decline-nearest` (Viantra says it does not cover it and offers the nearest covered thing) or `refuse`. Leave `owner_kind` empty when you agree with `draft_kind`; write your kind when you do not, and in `note` what is wrong (places, country, months too). Judge the question, not what Viantra answers today.
   3. Score it: `node continent-app/scripts/eval/any-question-sheet.mjs --score any-question-sample.csv`. It prints the share of rows you left as drafted and Cohen's kappa between the draft kind and yours, with the 95% interval. Write that line into the Owner notes of this file. A kappa lower bound of at least 0.6 means the drafts can be trusted for the other cases; below that, a session redrafts the types where you disagreed and you read 50 more.
   Check: the score line says n 50. Undo: nothing to undo, the sheet is a separate file; set.json changes only when a session applies your notes (and then flips `label` to `verified` on the rows you read).

12. **AI-12 · E-verify live run (wave 4, A3; status OPEN, not passed).** Opens: turning the cited-note rules on for travellers, that is `ASK_CITED_NOTES_LIVE` from false to true in `continent-app/src/lib/ask/verify.js`, and later the figure-free switch (L3). Today the rules are built and gated, but a shipped answer is still checked by the older whole-pack rules: `writeAnswer` in `continent-app/src/lib/ask/generate.js` passes that constant, and the tests and the `plant` gate always run the strict rules. Not measured yet: how many good written answers the strict rules withdraw ("answer kept, at least one sentence") and judged task success, because no recorded written Ask answers exist in the repo. Plan: about 470 answers (decision 7.1, q 0.15, margin 5 points; read q, the share of pairs that differ, off the first 100), never below 200. All commands run from the repo root. No step was run against a real model yet; step 2 and 3 were tried on a stub.
   1. Serve Ask locally, on the prompt and model travellers get:
      ```
      cd continent-app && FAST_OUT=../.fastbuild node node_modules/vite/bin/vite.js build --config ../scripts/vite.fast.mjs
      npx wrangler login
      npx wrangler pages dev ../.fastbuild --port 8799
      ```
      The key: none goes on the command line. Ask runs on Workers AI through the `AI` binding of `continent-app/wrangler.toml`, so the `wrangler login` on your Cloudflare account is the key. It stays in the free 10,000 Neurons a day (about 15 a question); the Function stops at 9,000. Only to measure Gemini instead: put `AI_ASK_PROVIDER=gemini` and `GEMINI_API_KEY=<your key>` in `continent-app/.dev.vars` (gitignored), which is a paid run. Use the local server, not a preview: a preview lets one address ask 8 a minute. After a prompt change, delete `continent-app/.wrangler/state` first, or cached answers of the old prompt come back (`"cached": true` in the file).
   2. Record, in two runs on two days to stay inside the free Neurons (257 and 326 questions; one with no matching places is not asked):
      ```
      node continent-app/scripts/ask-eval-live.mjs --endpoint http://localhost:8799 --set continent-app/tests/fixtures/ask-golden.json,continent-app/tests/fixtures/ask-heldout.json,continent-app/scripts/eval/ask-set.json --out .work/<run>/ask-live-1.json
      node continent-app/scripts/ask-eval-live.mjs --endpoint http://localhost:8799 --set evals/any-question/set.json --out .work/<run>/ask-live-2.json
      ```
      Each file keeps the answers with the notes they were given. It is written at the end, so let a run finish.
   3. Replay both verifiers on the recorded answers, offline and free:
      ```
      node continent-app/scripts/eval/planted/keep.mjs --answers .work/<run>/ask-live-1.json,.work/<run>/ask-live-2.json .work/<run>/keep-live.json
      ```
      It prints the paired test, the result per language and which rule drops what, and exits 0 only on `AI-12 keep share: pass`: at least 200 answers, lower bound of the paired difference above minus 5 points, no language wholly below 0. `keep-live.json` lists every sentence only the strict rules drop.
   4. **The second half, the grounding, takes labels.** The rules stay off until both halves pass, whatever step 3 says. Grounding at 0.9985 needs about 2,560 claims without one miss (with 2,000 clean claims the 95% bound is 0.9981). A live sheet can be read back since 2026-12-24: make it with `node continent-app/scripts/eval/golden/ask/claims.mjs --answers <file> --out evals/golden/ask/claims-live-1.json`, fill it, then `node continent-app/scripts/eval/golden/ask/claims.mjs --apply evals/golden/ask/sheets/<sheet>.csv` writes into that same file and prints the faithful share with its 95% bound. Use another `--out` for each run; a file with labels is never overwritten. More: `docs/owner/golden-labels.md`, "Re-run the claims on live model answers".
   When both pass, a session flips the constant, with its test in `continent-app/tests/askVerify.test.mjs`. If it fails, change the prompt so the model cites the note it quotes (v3 already asks it to name a place only next to a note that names it); never loosen the verifier. Stand-in result (not the answer): a model that names the place while citing a row that never names it is dropped almost always (see `.work/2026-11-19-fix-ai-w4/results.md`).


13. **AI-13 · Read questions with the small Gemini model, as a free test (E1; status RUNNING: 464 of 1,050 answers with version 2 of the prompt on 2026-12-25; next, dev-b with version 3).** Opens: the choice whether Ask reads a question with rules, with closed fields from Gemini 3.5 Flash-Lite, or with rules first and the fields when they are unsure (flag `ask-read`, now `old`). What is measured so far came from Gemini in a browser, not from this model, and says nothing about its speed or price. The test costs nothing: it runs on Google's free tier, with a key of a project without billing. 1,050 made-up test questions in three files (327, 327 and 396), 8 a minute: about 41, 41 and 50 minutes, over more days when the day limit is lower.
   - The free tier can never serve the live site. Google's terms (effective 2026-03-23) ask for the paid services for users in the EEA, Switzerland and the UK. Free questions may also be used by Google, so only our own made-up questions go; they hold no mail address, phone number, link or name of a person. Live would cost about USD 0.98 per 1,000 questions, from prepaid credit.
   1. Make a new key: `aistudio.google.com/apikey`, "Create API key", in a NEW project where billing is not set up. Do not use the key of the live site. The key's row must say "Free tier" (or "Set up billing"). How many calls a day this project gets per model: `aistudio.google.com/rate-limit`.
   2. Open PowerShell. The key is typed at a prompt that shows nothing; it lives in this one window, and the script writes it nowhere:
      ```
      cd C:/Users/Gebruiker/Documents/Portfolio/wt/fix-ai4/continent-app
      $s = Read-Host "Gemini key (free project)" -AsSecureString
      $env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
      ```
   3. The run of 2026-12-26, after 9:00. Without `--yes` a command prints how many calls are left and sends nothing:
      ```
      node scripts/eval/ask-reader.mjs --record dev-b --free --out ../.work/2026-11-19-fix-ai4/free3-dev-b.jsonl --yes
      ```
      396 calls, about 50 minutes, all with version 3 of the prompt (`prompts/ask-read/v3.md`). A file holds one version and one model, so version 3 has a new file name; the files of version 2 (`free-blind-c.jsonl` 318 of 327, `free-blind-b.jsonl` 144 of 327) stay as they are.
      A minute limit is waited out. A day limit (about 500 answers for each model) ends the run with the words "DAY LIMIT", how many are done and what to do, and exit code 3; five failures in a row end it with "STOPPED" and exit code 2. So a script that starts several runs stops at any code but 0. Nothing is lost in either case: the same command goes on where it was. `--rpm 4` is slower, if the limits page shows a lower number a minute. The last line says what went wrong with calls that gave no answer, by kind.
   4. Close the key: `Remove-Item Env:GEMINI_API_KEY; Remove-Variable s`, then close the window. When the test is over, delete the key on the page of step 1.
   5. Score, offline and free. `CARTA_PUBLIC` points at a checkout with the catalogue:
      ```
      $env:CARTA_PUBLIC = "C:/Users/Gebruiker/Documents/Portfolio/Travel App/continent-app/public"
      node scripts/eval/ask-reader.mjs --replay ../.work/2026-11-19-fix-ai4/free3-dev-b.jsonl
      ```
      The first line says how many of the questions were asked. Then the four ways: how many right with the 95% interval, per language, wrong without a hedge, milliseconds and the paid price per 1,000 questions. The files hold ids and fields, no question.
   - A second model of the price list: `--model gemini-3.1-flash-lite` and another `--out` file; one file never mixes two models. `gemini-3.6-flash` can be asked the same way and has a day limit of its own; its paid price doubles on 2027-01-01, and the price list counts with the price from that day. The harmful test questions are left out.
   - These three sets were scored before and then opened, so their numbers compare the ways; they are no proof on new questions.
   Before the flag may leave `old`: the privacy page, the Ask lines of the AI page (`aiPage.askDoes`, `aiPage.askModel`) and `docs/legal/ARTICLE30.md` row 5b must say that the question and the last place's name go to Google Gemini. Undo: delete the `.jsonl` files; nothing in the app changes.

14. **AI-14 · Keep one visitor from using up Ask (a6, ROADMAP E3; about 25 minutes).** The day limits work without this step, but the count per visitor then lives in one server's memory only. Parts A and B are safe to do right after the deploy, and do nothing until the flag `ask-share` is `new`; part C shows a new thing to travellers.
   First, your yes on one sentence for the privacy page, after "with no account attached" (`continent-app/src/components/PrivacyPolicy.jsx`): "To share the answers fairly we count how many each visitor gets in a day, with a coded form of the network address that we cannot read back and that is deleted after two days. If you are signed in and the guest answers are used up, we check your account to give you your own share." A session puts it in, in the same commit that sets `ask-share` to `new` in `continent-app/config/flags.json`. While the flag is `old` no sign-in goes along to Ask and nobody is counted per visitor.
   A. The count per visitor (5 minutes). In `continent-app/`: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`, then `npx wrangler pages secret put ASK_VISITOR_SECRET --project-name <the Pages project>` and paste it. Keep it nowhere else: a new one only starts the day's counts again.
   B. Signed-in travellers past the guest share (2 minutes). Set the variables `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the public anon key, never the service key) on the same Pages project. Without them everybody counts as a guest.
      Check A and B: ask 21 different new questions within a day on the live site, signed out and slower than 8 a minute. The 21st keeps its facts answer and gets no written text; signed in it is written again.
   C. The bot check (optional; only when a script really uses up the answers).
      1. Cloudflare dashboard, Turnstile, add a widget: mode Managed, your live hostname. Copy the site key and the secret.
      2. Secrets on the Pages project: `TURNSTILE_SECRET` (from step 1) and `ASK_COOKIE_SECRET` (a random one as in part A). Build variable: `VITE_TURNSTILE_SITE_KEY`.
      3. `continent-app/public/_headers` is a protected file, so this line is yours: allow `https://challenges.cloudflare.com` in `script-src` and in `frame-src` of the `/*` policy.
      4. Add the cookie `vt_ask` (strictly necessary, 30 minutes, "shows that a bot check was passed") to the cookie part of the privacy page in six languages before it is switched on. A session can write it: it is not on the page today, because the cookie does not exist yet.
      5. A session sets `ask-bot-check` to `new` in `continent-app/config/flags.json`; then deploy.
      Check: a normal question is answered without a puzzle; `curl -X POST https://<live site>/api/ask/answer` with a valid body and no token gives `403`.
   Undo: set the flag back to `old`, or delete the secret `TURNSTILE_SECRET`; for A, delete `ASK_VISITOR_SECRET`.

15. **AI-15 · Apply migration 091, the AI quality counts (a7; about 5 minutes).** Opens: how many Ask answers are kept, taken back or used up, and how many day plans and bookings came back broken, per week. Counts only: no question, answer or person. The app and the functions work without it. The counts of the three functions start by themselves once 091 is applied and the functions are deployed. Ask itself counts only once the flag `ask-counts` is `new` in `continent-app/config/flags.json`; until then it sends nothing.
   1. Paste `supabase/migrations/091_ai_quality_counts.sql` in the SQL editor, or:
      ```
      supabase db query --linked -f supabase/migrations/091_ai_quality_counts.sql
      ```
   2. Deploy the three functions after it, so they count too: `supabase functions deploy plan-day`, `suggest-city`, `parse-booking`.
   3. After your yes a session sets `ask-counts` to `new` and you deploy the site.
   Check: ask one question on the live site, then `select * from public.ai_quality_counts;` shows a row for `ask`. Read it any week: run this in the SQL editor and save the cell itself as `rows.json` ("Copy as JSON" works too) (the function `admin_ai_quality_weekly` is for a signed-in admin with a second factor; the editor gets `forbidden` from it):
      ```
      select jsonb_build_object('rows', jsonb_agg(s)) from (select date_trunc('week', day)::date as week, feature, prompt_version as version, metric, sum(n) as n from public.ai_quality_counts group by 1, 2, 3, 4) s;
      ```
      Then `cd continent-app && node scripts/eval/ai-quality.mjs rows.json`. Undo: `supabase/migrations/091_ai_quality_counts_down.sql` (the counts are lost, nothing else). Tested on a throwaway Postgres 18, up, down and up again: `PGPORT=<port> PGUSER=postgres node continent-app/scripts/ai/test_ai_quality_counts.mjs` (14 checks).

16. **AI-16 · Switch on the weekly quality run on the box (t3; about 10 minutes, once this is on `main`).** Every Thursday at 05:00 the box runs all offline evals and golden sets and rings when a number got worse. It calls no model and costs nothing.
   1. healthchecks.io (where the pipeline's own check lives): add a check "Viantra quality", period 7 days, grace 1 day. Copy its ping address.
   2. On the box: `nano ~/.config/carta/env`, add `CARTA_EVAL_HEARTBEAT_URL=<that address>`.
   3. On the box, bring the code up to date outside a pipeline run, look, then install:
      ```
      git -C /home/carta/carta fetch -q --depth 1 origin main && git -C /home/carta/carta reset -q --hard FETCH_HEAD
      sudo bash /home/carta/carta/infra/hetzner/cron/install.sh --dry-run
      sudo bash /home/carta/carta/infra/hetzner/cron/install.sh
      ```
      This installs every unit again and restarts the late sweep and the late fill, which go on where they were.
   4. First run now: `sudo systemctl start --no-block carta-evals.service`, follow it with `tail -f ~/logs/evals.log`.
   Check: the log ends with `alert.mjs exit 0` or a list of lines that start with `LOOK`, and `rclone ls r2:carta/status/evals` shows `history.jsonl`. The first run will name `data-quality` as long as the bed prices are not refilled. Not tried on the box: if the `injection` eval breaks there, install pytest in the box's Python (`~/venv/bin/pip install pytest`). Undo: `sudo systemctl disable --now carta-evals.timer`.

17. **AI-17 · Reported answers become test cases (t6, ROADMAP F8; about 10 minutes).** Opens: the text of a report is deleted after 30 days instead of 180, and questions whose traveller ticked "may keep my question as a test question" come back every week as drafts. Wants your yes on one new tick box in the report form (before and after: `.work/2026-11-19-fix-ai4/preview/report-before.png` and `report-after.png`, not in git).
   **Not agreed yet (2026-12-26).** What migration 090 does, so that you can say yes or no:
      - It empties the question, answer and note of every report older than 30 days, at once and from then on. Today they stay 180 days. This cannot be brought back; read the old reports first if you want them.
      - It gives a report three new fields: which places the answer showed, whether the traveller ticked "may keep my question as a test question", and when the text was emptied.
      - It adds one export for the weekly run on the box, closed to visitors and to signed-in travellers.
      - It changes nothing a traveller sees. The privacy page and the AI page go on saying what is true today (180 days) until the flag in step 2 is set.
   1. Apply the migration, before the flag. The app of today goes on working with it:
      ```
      supabase db query --linked -f supabase/migrations/090_ai_reports_keep.sql
      ```
      Check: `select count(*) from pg_proc where proname = 'ai_report';` answers 1.
   2. After your yes a session sets `ask-report-keep` to `new` in `continent-app/config/flags.json`, sets the date of the privacy page (`UPDATED` in `PrivacyPolicy.jsx`) and deploys. The flag itself changes "180 days" to "30 days" on the AI page and the privacy page, in six languages (`aiReport.what30`, `aiPage.wrongP30`). Check: report an answer on the live site with the box ticked, then `select keep, place_ids from public.ai_reports order by id desc limit 1;` shows `t` and the places.
   3. The weekly run on the box (AI-16) then writes the drafts to `~/report-inbox/`. By hand, from a machine with the two keys of the box: `node continent-app/scripts/eval/golden/export-reports.mjs --out <folder>`. A session finds the right answer with a source and moves the row to `evals/golden/ask/set.json`; the check refuses it in the held-out set.
   Undo: set the flag to `old` and deploy, then `supabase/migrations/090_ai_reports_keep_down.sql` (text that was already deleted does not come back). Tested on a throwaway Postgres 18, up, down and up again: `PGPORT=<port> PGUSER=postgres node continent-app/scripts/ai/test_ai_reports_keep.mjs` (17 checks).

18. **AI-18 · May a question about someone's own trip be kept in their chat history? (E1; one answer, no work).** Ask can now answer from the traveller's own trip ("when does my train leave?"). It is built and off (flag `ask-trip`). A signed-in traveller's chats are kept in `ask_chats`, so a question like that, with a hotel or a train in it, would be kept too. Choose:
   - **No, not kept** (what I would do): the turn is shown and gone when the page closes. Nothing changes in the privacy page.
   - **Yes, kept like any other question**: the traveller finds it back. The privacy page and `docs/legal/ARTICLE30.md` then have to say that trip details are in the chat history.
   Until you answer, a session that switches the flags on must take the first.
