# Owner steps: keep the Cloudflare bill small (D10, 2026-12-01, updated 2026-12-22)

The November 2026 invoice was $35.06: $5 Workers Paid, $1.79 R2 storage and **$28.27 for D1 rows read** (28.3 billion over the 25 billion included). Three indexes fixed it. They are live: checked 2026-12-22, 247 million rows in 24 hours against about 1.8 billion a day in November, and about 8 billion for 1 to 22 December.

## Steps

1. **D10-idx-e, deploy the Worker.** From `continent-app/`: `npx wrangler deploy -c workers/flight-sweep/wrangler.toml`. It pins the last heavy query to its index (about 80% of what is still read) and answers the table counts on `GET /status` only with the token. Undo: `npx wrangler rollback -c workers/flight-sweep/wrangler.toml`.
2. **D10-idx-c, a budget alert.** Cloudflare dashboard, Manage Account, Billing, Billable Usage, Create budget alert: threshold 10 USD, your e-mail, Save. It covers all usage together and only warns; it stops nothing.
3. **D10-idx-f, a hard limit on Workers.** Same Billing page, Spend Management, row Workers, Edit the spending limit: 5 USD, Save limit. Above it Workers stop until the next billing period. Cloudflare has no such limit for D1 or R2 yet (their docs, 2026-12-22), which is why step 2 matters.

## Roll back the indexes

`npx wrangler d1 execute carta_flights --remote -c workers/flight-sweep/wrangler.toml --file workers/flight-sweep/schema-down-2026-12-01.sql` drops the three indexes (the read bill comes back).
