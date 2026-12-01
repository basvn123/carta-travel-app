-- Undo the D10 read indexes of 2026-12-01 (schema.sql). Reads go back to full
-- table scans and the D1 rows-read bill comes back with them.
--   npx wrangler d1 execute carta_flights --remote --file workers/flight-sweep/schema-down-2026-12-01.sql
DROP INDEX IF EXISTS fares_dest_date;
DROP INDEX IF EXISTS fares_date;
DROP INDEX IF EXISTS misses_n;
