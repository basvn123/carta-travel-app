/**
 * The found trip's flight looked up live on its exact days (T855).
 *
 * The finder prices a trip from the sweep: a fare checked on the trip's own
 * day, or on a nearby day when the trip's dates cannot move. Opening the
 * found trip asks /api/flights for the trip's exact way out and way home
 * (two calls, the same searchDay path; never for list cards), and the trip
 * is priced again through quoteTrip with those answers (repriceTrip), so
 * the flight home is on the day of check-out. What the screen says:
 *
 *   loading   the swept fare stays, marked as an estimate for its own day
 *   failed    the swept fare stays, and the line says which day it is for
 *   live      the flight line's like-for-like change (receiptDiff), or the
 *             same price
 *
 * l9 (2026-12-24): a trip that flies but holds no fare asks too. Routes with
 * only connections are never swept, and a missed sweep turn leaves a route
 * without a fare for days, so the slot stood open while flights were on
 * sale (23 of the 41 such days we looked up). When both ways come back with
 * a flight the slot fills by itself; otherwise it stays as it was.
 *
 * Pure; the hook is useExactDayFlights in planner/finder/finderHooks.js.
 */
import { liveKey } from './useLiveFlights.js';
import { fmtDate } from '../dates.js';

/** The trip flies, nobody booked it, and its flight has no figure yet (flightSlot's 'open'). */
export function flightOpen(trip) {
  const slot = trip?.slots?.find((s) => s.id === 'flight');
  if (Number.isFinite(slot?.eurGroup) && slot.eurGroup > 0) return false;
  return Boolean(trip?.gateway?.iata) && !trip.gateway.booked && !['train', 'owncar'].includes(trip.transport);
}

/** The flight's two exact-day searches: for a swept Google fare or an open slot, else null. */
export function exactDayQueries(trip) {
  const facts = trip?.slots?.find((s) => s.id === 'flight')?.pick?.facts;
  const queries = trip?.quote?.cartaFlight?.queries;
  if (!(facts?.source === 'swept' || flightOpen(trip)) || !Array.isArray(queries) || queries.length !== 2) return null;
  return queries.every((q) => q?.o && q?.d && q?.date) ? queries : null;
}

/** The answers that came back, keyed as quoteTrip reads them; [] while none did.
 *  A list Google had not finished sets no price: its cheapest can be five times the real one. */
export function exactDayLive(queries, answers) {
  if (!queries) return [];
  return queries.map((q, i) => [liveKey(q.o, q.d, q.date), answers[i]]).filter(([, a]) => a && Array.isArray(a.flights) && !a.partial);
}

/**
 * The line under the price: { key, vars } or null.
 * statuses: useLiveDay's status for the way out and the way home.
 * facts: the swept flight's facts (out and back carry their own dates).
 * diff: receiptDiff(before, after) once the live trip is priced, else null.
 */
export function exactDayNote({ facts, statuses, diff, money }) {
  if (!facts) return null;
  const days = [facts.out?.date, facts.back?.date].filter(Boolean).map((d) => fmtDate(d, true)).join(', ');
  if (diff) {
    const line = diff.lines?.find((x) => x.id === 'flight');
    return line ? { key: 'tf.tp.flightLive', vars: { date: days, diff: money(line.diff) } } : { key: 'tf.tp.flightLiveSame', vars: { date: days } };
  }
  if (statuses.some((s) => s === 'loading')) return { key: 'tf.tp.flightEstimate', vars: { date: days } };
  if (statuses.length && statuses.every((s) => s === 'error')) return { key: 'tf.tp.flightFailed', vars: { date: days } };
  return null;
}
