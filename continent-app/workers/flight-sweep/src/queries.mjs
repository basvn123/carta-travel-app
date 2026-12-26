// Every read and bulk delete on the big tables (fares, misses), in one place
// (D10, 2026-12-01). D1 bills rows read: the November 2026 invoice charged
// $28.27 for 28 billion rows over the 25 billion included, because publish read
// each airport's inbound fares with no index on dest (a full table scan, up to
// 60 times every 10 minutes) and deleted past days with no index on date.
//
// tests/flightSweepQueries.test.mjs loads schema.sql into SQLite and fails when
// a query here plans a full scan of fares or misses, unless it is listed in
// FULL_SCAN_OK with how often it runs. index.mjs must not write its own
// SQL against fares or misses; the same test checks that too.

export const Q = {
  // publish, every 10 minutes
  deletePastFares: 'DELETE FROM fares WHERE date < ?',
  // INDEXED BY because D1 plans this UNION as two walks over the whole table
  // (1.6 million rows a time, 198 million a day on 2026-12-22, 80% of all
  // reads); a plain SQLite picks fares_checked by itself, so no test saw it.
  changedAirports:
    `SELECT origin AS code FROM fares INDEXED BY fares_checked WHERE checked > ?1
     UNION SELECT dest AS code FROM fares INDEXED BY fares_checked WHERE checked > ?1`,
  faresFrom: `SELECT dest, date, price, airline, flight_no, dep, arr, stops, checked FROM fares
       WHERE origin = ? AND date >= ? ORDER BY dest, date`,
  faresTo: `SELECT origin, date, price, airline, flight_no, dep, arr, stops, checked FROM fares
       WHERE dest = ? AND date >= ? ORDER BY origin, date`,
  // publish, once per finished queue (about hourly)
  pricedPerOrigin: 'SELECT origin, COUNT(*) AS n FROM fares WHERE price IS NOT NULL GROUP BY origin',
  // sweep, every minute; /extra
  dormantKeys: 'SELECT origin || dest AS k FROM misses WHERE n >= ?',
  dormantPairs: 'SELECT origin, dest FROM misses WHERE n >= ?',
  dormantCount: 'SELECT COUNT(*) AS n FROM misses WHERE n >= ?',
  // sweep: the known empties every minute, and once a day the list made anew.
  // A weekday is on it when it never gave a fare and was asked three times, or
  // once on a route that is empty four times out of five that half year.
  known: 'SELECT k, days FROM known',
  forgetKnown: 'DELETE FROM known',
  learnKnown:
    `INSERT INTO known (k, days)
     SELECT w.origin || w.dest, SUM(1 << w.wd) FROM weekdays w
     JOIN (SELECT origin, dest, wd >= 7 AS summer, SUM(asked) AS asked, SUM(fares) AS fares
           FROM weekdays GROUP BY origin, dest, wd >= 7) r
       ON r.origin = w.origin AND r.dest = w.dest AND r.summer = (w.wd >= 7)
     WHERE w.fares < 0.5 AND (w.asked >= 3 OR (r.asked >= 5 AND r.fares <= 0.2 * r.asked))
     GROUP BY w.origin, w.dest`,
  // GET /status with the token (by hand) and GET /have (the box, once per late-sweep pass)
  fareCount: 'SELECT COUNT(*) AS n FROM fares',
  faresFromDay: 'SELECT COUNT(*) AS n FROM fares WHERE date >= ?',
  routesBetween: 'SELECT DISTINCT origin || dest AS k FROM fares WHERE date >= ? AND date <= ?',
};

// Full scans accepted, with why they stay cheap.
export const FULL_SCAN_OK = {
  pricedPerOrigin: 'counts every priced fare for _index.json; runs once per finished publish queue',
  fareCount: 'GET /status only, by hand and behind the token',
};
