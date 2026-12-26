# Owner steps: the box rebuilds stay prices each month (T1021)

The scrape journal on R2 (`r2:carta-stays-state/state/journal_scrape.sqlite`) is the only source of bed prices. The box scrapes Hostelworld in March and September (`carta-stays-scrape.timer`, `CARTA_STAYS_SCRAPE=1`, set 2026-11-12) and builds and publishes the prices to `data/stays-live/v1/` in its monthly run (`stays` is a monthly task; `carta-monthly.timer`). The app reads that folder, so new prices need no deploy. **The first build of the new price method is the exception: the new app must be live first** (step 6 of `docs/owner/data-and-pipeline-runs.md`). The old app would add fees twice (Knokke, 3 nights: 1,109 in place of 831 euro) and show a dorm bed as Stockholm's home. Nobody has to remember this: before it publishes, the box reads the live site, and it refuses a price method that site does not know. The old prices then stay live and the rest of the run goes on, so the monthly run of 2027-01-02 cannot send it out early.

Done 2026-12-24 (T1021-a): the box's R2 key reaches the private bucket `carta-stays-state` with Object Read and Write; on the box `rclone lsf r2:carta-stays-state/state/` answers without a 403. Next is the first real build, `bash infra/hetzner/cax11/run_pipeline.sh -- --only stays`, with a read of `cache/stays/gate_report.md` (T645-a): step 6 of `docs/owner/data-and-pipeline-runs.md`. After it the old Xotelo, Inside Airbnb and Eurostat state can leave the bucket.

Rows: 4.

## Steps

1. **D10: put the Hostelworld run of 2026-12-24 in the journal, before the first build.** On the laptop, in the main checkout after a pull: `python pipeline/stays/add_hostels.py --from C:/Users/Gebruiker/Documents/Portfolio/stays-gap/hostelworld/journal_scrape.sqlite`, which only counts (3,202 prices, 23 towns without a hostel), then the same with `--write`. Then upload the journal the way `scripts/stays_scrape.bat` does (it keeps a backup first), or ask Claude. Without this step the publish gate stops the build. Undo: put the backup back.

2. **D10: decide how beds are measured from now on.** Booking runs a bot check at its first page, which an ordinary browser passes by itself; our October scrape went through it too. The rule is no challenge solving (ROADMAP I16), so nothing asks Booking today: the rolling refresh refuses (`hold` in `continent-app/config/refresh.json`). The scheduled task `CartaStaysBooking` is still set for March 2027 and would do the same scrape again. Decide before 2027-03-01: leave it, or switch it off in Task Scheduler. First choice for a clean source is LiteAPI, for which you make a free test key (step 4).

3. **D10: decide about the ten cities before the next build is published.** The October scrape typed the airport's name, so London, Paris, Rome, Milan, Venice, Stockholm, Warsaw, Bucharest, Oslo and Reykjavik showed the hotels at the runway. The build now leaves those lists out, and these cities have no hotel or home price. With step 1 they get a dorm bed and a private room, as an estimate (London 33 and 91 euro, Paris 37 and 81, Rome 43 and 104). For an entire place, which is what Viantra asks for by itself, seven of them get Airbnb's price for a home for two with "Price on Airbnb" beside it (your yes of 2026-12-26, decision 0021), and Warsaw an estimate. Bucharest and Reykjavik show the private room, with "private room" next to the price and the word "estimate" where the price opens; those two stay out of price filters, come last when sorted by price, and have no trip total. The same goes for all ten when someone asks for a hotel. A dorm bed is never shown in its place, and the first hotel or home price takes over by itself. Either accept that, or wait with `python pipeline/stays/box_stays.py` until they have a hotel price from another source. The same goes for 51 smaller places whose name found a namesake (Trevi showed Rome, Prato a ski resort, Cervo in Liguria showed Porto Cervo on Sardinia).

4. **D10: a free LiteAPI test key.** The steps are at the end of this file.

What the next build looks like, counted on the journal of October and the 3,868 places of that day (nine have left the catalogue since): with step 1 done, 3,269 of 3,868 rows priced (3,353 today), 84 places lose every bed price and 52 of those get an estimate or Airbnb's price, 10,612 prices of which 5,138 are measured in the town and 5,474 read as an estimate (`q: modelled`): they rest on few properties, on Hostelworld's "from" price, on a home price that no hotel room confirms or that stands in Spain, France, Portugal or Switzerland, or on a list that did not prove its place (115 places, Seville and Sofia among them). A traveller sees the word "Estimate" at such a bed once the price is opened, on the place page and in the price sheet; a card in a list shows the plain figure. By the word of before, a place with any scraped price, the share goes from 85.2% to 84.4% (floor 84%, not changed); by the new word, at least one price that is no estimate, it is 64.9% (floor 63%). Twelve moves are named with their reason in `pipeline/stays/gate_explain.json`: read those twelve lines before you publish.

**Without step 1 the publish gate stops the build:** 107 places then lose their price, and only a loss of 84 is named with its reason (the limit without a reason is 2%, 67 places). While it stops, the old prices stay live, the wrong towns too. Most of the places that lose had a hotel list that was not theirs. Bamburgh, Wadebridge and the Isle of Harris have homes at over three times the country's median, and Faro on Gotland had one holiday village. A blind hand check of 110 lists on 2026-12-25 found no wrong list among 90 the check calls right, and 20 of 20 unchecked lists were right too: the check is strict, so some good prices read as an estimate. Another 30 lists it calls right, drawn at random, were checked against a source, two hotels each: 30 of 30 stood in their place, so at most about 1 in 9 can be wrong (95%).

**Missing star prices get an estimate (your yes of 2026-12-25).** At 1,271 places we saw hotels of two, three or four stars but do not trust the price we read. The build works out 1,734 prices from the place's other prices and keeps them apart from the prices we found, in `guess`: they count for no share, gate or median, and no other question falls back on them. A traveller sees one only after asking for that star class, with the word "Estimate" at the bed price in the opened price. Where we hid a price we do have, the estimate was 13 to 15% off (median), and one in four was more than 25% off. Only 8 could be compared with an outside site; 6 of those fitted. To switch it off: `stays.kind_guess` to `false` in `continent-app/config/pricing.json`, then the next bed build.

If Booking is asked again: 74 places are then searched with a corrected text (`text` in `pipeline/stays/search_text.json`, not tried yet; airport rows by the city's name). Rows captured from 2026-12-24 on count again by themselves; when a search finds nothing, the place keeps no Booking price.

The laptop scrape stays (owner, 2026-11-13): `CartaStaysBooking` and `CartaStaysHostelworld` run `scripts/stays_scrape.bat` hourly in March and September and upload the journal through wrangler, not with the box's key. Booking runs from the laptop only (it turns away datacenter addresses), never with proxies or by solving challenges (ROADMAP I16, T1052-a). Before March 2027 one question is open for Claude (ROADMAP I16): the box timer and the laptop task would both scrape Hostelworld and both upload to the same journal key, where the copy with more rows wins and the other's new rows are lost.

## The release day: beds and photos in one go

One deploy of the app, one short box run, one long one (agreed 2026-12-26). It starts after the weekly run of Monday 2026-12-28 has ended. On the box every command starts with `set -a; . ~/.config/carta/env; set +a`.

| Step | What | Time | Stop here? |
|---|---|---|---|
| 0 | Monday's run has ended. Write down the id of the live deployment | | safe |
| 1 | Merge the branch to `main` (CI green by name). Nothing live changes by itself; see "When the day stops halfway" | 5 to 10 min | safe |
| 2 | Step 1 at the top of this file, on the laptop: the December hostel run into the journal and up | not timed | safe |
| 3 | Box, after a pull: `bash infra/hetzner/cax11/run_pipeline.sh -- --only stays`. Look in the output for the line `beds build waiting, made at ..., gate passed`. The run itself goes on after it and ends red, most likely with exit 6 ("done, but red"), because the old beds are a known state: expected in this step only | 10 min on the laptop, the box prints its own | safe, 24 hours |
| 4 | Look: `~/venv/bin/python pipeline/stays/box_stays.py --waiting` must say the same line. Then the app alone, once: `node scripts/ship.mjs --live --app-only` from `main` (without `--app-only` it starts with a data upload, and a laptop's data is too old) | as with every app deploy | no: go on to 5 at once |
| 5 | Box: the same command as in 3. Beds in the app, and the decided photos on the cards by the same write. Then from any computer `node scripts/quality/beds_live.mjs` | 1 to 2 min on the laptop, plus the build and upload of the wire | safe |
| 6 | Box: `... run_pipeline.sh -- --only decided_photos,dossier`: the place pages with the new photos. Then `node scripts/quality/photos_live.mjs` | 1.5 hours by the task table, most of it harvests | safe at any point: the old pages stay whole |

Do not join 5 and 6: the country bed files go live inside the bed task and the catalogue at the end of the run, so cards and opened prices would disagree for as long as the pages take. `decided_photos` does not go before `stays` either: it changes the master, and then the waiting build is refused. The ways back are apart: below for the app and the beds, step 22 of `data-and-pipeline-runs.md` for the photos. The ready-made trips are not part of it (step 23 there).

**When the day stops halfway.** After step 1, 2 or 3 the next timer run on the box (Saturday 2027-01-02 03:00, Monday 2027-01-04 09:00) puts the decided photos on the cards under the old app. That does no harm: the old app looks for our own copy, does not find it and takes Wikimedia's. The run also changes the catalogue, so a bed build that waits is then refused in words and must be made again (step 3). The monthly run of 2027-01-02 makes the beds too, and publishes them only when the new app is live.

## App before beds, and the way back

Tested on 2026-12-26 on all 3,859 rows, with the app of `main` and the new app, each on the beds that are live and on the new ones (two people, three nights, with and without dates).

**The new app on the old beds** (from the deploy until the bed run is through): nothing reads 0. 2,942 places have a price, without dates the same one at half of them; where it differs, a place without a home price now shows its hotel in place of a hostel room. 917 places say "Not available yet" in a trip and leave the list's price or name the private room: today they show a hostel room as a whole home, most of it a figure worked out for the country. 15 of the 100 most read are among them (Holt, Isle of Man, Ceuta, Jersey). With the new beds it is 394. So make the beds before the deploy and publish them right after it:

1. **Before the deploy**, on the box: `set -a; . ~/.config/carta/env; set +a`, then `bash infra/hetzner/cax11/run_pipeline.sh -- --only stays`. It makes the beds and judges them, sees that the live site does not know the new prices yet, and stops there with the line `beds build waiting, made at <time> UTC, gate passed`. The quality check comes after it, so it is not the last line, and the run ends red as the table says. Later, just before the deploy, `~/venv/bin/python pipeline/stays/box_stays.py --waiting` says the same line again when the build is still good (under 24 hours old, same journal, places, code and live files), or `NO beds build to publish` with the reason; it downloads and changes nothing. Nothing changes for a traveller. The lines "start" and "end" say how long each part takes on the box (not known yet; on the laptop the build takes 10 minutes).
2. **The deploy**: the app alone, `node scripts/ship.mjs --live --app-only` from `main`.
3. **At once after it**, within 24 hours of step 1: the same command as in step 1. It takes the build that waits as it is, so what is left is the publish, the wire and its upload. If the build is older than that, or the journal, the code, the master or the live files changed in between, it publishes nothing and builds nothing, and says why. `CARTA_STAYS_REBUILD=1` before the same command makes a new one, which takes as long as in step 1.
4. **See that it worked**, from any computer with the repo: `node scripts/quality/beds_live.mjs`. It should say `beds live: OK, price method site 2, country files 2, wire 2; 3247 of 3846 places with bed prices; Stockholm, 3 nights for two: 522.72 euro` (the counts of the build of 2026-12-26; a newer scrape moves them a little). 3,247 places have a price from our own scrape; at 751 of them every price reads as an estimate. 218 more show only a worked-out price or Airbnb's, and 3 have only a dorm bed, so the app shows a price at 3,462. Before the release the same line says 3846 of 3846: the old beds had a figure everywhere. The command needs the app's packages (`npm ci` in `continent-app/`). `NOT TOGETHER` with site 2 and country files 1: run step 3 again. With site 1 and country files 2: the app went back alone, so run the way back below.

**The old app on the new beds** is what must not happen: homes 33% too dear (fees twice) and 599 places without a price. So after a rollback of the app the beds go back too, on the box, with one command:

`set -a; . ~/.config/carta/env; set +a`, then `CARTA_STAYS_BACK=1 bash infra/hetzner/cax11/run_pipeline.sh -- --only stays`

It puts back three things that the first new build kept in `r2:carta-stays-state/state/stays-before-method/`: the country files in `data/stays-live/v1/` and in `data/stays/v1/`, and the bed blocks of the box's master, and then publishes the wire from that master. After it the old app shows to the cent what it showed before. The publish guard lets this one fall in measured beds through, because every place carries exactly the kept beds (checksums in `went_back.json` beside the bed build); any other fall it still refuses. **This way back closes on 2027-01-31**, with the two `known_states` in `scripts/quality/rules.yaml`, or on the day they are taken out: from then on the guard refuses the old beds, and the command changes nothing and says so. The next monthly run does not undo it, because the live site does not know the new method any more. Without the kept files it stops and changes nothing. Tested with folders in place of R2 (`pipeline/stays/tests/test_publish.py`); not run on the box.

**After it has closed** (1 February and later) the kept beds are still in that folder; nothing in the code deletes them, only a next price method writes over them. To go back after all:

1. You decide: a later date in `known_states` is the owner's call.
2. One commit on `main`: a later `until`, the same for both entries in `scripts/quality/rules.yaml`. Were they taken out, put them back with the values 0.002 and 589.
3. On the box, after the pull, look first: `rclone lsf r2:carta-stays-state/state/stays-before-method/` must show `manifest.json`, `master.blocks` and the country files (43 on 2026-12-26).
4. Roll the app back, then at once the command above.
5. `node scripts/quality/beds_live.mjs` must say OK with method 1 three times.

A place added after the release has no old bed. Tried with folders and the clock on 2027-02-01, not on the box.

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
   python scripts/quality/liteapi_trial.py --out "$HOME\liteapi-trial.json"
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

The test has run and its text is with Claude, and the question is sent. Until LiteAPI says yes in writing, no price of theirs is stored or shown: the switch `may_store` in `continent-app/config/refresh.json` stays off and the daily refresh stays on hold. If they say no, delete `liteapi-trial.json` from your home folder.
