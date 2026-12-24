# Owner steps: the box rebuilds stay prices each month (T1021)

The scrape journal on R2 (`r2:carta-stays-state/state/journal_scrape.sqlite`) is the only source of bed prices. The box scrapes Hostelworld in March and September (`carta-stays-scrape.timer`, `CARTA_STAYS_SCRAPE=1`, set 2026-11-12) and builds and publishes the prices to `data/stays-live/v1/` in its monthly run (`stays` is a monthly task; `carta-monthly.timer`). The app reads that folder, so no deploy is needed for new prices.

Done 2026-12-24 (T1021-a): the box's R2 key reaches the private bucket `carta-stays-state` with Object Read and Write; on the box `rclone lsf r2:carta-stays-state/state/` answers without a 403. Next is the first real build, `python pipeline/stays/box_stays.py --dry-run` and then without `--dry-run`, with a read of `cache/stays/gate_report.md` (T645-a): step 6 of `docs/owner/data-and-pipeline-runs.md`. After it the old Xotelo, Inside Airbnb and Eurostat state can leave the bucket.

No owner steps left.

The laptop scrape stays (owner, 2026-11-13): `CartaStaysBooking` and `CartaStaysHostelworld` run `scripts/stays_scrape.bat` hourly in March and September and upload the journal through wrangler, not with the box's key. Booking runs from the laptop only (it turns away datacenter addresses), never with proxies or by solving challenges (ROADMAP I16, T1052-a). Before March 2027 one question is open for Claude (ROADMAP I16): the box timer and the laptop task would both scrape Hostelworld and both upload to the same journal key, where the copy with more rows wins and the other's new rows are lost.
