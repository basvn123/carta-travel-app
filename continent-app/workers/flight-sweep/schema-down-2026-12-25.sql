-- Undo the two tables of 2026-12-25 (schema.sql). Set SWEEP_LATE to "off" and deploy first;
-- the Worker goes on without them. What it learned is lost, nothing else.
--   npx wrangler d1 execute carta_flights --remote --file workers/flight-sweep/schema-down-2026-12-25.sql
DROP TABLE IF EXISTS known;
DROP TABLE IF EXISTS weekdays;
