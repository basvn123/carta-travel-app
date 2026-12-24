# Owner steps: the box rebuilds stay prices each month (T1021)

The scrape journal on R2 (`r2:carta-stays-state/state/journal_scrape.sqlite`) is the only source of bed prices. The box scrapes Hostelworld in March and September (`carta-stays-scrape.timer`, `CARTA_STAYS_SCRAPE=1`, set 2026-11-12) and builds and publishes the prices to `data/stays-live/v1/` in its monthly run (`stays` is a monthly task; `carta-monthly.timer`). The app reads that folder, so no deploy is needed for new prices.

Checked 2026-11-12: the box is on `main`, the timers are in place, but the R2 key the box (and the laptop's rclone) uses is refused on the private bucket `carta-stays-state` (HTTP 403). Until that changes the scrape cannot upload and the monthly build cannot download, and `stays` has never succeeded.

Rows: 2.

## Steps

1. **T1021-a: let the box's R2 key reach `carta-stays-state`.** Cloudflare dashboard, R2, Manage R2 API Tokens, open the token whose Access Key ID is the box's (on the box: `grep RCLONE_CONFIG_R2_ACCESS_KEY_ID ~/.config/carta/env`), Edit, under bucket scope add `carta-stays-state` with Object Read and Write, Save. Done when, on the box, `set -a; . ~/.config/carta/env; set +a; rclone lsf r2:carta-stays-state/state/` lists `journal_scrape.sqlite`. Then tell Claude: it runs `python pipeline/stays/box_stays.py --dry-run` and the real build, reads `cache/stays/gate_report.md` (T645-a), and cleans the old Xotelo, Inside Airbnb and Eurostat state out of the bucket.

2. **D10: every bed price measured, in the March 2027 scrape.** Nothing to start by hand: the scheduled laptop run picks the new plan up once the merged code is in the main checkout (`git pull` there). What is different: the 511 places that never got a bed price (the map lists no hotel next to them: Lofoten, Plitvice Lakes, Saxon Switzerland) now get one page each, and the other dates only when that page shows something; and a star class is searched until 8 hotels are seen, so Bologna, Palermo and Milan (Bergamo) get a 3-star price. They come last in the plan, after every town with known hotels. Done when, after the next box build, `cache/stays/gate_report.md` shows more than 3,350 places. Open question for that check: whether Booking answers a region name with hotels of the region or of the next town; look at ten of the 511 by eye before trusting them.

Also new in that run: 35 places whose name finds a namesake (Civita, Wellington, Cap de Formentor) are searched with their region (`pipeline/stays/search_text.json`). The texts were not tried on Booking; when one finds nothing, the place keeps no hotel price.

Before March: today's build prices 3,347 of 3,868 places from their own scrape; 521 places show "Not available yet" after the publish, as you decided on 2026-11-03. Of its 12,084 prices 7,448 are measured in the town and 4,636 lean on the town's other prices and its country because fewer than a handful of hotels were seen (`q: modelled`).

The laptop scrape stays (owner, 2026-11-13): `CartaStaysBooking` and `CartaStaysHostelworld` run `scripts/stays_scrape.bat` hourly in March and September and upload the journal through wrangler, which the 403 above does not touch. Booking runs from the laptop only (it turns away datacenter addresses), never with proxies or by solving challenges (ROADMAP I16, T1052-a). Before March 2027 one question is open for Claude (ROADMAP I16): the box timer and the laptop task would both scrape Hostelworld and both upload to the same journal key, where the copy with more rows wins and the other's new rows are lost.
