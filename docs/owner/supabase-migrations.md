# Owner procedure: Supabase: migrations, Edge Functions and secrets (ROADMAP A3, C4)

Project Carta, `ntssxktaduxzpsmejwyv` only (never Horizon-App or the inactive project). When a step is done, delete it here (`docs/decisions/0003-open-items-owner-steps-and-roadmap.md`).

## State on 2026-11-12 (owner sweep, supabase lane)

- **Live:** migrations 001 to 078 (there is no 068).
- **Deployed:** all ten Edge Functions from `main` as of 2026-11-12. These five run without the JWT check: stripe-webhook, notify, price-alerts, waitlist, upload-scan. Each was smoke-tested.
  - The AI trio answers 401 without a signed-in user.
  - Without their provider keys, the others answer "not configured" and send nothing: billing (removed from the code by round 2; deleted with the next deploy, step 1), checkout, stripe-webhook, notify, price-alerts, waitlist, upload-scan.
- **Secrets set:** the Supabase defaults, `GEMINI_API_KEY` and `AI_ENABLE_CITY_GROUNDING`. No Stripe or Resend key. No shared secret for notify, upload-scan, waitlist or price alerts.
- **Vault:** empty. So 060's reminder job and 061's upload scan are not scheduled.
- **Checked live:** every SECURITY DEFINER function in `public` pins its `search_path` (121 of 121).

The sweep could not apply migrations or write secrets: the session's permission guard refuses production DB and secret-store writes. So step 1 is one run for whoever holds that permission, a Claude session the owner allows or the owner.

- **Applied 2026-11-12 by the orchestrator (owner sweep):** migrations 063 to 075, one at a time, no error; `carta_privacy_retention`, `carta_ai_events_prune` and `carta_ai_reports_prune` are scheduled. A JSON copy of the tables 069 prunes was taken first (local only, `.work/2026-11-12-owner-sweep/db-backup-before-069/`). The app was shipped the same evening, so 064 and the admin page match.
- **Applied 2026-11-24 by a Claude session the owner allowed:** migrations 076 (followed prices), 077 (Reiskas splits) and 078 (kringen), in order, no error. Checked live: the `watch` kind, the three split columns, five circle tables with RLS on, 18 policies, the four circle functions pin `search_path`, anon cannot read them.
- **Step 1 below is one command:** `python -I .work/2026-11-12-owner-sweep/set_shared_secrets.py` makes the four values, sets them, fills Vault and runs only the cron blocks of 060 and 061; it prints no secret. The session permission check refused to run it for Claude.

## Steps

1. **Shared secrets and the two cron jobs (rows T985-a, T1070-a step 5, T944-b part, T1110-b part, T1205-b part).**
   - Make four random values with `openssl rand -hex 32`. Keep them in the password manager, never in chat or git.
   - Set them:
     ```
     supabase secrets set NOTIFY_SECRET=<a> UPLOADS_SCAN_SECRET=<b> WAITLIST_SECRET=<c> PRICE_ALERTS_LINK_SECRET=<d>
     supabase db query --linked "select vault.create_secret('https://ntssxktaduxzpsmejwyv.supabase.co/functions/v1/notify','notify_url'); select vault.create_secret('<a>','notify_secret'); select vault.create_secret('https://ntssxktaduxzpsmejwyv.supabase.co/functions/v1/upload-scan','uploads_scan_url'); select vault.create_secret('<b>','uploads_scan_secret');"
     awk '/^do \$cron\$/,/^\$cron\$;/' supabase/migrations/060_email_prefs.sql > /tmp/cron060.sql && supabase db query --linked -f /tmp/cron060.sql
     awk '/^do \$cron\$/,/^\$cron\$;/' supabase/migrations/061_user_uploads.sql > /tmp/cron061.sql && supabase db query --linked -f /tmp/cron061.sql
     ```
     Run only these schedule blocks, **never the whole of 060 or 061 again**. 061 re-creates the upload read policy without the MFA check that 062 added, and later migrations changed functions that 060 also defines.
   - Check:
     ```
     supabase db query --linked "select jobname, schedule from cron.job where jobname in ('carta_notify_reminders','carta_uploads_scan')"
     ```
     It answers two rows: `41 7 * * *`, and the upload scan every 15 minutes.
   - `PRICE_ALERTS_BOX_SECRET` is a fifth value. It goes into Supabase and onto the box at the same time, with `PRICE_ALERTS_URL`. See `supabase/functions/price-alerts/README.md`.
2. **Resend: switch on Carta's mail (rows T944-b, T1110-b, T1205-b).** This needs the Resend login.
   - In Resend, under Domains, check that `carta-europetravel.com` is Verified. Auth already sends through `smtp.resend.com`, so it probably is.
   - Under API keys, create a key with sending access.
   - Set it with the senders:
     ```
     supabase secrets set RESEND_API_KEY=<key> NOTIFY_FROM="Carta <trips@carta-europetravel.com>" WAITLIST_FROM="Carta <hello@carta-europetravel.com>" PRICE_ALERTS_FROM="Carta <alerts@carta-europetravel.com>"
     ```
   - Price alerts stay off until `supabase secrets set PRICE_ALERTS_ENABLED=1`. Set it once the box has its secret.
   - Check: `curl -s -X POST https://ntssxktaduxzpsmejwyv.supabase.co/functions/v1/waitlist -H 'Content-Type: application/json' -d '{}'` no longer answers `"code":"unavailable"`.
3. **Signed-in walks on the live site (rows T823-a, T281-b, T326-c).** They need a real account and inbox.
   - **T823-a:** On a test account (not the owner's), use "Let Carta plan them" once. A 7-day trip spends up to 7 AI plans.
   - **T281-b:** As admin, take a test guide down with a statement of reasons. Reverse it.
   - **T326-c:** Send one real content report. Then run the next query and check the row exists. Press Open in Content on it.
     ```
     supabase db query --linked "select source_header, created_at from public.content_reports order by created_at desc limit 1"
     ```
     `source_header` must be `cf-connecting-ip`. That also closes T068-c.

4. **Migration 088 and the three AI Edge Functions (ai fix program wave 1; written 2026-11-19, applied 2026-12-24).** On 2026-12-25 the live project has 001 to 078, 080 to 089, 092, 094 and 095 (there is no 090 or 091 yet); 079 and 093 are open. 079 stays separate, because nothing in the app needs it yet and its privacy line (K1-079-e) comes first. Neither needs the other.
   Before: `main` holds 088, and you are in the main checkout. Note the time, so the check below can tell old rows from new. Apply the migration, then deploy the functions:
   ```
   supabase db query --linked -f supabase/migrations/088_ai_hygiene.sql
   supabase functions deploy plan-day
   supabase functions deploy suggest-city
   supabase functions deploy parse-booking
   ```
   Until then the app and the functions work without it: `consume` falls back to `ai_consume` when `ai_consume_v2` is missing, a call event is written without the four new columns, and the two Ask funnel steps are not counted. The file has no transaction of its own; every statement can run twice, so after an error halfway, repair the cause and run it again.
   Check:
   ```
   supabase db query --linked "select (select count(*) from pg_proc where proname = 'ai_consume_v2') as fn, (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'ai_model_events' and column_name in ('tokens_thought','tokens_cached','grounded_queries','thinking')) as event_columns, has_function_privilege('anon', 'public.ai_consume_v2(uuid,text,integer,integer,boolean)', 'execute') as anon_may_call"
   ```
   It answers 1, 4 and false. Then plan one day in the app with a signed-in account, in a place not planned this week (a saved answer writes no row). It still answers, and this query shows a new row with `thinking` filled:
   ```
   supabase db query --linked "select created_at, model, thinking from public.ai_model_events where kind = 'call' and feature = 'plan-day' order by created_at desc limit 1"
   ```
   A day later: the query of step AI-2 in `docs/owner/ai.md`.
   Way back, in this order: deploy the three functions again from the commit before the merge (`git worktree add ../wt/before-088 ab7f21231c`, then the same three deploy lines there, each with `--project-ref ntssxktaduxzpsmejwyv`, because a new worktree is not linked to the project), then, back in the main checkout, `supabase db query --linked -f supabase/migrations/088_ai_hygiene_down.sql`. The down file is one-way for the Ask funnel counts, the `day_cap` rows and the split of free grants. The functions alone are the lighter way back: with 088 in place the old ones still work, because `ai_consume` is untouched.

5. **Migration 089, the account decides which change is newer (logic program, rows l14 E9B-mig and J-10; written 2026-12-24, applied 2026-12-25).** Without it a phone with a wrong clock can overwrite newer work from a laptop. With 089 the server compares the changes by its own clock. It adds two functions and three columns on `user_settings` (`key_times`, `part_times`, `merged_at`); no row changes. It does not depend on 088, and the app works before and after it, so there is nothing to ship at the same moment.
   - Apply:
     ```
     supabase db query --linked -f supabase/migrations/089_merge_on_server.sql
     ```
     Applying it twice is safe. It runs in one transaction, so it goes on whole or not at all.
   - Check:
     ```
     supabase db query --linked "select proname, prosecdef, proconfig, has_function_privilege('anon', oid, 'execute') as anon, has_function_privilege('authenticated', oid, 'execute') as signed_in from pg_proc where proname in ('merge_account_things', 'merge_user_settings')"
     ```
     It answers two rows, each with `prosecdef` false, `search_path=""`, `anon` false and `signed_in` true. Then the columns:
     ```
     supabase db query --linked "select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = 'user_settings' and column_name in ('key_times', 'part_times', 'merged_at') order by column_name"
     ```
     It answers three rows: `key_times` jsonb, `merged_at` timestamp with time zone, `part_times` jsonb. Then, in `continent-app/`, `node scripts/verify_live_policies.mjs` passes. Last, with an app version that has the J-10 change: sign in on two devices, set one clock an hour ahead, keep a trip there, then remove it on the other. It is gone on both after both tabs were opened again.
   - Undo:
     ```
     supabase db query --linked -f supabase/migrations/089_merge_on_server_down.sql
     ```
     No kept trip and no setting is lost. One-way only for the record of when each setting, and each part of it, last changed. The app merges on the device again by itself.
   - Good to know: an app version from before this change (a tab that stayed open) still writes with its own clock until it reloads. A tab of the new version that was already open when you apply 089 also keeps the way without it until it reloads: it merges the settings itself, without the age, so where both devices changed the same setting the last one to send wins. Kept trips, bookmarks, trips in progress, the device trip and the settings all use the new merge.
   - Changed on 2026-12-25, before it was ever applied: both functions take a second value, `p_user`, and refuse a call for another account than the one signed in; and the column `part_times` came in, so that a newer party picked offline is not lost when the other device changed only the bed after it. If you applied an earlier copy of 089 by hand, run its down file first.
   - Tested on 2026-12-24, and again on 2026-12-25 with `part_times`, on a throwaway local PostgreSQL 18.1 cluster: `T089 all passed` (089 twice, the scenarios as the signed-in role, down twice with every row kept, 089 again). It used stand-ins for `auth`, not Supabase itself. To repeat it on a scratch cluster, never the live project: `psql -h 127.0.0.1 -p 55489 -U postgres -d postgres -f supabase/diagnostics/089_merge_on_server_test.sql`.
6. **Migration 092, a deleted account without uploads leaves nothing in the upload queue (ROADMAP C9; written and applied 2026-12-25).** Without it every deleted account leaves its id in `upload_purge_queue`, also one that never uploaded a file, and while the upload scan of step 1 is not scheduled that row stays. 092 queues the folder only when there is a file in it, and takes out the rows that name an empty folder. It needs 061 (live) and nothing else, so it can go before or after 079 and 088 to 091. Do step 1 too: for an account that did upload, only the scan removes the files and then the row.
   - Look first. This counts the folders that wait and the ones 092 takes out (`waiting` minus `with_files`):
     ```
     supabase db query --linked "select count(*) as waiting, count(*) filter (where exists (select 1 from storage.objects o where o.bucket_id = 'user-uploads' and o.name like q.path || '%')) as with_files from public.upload_purge_queue q where q.is_prefix and q.reason = 'account_deleted'"
     ```
   - Apply:
     ```
     supabase db query --linked -f supabase/migrations/092_purge_queue_min.sql
     ```
     Applying it twice is safe. It runs in one transaction and stops by itself, with nothing changed, when it could not see the stored files.
   - Check: run the first query again. `waiting` equals `with_files`.
   - Undo:
     ```
     supabase db query --linked -f supabase/migrations/092_purge_queue_min_down.sql
     ```
     One-way only for the rows it took out. They named folders without a file.
   - Tested on 2026-12-25 on a throwaway local PostgreSQL 18.1 cluster, deleted afterwards, with `continent-app/scripts/admin/test_privacy_gdpr.mjs`. It used stand-ins for `auth` and Storage, not Supabase itself.
7. **Migration 093, a chat photo goes with its account or its circle (ROADMAP C9 and K1; written 2026-12-25, NOT applied).** Today the file of a photo in a circle's chat stays in the bucket `circle-album` for good when the account or the circle is deleted. 093 writes down which files must go, in a list of its own. **It deletes no file: that is step 11.** It also lists nothing old. It needs 087 (live) and nothing else, so it can go before or after 079, 088, 089, 092 and 094.

   What works when:

   | Live | A photo whose account or circle is deleted | "Download my data" |
   |---|---|---|
   | 095 and 094 (today) | The file stays, and nothing lists it | The circles are in it (schema 5) |
   | 093 as well | The file is listed for removal **and is still there** | As above |
   | 093 and step 11, without step 1 | Listed, and still there: `upload-scan` answers 503 without its secret and nothing calls it | As above |
   | 093, step 11 and step 1 | Removed at the next run of `upload-scan`, every 15 minutes | As above |

   `upload-scan` is deployed today in an older version. It has no secret and no schedule yet (step 1 here, `docs/owner/uploads.md` step 1). Doing step 1 without step 11 removes no circle photo either: the older version does not know the list.
   - Look first. It answers `true` and `0`: the chat is there, and the list is not:
     ```
     supabase db query --linked "select to_regclass('public.circle_messages') is not null as chat, (select count(*) from pg_class where relname = 'circle_photo_purge_queue') as list"
     ```
   - Apply:
     ```
     supabase db query --linked -f supabase/migrations/093_circle_photos.sql
     ```
     Applying it twice is safe. It runs in one transaction and stops by itself, with nothing changed, when a grant or a trigger is not as it should be.
   - Check. It answers `4`, `0` and `false`: four triggers, nothing listed, and a signed-in traveller cannot read the list:
     ```
     supabase db query --linked "select (select count(*) from pg_trigger where not tgisinternal and tgname like '%circle_photo%') as triggers, (select count(*) from public.circle_photo_purge_queue) as listed, has_table_privilege('authenticated', 'public.circle_photo_purge_queue', 'select') as traveller_reads"
     ```
     `listed` is more than 0 only when somebody deleted a photo, a circle or an account in between.
   - Undo:
     ```
     supabase db query --linked -f supabase/migrations/093_circle_photos_down.sql
     ```
     Not one-way: the files that wait are kept in the private schema `archive`, and applying 093 again puts them back. Without 093 the photos stay for good again. To roll back 087, undo 093 first.
   - Good to know: when somebody leaves a circle, their messages and photos stay in it. That was so before 093 and does not change. They go with the account or the circle.
   - Tested on 2026-12-25 on a throwaway local PostgreSQL 18.1 cluster, stopped and deleted afterwards: `T093 all passed`, and part 6 of `continent-app/scripts/admin/test_privacy_gdpr.mjs`. It used stand-ins for `auth` and Storage, not Supabase itself. To repeat it on a scratch cluster, never the live project: `psql -h 127.0.0.1 -p 55493 -U postgres -d postgres -f supabase/diagnostics/093_circle_photos_test.sql`.
8. **First 095, then 094: "Download my data" works again, and holds the circles (ROADMAP C4, C9 and K1; written and applied 2026-12-25).** Nothing is left to do here but one look: sign in, open the Account panel and choose "Download my data" (the last check of 8b). The steps stay for the record.
   Found on 2026-12-25: **the download failed for every signed-in traveller** (error 42703, `content_overrides.note` is gone). Two old files, 024 and 034, had been pasted again after newer ones, so four functions ran an old body. 094 could not go on top; its own check stopped it and nothing changed.

   **Never paste an old migration again without the later ones that change the same functions.** `python -I scripts/quality/live_functions.py` tells which functions are not the newest; its first lines say how to run it. It only reads.

   **8a. 095, the repair.** It gives `export_user_data_v3`, `admin_set_config` and `admin_set_feedback_status` the body of 051 again, word for word, and takes away the old `admin_set_override` with four arguments. No row changes, no app version is needed. Do 8b right after it: with 095 alone the file works again and still holds friends' ids and amounts.
   - Look first. It answers `true` and `2`: the export reads the column that is gone, and there are two overrides:
     ```
     supabase db query --linked "select position('o.note' in pg_get_functiondef('public.export_user_data_v3()'::regprocedure)) > 0 as broken, (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'admin_set_override') as overrides"
     ```
   - Apply:
     ```
     supabase db query --linked -f supabase/migrations/095_repair_reverted_functions.sql
     ```
     Applying it twice is safe. It runs in one transaction and tries the export once before it is done: on an error nothing has changed.
   - Check. The query above now answers `false` and `1`. Then compare every function with this repo, in Git Bash (PowerShell writes the file in a form the script does not read). It names nothing and ends with "0 not as in". 079, 093 and 094 were left out because they were not live at that moment; since 094 is live, use `--without=079,093`:
     ```
     supabase db query --linked -o json "$(python -I scripts/quality/live_functions.py --sql)" > live.json
     python -I scripts/quality/live_functions.py live.json --without=079,093
     rm live.json
     ```
     When it does name a function, change nothing: give the list to a session. The repair is finished only at "0 not as in".
   - Undo: there is nothing to put back. `095_repair_reverted_functions_down.sql` changes nothing and says why: the old bodies are of no use to anybody.
   - Tested on 2026-12-25 on a throwaway local PostgreSQL 18.1, not on Supabase itself, on a database with the same fault: `continent-app/scripts/admin/test_reverted_functions.mjs`.

   **8b. 094, the circles in the file.** Only after 8a. It adds the traveller's own rows and nothing of the other members. It needs no app version, no function and no 079, 088, 089, 092 or 093. It does need 080 to 087, which are live.
   - It also takes out what the file would give away with 095 alone (your yes of 2026-12-25), so apply 094 right after 095: the account ids and amounts of other members in shared costs, and friends' ids, names, amounts and notes in saved trips, with the photos they added. The traveller's own share, the total and what they paid stay. The handle of a friend or co-planner stays in the lists `friends` and `coplanners`. The title of a public guide the traveller reported stays in `reportsFiled`, also when somebody else wrote it.
   - Look first. It answers `true` and `false`: the export of today (schema 4), and no 094 yet:
     ```
     supabase db query --linked "select position('''schema'', 4' in pg_get_functiondef('public.export_user_data()'::regprocedure)) > 0 as schema_4, to_regprocedure('public.export_user_data_v4()') is not null as has_094"
     ```
   - Apply:
     ```
     supabase db query --linked -f supabase/migrations/094_export_circles.sql
     ```
     Applying it twice is safe. It runs in one transaction, and tries the export once before it is done: on an error nothing has changed.
   - Check. The query above now answers `false` and `true`. This one answers `6`, `false`, `false` and `true`: the six helpers are there, no traveller can call the old export or a helper, and a traveller can call the new one:
     ```
     supabase db query --linked "select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('privacy_own_share', 'privacy_trip_people', 'privacy_trip_cost', 'privacy_trip_extras', 'privacy_account_thing', 'privacy_drop_ids')) as helpers, has_function_privilege('authenticated', 'public.export_user_data_v4()', 'execute') as old_open, has_function_privilege('authenticated', 'public.privacy_drop_ids(jsonb,uuid)', 'execute') as helper_open, has_function_privilege('authenticated', 'public.export_user_data()', 'execute') as export_open"
     ```
     Then sign in in the app, open the Account panel and choose "Download my data": the file says `"schema": 5`, your circles are under `circles`, seats of group trips under `groupSeats`, and a shared cost under `groupTrips` has `my_share_cents` and no `shares`.
     Last, the comparison of 8a once more, now with `--without=079,093`: it ends with "0 not as in" again.
   - Undo. **This brings the account ids and amounts of other members back into the file**, so only when the download is broken, and apply a repaired 094 soon after:
     ```
     supabase db query --linked -f supabase/migrations/094_export_circles_down.sql
     ```
     Not one-way: it puts the function of before 094 back word for word, and no row changes.
   - Good to know: applying 069 again later puts the old export back, with those ids. Apply 094 again after it. To undo both, undo 094 first and 069 after it. In the other order the export also keeps working, at schema 3.
   - Applied on 2026-12-25 at 19:48 (095) and 19:49 (094). Every check gave the answer above, the comparison found 0 of 206 functions different, and the export ran for each of the 8 accounts there are: schema 5, the right owner, no id of another account. No account has a shared cost yet, so that part is proven by the tests only.
   - Not in the file, also after 094: price alerts and their consent (073), and the traveller's share of a cost they neither typed nor paid. That is open in ROADMAP C9.
   - Tested on 2026-12-25 on a throwaway local cluster, not on Supabase itself, with parts 7 to 9 of `continent-app/scripts/admin/test_privacy_gdpr.mjs`: two travellers in each other's circles; 094 on exactly the migrations that are live; and three people in one trip, one of whom left, with nothing of the other two in anybody's file. Today's function fails that last search.
9. **Count the photos left behind so far (after step 7; reads only).** This lists nothing and deletes nothing:
   ```
   supabase db query --linked "select public.circle_photos_left_behind()"
   ```
   It answers `files`, `bytes` (of the files whose size Storage knows), `filesWithoutSize` and `oldest`. It counts only files older than a day that no message uses and that are not on the list yet. Write the number of files down for step 10. If it is 0, skip step 10.
10. **Put those old photos on the list, only after the owner's yes (NOT agreed yet).** Once step 11 and step 1 are live, the files on the list are deleted and nobody can bring them back.
    - Run step 9 again right before, and put its `files` number in the place of `<files>`:
      ```
      supabase db query --linked "select public.circle_photos_queue_left_behind(<files>)"
      ```
    - Check: `queued` is that number and `matched` is true. With another number, or without one, it lists nothing and answers how many it `found`: count again.
    - Undo, as long as the files are still there:
      ```
      supabase db query --linked "delete from public.circle_photo_purge_queue where reason = 'left_behind'"
      ```
      One-way from the moment `upload-scan` has run.
11. **Deploy `upload-scan` with its circle half (NOT agreed yet).** Only this version removes the listed photos. It needs step 7; without it this half does nothing and the uploads go on as before. It also needs step 1, or nothing calls it.
    - Look first. This is how many files the first run will start on; they are gone after it:
      ```
      supabase db query --linked "select reason, count(*) from public.circle_photo_purge_queue group by reason"
      ```
    - Deploy, from the main checkout with this version on `main`:
      ```
      supabase functions deploy upload-scan --no-verify-jwt
      ```
    - Check: with step 1 done, run the first query again after 15 minutes. The numbers go down, by at most 200 a run. A row that stays is a photo a message uses, or a delete that failed. It moves to the back of the list and is tried again, so it never blocks the others.
    - Undo: deploy the version from before this change again. One-way for the photos it removed.
    - Tested on 2026-12-25 with a stand-in for the database and Storage (`continent-app/tests/uploadScan.test.mjs`), not on Supabase and not in Deno.

## Moved from unsorted.md (owner sweep 2026-11-12)

T1110-b and T1205-b were merged into steps 2 and 3 by owner sweep round 2.

| ID | Item | Order |
|---|---|---|
| T1205-c | After step 1 (073), step 2 (`PRICE_ALERTS_BOX_SECRET`) and step 3 (Resend): a session turns price alerts on for a preview. Sign in with your own account, open a place, press Price alert, open the confirmation mail and click the link. It worked when the place shows the alert as active. Tell a session "T1205-c done" and it switches the flags on for everyone (`PRICE_ALERTS_ENABLED=1`, `VITE_PRICE_ALERTS=1`). | after steps 1 to 3 |

## K1 step C: the new mail frame (2026-11-28)

The trip reminder, price drop, price alert and waitlist mails and their result pages now share one frame (`supabase/functions/_shared/mailFrame.mjs`): the Gate V arch, a terracotta button, the figure first. Nothing changes for senders until these three run in Supabase.

| ID | Step |
|---|---|
| K1-c-mail | The three functions were deployed on 2026-11-28. Left for you: send yourself one waitlist confirmation and check the arch shows; it loads from `https://carta-europetravel.com/icon-192.png`, so after the domain move (K1-a) change `MAIL.logo` in `supabase/functions/_shared/mailFrame.mjs` and deploy again. |

## K1, G15 phase 2: migration 079, costs shared by link (written 2026-12-02, NOT applied)

**State: `supabase/migrations/079_cost_ledgers.sql` is written and has NOT been applied to the live project.** It was run once, on 2026-12-02, on a throwaway local PostgreSQL 18.1 cluster that was deleted afterwards: the test below ended with `T079 all passed` (079 twice in a row, the full scenario, the down file with nothing left behind, 079 again, down again). That run used stand-ins for `auth` and the older tables, not Supabase itself, so step K1-079-a is still worth doing; it is a second run, no longer the first. What the run found and what it does not prove: `.work/2026-11-29-reel-tabs-v2/migration-079-notes.md`, sections 5 and 6. Link sharing stays hidden in the app until 079 is live: the link back end (`continent-app/src/costs/backends/link.js`) is switched off and no screen offers "Share by link".

What 079 does, in plain words:

- It adds a costs ledger that is shared by a link, like Tricount. Whoever has the link can read the trip's costs and add one under a name they pick. They need no account. The owner of the ledger needs one.
- Seven new tables: `cost_ledgers`, `cost_ledger_people`, `cost_ledger_entries`, `cost_ledger_settlements`, `cost_ledger_links`, `cost_ledger_attempts`, `cost_ledger_salt`. All are closed: row level security is on, there is no policy and no grant, so nobody reads or writes them directly. Everything goes through checked functions.
- The link's secret (the token) is stored only as a hash, so a copy of the database opens no ledger. The token is shown once, when the link is made.
- A person in a ledger is a display name and nothing else: no email, no account. A network address is kept only as a salted hash, for 24 hours, for the rate limits.
- The owner can lock a ledger, withdraw or replace a link, reset or remove a person, and delete the ledger.
- It adds one nullable column, `about`, to `group_trip_expenses` (which plan line a group cost pays for). Nothing else that exists changes.

The detail is in the header of the migration and in `.work/2026-11-29-reel-tabs-v2/migration-079-notes.md` (function list, security decisions, what was not verified).

| ID | Step |
|---|---|
| K1-079-a | **Test it on a scratch database first.** Use a throwaway Postgres, never the live project: the test creates and drops a database named `t079`. From the repo root: `psql -h 127.0.0.1 -p 55433 -U postgres -d postgres -f supabase/diagnostics/079_cost_ledgers_test.sql`. It must end with `T079 all passed`, after `cost ledgers self-check passed`, `T079 scenario passed`, `cost ledgers removed` and `down ok, group costs kept: 2`. If it stops with an error, do not apply 079 and give the error to a session. It passed on PostgreSQL 18.1 on 2026-12-02; the live project may run an older version, which is the main reason to repeat it. |
| K1-079-b | **Apply it.** Paste the whole of `supabase/migrations/079_cost_ledgers.sql` in the SQL editor of `ntssxktaduxzpsmejwyv` (never `db push`). It runs in one transaction, so it goes on whole or not at all. Look for `cost ledgers self-check passed`. Pasting twice is safe. |
| K1-079-c | **Check it live.** From `continent-app/`: `node scripts/verify_live_policies.mjs`. Then in the SQL editor: `select public.costs_open(repeat('0', 64));` must answer `{"error": "gone"}`. The script does not probe the seven new tables yet; the migration's own self-check does (it fails the paste if a client role holds any grant on them). |
| K1-079-d | **Tell a session "079 is live".** It then switches link sharing on in the app (the `LINK_LEDGERS` flag and the guest page) and you ship with `node scripts/ship.mjs` as usual. There is nothing to deploy in Supabase and no secret to set: 079 uses no Edge Function. |
| K1-079-e | **Before real use, add one line to the privacy register** (`docs/legal/`): a link ledger holds display names typed by guests, and a salted hash of a network address for 24 hours. |

How to undo it:

1. `git revert` the app commits that switched link sharing on, and ship. The app then hides link sharing again.
2. If guests have written costs, export first: the down file deletes them and they exist nowhere else. In the SQL editor run `select * from public.cost_ledger_entries;`, then the same for `cost_ledger_people` and `cost_ledger_settlements`, and save each as CSV.
3. Paste `supabase/migrations/079_cost_ledgers_down.sql`. Look for `cost ledgers removed`. It is one-way for the data of link ledgers. The owner's phone keeps the copy it made a ledger from, and group costs (058, 077) keep everything except the `about` value.

Known limits, so they do not surprise you:

- A link is a bearer secret (whoever holds it gets in). Anyone it is forwarded to can read and add. Lock and revoke are the answers.
- The rate limits in SQL slow abuse and do not stop a determined sender. A hard limit per address belongs in Cloudflare.
- A guest who loses their phone asks you to reset their name.

## K1, Friends: migration 080, kring plans (applied 2026-12-12)

**State: applied to the live project on 2026-12-12 by a session, with the owner's leave ("kan jij dit doen: ... migraties 080, 081, 084 en 085 toepassen, in die volgorde"), in the order 080, 081, 084, 085, with no error.** Before that, all four tests passed on a throwaway cluster with 082 and 083 applied first, as on the live project. `supabase/migrations/080_circle_plans.sql`: It was run on 2026-12-03 on a throwaway local PostgreSQL 18.1 cluster that was deleted afterwards: the test ended with `T080 all passed` (080 twice in a row, the full scenario, the down file with nothing left behind, 080 again, down again). The run used stand-ins for `auth`, `profiles`, friendships and `trip_plans`, and the real 055, 058, 077 and 078 on top of them, not Supabase itself, so step K1-080-a is still worth doing. Details and what the run does not prove: `.work/2026-11-29-reel-tabs-v2/migration-080-notes.md`.

The app hides all five features until 080 is live. Once a session it calls `circle_budget_fit`; "function not found" means 080 is not there, and no face shows in, maybe or out, no date, no My limit, no way or town, and no "Costs, shared". Nothing is faked meanwhile.

What 080 does, in plain words (the five things you said yes to on 2026-12-03):

- **In, maybe, out.** Each member of a kring answers for themselves. Everyone in the kring sees the answers on the faces. Saying "in" to an invitation also joins the kring. An invited person may say "maybe" without joining.
- **Reply by and Vote by.** Two dates on a kring. Only its owner sets them; everyone in it reads them.
- **My limit, private.** Each member may set the most they want to spend on the whole trip. Nobody else can read that number: not the other members, not the owner of the kring. The kring only learns a count, such as "3 of 4 fit" for a price, and only once at least three members set a limit. With two, the answer would give away the other person's number.
- **A way and a town per person.** Each member picks their way (any, plane, train or car, as in Plan) and their start town. The town's point is kept to about a kilometre. The kring reads them; only the member writes them.
- **Costs, shared.** After "Make the trip", the kring's owner can open shared costs. This makes a Friends group trip tied to that trip, with the kring's people in it (not the ones who said "out"). It uses the group costs ledger that is already live (058, 077), so the trip's Costs tab and Settle up work as for any group. No third ledger, and it does not need 079.
- It adds one table (`circle_budgets`), nine nullable columns on `circle_members` and `circles`, one nullable column on `group_trips` (`circle_id`), two guard triggers and three functions. Nothing that exists changes meaning.

| ID | Step |
|---|---|
| K1-080-a | **Done 2026-12-12.** Checked live: the columns and functions are there, every function pins its `search_path`, anon may not call them, no client writes the cover columns directly, `circle_budget_fit` answers no rows for a stranger, and `node scripts/verify_live_policies.mjs` passes. Nothing left to do. |

How to undo it:

1. `git revert` the app commits that use 080, and ship. An app that probes first also hides the features by itself.
2. Paste `supabase/migrations/080_circle_plans_down.sql`. Look for `circle plans removed`. It is one-way for this data: every in, maybe or out answer, both dates, every private limit, every way and town are deleted. Every kring, member, proposal, vote and date range stays. Group trips a kring made stay too, with their members and costs; they only lose their tie to the kring and show as ordinary group trips.

Known limits, so they do not surprise you:

- The limit count can be worked back a little: a member who asks for many prices learns the set of limits to 10 euros, without names, and one who compares the count before and after a change can tell whether that change fit. 055's group budget has the same edges. The floor of three limits is the defence.
- A member removed from a kring stays in a group trip the kring already made, because costs may name them. The group's owner removes them there if needed.

## K1, Friends: migration 081, a kring remembers its trip (applied 2026-12-12)

**State: applied to the live project on 2026-12-12 by a session, with the owner's leave ("kan jij dit doen: ... migraties 080, 081, 084 en 085 toepassen, in die volgorde"), in the order 080, 081, 084, 085, with no error.** Before that, all four tests passed on a throwaway cluster with 082 and 083 applied first, as on the live project. `supabase/migrations/081_circle_decided_leave.sql`: It was run on 2026-12-04 on a throwaway local PostgreSQL 18 cluster on 127.0.0.1:55435 that was deleted afterwards: the test ended with `T081 all passed` (081 twice, the scenario, the down file with nothing left behind, 081 again, down again). Like 080's test it used stand-ins for `auth`, `profiles`, friendships and `trip_plans`, with the real 055, 058, 077, 078 and 080 on top. 080 must be live first.

What it does, in plain words (your answer 11, "Decided remembered after a reload"): when the kring's owner taps "Make the trip", the kring now keeps which trip it made and when. After a reload the kring opens on Decided with its next steps, for everyone in it, instead of step 5 again. Only the owner writes it, only with a trip of their own; a deleted trip makes the kring undecided again. Two nullable columns on `circles` (`trip_plan_id`, `decided_at`) and one guard trigger. Until it is live the app hides this by itself (a read of `circles.trip_plan_id` fails, so step 5 shows after a reload as today).

Leaving a kring (the other half of answer 11) needs nothing new: a member could always delete their own row. It is in the app now, in the kring's "...", with the undo line; the kring's owner has no Leave, because there is no way to hand a kring over yet.

| ID | Step |
|---|---|
| K1-081-a | **Done 2026-12-12.** Checked live: the columns and functions are there, every function pins its `search_path`, anon may not call them, no client writes the cover columns directly, `circle_budget_fit` answers no rows for a stranger, and `node scripts/verify_live_policies.mjs` passes. Nothing left to do. |

How to undo it:

1. `git revert` the app commit that uses 081 and ship. An app that probes first also hides it by itself.
2. Paste `supabase/migrations/081_circle_decided_leave_down.sql`. One-way for this data: which trip each kring made, and when, is deleted. Every kring and every trip stays; the trips stay in their owner's trips.

## K1, Friends: migration 082, join a group by link (applied 2026-12-09)

**State: applied to the live project on 2026-12-09 by a session, with the owner's leave ("you can run the supabase queries").** It adds a secret `invite_token` to `circles` and `group_trips`, and two functions, `join_circle_by_link` and `join_group_by_link`, that add a signed-in person to the group when the link's token matches. Tested in a rolled-back transaction on the live project before and after.

| ID | Step |
|---|---|
| K1-082-a | **Done 2026-12-09.** Nothing left to do. |

How to undo it: `git revert` the app commit and ship, then paste `supabase/migrations/082_group_links_down.sql`. One-way for this data: the tokens are deleted, so links already shared stop working; everyone who joined stays a member.

## K1, Friends: migration 083, named seats (applied 2026-12-10)

**State: applied to the live project on 2026-12-10 by a session, with the owner's leave ("build everything and then deploy").** It adds `circle_seats` and `group_trip_seats` (a name for someone not on Viantra yet, in a group) and two functions: `link_seats` (what a group's link opens to: its name, the owner's name and the open names) and `claim_seat` (joins through 082 and marks the name as yours). Tested before on the live project in a rolled-back transaction: a non-member sees no seats, a wrong token answers nothing, a claim works once and then answers "taken", the claimer is a joined member.

| ID | Step |
|---|---|
| K1-083-a | **Done 2026-12-10.** Nothing left to do. |

How to undo it: `git revert` the app commit and ship, then paste `supabase/migrations/083_group_seats_down.sql`. One-way for this data: every named seat is deleted; whoever claimed one stays a member.

## K1, Friends round 3: migration 084, costs without a trip (applied 2026-12-12)

**State: applied to the live project on 2026-12-12 by a session, with the owner's leave ("kan jij dit doen: ... migraties 080, 081, 084 en 085 toepassen, in die volgorde"), in the order 080, 081, 084, 085, with no error.** Before that, all four tests passed on a throwaway cluster with 082 and 083 applied first, as on the live project. `supabase/migrations/084_circle_purse.sql`: It was run on 2026-12-12 on a throwaway local PostgreSQL 18 cluster that was deleted afterwards: the test ended with `T084 all passed` (084 twice, the scenario, the down file keeping the cost, 084 again, down again). It runs the real 055, 058, 077, 078 and 080. 080 must be live first.

What it does, in plain words (your yes of 2026-12-12, "a cost belongs to a trip or to Zonder reis"): each group gets one more ledger for costs that belong to no trip, next to the ledger each of its trips already has through 080. It reuses the existing cost tables and their rules (058, 077), so no new money table. One column `group_trips.is_purse` and two functions: `circle_purse_group` (finds or makes the group's Zonder reis ledger, with the group's joined people in it) and `circle_ledgers` (the group's ledgers the caller is in, with each trip's first place and dates). Until it is live the app hides the group's Kosten by itself.

| ID | Step |
|---|---|
| K1-084-a | **Done 2026-12-12.** Checked live: the columns and functions are there, every function pins its `search_path`, anon may not call them, no client writes the cover columns directly, `circle_budget_fit` answers no rows for a stranger, and `node scripts/verify_live_policies.mjs` passes. Nothing left to do. |

How to undo it:

1. `git revert` the app commit that uses 084 and ship. An app that probes first also hides it by itself.
2. Paste `supabase/migrations/084_circle_purse_down.sql`. One-way for the flag only: the Zonder reis ledgers lose their mark and become ordinary group trips; every cost in them is kept.

## K1, Friends round 3: migration 085, each group chooses its photo (applied 2026-12-12)

**State: applied to the live project on 2026-12-12 by a session, with the owner's leave ("kan jij dit doen: ... migraties 080, 081, 084 en 085 toepassen, in die volgorde"), in the order 080, 081, 084, 085, with no error.** Before that, all four tests passed on a throwaway cluster with 082 and 083 applied first, as on the live project. `supabase/migrations/085_circle_cover.sql`: It was run on 2026-12-12 on a throwaway local PostgreSQL 18 cluster that was deleted afterwards: the test ended with `T085 all passed` (085 twice, the scenario, the down file with the group kept, 085 again, down again). It runs the real 055, 058, 077, 078, 080 and 081. 078 must be live (it is); the app's group page needs 080 and 081 for the rest.

What it does, in plain words (your yes of 2026-12-12, "each group chooses its own cover photo"): any joined member of a group picks the photo at the top of its page, one of the group's places or a photo of their own (made small in the browser, seen only by the group's members, never published). Three columns on `circles` (`cover_place`, `cover_photo`, `cover_by`) and one function, `circle_set_cover`; nobody writes the columns directly. Until it is live the app hides the Foto pill and shows the first place's photo.

| ID | Step |
|---|---|
| K1-085-a | **Done 2026-12-12.** Checked live: the columns and functions are there, every function pins its `search_path`, anon may not call them, no client writes the cover columns directly, `circle_budget_fit` answers no rows for a stranger, and `node scripts/verify_live_policies.mjs` passes. Nothing left to do. |

How to undo it:

1. `git revert` the app commit that uses 085 and ship. An app that probes first also hides it by itself.
2. Paste `supabase/migrations/085_circle_cover_down.sql`. One-way for this data: the photo or place each group chose, and who chose it, is deleted. Every group, member, proposal, vote and date range stays.

## K1, Friends round 5: migration 087, one chat per group (applied 2026-12-13)

**State: applied live on 2026-12-13 at the owner's request ("ja"), with `supabase db query --linked` from the main checkout; checked after: both tables with row security on and 6 policies, the private `circle-album` bucket (3 MB, image/jpeg) with 3 storage policies, the one live proposal carried as a card (no notes were live yet), anon cannot read, nobody can update; `node scripts/verify_live_policies.mjs` all checks passed.** Tested before on 2026-12-13 on a throwaway local PostgreSQL 18 cluster (deleted afterwards): `T087 all passed` (087 twice, notes and proposal cards moved, the chat, hearts and album by role, down twice, 087 again restores). 078 and 086 must be live (they are).

What it does (note 67i): `circle_messages` (text, photo or a proposal card; body 1 to 2000 characters), `circle_reactions` (hearts), and a private storage bucket `circle-album` (JPEG only, at most 3 MB, paths `<group>/<id>.jpg`). Members read their group; each writes and deletes only their own; no anon, no update. Every step note is copied in with its step; `circle_notes` stays as it is. Proposal cards are written by triggers, never by the app. Deleting a moved note in the chat deletes its note too.

Until it is live the app's chat shows the step notes and writes new messages as notes; the album and hearts stay hidden.

| ID | Step |
|---|---|
| K1-087-a | **Done 2026-12-13.** ~~Apply 087 when you want the full chat.~~ Paste `supabase/migrations/087_circle_chat.sql` in the SQL editor of project `ntssxktaduxzpsmejwyv`; it must end with `circle chat self-check passed` (pasting twice is safe). In Storage, check the bucket `circle-album` is private, 3 MB, image/jpeg only. Then open a group's chat: the old notes show "bij <stap>", proposals as cards, the album strip and camera appear. Run `node scripts/verify_live_policies.mjs` (in `continent-app/`). |

How to undo it: paste `087_circle_chat_down.sql`. Messages and hearts are copied into the private schema `archive` first; the photos stay in the bucket. Pasting 087 again restores them. To remove the photos for good, empty and delete the bucket in the Dashboard. The app falls back to the notes by itself.

## K1, Friends round 4: migration 086, a group's plan from start to finish (done 2026-12-12)

**State: applied live on 2026-12-12 at the owner's request ("Yes"), with `supabase db query --linked` from the main checkout; checked after: the five columns, `circle_style_ok` and `circle_notes` with row security on, the four functions not executable by anon, and `node scripts/verify_live_policies.mjs` all checks passed.** It was run on 2026-12-12 on a throwaway local PostgreSQL 18 cluster that was deleted afterwards: the test ended with `T086 all passed` (086 twice, an old group kept open, the scenario, the down file with the group kept, 086 again, down again). It runs the real 055, 058, 077, 078, 082, 083, 080, 081, 084 and 085 in the live order. 078 and 080 must be live (they are).

What it does, in plain words (your yes of 2026-12-12 night, "je mag bouwen", note 64):
- **Voting gets an end.** The owner sets a day and time (`circles.vote_ends_at`, kept in step with the old date `vote_by`, in Brussels time) and can close voting at once with "Stemmen sluiten" (`votes_closed_at`). After that nobody can cast or change a vote. Taking a vote back, leaving the group and removing a place keep working. Groups that are live now stay open: an old date does not close them.
- **The owner's pick at a tie** (`chosen_proposal_id`), only through a function.
- **One travel style for the group** (`travel_style`, at most 2 KB, only the priced fields, never anyone's taste), set by the owner through `circle_set_style`. Each member can tap Akkoord (`circle_style_ok`); a new pick clears the approvals.
- **Notes per step** (`circle_notes`): a few lines on Wie, Wanneer, Waar, Reis or Klaar. Members read them; each person adds and deletes only their own. Documents stay on the device.

Until it is live the app hides the clock, "Stemmen sluiten", Akkoord and the notes by itself.

| ID | Step |
|---|---|
| K1-086-a | **Done 2026-12-12.** ~~Apply 086 when you want the round 4 group features live.~~ Paste `supabase/migrations/086_circle_plan.sql` in the SQL editor of project `ntssxktaduxzpsmejwyv`. It must end with the notice `circle plan self-check passed`. Then check: `node scripts/verify_live_policies.mjs` (in `continent-app/`) passes, and anon cannot call `circle_set_style`. Ship the app after it. |

How to undo it:

1. `git revert` the app commit that uses 086 and ship. An app that probes first also hides it by itself.
2. Paste `supabase/migrations/086_circle_plan_down.sql`. Nothing is lost (since 2026-12-13): before it drops anything it copies the voting end time, the closed mark, the tie pick, the group style, its approvals and every note into the private schema `archive` (not served by the API, no app role can read it). Every group, member, proposal, vote, date range, budget and cover stays in place.
3. To bring 086 back, paste `086_circle_plan.sql` again: its last block puts the copy back and drops it. To throw the copy away instead, drop the three `archive.circle_plan_086_*` tables. Tested on a throwaway cluster on 2026-12-13 (`T086 down keeps the data`, `T086 restore passed`, `T086 all passed`). The live database needs no change for this: only the files changed.

## ai4: migrations 090 and 091, reported answers and AI quality counts (written 2026-12-24, NOT applied)

Both are on branch `p15-fix-ai4` until it is merged and judged. They do not need each other and nothing needs them: the app and the functions of today go on working before and after. What each is for: `docs/owner/ai.md` AI-17 (090) and AI-15 (091). 089 belongs to another session.

Order: 088 first (step 4 above), then 091, then 090, each from the main checkout with `main` holding the file.

1. **091, quality counts.**
   ```
   supabase db query --linked -f supabase/migrations/091_ai_quality_counts.sql
   supabase functions deploy plan-day
   supabase functions deploy suggest-city
   supabase functions deploy parse-booking
   ```
   If 088 goes the same day, one deploy after both is enough.
   Check:
   ```
   supabase db query --linked "select (select count(*) from pg_class where relname = 'ai_quality_counts' and relrowsecurity) as tbl, has_table_privilege('anon', 'public.ai_quality_counts', 'select') as anon_reads, has_table_privilege('authenticated', 'public.ai_quality_counts', 'insert') as user_writes"
   ```
   It answers 1, false and false. A row for `ask` comes only once the flag `ask-counts` is on (`docs/owner/ai.md` AI-15 step 3).
   Way back: `supabase db query --linked -f supabase/migrations/091_ai_quality_counts_down.sql`. One-way for the counts, nothing else is touched; the functions ignore the missing counter, so they need no new deploy.
2. **090, reported answers. Not agreed yet: first your yes at `docs/owner/ai.md` AI-17.** The day it runs, the text of every report older than 30 days is emptied (today it lives 180 days). To read old reports first: `select id, created_at, reason, question, answer, note from public.ai_reports order by id;`.
   ```
   supabase db query --linked -f supabase/migrations/090_ai_reports_keep.sql
   ```
   Check:
   ```
   supabase db query --linked "select (select count(*) from pg_proc where proname = 'ai_report') as fn, (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'ai_reports' and column_name in ('place_ids','keep','text_gone_at')) as cols, has_function_privilege('anon', 'public.ai_reports_export(int)', 'execute') as anon_exports"
   ```
   It answers 1, 3 and false. Then report an answer on the live site: it still says thank you.
   Way back: `supabase db query --linked -f supabase/migrations/090_ai_reports_keep_down.sql`. Text that was emptied does not come back.
