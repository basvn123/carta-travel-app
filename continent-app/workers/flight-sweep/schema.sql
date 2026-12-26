-- flight-sweep D1 schema (T514). Apply once:
--   npx wrangler d1 execute carta_flights --remote --file workers/flight-sweep/schema.sql

-- The cheapest flight per route and day; price NULL with flight_no 'NONE' =
-- Google says no flight; price NULL without it (before 2026-12-24) = unproven.
CREATE TABLE IF NOT EXISTS fares (
  origin TEXT NOT NULL,
  dest TEXT NOT NULL,
  date TEXT NOT NULL,
  price INTEGER,
  airline TEXT,
  flight_no TEXT,
  dep TEXT,
  arr TEXT,
  stops INTEGER,
  checked INTEGER NOT NULL,
  PRIMARY KEY (origin, dest, date)
);
CREATE INDEX IF NOT EXISTS fares_checked ON fares (checked);
-- D10 (2026-12-01): D1 bills rows read. Without these, publish's inbound read
-- (WHERE dest = ?) and the past-day delete (WHERE date < ?) scanned the whole
-- table every 10 minutes: 53 billion rows in November 2026, $28 over the plan.
-- src/queries.mjs holds every read; tests/flightSweepQueries.test.mjs checks
-- each one uses an index. Undo: schema-down-2026-12-01.sql.
CREATE INDEX IF NOT EXISTS fares_dest_date ON fares (dest, date);
CREATE INDEX IF NOT EXISTS fares_date ON fares (date);

-- Checks in a row with no direct flight; at 6 the route is dormant.
CREATE TABLE IF NOT EXISTS misses (
  origin TEXT NOT NULL,
  dest TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (origin, dest)
);
-- D10: the sweep reads the dormant routes (n >= 6) every minute.
CREATE INDEX IF NOT EXISTS misses_n ON misses (n);

-- Routes the find tier discovered that Eurostat's list does not have.
CREATE TABLE IF NOT EXISTS found (
  origin TEXT NOT NULL,
  dest TEXT NOT NULL,
  first_seen INTEGER NOT NULL,
  PRIMARY KEY (origin, dest)
);

-- One row per sweep minute, kept three weeks, for GET /status and to compare paces.
CREATE TABLE IF NOT EXISTS runs (
  minute INTEGER PRIMARY KEY,
  jobs INTEGER, ok INTEGER, empty INTEGER, failed INTEGER, blocked INTEGER
);

-- D10 (2026-12-25): how often a route's weekday was asked and gave a fare, wd
-- 0 to 6 (Sunday first) in winter and 7 to 13 from April to October, and once a
-- day the ones that keep coming back empty, as bits per route (src/late.mjs).
-- Undo: schema-down-2026-12-25.sql.
CREATE TABLE IF NOT EXISTS weekdays (
  origin TEXT NOT NULL,
  dest TEXT NOT NULL,
  wd INTEGER NOT NULL,
  asked REAL NOT NULL,
  fares REAL NOT NULL,
  PRIMARY KEY (origin, dest, wd)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS known (k TEXT PRIMARY KEY, days INTEGER NOT NULL) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT);

-- Airlines seen in results (T516): name from Google; logo 1 = copied to R2
-- data/airlines/{code}.png, 0 = Google has none, NULL = not tried yet.
CREATE TABLE IF NOT EXISTS airlines (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  logo INTEGER
);
