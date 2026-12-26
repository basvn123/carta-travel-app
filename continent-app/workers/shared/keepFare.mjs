/**
 * One searched day, as rows for the sweep's D1 (workers/flight-sweep/schema.sql).
 * Used by the sweep, by the box's POST /ingest and by a traveller's own live
 * search (functions/api/flights.js), so all three write the same fare. A flight
 * the sweep or a traveller finds ends a "known empty" weekday at once (D10).
 */
import { weekdayNo } from '../flight-sweep/src/late.mjs';

const FARE = `INSERT INTO fares (origin, dest, date, price, airline, flight_no, dep, arr, stops, checked)
  SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10 WHERE TRUE`;
const UPDATE = ` ON CONFLICT(origin, dest, date) DO UPDATE SET price = excluded.price, airline = excluded.airline,
  flight_no = excluded.flight_no, dep = excluded.dep, arr = excluded.arr,
  stops = excluded.stops, checked = excluded.checked`;
// A traveller may ask any pair of airports; only a route the sweep follows is kept.
const FOLLOWED = ' AND EXISTS (SELECT 1 FROM fares WHERE origin = ?1 AND dest = ?2)';

/** The fare of one day; price null with flightNo NONE_FLIGHT is a proven "no flight". */
export const fareRow = (DB, r, checked, followed = false) => DB.prepare(FARE + (followed ? FOLLOWED : '') + UPDATE)
  .bind(r.o, r.d, r.date, r.price ?? null, r.airline ?? null, r.flightNo ?? null, r.dep ?? null, r.arr ?? null, r.stops ?? null, checked);

/**
 * What a searched day teaches about its weekday: asked once more, with a fare or not.
 * Past 12 both counts halve first, so an old summer weighs less than this one.
 */
export const lessonRow = (DB, { o, d, date }, fare) => DB.prepare(
  `INSERT INTO weekdays (origin, dest, wd, asked, fares) VALUES (?, ?, ?, 1, ?)
   ON CONFLICT(origin, dest, wd) DO UPDATE SET
     asked = CASE WHEN asked >= 12 THEN asked / 2 ELSE asked END + 1,
     fares = CASE WHEN asked >= 12 THEN fares / 2 ELSE fares END + excluded.fares`,
).bind(o, d, weekdayNo(date), fare ? 1 : 0);

/** A flight on a weekday that was known as empty: it is asked again from the next minute on. */
export const wakeRow = (DB, { o, d, date }) => DB.prepare('UPDATE known SET days = days & ~? WHERE k = ?')
  .bind(1 << weekdayNo(date), o + d);

// One fare keeps a weekday off the list; more than one from travellers would weigh nothing extra.
const flewRow = (DB, { o, d, date }) => DB.prepare('UPDATE weekdays SET fares = MAX(fares, 1) WHERE origin = ? AND dest = ? AND wd = ?')
  .bind(o, d, weekdayNo(date));

/** What a traveller's own search found, into the sweep: the cheapest flight, when the sweep follows the route. */
export async function keepFound(DB, { o, d, date }, best, now = Date.now()) {
  const day = { o, d, date };
  await fareRow(DB, { ...day, ...best }, Math.floor(now / 1000), true).run(); // first, and on its own: a batch is all or nothing
  await DB.batch([wakeRow(DB, day), flewRow(DB, day)]);
}
