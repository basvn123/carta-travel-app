# Owner and box steps: scraper health (T1074, T1075)

No owner steps left (owner sweep 2026-11-12, `.work/2026-11-12-owner-box/report.md`):

- The box can read the stays bucket since 2026-12-24; the first build is step 6 of `docs/owner/data-and-pipeline-runs.md`.
- The health check (`scripts/stays_health.py`) reports through the box run status instead of a mail, and the real Hostelworld card fixture and the missing-beds re-scrape are taken by Claude at the March 2027 box scrape: ROADMAP I16.
- The hotel scrape stays (owner, 2026-11-13). On the laptop, `CartaStaysBooking` and `CartaStaysHostelworld` run `scripts/stays_scrape.bat booking` and `hostelworld`, hourly in March and September only (next start 2027-03-01 00:16); each start resumes that month's plan from `cache/stays/journal_scrape.sqlite`. The owner sweep had disabled them on 2026-11-12 because every run read 0 pages, but that was the 2026-10 plan being finished (Booking 3,437 towns on 6 dates, Hostelworld 1,219 towns on 5 dates), not a block. `Disable-ScheduledTask -TaskName <name>` pauses one.
- Booking: the owner reopened the laptop Booking scrape on 2026-11-13 for the March and September seasons. Never with proxies or by solving challenges; a 403, 429 or challenge stops it for 20 hours (ROADMAP I16, T1052-a).
- The flight sweep stays: the `flight-sweep` Worker (searches every minute, publishes `data/flights/` every 10 minutes). The box's `carta-late-sweep.service` is off since 2026-12-25 (owner). The laptop's `CartaFlightsAll` and `CartaFlightsNow` were never the sweep: they were one-off seeds of the Worker's D1 database that finished on 2026-10-23, so they stay disabled.
- Google refuses without saying so (D10, 2026-12-25): the Worker sees it and pauses by itself, and the monitor says it.
  1. Where you see it: the `uptime` run on GitHub turns red and GitHub mails the repository owner. The run is planned every 15 minutes; GitHub really starts it every 4 to 7 hours (counted 2026-12-22 to 25), so a red can be that late.
  2. What it says: which source, how many normal pages, and until when it is stopped. The numbers per hour: `https://data.carta-europetravel.com/data/flights/_health.json`.
  3. What to do: nothing on the first day; it tries again by itself. Red on the third day: decide whether the source goes off (`LADDER_STOP_GOOGLE_FLIGHTS`, `docs/data/access-ladder.md`). Never proxies, never a solved challenge.
  4. End a stop early (it would only be refused again if Google still refuses), from `continent-app/`: `npx wrangler d1 execute carta_flights --remote --command "DELETE FROM state WHERE k IN ('pause_until', 'pause_level', 'pause:worker')"`. On the box: delete `~/.local/state/carta/late-pause.json`.
  5. Undo the whole rule: `git revert` its commit, deploy the Worker again (`npx wrangler deploy -c workers/flight-sweep/wrangler.toml` from `continent-app/`), and set `fares.enabled` in `scripts/monitor/targets.json` back to false. A `wrangler rollback` alone leaves the health file to go stale, and the monitor turns red after 12 hours.
  6. The red was tested once, 2026-12-25: GitHub put the failed run in the owner's notifications within a minute. Whether the mail arrived is not verified.
  7. Yours, free, one time: for a message on your phone instead of only a mail, choose an address at ntfy.sh and save it as the GitHub secret `ALERT_WEBHOOK_URL`.
  8. On purpose: a page without Google's session id that does show flights still counts, and its fares are stored. A page without flights then never says "no flight".
- Local transport fares (T714-b): decided "Not now" (owner tick, 2026-11-12); the price card keeps its honest "Not yet measured" row (ROADMAP D10).
