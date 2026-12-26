# Owner steps: the box rebuilds stay prices each month (T1021)

The scrape journal on R2 (`r2:carta-stays-state/state/journal_scrape.sqlite`) is the only source of bed prices. The box scrapes Hostelworld in March and September (`carta-stays-scrape.timer`, `CARTA_STAYS_SCRAPE=1`, set 2026-11-12) and builds and publishes the prices to `data/stays-live/v1/` in its monthly run (`stays` is a monthly task; `carta-monthly.timer`). The app reads that folder, so new prices need no deploy. **The first build of the new price method is the exception: the new app must be live first** (step 6 of `docs/owner/data-and-pipeline-runs.md`). The old app would add fees twice (Knokke, 3 nights: 1,109 in place of 831 euro) and show a dorm bed as Stockholm's home. Nobody has to remember this: before it publishes, the box reads the live site, and it refuses a price method that site does not know. The old prices then stay live and the rest of the run goes on, so the monthly run of 2027-01-02 cannot send it out early.

Done 2026-12-24 (T1021-a): the box's R2 key reaches the private bucket `carta-stays-state` with Object Read and Write; on the box `rclone lsf r2:carta-stays-state/state/` answers without a 403. Next is the first real build, `bash infra/hetzner/cax11/run_pipeline.sh -- --only stays`, with a read of `cache/stays/gate_report.md` (T645-a): step 6 of `docs/owner/data-and-pipeline-runs.md`. After it the old Xotelo, Inside Airbnb and Eurostat state can leave the bucket.

Rows: 4.

## Steps

1. **D10: put the Hostelworld run of 2026-12-24 in the journal, before the first build.** On the laptop, in the main checkout after a pull: `python pipeline/stays/add_hostels.py --from C:/Users/Gebruiker/Documents/Portfolio/stays-gap/hostelworld/journal_scrape.sqlite`, which only counts (3,202 prices, 23 towns without a hostel), then the same with `--write` and the upload, with a backup first. The commands, what they print and the way back: step 2 of the release day below. Without this step the publish gate stops the build.

2. **D10: decide how beds are measured from now on.** Booking runs a bot check at its first page, which an ordinary browser passes by itself; our October scrape went through it too. The rule is no challenge solving (ROADMAP I16), so nothing asks Booking today: the rolling refresh refuses (`hold` in `continent-app/config/refresh.json`). The scheduled task `CartaStaysBooking` is still set for March 2027 and would do the same scrape again. Decide before 2027-03-01: leave it, or switch it off in Task Scheduler. First choice for a clean source is LiteAPI, for which you make a free test key (step 4).

3. **D10: decide about the ten cities before the next build is published.** The October scrape typed the airport's name, so London, Paris, Rome, Milan, Venice, Stockholm, Warsaw, Bucharest, Oslo and Reykjavik showed the hotels at the runway. The build now leaves those lists out, and these cities have no hotel or home price. With step 1 they get a dorm bed and a private room, as an estimate (London 33 and 91 euro, Paris 37 and 81, Rome 43 and 104). For an entire place, which is what Viantra asks for by itself, seven of them get Airbnb's price for a home for two with "Price on Airbnb" beside it (your yes of 2026-12-26, decision 0021), and Warsaw an estimate. Bucharest and Reykjavik show the private room, with "private room" next to the price and the word "estimate" where the price opens; those two stay out of price filters, come last when sorted by price, and have no trip total. The same goes for all ten when someone asks for a hotel. A dorm bed is never shown in its place, and the first hotel or home price takes over by itself. Either accept that, or wait with `python pipeline/stays/box_stays.py` until they have a hotel price from another source. The same goes for 51 smaller places whose name found a namesake (Trevi showed Rome, Prato a ski resort, Cervo in Liguria showed Porto Cervo on Sardinia).

4. **D10: a free LiteAPI test key.** The steps are at the end of this file.

What the next build looks like, counted on the journal of October and the 3,868 places of that day (nine have left the catalogue since): with step 1 done, 3,269 of 3,868 rows priced (3,353 today), 84 places lose every bed price and 52 of those get an estimate or Airbnb's price, 10,612 prices of which 5,138 are measured in the town and 5,474 read as an estimate (`q: modelled`): they rest on few properties, on Hostelworld's "from" price, on a home price that no hotel room confirms or that stands in Spain, France, Portugal or Switzerland, or on a list that did not prove its place (115 places, Seville and Sofia among them). A traveller sees the word "Estimate" at such a bed once the price is opened, on the place page and in the price sheet; a card in a list shows the plain figure. By the word of before, a place with any scraped price, the share goes from 85.2% to 84.4% (floor 84%, not changed); by the new word, at least one price that is no estimate, it is 64.9% (floor 63%). Twelve moves are named with their reason in `pipeline/stays/gate_explain.json`: read those twelve lines before you publish.

**Without step 1 the publish gate stops the build:** 107 places then lose their price, and only a loss of 84 is named with its reason (the limit without a reason is 2%, 67 places). While it stops, the old prices stay live, the wrong towns too. Most of the places that lose had a hotel list that was not theirs. Bamburgh, Wadebridge and the Isle of Harris have homes at over three times the country's median, and Faro on Gotland had one holiday village. A blind hand check of 110 lists on 2026-12-25 found no wrong list among 90 the check calls right, and 20 of 20 unchecked lists were right too: the check is strict, so some good prices read as an estimate. Another 30 lists it calls right, drawn at random, were checked against a source, two hotels each: 30 of 30 stood in their place, so at most about 1 in 9 can be wrong (95%).

**Missing star prices get an estimate (your yes of 2026-12-25).** At 1,271 places we saw hotels of two, three or four stars but do not trust the price we read. The build works out 1,734 prices from the place's other prices and keeps them apart from the prices we found, in `guess`: they count for no share, gate or median, and no other question falls back on them. A traveller sees one only after asking for that star class, with the word "Estimate" at the bed price in the opened price. Where we hid a price we do have, the estimate was 13 to 15% off (median), and one in four was more than 25% off. Only 8 could be compared with an outside site; 6 of those fitted. To switch it off: `stays.kind_guess` to `false` in `continent-app/config/pricing.json`, then the next bed build.

If Booking is asked again: 74 places are then searched with a corrected text (`text` in `pipeline/stays/search_text.json`, not tried yet; airport rows by the city's name). Rows captured from 2026-12-24 on count again by themselves; when a search finds nothing, the place keeps no Booking price.

The laptop scrape stays (owner, 2026-11-13): `CartaStaysBooking` and `CartaStaysHostelworld` run `scripts/stays_scrape.bat` hourly in March and September and upload the journal through wrangler, not with the box's key. Booking runs from the laptop only (it turns away datacenter addresses), never with proxies or by solving challenges (ROADMAP I16, T1052-a). Before March 2027 one question is open for Claude (ROADMAP I16): the box timer and the laptop task would both scrape Hostelworld and both upload to the same journal key, where the copy with more rows wins and the other's new rows are lost.

## The release day: beds and photos in one go

One deploy of the app, one short box run, one long one (agreed 2026-12-26). It starts after the weekly run of Monday 2026-12-28 has ended. Every command below is copied as it stands. None of them has run on the box yet: they were read against the code, and the day itself was walked on a copy.

| Step | What | Time | Stop here? |
|---|---|---|---|
| 0 | Monday's run has ended; write down the live deployment | minutes | safe |
| 1 | The branch to `main` | minutes, plus 5 to 10 for CI | safe |
| 2 | Laptop: the December hostel run into the journal and up | not timed | safe |
| 3 | Box: make the beds, publish nothing. **Ends red on purpose, exit 6** | 10 minutes on the laptop, the box prints its own | safe, 24 hours |
| 4 | Box: the new app, alone | not timed | **no**: go on to 5 at once |
| 5 | Box: the beds and the decided photos live | minutes, plus the build and upload of the wire | safe |
| 6 | Box: the place pages with the new photos | 1.5 hours by the task table | safe: the old pages stay whole |

**Before the first box command, once per login:**

```bash
cd ~/carta && set -a && . ~/.config/carta/env && set +a
```

The three runs (3, 5 and 6) write to a file and go on when the connection drops. **The last line of that file is the verdict**, and it means the same on every run:

| Last line | Meaning |
|---|---|
| `done` | all green (exit 0) |
| `done, but red (exit 6): a known quality state ...` | the work is done; what is red was red before and is on a list with an end date |
| `pipeline ok, but an archive, publish or deploy step failed (exit 3)` | look for `FAILED` or `REFUSED` in the file; the step below says which ones matter |
| `pipeline FAILED (exit 1); see the log above` | something new is red and nothing went to the site: stop, send the last 60 lines to Claude |
| `another run holds ... carta-run.lock ...; not starting` | a run is going: wait until it has ended, then the same command |

### Step 0: Monday's run has ended

Box:

```bash
tail -n 3 ~/logs/weekly.log
cd ~/carta/continent-app && npx --yes wrangler@4.156.1 pages deployment list --project-name carta-app --environment production | head -8; cd ~/carta
```

- **You see:** `pipeline run finished on ... with exit 0` or `with exit 6`, with Monday's date; then a table of deployments. Write down the id of the newest one. That is the app to go back to.
- **Something else:** another exit, or no line of Monday: do not start the day before the reason is known. Send the end of Monday's log to Claude.

### Step 1: the branch to main

You hold the merge lock and give the word; the data4 session merges. By hand, in the main checkout on the laptop:

```bash
git fetch origin
git merge-base --is-ancestor origin/main origin/p15-data4-places && echo "main has not moved"
git push origin origin/p15-data4-places:main
```

- **You see:** `main has not moved`, then the push. Wait for CI on `main`. Two jobs are red and were red before: `python` with one failed test, `test_band_shares_per_kind`, and `evals` with one line, `prices.accommodation_measured`.
- **Something else:** no `main has not moved`: do not push. `main` goes into the branch first, then CI again. Any other name that is red: stop here. Nothing live has changed; ask Claude to take the merge back out of `main`.

### Step 2: the hostel run into the journal

Laptop, Git Bash, in the main checkout:

```bash
cd "/c/Users/Gebruiker/Documents/Portfolio/Travel App" && git pull --ff-only
python pipeline/stays/add_hostels.py --from C:/Users/Gebruiker/Documents/Portfolio/stays-gap/hostelworld/journal_scrape.sqlite
python pipeline/stays/add_hostels.py --from C:/Users/Gebruiker/Documents/Portfolio/stays-gap/hostelworld/journal_scrape.sqlite --write --copy C:/Users/Gebruiker/journal-up.sqlite
cd continent-app
npx wrangler r2 object get carta-stays-state/state/journal_scrape.sqlite --remote --file C:/Users/Gebruiker/journal-was.sqlite
npx wrangler r2 object put carta-stays-state/state/backup/journal_scrape-before-hostels.sqlite --remote --file C:/Users/Gebruiker/journal-was.sqlite
npx wrangler r2 object put carta-stays-state/state/journal_scrape.sqlite --remote --file C:/Users/Gebruiker/journal-up.sqlite
```

- **You see:** `3202 hostel prices, nothing written`; then `3202 hostel prices, 3202 new` and `747118 prices in ..., ready to upload` (743,916 on 2026-12-26 and 3,202 more); both times also a line with 23 towns without a hostel. Then one download and two uploads without an error.
- **Something else:** `0 new`: the rows are in already, go on. Fewer than 747,118 prices: do not upload, ask Claude. The `get` fails: stop there, because then there is no backup. A `put` fails: the same line again.
- **Back:** the last line with `journal-was.sqlite` in place of `journal-up.sqlite`.

### Step 3: make the beds, publish nothing

Box:

```bash
cd ~/carta && python3 infra/hetzner/cax11/update_code.py --repo ~/carta
nohup bash infra/hetzner/cax11/run_pipeline.sh -- --only stays > ~/day3.txt 2>&1 < /dev/null; sleep 2; tail -n 1 ~/day3.txt
grep -E "beds build waiting|box_stays:|SOFT-FAIL|known states|publish skipped|FAILED" ~/day3.txt
```

`update_code.py` is how the weekly run brings the code over. Not `git pull`: the box has files of its own, and a pull stops on them.

- **You see first:** `code update: <old> -> <new> (origin/main)`, where `<new>` is the commit of step 1. A line about files it kept is normal.
- **The last line is `done, but red (exit 6): a known quality state (the owner step in scripts/quality/rules.yaml) or a writer that kept its old files (REFUSED in the log above)`. This red end is the right end of step 3. Do not stop the day for it.** It is red because the live beds are still the old ones. They are on the list of known states until 2027-01-31, and this step publishes nothing.
- **Above it, all of these are right too:**
  - `box_stays: this build is of price method 2 and the live site knows 1; nothing published, the live files stay.`
  - `beds build waiting, made at <time> UTC, gate passed`. **This is the line that counts.**
  - `SOFT-FAIL (...) - estimation/ingestion layer; does not block the data ship and retries next run.` That is the bed task saying it published nothing.
  - `publish guard: the engine's failures are all known states`
  - `publish skipped: this run made no new split build`
- **Something else:**
  - `the gate did not pass` and no `beds build waiting`: stop the day. Most likely step 2 did not arrive. The line names the report with the reason. The old prices stay live.
  - `could not download the scrape journal` or `could not download the live build`: the same run again.
  - Last line with exit 3 and `ARCHIVE STEP FAILED` in the file: a backup did not go up. With `beds build waiting` there, go on.
  - Last line with exit 1: something is red that is not on the list. Stop the day, also when the beds wait.
  - `code update STOPPED HALFWAY` or `code update FAILED`: the same `update_code.py` line again before anything else.

### Step 4: the new app, alone

From the box, not with `node scripts/ship.mjs` from the laptop. The site carries a start index, made from the data of the machine that builds it. The laptop's data is of 2026-11-08: its index does not fit the live files, and then no card has a price until its country file is in.

First look. This changes nothing on the site:

```bash
cd ~/carta && git restore continent-app/src
~/venv/bin/python pipeline/stays/box_stays.py --waiting
```

- **You see:** `beds build waiting, made at <time> UTC, gate passed`, with a time under 24 hours ago.
- **Something else:** `NO beds build to publish: ...` with the reason: do not deploy. Do step 3 again; when it answers `REFUSED, nothing published and nothing built`, put `CARTA_STAYS_REBUILD=1` and a space before `nohup`.

(`git restore` puts the app's code back as it is on `main`. The quality check of step 3 wrote its result into the admin page, and with that the box would not recognise its own app in step 6.)

Then build and compare. Still nothing on the site:

```bash
cd ~/carta/continent-app && npm run build:pages > ~/day4.txt 2>&1 && node scripts/css-routes.mjs --check dist/assets; echo "exit $?"
node -p "require('./dist/boot.json').rank.key"; curl -s https://data.carta-europetravel.com/data/dest/_rank.json | head -c 28; echo
```

- **You see:** `exit 0`, then the same twelve characters twice, the second time inside `{"v":1,"key":"..."`. On 2026-12-26 both were `a3f8a1f460b4`; Monday's run may have changed them on both sides.
- **Something else:** another number after `exit`: stop, the reason is at the end of `~/day4.txt`. Two different keys: do not deploy, because what is on the box is not what is live. Send the end of Monday's run to Claude.

Then live:

```bash
npx --yes wrangler@4.156.1 pages deploy dist --project-name carta-app --branch main --commit-dirty=true
curl -s https://www.carta-europetravel.com/ | grep -o 'bed-prices" content="[0-9]*"'
```

- **You see:** `Deployment complete!` with an address, then `bed-prices" content="2"`. Go on to step 5 at once.
- **Something else:** the deploy fails: nothing changed, the same line again. No `content="2"`: wait a minute and look again; before that step 5 publishes nothing.
- **Between 4 and 5** a visitor has the new app on the old beds. Nothing reads 0, and 917 places say "Not available yet" in a trip. That may last while you solve something, not overnight.

### Step 5: beds and photos live

Box:

```bash
cd ~/carta
nohup bash infra/hetzner/cax11/run_pipeline.sh -- --only stays > ~/day5.txt 2>&1 < /dev/null; sleep 2; tail -n 1 ~/day5.txt
grep -E "box_stays:|SOFT-FAIL|publish guard: (PASS|REFUSED)|publish: done|deploy: done|skipped:|FAILED|REFUSED" ~/day5.txt
node scripts/quality/beds_live.mjs
node scripts/quality/photos_live.mjs
```

- **You see:**
  - `box_stays: beds build waiting, made at <time> UTC, gate passed: taken as it is`, then `box_stays: published <n> files to ...`
  - `publish guard: PASS`, then `publish: done. ...`, then `deploy: done; ...`: the box puts the matching start index live by itself
  - as last line of the file `done`, not exit 6 any more: the old beds are gone
  - `beds live: OK, price method site 2, country files 2 (built <date>), wire 2; 3247 of 3846 places with bed prices; Stockholm, 3 nights for two: 522.72 euro`. These counts are of the build of 2026-12-26; Monday's run moves them a little.
  - `photos live: NOT YET, list on, 162 of 162 cards as decided; 118 place pages still hold the other photo (...)`. **`NOT YET` is right here**: the cards are done, the pages are step 6.
- **Something else. Go by the line of `beds_live.mjs`:**
  - **`OK`, whatever the last line of the file says:** the beds are good. `DEPLOY FAILED: the prune exited non-zero` or `ARCHIVE STEP FAILED` (exit 3) is no reason to stop. With `deploy skipped: ...` or another `DEPLOY FAILED`, put the start index live by hand, otherwise somebody who was here before may see old prices on cards for up to a day:

    ```bash
    cd ~/carta/continent-app && cp dist/index.html dist/404.html && node scripts/check-pages-limits.mjs dist && npx --yes wrangler@4.156.1 pages deploy dist --project-name carta-app --branch main --commit-dirty=true; cd ~/carta
    ```

  - **`site 2, country files 1 ..., wire 1`:** nothing went out, visitors are safe. The file says why: `the live site knows 1` or `did not answer`: wait a minute, the same run. `the publish failed`: the same run. `REFUSED, nothing published and nothing built`: the same run with `CARTA_STAYS_REBUILD=1` and a space before `nohup`; it takes as long as step 3.
  - **`site 2, country files 2 ..., wire 1`:** halfway. A card shows the old price, the opened price the new one. With `PUBLISH FAILED: push-data.mjs exited non-zero` in the file the guard had passed and only the upload broke: `(cd continent-app && node scripts/r2/push-data.mjs --live)`, then look again. With anything else (`publish guard: REFUSED`, `SOFT-FAIL`, a build that failed): do not override the guard. Take the way back, app and beds.
  - **`could not look, the index of the site and the wire do not belong together`:** put the start index live by hand, the line just above.
  - **`could not look, ... answered <number>`:** a file did not answer. Look again after a minute.
- **Way back from here:** "The way back of the app and the beds", below.

### Step 6: the place pages

Box:

```bash
cd ~/carta && git restore continent-app/src
nohup bash infra/hetzner/cax11/run_pipeline.sh -- --only decided_photos,dossier > ~/day6.txt 2>&1 < /dev/null; sleep 2; tail -n 1 ~/day6.txt
grep -E "SOFT-FAIL|INCOMPLETE|publish guard: (PASS|REFUSED)|publish: done|deploy: done|skipped:|FAILED|REFUSED" ~/day6.txt
node scripts/quality/photos_live.mjs
node scripts/quality/beds_live.mjs
```

- **You see:** `done` as last line, `publish guard: PASS`, `publish: done. ...`, and `photos live: OK, list on, 162 of 162 cards as decided; 0 place pages still hold the other photo`. The beds line is the same as after step 5.
- **Something else:**
  - **`162 of 162 cards as decided; <n> place pages still hold the other photo (<ids>)`:** look for `SOFT-FAIL` first.
    - With `SOFT-FAIL`: the page build did not get through. The old pages are whole and the cards are right. The monthly run of 2027-01-02 makes the pages again. Send the 60 lines above `SOFT-FAIL` to Claude.
    - Without it: look once more after an hour. Are the ids still there, then the old photo is one of the photos of that page, while the card has the new one. **Leave it, the day is done.** Do not run it again, it gives the same answer. Send the ids to Claude; the page build then learns to skip that photo.
  - **`<n> of 162 cards as decided (not: <ids>)`:** a card is wrong. Run it once more with `--only decided_photos` alone, which takes minutes and not the hour and a half. Still there: send the ids to Claude.
  - **`publish guard: REFUSED`:** nothing of this step went out, what step 5 made stays live. Do not override, send the lines above it to Claude.
  - `deploy skipped: ...`: put the start index live by hand, as in step 5.
- **Way back:** step 22 of `docs/owner/data-and-pipeline-runs.md`. It leaves the beds alone.

After step 5 the page `/blog/`, which has no posts yet, answers "not found": the box's own deploy leaves the blog out, as after every weekly run. It is back with the next build by `build:pages`.

Do not join 5 and 6: the country bed files go live inside the bed task and the catalogue at the end of the run, so cards and opened prices would disagree for as long as the pages take. `decided_photos` does not go before `stays` either: it changes the master, and then the waiting build is refused. The ready-made trips are not part of the day (step 23 of `docs/owner/data-and-pipeline-runs.md`).

**When the day stops halfway.** After step 1, 2 or 3 the next timer run on the box (Saturday 2027-01-02 03:00, Monday 2027-01-04 09:00) puts the decided photos on the cards under the old app. That does no harm: the old app looks for our own copy, does not find it and takes Wikimedia's. The run also changes the catalogue, so a bed build that waits is then refused in words and must be made again (step 3). The monthly run of 2027-01-02 makes the beds too, and publishes them only when the new app is live. After step 4 it is, so do not leave the day there.

## The new app on the old beds, and the way back

Tested on 2026-12-26 on all 3,859 rows, with the app of `main` and the new app, each on the beds that are live and on the new ones (two people, three nights, with and without dates).

**The new app on the old beds** (between step 4 and step 5): nothing reads 0. 2,942 places have a price, without dates the same one at half of them; where it differs, a place without a home price now shows its hotel in place of a hostel room. 917 places say "Not available yet" in a trip and leave the list's price or name the private room: today they show a hostel room as a whole home, most of it a figure worked out for the country. 15 of the 100 most read are among them (Holt, Isle of Man, Ceuta, Jersey). With the new beds it is 394.

**What the counts in the bed line mean.** 3,247 places have a price from our own scrape; at 751 of them every price reads as an estimate. 218 more show only a worked-out price or Airbnb's, and 3 have only a dorm bed, so the app shows a price at 3,462. Before the release the same line says 3846 of 3846: the old beds had a figure everywhere.

### The way back of the app and the beds

**The old app on the new beds** is what must not happen: homes 33% too dear (fees twice) and 599 places without a price. So when the app goes back after step 5, the beds go back right after it.

1. **The app back.** In Cloudflare: Workers & Pages, `carta-app`, Deployments, the three dots beside the id of step 0, Rollback. Then from any computer:

   ```bash
   curl -s https://www.carta-europetravel.com/ | grep -c 'bed-prices'
   ```

   You see `0`. With `1` the new app is still there: wait a minute and look again, and do not start on the beds before it says `0`.

2. **The beds back, at once**, on the box (not needed when step 5 never published anything):

   ```bash
   cd ~/carta && set -a && . ~/.config/carta/env && set +a
   CARTA_STAYS_BACK=1 nohup bash infra/hetzner/cax11/run_pipeline.sh -- --only stays > ~/dayback.txt 2>&1 < /dev/null; sleep 2; tail -n 1 ~/dayback.txt
   grep -E "box_stays:|KNOWN STATE|publish guard: (PASS|REFUSED)|publish: done|skipped:|FAILED" ~/dayback.txt
   node scripts/quality/beds_live.mjs
   ```

   - **You see:** `box_stays: the build of <date> is back in both folders and in the master`, a `KNOWN STATE` warning, `publish guard: PASS`, `publish: done. ...`, and `deploy skipped: the live app runs other code ...`. That last one is right: the box holds the new code and the site the old. The last line is `done, but red (exit 6)`, **right again, because the old beds are the known state**. `beds_live.mjs` says `OK` with method 1 three times and `3846 of 3846`.
   - **Something else:** `the way back is closed`: see below. `holds no build; nothing changed` or `could not download the kept files`: the beds did not move, so put the new app live again (its own deployment, the same way) and ask Claude. `could not put the files back`: the same run again.

It puts back three things that the first new build kept in `r2:carta-stays-state/state/stays-before-method/`: the country files in `data/stays-live/v1/` and in `data/stays/v1/`, and the bed blocks of the box's master, and then publishes the wire from that master. After it the old app shows to the cent what it showed before. The photos on the cards stay the new ones. The publish guard lets this one fall in measured beds through, because every place carries exactly the kept beds (checksums in `went_back.json` beside the bed build); any other fall it still refuses. **This way back closes on 2027-01-31**, with the two `known_states` in `scripts/quality/rules.yaml`, or on the day they are taken out: from then on the guard refuses the old beds, and the command changes nothing and says so. The next monthly run does not undo it, because the live site does not know the new method any more. Tested with folders in place of R2 (`pipeline/stays/tests/test_publish.py`); not run on the box.

**After it has closed** (1 February and later) the kept beds are still in that folder; nothing in the code deletes them, only a next price method writes over them. To go back after all:

1. You decide: a later date in `known_states` is the owner's call.
2. One commit on `main`: a later `until`, the same for both entries in `scripts/quality/rules.yaml`. Were they taken out, put them back with the values 0.002 and 589.
3. On the box, once `python3 infra/hetzner/cax11/update_code.py --repo ~/carta` has brought that commit over, look first: `rclone lsf r2:carta-stays-state/state/stays-before-method/` must show `manifest.json`, `master.blocks` and the country files (43 on 2026-12-26).
4. The two steps above: the app back, then at once the beds.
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
