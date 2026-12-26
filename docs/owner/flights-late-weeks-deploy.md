# Owner steps: known empties and weeks 27 to 45 in the Worker (D10)

The Worker takes over weeks 27 to 45, which nobody has asked since the box's late sweep went off on 2026-12-25, without asking Google more than today. It finds the room by asking less often on weekdays where a route never flies, and by leaving out one in three of the busiest routes' days 61 to 104. Built and tested, off: `SWEEP_LATE = "off"` in `continent-app/workers/flight-sweep/wrangler.toml`.

## What it does to what a traveller sees

Replay of 62 days on the real code, learning from zero, with the refusals of 17 to 24 December coming back every eight days. Share of route-weeks with a fare that shows, mean of day 28 to 62; in brackets weighted by travellers.

| Days ahead | Today's plan | With it on |
|---|---|---|
| 1 to 14 | 55.9 (80.5) | 57.1 (82.1) |
| 15 to 90 | 62.8 (85.3) | 62.8 (85.7) |
| 91 to 182 | 55.8 (72.8) | 57.1 (77.5) |
| 183 to 314 | 0.0 (0.0) | 10.6 (40.0), in calm weeks 19.9 (54.7) |
| Searches a day, busiest minute | 21,306, 41 | 21,310, 41 |

- Weeks 27 to 45 come back for the busiest 1,300 to 2,700 routes. The other routes show no swept fare there.
- After three days without an answer days 1 to 14 are back within a point nine days later (today's plan: ten). Weeks 27 to 45 stay 2 to 3 points lower until their next turn, a month later.
- The price: 0.2 to 0.8% of the route-weeks that do have a flight show nothing because the weekday was taken for empty. A date on such a weekday is still asked one time in four, and the first flight found, also by a traveller's own search, puts the weekday right at once.

## What stops it

- `MINUTE_CAP` 38 a minute, no late search on a day past 29,250 searches, and nothing at all past `DAY_STOP` 40,000 a day (works with the switch off too). These are our own politeness, not a limit of the Cloudflare plan.
- Cloudflare: the Workers Paid plan we have. About 25,000 more rows written a day and about 4 million more read, inside what the plan includes (50 million written and 25 billion read a month).
- A pause, the stop rule and half pace work as before; at half pace and at night no late search is asked.

## Steps, in this order, from `continent-app/`

1. The two tables: `npx wrangler d1 execute carta_flights --remote --file workers/flight-sweep/schema.sql` (only adds what is missing).
2. The Worker with the switch off: `npx wrangler deploy -c workers/flight-sweep/wrangler.toml`. From now on it learns which weekdays are empty; what it asks stays the same.
3. The app with the next ship: a traveller's search that finds a flight is kept for everybody (`SWEEP_DB` in `continent-app/wrangler.toml`).
4. Two weeks later at the earliest: write down the numbers below, set `SWEEP_LATE = "on"`, deploy the Worker again.
5. The longer list of busiest routes (5,000, was 2,000) comes with the next monthly route list. Until then weeks 27 to 45 go to 2,000 routes at most; in the replay with refusals that makes no difference (1,804 reached), in calm weeks it does (2,762).

## The three numbers that decide, two weeks after step 4

| Number | Where | It stays when |
|---|---|---|
| 1. Days 1 to 14 and 15 to 90 | `node scripts/quality/sweep_coverage.mjs`, every day; mean of the 14 days before and after, days after a stop left out of both | neither is more than 2 points lower |
| 2. Google's answer | table `runs`: dead minutes and 429s per 1,000 searches, 14 days before and after, same hours of the day | neither is more than a third higher |
| 3. What it brings, and what it gets wrong | the same script, days 183 to 314, busiest 400; and `late.knownTested` on the Worker's `/status` | busiest 400 at 60% or more, and at most 12% of the known empties that were asked had a flight (`flew` of `asked`; replay: 7.8%, worst week 13.5%) |

One of the three fails: back to today's plan.

## Way back

- `SWEEP_LATE = "off"` and deploy the Worker. The next minute asks today's plan again; fares already found stay until they are too old.
- The code: `git revert` the commits named D10 in the merge, deploy. The tables: `workers/flight-sweep/schema-down-2026-12-25.sql`, after the deploy. That is one-way: what was learned is lost, no fare is.
