# Owner steps: known empties and weeks 27 to 45 in the Worker (D10)

The Worker takes over weeks 27 to 45, which nobody has asked since the box's late sweep went off on 2026-12-25, without asking Google more than today. It finds the room by asking less often on weekdays where a route never flies, and by leaving out one in three of the busiest routes' days 61 to 104. Only what is really left out is spent on the far weeks, search for search. Built and tested, off: `SWEEP_LATE = "off"` in `continent-app/workers/flight-sweep/wrangler.toml`.

## What it does to what a traveller sees

Replays of 62 days on the real code, learning from zero. Share of route-weeks with a fare that shows, mean of day 28 to 62; in brackets weighted by travellers. "Refusals" are those of 17 to 24 December, coming back every eight days. Each cell: from today's plan to with it on.

| Days ahead | Winter, refusals | Winter, calm | April, refusals | April, calm |
|---|---|---|---|---|
| 1 to 14 | 55.9 (80.5) to 57.1 (82.1) | 69.5 (97.2) to 69.3 (97.1) | 63.5 (74.8) to 66.2 (77.7) | 83.6 (94.5) to 83.1 (94.4) |
| 15 to 90 | 62.8 (85.3) to 62.8 (85.7) | 63.6 (86.4) to 63.3 (86.2) | 58.9 (72.5) to 67.3 (82.0) | 68.7 (83.2) to 68.3 (83.1) |
| 91 to 182 | 55.8 (72.8) to 57.4 (77.9) | 56.8 (74.0) to 58.6 (79.2) | 48.7 (68.9) to 53.4 (75.8) | 54.3 (75.3) to 58.5 (80.9) |
| 183 to 314 | 0 to 12.8 (44.2) | 0 to 16.4 (50.0) | 0 to 2.7 (18.3) | 0 to 30.5 (66.9) |
| Price within 10%, days 15 to 90 | 36.9 (44.2) to 36.6 (43.5) | 37.3 (44.9) to 37.1 (44.3) | 31.9 (38.6) to 35.6 (42.1) | 36.3 (43.2) to 36.1 (42.7) |
| Searches a day | 21,306 to 21,520 | 26,406 to 26,414 | 22,757 to 22,549 | 30,808 to 30,675 |

- **It asks no more than today.** What was asked and what was still owed after 62 days, together: 1,349,600 against 1,353,344 with today's plan (winter, refusals), and 1,637,714 against 1,637,173 (winter, calm: 541 more, 0.03%). In the row above the winter with refusals shows 214 a day more: that is today's plan caught up sooner (15,379 owed at the end against 32,357), not extra work. In that replay 9,101 searches were still saved up at the end; if all of them are spent it is 0.4% above today's plan.
- **What it costs.** Without refusals days 1 to 14 lose 0.2 to 0.5 points and days 15 to 90 lose 0.3 to 0.4; the share of right prices there loses 0.2. With refusals no fares are lost there; right prices lose 0.3 points in winter and gain 3.7 in April.
- **What it brings.** Weeks 27 to 45 come back for the busiest routes first: 400 to 5,000 of about 10,500 routes in a turn of a month. The other routes show no swept fare there.
- **After a week with many refusals in spring it brings little** (2.7%, in brackets 18.3%): what is owed is asked first and fills the room.
- The season outside these replays: 40 calm days from July, by the judge: weeks 27 to 45 from 0 to 32.9 (65.8), 0.04% more searches, days 1 to 14 lose 0.7 and days 15 to 90 lose 0.4.
- After three days without an answer in winter: days 1 to 14 at 55.1 (79.8), days 15 to 90 at 62.4, 91 to 182 at 56.8 and 183 to 314 at 10.6 (39.8). Today's plan then gives 53.9, 62.1, 55.4 and 0.
- 0.1 to 0.9% of the route-weeks that do have a flight show nothing because the weekday was taken for empty. On such a weekday one date in four is still asked, always the same dates; the other three are not. The first flight found, also by a traveller's own search, takes the weekday off the list at once, until it keeps coming back empty again.
- The busiest minute stays at 41 searches, the busiest day of all replays was 35,077 searches (today's plan: 35,426). One day may be a little busier than today's: in the calm winter 34,650 against 34,295.

## What stops it

- `MINUTE_CAP` 38 a minute, no late search on a day past 29,250 searches, and nothing at all past `DAY_STOP` 40,000 a day (works with the switch off too, and `_health.json` says so). These are our own politeness, not a limit of the Cloudflare plan.
- A pause, the stop rule and half pace work as before; at half pace and at night no late search is asked. Only a normal page of Google teaches that a weekday is empty: a refused, odd, dead or unfinished answer teaches nothing (test "a dead or refused minute teaches nothing, nor does the search for new routes").

## What it takes of the Cloudflare plan

We are on Workers Paid. Amounts a month from Cloudflare's pages, read 2026-12-26. "Average" is a normal day with it on; "busiest" is an upper bound, the busiest replayed day with every fare new and every route on the list, as if every day were that day.

| | Included a month | Now, last 24 hours | On, average day | On, busiest day | Of the plan, average and busiest |
|---|---|---|---|---|---|
| D1 rows read | 25 billion | 162.7 million | 167 million | 282 million | 20%, 34% |
| D1 rows written | 50 million | 76,000 | 109,000 | 293,000 | 7%, 18% |
| Worker requests | 10 million | 1,584 | 1,584 | 1,584 | 0.5%, 0.5% |
| Worker CPU | 30 million ms | not measured | 230 s | 355 s | 23%, 36% |
| R2 writes (class A) | 1 million | 2,920 | 2,920 | 8,928 | 9%, 27% |

- The CPU figures come from this laptop (9.3 ms a page, up to 20 ms planning a minute), not from Cloudflare. The far weeks' own part is about 3%. The search for new routes (about 1,964 a day) is not in the replays, and a calm winter day asks more than the average here: count on 29% on such a day and 37% on the busiest.
- Visitors and ships use the same amounts; that part was not measured. Nothing here passes 70%. The first to reach a ceiling would be the CPU; then set `SWEEP_LATE` to "known" (see "Changing the switch"): what is left out stays left out and no late week is added, about 1,500 searches a day less in winter and 2,800 in April (6 to 9%, of the CPU too).
- With the switch off the Worker already learns: about 17,100 small rows a day at the stop rule "runs" (16,400 at the strict one), and at most 5,400 for the list. While the sweep is paused it learns nothing, and silence never makes a weekday empty.

## Steps, in this order, from `continent-app/`

First `p15-logic4-lateweeks` is merged into main (`--no-ff`), and everything below runs from that main. From an older checkout steps 1 and 2 give no error and do nothing.

1. The two tables: `npx wrangler d1 execute carta_flights --remote --file workers/flight-sweep/schema.sql`. It only adds what is missing; no existing table changes.
2. The Worker with the switch off: `npx wrangler deploy -c workers/flight-sweep/wrangler.toml`. From now on it learns which weekdays are empty; what it asks stays the same.
3. From the same day, once a day, until three weeks after step 5: `node scripts/quality/sweep_coverage.mjs --log <file>`, from the repo root, always the same file. Nothing starts it by itself, and each run adds one line, so run it once a day. The published files keep no history: a day that is skipped is gone, and without this log number 1 below cannot be judged. The ten values of a line, in this order: the time, the airports counted, then the share with a fare for all routes and for the busiest 400: days 1 to 14 (3 and 4), 15 to 90 (5 and 6), 91 to 182 (7 and 8), 183 to 314 (9 and 10). If value 2 is clearly lower than the day before, some files did not load: take that line out and run it again.
4. The app with the next ship: a traveller's search that finds a flight is kept for everybody (`SWEEP_DB` in `continent-app/wrangler.toml`).
5. Not before 22 January 2027 (see "What the log should show"), when the log of step 3 holds the 14 days before it and the last three full days had under 18% dead minutes: first run the query of number 2 for the 14 days before today and write the answer down, because the table keeps three weeks and later those days are gone. Then set `SWEEP_LATE` to "on", as under "Changing the switch", and deploy the Worker again. The dead minutes of the last three days: the same query, with those days filled in.
6. The longer list of busiest routes (5,000, was 2,000) comes with the next monthly route list. Until then weeks 27 to 45 go to 2,000 routes at most; the table above is for 5,000. After that list is in, the way back also needs the count in its test (`realRoutes.rank.length` in `continent-app/tests/flightSweep.test.mjs`) put to the new number.
7. Read the numbers below: number 2 between day 14 and day 21 after step 5, numbers 1 and 3 on day 21. Write `knownTested` down before you ever switch off, because `/status` shows it only while the switch is on or "known".

### Changing the switch

For every value ("on", "known" or "off"): change `SWEEP_LATE` in `continent-app/workers/flight-sweep/wrangler.toml` and the same value in the test `the live setting is off` (`continent-app/tests/lateWeeks.test.mjs`), commit both to main and push, then deploy. Without the test main's checks go red; without the commit the next deploy from main puts the old value back without a word.

## The three numbers that decide

| Number | Where | It stays when |
|---|---|---|
| 1. The near days do not pay | the log of step 3, values 3 and 5 (all routes): mean of the 14 days before step 5 against days 8 to 21 after it | days 1 to 14 no more than 4 points lower, days 15 to 90 not lower at all (in March to May no more than 4.2 lower) |
| 2. Google's answer | the query below: the answer written down at step 5 against the 14 days after it, read between day 14 and day 21 | the dead share is no more than a third higher (19 to 25 December: 8.3 to 13.9% a day) |
| 3. What it brings, and what it gets wrong | three weeks after step 5: the log, value 10 (days 183 to 314, busiest 400); and `late.knownTested` on the Worker's `/status` (address in `docs/owner/flights-dense-deploy.md`) | busiest 400 at 60% or more; and at most 10% of the known empties that were asked had a flight (`flew` of `asked`) |

- Number 1: days 1 to 14 swing by themselves. In the replay of today's plan alone they fell by up to 3.9 points between two such spans, so 2 points would have been a false alarm in 6 of 22 cases; 4 and 2 gave none. That is a winter: in the April replay with many refusals, which starts without fares, today's plan alone fell more than 2 points on days 15 to 90 in 13 of 28 such spans (worst 4.2), so if days 8 to 21 fall in spring, days 15 to 90 may be 4.2 lower. In winter they may not be lower at all, because today's plan by itself still climbs about 2 points in that time (1.8 to 3.7 in the replays): a loss of 2 would show as no change.
- Number 2, from `continent-app`: `npx wrangler d1 execute carta_flights --remote --command="SELECT 100.0 * SUM(jobs >= 5 AND ok + empty = 0) / SUM(jobs >= 5) AS dead FROM runs WHERE minute >= <from> AND minute < <to>"` (a minute is the seconds since 1970 divided by 60; the table keeps three weeks and gives no error when older days are asked). The column `blocked` holds refusals and odd pages together, so it cannot stand for the 429s, and a minute that a 429 ends holds too few searches to count here. The 429s show in `halfBefore` on `/status`: three of them within a day bring half pace.
- Number 3: the replay gave 3.4 to 3.6% in April and 7.2 to 7.8% in winter over the whole run and up to 13.5% (33 of 245) in the first week, when little is learned. Over 10%: known empties go off (`SWEEP_LATE` to "off", the late weeks with them) and we look at their age. `knownTested` never starts again by itself: after switching off and on, note where it stood. In the winter replays the busiest 400 stood at 77 and 84% after three weeks, and never under 69% in the two weeks after that, so 60% leaves room for a bad week.

One of the three fails: back to today's plan.

## What the log should show before the switch

The log starts on 26 December 2026, in the pause, with the sweep still catching up. The days of the pause and of the catching up must not count as "before": they are low, so every later number looks like a gain. From 8 January the replay is nearly level, so "before" is 8 to 21 January and the switch is on 22 January at the earliest.

Today's plan in the replay, share of route-weeks with a fare, all routes (value 3, 5, 7 and 9), calm and with the refusals of 19 to 25 December repeated:

| Day of the log, about 10:00 UTC | 1 to 14: calm, refusals | 15 to 90: calm, refusals | 91 to 182: calm, refusals | 183 to 314: both |
|---|---|---|---|---|
| 26 December (measured) | 54.1 | 34.2 | 47.6 | 33.3 |
| 27 December | 48, 45 | 34, 33 | 45, 45 | 30 |
| 28 December | 59, 39 | 38, 33 | 46, 44 | 29 |
| 30 December | 69, 43 | 41, 39 | 46, 45 | 26 |
| 1 January | 70, 60 | 47, 47 | 48, 48 | 23 |
| 4 January | 70, 68 | 51, 49 | 48, 46 | 19 |
| 8 January | 69, 56 | 59, 57 | 50, 49 | 13 |
| 14 January | 69, 45 | 60, 58 | 50, 48 | 4 |
| 22 January | 70, 49 | 62, 61 | 56, 54 | 0 |

Days 1 to 14 swing with the refusals (37 to 71), so one low day says little there. Days 15 to 90 hardly do: they are the ones to watch. More than 5 points under both figures for three days in a row means that the real sweep does not do what the replay says.

## Way back

- Set `SWEEP_LATE` to "off", as under "Changing the switch", and deploy the Worker. The next minute asks today's plan again; fares already found stay until they are too old.
- The code (merge the branch with `--no-ff`, so there is one merge to take back): first the switch to "off", committed, then `git revert -m 1 <the merge of p15-logic4-lateweeks into main>`, then deploy the Worker and the app. One command, nothing else: the undo in the message of commit `6ea9691173` is wrong and would take out other people's work.
- The two tables may stay, unused. To remove them: `workers/flight-sweep/schema-down-2026-12-25.sql`, after the Worker and the app are deployed. That is one-way: what was learned is lost, no fare is.
