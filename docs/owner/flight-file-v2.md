# Flight file v2: deploy the sweep that no longer says "no flight" by mistake

Ready since 2026-12-24 (program logic4, wave 1, ROADMAP D10). Nothing here runs without you. The app half goes out with the site and already helps before these steps: it no longer believes an old "no flight".

## What was wrong
Google's page sometimes comes back empty although there are flights. The sweep stored that as "no flight", over a price it already had. In the files of 2026-12-23 that is 147,652 days (6,093 in the next two weeks, 33,615 up to day 104, 107,944 later), next to 643,472 with a price. Of 35 of them asked again, 5 had a flight and 10 gave no answer. Even Google's own "nothing that day" is wrong when you can change planes, so a day now only counts as empty when there is nowhere to change either (28 days compared in your browser: 6 called empty, 6 right; the rule was chosen on those days, and of 8 new empty days it recognised 1, so most empty days will read as "not checked").

## Steps, in this order
1. Ship the site as usual (it carries `/api/flights` and the app's reader).
2. Deploy the Worker, from `continent-app/`: `npx wrangler deploy -c workers/flight-sweep/wrangler.toml`
3. The box's sweep is off since 2026-12-25 (your yes, `docs/owner/scraper-health.md`), so there is nothing to restart. If it is ever on again: on the box, in the repo, `git pull`, then `sudo systemctl try-restart carta-late-sweep.service` (`restart` would start it when it is off). Do this after step 2. A box on the old code only loses its "no flight" rows, never a price.
4. Wake the routes that were put to sleep by mistake (once): `npx wrangler d1 execute carta_flights --remote --command "DELETE FROM misses"`. See first how many it is: `npx wrangler d1 execute carta_flights --remote --command "SELECT COUNT(*) FROM misses WHERE n >= 6"`. Every 1,000 routes add about 2,500 searches a day until they fall asleep again after 12 weeks. If it is more than 1,500 routes, leave this step out and tell the next session.

The old "no flight" days need no job of their own. The new Worker leaves them out of the files at once. On the 400 busiest routes each day up to day 104 is searched again on its next turn (3 days for the next two weeks, 2 weeks after that). The other routes get only some days a turn, so a given day can take months. Until then it reads as "not checked".

## Check afterwards
- `curl https://data.carta-europetravel.com/data/flights/BRU.json`: a `none` block is there within an hour, fares have 7 values, no `null` is left.
- `/status` of the Worker: `lastHour.failed` goes up (failed pages were counted as empty before), `lastHour.blocked` stays 0. Missed minutes are made up now, so `lastHour.jobs` can reach about 2,200 after a pause, was about 1,500. If refusals get more frequent than before, lower `MINUTE_CAP` in `plan.mjs` (26 since 2026-12-26) and deploy again.

## Undo
`npx wrangler rollback -c workers/flight-sweep/wrangler.toml`. No table changed. Rows the new Worker wrote stay readable; the two keys `owed` and `swept_to` in the table `state` are then ignored.
