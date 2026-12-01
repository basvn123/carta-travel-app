# Owner steps: stop the flight database read bill (D10, 2026-12-01)

The November 2026 Cloudflare invoice was $35.06: $5 Workers Paid, $1.79 R2 storage and **$28.27 for D1 rows read** (28.3 billion over the 25 billion included). The flight sweep read the whole fares table up to 60 times every 10 minutes because one column had no index. The fix adds three indexes. Searches, timing and price accuracy do not change.

## Steps

1. **D10-idx-a, apply the indexes (the fix).** From `continent-app/`:
   `npx wrangler d1 execute carta_flights --remote -c workers/flight-sweep/wrangler.toml --file workers/flight-sweep/schema.sql`
   Every statement in the file is `IF NOT EXISTS`, so tables and the existing index are untouched. Building the indexes reads the table once (about a million rows, well inside the free amount).
   Check: `npx wrangler d1 execute carta_flights --remote -c workers/flight-sweep/wrangler.toml --command "SELECT name FROM sqlite_master WHERE type='index'"` lists `fares_dest_date`, `fares_date` and `misses_n`.
2. **D10-idx-b, deploy the Worker (optional, no hurry).** `npx wrangler deploy -c workers/flight-sweep/wrangler.toml`. The code now keeps its queries in `src/queries.mjs`, but sends the same SQL, so step 1 alone stops the bill. Deploy with the next Worker change.
3. **D10-idx-c, a usage alert, so a bill like this shows up in days instead of on the invoice.** Cloudflare dashboard → Manage Account → Notifications → Add → **Usage Based Billing**. Product D1, metric rows read, threshold 15 billion (about 60% of the monthly free 25 billion). Add the same alert for Workers CPU time at 20 million ms.
4. **D10-idx-d, check after two days.** Dashboard → Storage & Databases → D1 → `carta_flights` → Metrics: rows read a day should drop from about 1.7 billion to a few tens of millions.

## Roll back

`npx wrangler d1 execute carta_flights --remote -c workers/flight-sweep/wrangler.toml --file workers/flight-sweep/schema-down-2026-12-01.sql` drops the three indexes (the read bill comes back). The code change undoes with `git revert`.
