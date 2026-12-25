# Owner steps: the box rebuilds stay prices each month (T1021)

The scrape journal on R2 (`r2:carta-stays-state/state/journal_scrape.sqlite`) is the only source of bed prices. The box scrapes Hostelworld in March and September (`carta-stays-scrape.timer`, `CARTA_STAYS_SCRAPE=1`, set 2026-11-12) and builds and publishes the prices to `data/stays-live/v1/` in its monthly run (`stays` is a monthly task; `carta-monthly.timer`). The app reads that folder, so no deploy is needed for new prices.

Checked 2026-11-12: the box is on `main`, the timers are in place, but the R2 key the box (and the laptop's rclone) uses is refused on the private bucket `carta-stays-state` (HTTP 403). Until that changes the scrape cannot upload and the monthly build cannot download, and `stays` has never succeeded.

Rows: 4.

## Steps

1. **T1021-a: let the box's R2 key reach `carta-stays-state`.** Cloudflare dashboard, R2, Manage R2 API Tokens, open the token whose Access Key ID is the box's (on the box: `grep RCLONE_CONFIG_R2_ACCESS_KEY_ID ~/.config/carta/env`), Edit, under bucket scope add `carta-stays-state` with Object Read and Write, Save. Done when, on the box, `set -a; . ~/.config/carta/env; set +a; rclone lsf r2:carta-stays-state/state/` lists `journal_scrape.sqlite`. Then tell Claude: it runs `python pipeline/stays/box_stays.py --dry-run` and the real build, reads `cache/stays/gate_report.md` (T645-a), and cleans the old Xotelo, Inside Airbnb and Eurostat state out of the bucket.

2. **D10: decide how beds are measured from now on.** Booking runs a bot check at its first page, which an ordinary browser passes by itself; our October scrape went through it too. The rule is no challenge solving (ROADMAP I16), so nothing asks Booking today: the rolling refresh refuses (`hold` in `continent-app/config/refresh.json`). The scheduled task `CartaStaysBooking` is still set for March 2027 and would do the same scrape again. Decide before 2027-03-01: leave it, or switch it off in Task Scheduler. Clean sources with their limits: `requests.md` of the fix programs, 2026-12-24 20:50; first choice LiteAPI, for which you make a free sandbox key.

3. **D10: decide about the ten cities before the next build is published.** The October scrape typed the airport's name, so London, Paris, Rome, Milan, Venice, Stockholm, Warsaw, Bucharest, Oslo and Reykjavik showed the hotels at the runway. The build now leaves those lists out, and these cities have no hotel or home price. With step 5 they get a dorm bed and a private room, as an estimate (London 33 and 91 euro, Paris 37 and 81, Rome 43 and 104). Either accept that, or wait with `python pipeline/stays/box_stays.py` until they have a hotel price from another source. The same goes for 51 smaller places whose name found a namesake (Trevi showed Rome, Prato a ski resort, Cervo in Liguria showed Porto Cervo on Sardinia).

4. **D10: a free LiteAPI test key.** The steps are at the end of this file.

5. **D10: put the Hostelworld run of 2026-12-24 in the journal, before the next build.** On the laptop, in the main checkout after a pull: `python pipeline/stays/add_hostels.py --from C:/Users/Gebruiker/Documents/Portfolio/stays-gap/hostelworld/journal_scrape.sqlite`, which only counts (3,202 prices, 23 towns without a hostel), then the same with `--write`. Then upload the journal the way `scripts/stays_scrape.bat` does (it keeps a backup first), or ask Claude. Without this step the publish gate stops the build. Undo: put the backup back.

What the next build looks like, counted on the journal of October: with step 5 done, 3,298 of 3,868 rows priced (3,353 today), 55 places lose every bed price, 10,882 prices of which 6,504 are measured in the town and 4,378 read as an estimate (`q: modelled`): they rest on few properties, on Hostelworld's "from" price, or on a list that did not prove its place (115 places, Seville and Sofia among them). Ten moves are named with their reason in `pipeline/stays/gate_explain.json`: read those ten lines before you publish.

**Without step 5 the publish gate stops the build:** 78 places then lose their price and the limit is 2%, 67 places. While it stops, the old prices stay live, the wrong towns too. Most of the places that lose had a hotel list that was not theirs. Bamburgh, Wadebridge and the Isle of Harris have homes at over three times the country's median, and Faro on Gotland had one holiday village. A blind hand check of 110 lists on 2026-12-25 found no wrong list among 90 the check calls right, and 20 of 20 unchecked lists were right too: the check is strict, so some good prices read as an estimate. Another 30 lists it calls right, drawn at random, were checked against a source, two hotels each: 30 of 30 stood in their place, so at most about 1 in 9 can be wrong (95%).

**Your choice, off for now: fill in missing star prices with an estimate.** At 1,256 places we saw hotels of two, three or four stars but do not trust the price we read, so the place shows none. We can estimate it from the place's other prices: 1,722 prices more, all labelled as an estimate. Where we hid a price we do have, the estimate was 13 to 15% off (median), and one in four was more than 25% off. Only 8 could be compared with an outside site; 6 of those fitted. **A (my advice): yes, with the error shown next to it**, after a small screen change that is not built yet. **B: no**, the place keeps showing nothing for that kind. The switch is `stays.kind_guess` in `continent-app/config/pricing.json`; it works in the next bed build.

If Booking is asked again: 74 places are then searched with a corrected text (`text` in `pipeline/stays/search_text.json`, not tried yet; airport rows by the city's name). Rows captured from 2026-12-24 on count again by themselves; when a search finds nothing, the place keeps no Booking price.

The laptop scrape stays (owner, 2026-11-13): `CartaStaysBooking` and `CartaStaysHostelworld` run `scripts/stays_scrape.bat` hourly in March and September and upload the journal through wrangler, which the 403 above does not touch. Booking runs from the laptop only (it turns away datacenter addresses), never with proxies or by solving challenges (ROADMAP I16, T1052-a). Before March 2027 one question is open for Claude (ROADMAP I16): the box timer and the laptop task would both scrape Hostelworld and both upload to the same journal key, where the copy with more rows wins and the other's new rows are lost.

## Step 4 in full: a free LiteAPI test key for hotel prices (D10)

The code is on `main` once this file is. It needs a sandbox key, then one command tells us whether LiteAPI (now Nuitee Connect) has right prices for our towns and which stay types it covers. Nothing here costs money, and no card is needed for a sandbox key (read on their docs on 2026-12-24, not tried).

### What to do

1. **Make a sandbox account** at Nuitee Connect: start at `https://docs.nuitee.com` and use its sign-up link. Take the **sandbox** key, not the production key. Do not enter a card: with a card, more than 5,000 searches to one booking "may be billed".

2. **Put the key in the shell**, in PowerShell. This way it does not land in the command history or in a file:

   ```powershell
   $env:LITEAPI_KEY = Read-Host "LiteAPI key"
   ```

   Never paste the key in a chat, a file or a commit.

3. **Count first**, asks nothing:

   ```powershell
   cd "C:\Users\Gebruiker\Documents\Portfolio\Travel App"
   python scripts/quality/liteapi_trial.py --plan
   ```

   It should say 194 requests, under the cap of 200.

4. **Run the test** in the same window:

   ```powershell
   python scripts/quality/liteapi_trial.py --out liteapi-trial.json
   ```

   The pauses alone take about 10 minutes; how long LiteAPI takes to answer is not known. Then close the window, or run `Remove-Item Env:LITEAPI_KEY`.

5. **Send LiteAPI this question** (their support or sales contact), now or after the test:

   > May we store one median price per place, stay type and month for up to 60 days, and show it in our travel planner without a booking link? We would do about 3,855 searches per round and expect few bookings. Are the sandbox prices real, live prices? What are your request limits, and what do you charge above 5,000 searches per booking?

6. **Give Claude** the printed text of step 4 and their answer.

### What the output means

| Line | Meaning |
|---|---|
| `property types we do not know` | Names of their property types that we do not map yet. Those hotels were left out. Claude adds them in one place and the test can be run again. |
| `Towns with a price, per stay type` | In how many of the asked towns at least 3 properties had a price on every asked night. A type near 0 is not in LiteAPI, or its name is not mapped yet. |
| `in the reference range` | The share of prices inside the dated quote we hold for that town. Our proposed bar is 70% or more. |
| `median gap` | How far a price is from the quote, in the middle. The proposed bar is 25% or less. |
| `bias` | Plus: LiteAPI is dearer than the quotes. Minus: cheaper. |
| `95%` | The real value most likely lies between these two. A wide pair says: too few towns to be sure. |
| `Sandbox: n of m answers say so` | If it says sandbox, the prices may be made up. Then a bad score says nothing about the real prices, and a good one is no proof. |
| `STOPPED EARLY` | A refused key, a block, or six answers in a row without a price. Do not start it again at once; give Claude the line. |

### Done when

The test has run and its text is with Claude, and the question is sent. Until LiteAPI says yes in writing, no price of theirs is stored or shown: the switch `may_store` in `continent-app/config/refresh.json` stays off and the daily refresh stays on hold. If they say no, delete `liteapi-trial.json`.
