# Owner step: switch on the sweep that asks the most useful fare first (D10, D13)

It is built and tested, and it is off. The sweep runs its old plan until you do this. No new subscription, no new source, no new address.

## What it changes

| | Today's plan | The new plan |
|---|---|---|
| Searches a day, Worker | 25,503 planned | at most 12,000 |
| Searches a day, box | 9,940 to 10,260 planned | at most 8,000 |
| Routes and months with a fare | 72% (counted 2026-12-24) | 99% in the replay |
| Age of the youngest fare of a route and month, median | 12 days | 4 days in the replay |
| Asked days for which the app shows a fare | 65% | 97% in the replay |
| Asked days for which that fare is within 10% | 24% | 42% in the replay |
| When Google refuses | a pause of 1 to 24 hours | an hour, then a day, then 2, 4 and 7 days |
| How right the fares are | not known | measured every day on 120 random fares |

It gets better for every route size in every month ahead. The replay uses the real prices of 494 Google pages for how fast a fare goes stale. It assumes that every day we ask has a flight, that Google does not refuse, and how far ahead people look. The first week shows what it really brings. No sweep makes every fare right: only the live read on opening a trip does that, and it stays as it is.

## Is it free, and is there room

Yes. Every number is lower than today's, except the few reads for weighing the list.

| Limit (Workers Paid, a month) | Included | The new plan, estimated |
|---|---|---|
| D1 rows read | 25 billion | 4.6 billion (18%) |
| D1 rows written | 50 million | about 3.5 million (7%) |
| Worker CPU | 30 million ms | about 11 million ms (37%) |

Google publishes no limit. The daily numbers stand 20% or more under what the sweep planned before, as hard stops in `continent-app/config/fare-sweep.json` (`budget`).

## Switch it on, in this order

1. `docs/owner/flight-file-v2.md` first, if that step is still open: it is the same Worker, and one deploy does both.
2. In `continent-app/workers/flight-sweep/wrangler.toml` set `SWEEP_PLAN = "value"`, and in `scripts/monitor/targets.json` set `fares.enabled` to `true`. Commit both.
3. From `continent-app/`: `npx wrangler deploy -c workers/flight-sweep/wrangler.toml`
4. On the box: `git pull`, then `sudo systemctl restart carta-late-sweep.service`. The box asks the Worker what to do and follows the new plan by itself.

No database change is needed.

## Check it

- After a day: `https://data.carta-europetravel.com/data/flights/_health.json`. `asked` stays under `cap`, `stops` are empty, `alarm` is empty.
- After a week: `fares.right` is the share of our fares within 10% of today's price, with `n` and the 95% interval (`low`, `high`). `noFlight.right` should be 0.99 or more.
- The monitor (`scripts/monitor/check.py`) turns red when there is an alarm or when the file is older than 12 hours.

## Way back

Set `SWEEP_PLAN = "minutes"` and `fares.enabled` to `false`, and deploy the Worker again (step 3). The box goes back by itself within minutes. Every fare stays; nothing has to be moved.

To stop all searches at once: set `LADDER_STOP_GOOGLE_FLIGHTS=1`, on the Worker with `npx wrangler deploy -c workers/flight-sweep/wrangler.toml --var LADDER_STOP_GOOGLE_FLIGHTS:1`, on the box in its env file.
