-- Undo the two tables of 2026-12-25 (schema.sql). The Worker (SWEEP_LATE "off") and the app are deployed first;
-- both go on without them. They may also stay, unused. What it learned is lost, nothing else.
--   npx wrangler d1 execute carta_flights --remote --file workers/flight-sweep/schema-down-2026-12-25.sql
DROP TABLE IF EXISTS known;
DROP TABLE IF EXISTS weekdays;
