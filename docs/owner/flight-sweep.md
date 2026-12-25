# Owner step: switch on the sweep that asks the most useful fare first (D10, D13)

It is built and tested, and it is off. The sweep runs its old plan until you do this. No new subscription, no new source, no new address.

## What it changes

Google refused the Worker on 5 of the last 8 days, so today's plan does not get the searches it plans. The new plan asks less and chooses better.

"Right" is the share of asked days for which the app shows a price within 10% of the real one. A day nobody searched, or that shows a neighbour's fare that is off, counts as wrong.

| | Searches a day | A price is shown | Right | Routes and months with a fare |
|---|---|---|---|---|
| Today, counted 2026-12-24 | 35,764 planned | 66% | 26% | 72% |
| The new plan | 20,000 | 91% | 36% | 90% |
| The new plan when Google stops the Worker for good and only the box asks | 8,000 | 65% | 23% | 61% |
| Today's plan if Google never refused it | 35,764 | 94% | 41% | 92% |

The last row is there to be honest: with 80% more searches and no refusals the old plan would do better than the new one. In the 8 days we looked at it did not get that. The third row is the other side: if the Worker stays refused for weeks, the new plan ends a little under today.

Each of the four rows is a replay or a count on the same 2,809 routes from 94 of the 377 airports, which were not used to set the shares. They come from the fares held on 2026-12-24.

### By route size and days ahead, today to the new plan

| Days ahead | 1 to 7 | 8 to 14 | 15 to 30 | 31 to 60 | 61 to 104 | 105 to 180 | 181 to 314 |
|---|---|---|---|---|---|---|---|
| 400 busiest | 56% to 68% | 52% to 61% | 34% to 47% | 37% to 48% | 43% to 52% | 27% to 37% | 17% to 33% |
| 401 to 2,000 | 27% to 39% | 25% to 38% | 19% to 33% | 22% to 37% | 26% to 38% | 24% to 32% | 14% to 29% |
| the rest | 23% to 32% | 22% to 29% | 16% to 24% | 19% to 29% | 23% to 32% | 21% to 26% | 14% to 20% |
| all together | 34% to 45% | 32% to 42% | 22% to 34% | 26% to 37% | 30% to 40% | 23% to 30% | 15% to 26% |

### By route size and month ahead, today to the new plan

| Month ahead | this month | +1 | +2 | +3 | +4 | +5 | +6 | +7 | +8 | +9 |
|---|---|---|---|---|---|---|---|---|---|---|
| 400 busiest | 56% to 68% | 39% to 51% | 39% to 48% | 44% to 53% | 30% to 41% | 27% to 36% | 24% to 36% | 21% to 32% | 20% to 31% | 14% to 32% |
| 401 to 2,000 | 27% to 41% | 21% to 34% | 23% to 37% | 26% to 38% | 26% to 33% | 24% to 31% | 20% to 29% | 18% to 28% | 17% to 26% | 11% to 28% |
| the rest | 23% to 34% | 18% to 25% | 20% to 29% | 23% to 33% | 23% to 29% | 21% to 26% | 18% to 24% | 17% to 19% | 16% to 18% | 10% to 19% |
| all together | 34% to 46% | 25% to 36% | 26% to 38% | 30% to 40% | 26% to 33% | 24% to 30% | 20% to 28% | 18% to 25% | 18% to 24% | 11% to 26% |

No cell of these two tables gets worse. In the first four days three cells of the smallest routes are 0.1 to 0.5 points lower than today; after a week none is.

### Only the box asks (8,000 a day), after six weeks

| Days ahead | 1 to 7 | 8 to 14 | 15 to 30 | 31 to 60 | 61 to 104 | 105 to 180 | 181 to 314 |
|---|---|---|---|---|---|---|---|
| 400 busiest | 56% to **51%** | 52% to **42%** | 34% to 38% | 37% to 40% | 43% to **43%** | 27% to **21%** | 17% to **15%** |
| 401 to 2,000 | 27% to **25%** | 25% to **23%** | 19% to **19%** | 22% to 22% | 26% to **23%** | 24% to **17%** | 14% to 15% |
| the rest | 23% to **19%** | 22% to **17%** | 16% to **12%** | 19% to **19%** | 23% to **18%** | 21% to **12%** | 14% to **7%** |
| all together | 34% to **31%** | 32% to **27%** | 22% to **22%** | 26% to 26% | 30% to **26%** | 23% to **16%** | 15% to **12%** |

Bold is worse than today, also where it rounds to the same number. The shares per group are fixed, so every group gets fewer in step; the far months of the smallest routes lose most, from 14% to 7%.

### Today's plan, never refused (35,764 a day), after six weeks

| Days ahead | 1 to 7 | 8 to 14 | 15 to 30 | 31 to 60 | 61 to 104 | 105 to 180 | 181 to 314 |
|---|---|---|---|---|---|---|---|
| 400 busiest | 56% to 70% | 52% to 67% | 34% to 59% | 37% to 65% | 43% to 69% | 27% to 34% | 17% to 32% |
| 401 to 2,000 | 27% to 58% | 25% to 54% | 19% to 32% | 22% to 36% | 26% to 39% | 24% to 32% | 14% to 31% |
| the rest | 23% to 35% | 22% to 34% | 16% to 29% | 19% to 33% | 23% to 36% | 21% to 29% | 14% to 28% |
| all together | 34% to 54% | 32% to 51% | 22% to 39% | 26% to 43% | 30% to 45% | 23% to 31% | 15% to 30% |

### What the replay assumes

- How fast a fare goes stale comes from 494 Google pages (29,475 price days). How well a neighbouring day's fare stands in comes from 641,421 swept fares. "Right" is worked out from these two, not checked against Google fare by fare.
- One page in ten gives no answer, as on the days we know to be empty.
- The rows "new plan" and "today's plan" assume that Google does not refuse. Nobody can promise that.
- How far ahead people look is an assumption: we have no count of our own yet. It only weighs the one number for all days together, not the cells.

The first week shows what it really brings. No sweep makes every fare right: only the live read on opening a trip does that, and it stays as it is.

### What 1,000 searches a day bring, per stretch of days ahead

| Days ahead | Searches a day | Points right won | Points per 1,000 searches |
|---|---|---|---|
| 1 to 7 | 3,534 | 11.2 | 3.2 |
| 8 to 14 | 3,515 | 10.1 | 2.9 |
| 15 to 30 | 931 | 11.5 | 12.3 |
| 31 to 60 | 1,824 | 11.4 | 6.3 |
| 61 to 104 | 2,736 | 9.8 | 3.6 |
| 105 to 180 | 2,907 | 7.2 | 2.5 |
| 181 to 314 | 3,553 | 11.4 | 3.2 |

The days 15 to 60 win most per search because one fare stands in for four days on either side and stays right for longer. The shares were set so that no group loses, not so that this number is highest. It is the average win against the fares held on 2026-12-24, not what one more search would add.

## Is it free, and is there room

Yes. Every number is lower than today's, except the few reads for weighing the list.

| Limit (Workers Paid, a month) | Included | The new plan, estimated |
|---|---|---|
| D1 rows read | 25 billion | 4.6 billion (18%) |
| D1 rows written | 50 million | about 3.5 million (7%) |
| Worker CPU | 30 million ms | about 11 million ms (37%) |

Google publishes no limit. The hard stops per UTC day stand in `continent-app/config/fare-sweep.json` (`budget`): Worker 12,000 (planned 25,503 until now), box 8,000 (planned 9,940 to 10,260 until now).

When Google refuses, that source stops for a day, after a repeat for 2, 4 and then 7 days, counted over 30 days. Until now a refusal was a pause of 1 to 24 hours. The other source does not take over the work. Your choice: with `0.042` in front of `stop.days_ladder` the first pause is an hour.

## Switch it on, in this order

1. `docs/owner/flight-file-v2.md` first, if that step is still open: it is the same Worker, and one deploy does both.
2. In `continent-app/workers/flight-sweep/wrangler.toml` set `SWEEP_PLAN = "value"`, and in `scripts/monitor/targets.json` set `fares.enabled` to `true`. Commit both and push to `main`.
3. From `continent-app/`: `npx wrangler deploy -c workers/flight-sweep/wrangler.toml`
4. On the box: `git pull`, then `sudo systemctl restart carta-late-sweep.service`. The box asks the Worker what to do and follows the new plan by itself.

No database change is needed.

## Check it

- After a day: `https://data.carta-europetravel.com/data/flights/_health.json`. `asked` stays under `cap`, `stops` are empty, `alarm` is empty.
- Just before the switch and after two full days, from `continent-app/`: `node scripts/eval/fare-coverage.mjs --n 400`. It reads our own files and searches nothing. "Asked days with a price on the screen" was 65.5% on 2026-12-24 (95% 61.9 to 68.9). The replay expects 72% after one day, 76% after two and 83% after a week.
- After two days: `fares.right` in `_health.json`, the share of our fares of a day itself that are within 10% of today's price. The replay expects about 66%; with about 240 fares that is 6 points either way. It is not the 36% of the table: that one also counts days that show a neighbour's fare, or none.
- `noFlight.right` should be 0.99 or more. With 30 days a day it takes a few weeks before that number says much.
- The monitor (`scripts/monitor/check.py`) turns red when there is an alarm or when the file is older than 12 hours.

## When to switch back

- "Asked days with a price on the screen" is under 70% after two full days.
- The whole 95% interval of `fares.right` is under 60%, or surely more than 1% of the "no flight" days have a flight. Both are in `alarm`.
- Google refuses twice within a week (`stops`). Then tell the next session too: the daily number is still too high.

## Way back

Set `SWEEP_PLAN = "minutes"` and `fares.enabled` to `false`, and deploy the Worker again (step 3). The box goes back by itself within minutes. Every fare stays and nothing has to be moved. The old plan does not try to make up for the days in between. Do not use `wrangler rollback` for this: that also takes back `docs/owner/flight-file-v2.md`.

To stop all searches at once: set `LADDER_STOP_GOOGLE_FLIGHTS=1`, on the Worker with `npx wrangler deploy -c workers/flight-sweep/wrangler.toml --var LADDER_STOP_GOOGLE_FLIGHTS:1`, on the box in its env file.
