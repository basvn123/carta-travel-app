# Owner steps: keep the Cloudflare bill small (D10, 2026-12-01, updated 2026-12-22)

The November 2026 invoice was $35.06: $5 Workers Paid, $1.79 R2 storage and **$28.27 for D1 rows read** (28.3 billion over the 25 billion included). Three indexes fixed it. They are live: checked 2026-12-22, 247 million rows in 24 hours against about 1.8 billion a day in November, and about 8 billion for 1 to 22 December. The Worker was deployed on 2026-12-22 (version 336e69fc): the last heavy query uses its index, and the table counts on `GET /status` need the token.

## Steps

None left. Set on 2026-12-22 with the owner's yes:

- **Budget alerts:** two exist at 10 USD of usage, one of them made by Cloudflare itself. They e-mail and stop nothing.
- **Workers limit:** 5 USD of usage per billing period. Above it Workers stop (flight prices are no longer refreshed, Ask Viantra and the other Functions answer an error) until the next period or a higher limit: Billing, Spend limits. D1 and R2 have no such limit yet.
- Usage page on 2026-12-22: 1.83 USD since 1 December, all R2 storage; D1 10.22 billion of the 25 billion free rows.

## Roll back the indexes

`npx wrangler d1 execute carta_flights --remote -c workers/flight-sweep/wrangler.toml --file workers/flight-sweep/schema-down-2026-12-01.sql` drops the three indexes (the read bill comes back).
