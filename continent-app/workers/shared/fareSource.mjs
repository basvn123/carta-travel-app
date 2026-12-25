/**
 * Where a fare comes from, behind one shape (D10, D14, owner 2026-12-24), so a
 * licensed feed can take the scraper's place without a change to the queue,
 * the caps, the stop rule or the files the app reads.
 *
 *   source = { id, measures, ask(job) }
 *   job    = { o, d, date, tier, sample? }
 *   answer = { ok: true,  flights: [{ price, airline, ... }], none?, past? }
 *          | { ok: false, blocked: boolean, reason }
 *
 * `measures` true: the answer is the price of this moment and may be shown.
 * False: somebody else's saved price of unknown age; it may tell the queue
 * where to look and is never shown nor stored as a fare.
 *
 * An empty or odd answer is `ok: false`: it is never a price and never a
 * "no flight". Only a source that can prove an empty day gives `none`.
 */
import { afterAnswer, gapFor, isStopped } from './stopRule.mjs';

/** Google Flights' public page. `searchDay` is passed in, so this file does not load the parser. */
export const googleFlights = (searchDay) => ({
  id: 'google-flights',
  measures: true,
  // Looking for a route nobody listed stores no fare, so there a direct flight on an unfinished list counts.
  ask(j) {
    const look = j.tier === 'find' || !!j.direct;
    return searchDay({ from: j.o, to: j.d, date: j.date, directOnly: look, whole: !look, history: !!j.sample });
  },
});

/**
 * Aviasales' Data API (Travelpayouts). It hands out fares other people found,
 * without saying when: on 20,188 route-months (2026-12-24) it had one for
 * 43.8%, within 5% of ours for 16.6% and within 20% for 48.7%. So it points
 * and never prices, until the owner has a live agreement.
 */
export const aviasalesCache = (token, fetchImpl = (u, i) => fetch(u, i)) => ({
  id: 'aviasales-cache',
  measures: false,
  async ask(j) {
    if (!token) return { ok: false, blocked: false, reason: 'no-token' };
    const q = new URLSearchParams({ origin: j.o, destination: j.d, departure_at: j.date, one_way: 'true', currency: 'eur', sorting: 'price', limit: '1' });
    try {
      const res = await fetchImpl(`https://api.travelpayouts.com/aviasales/v3/prices_for_dates?${q}`, { headers: { 'x-access-token': token } });
      if (res.status === 403 || res.status === 429) return { ok: false, blocked: true, reason: `http${res.status}` };
      const f = res.ok ? (await res.json())?.data?.[0] : null;
      if (!(f?.price > 0)) return { ok: false, blocked: false, reason: 'not-in-cache' };
      return { ok: true, flights: [{ price: Math.round(f.price), airline: f.airline || null, stops: f.transfers ?? null, dep: null, arr: null }] };
    } catch (e) {
      return { ok: false, blocked: false, reason: String(e?.name || 'Error') };
    }
  },
});

/**
 * Ask these jobs one at a time, slower at the first sign of trouble, and not
 * at all once the source refuses.
 * @param {Array<object>} jobs
 * @param {object} o  { source, stop, rule, gap, onAnswer(job, answer), budgetMs, sleep, clock, random }
 * @returns {Promise<{asked:number, stop:object|null, counts:object}>}
 */
export async function askAll(jobs, {
  source, stop = null, rule, gap, onAnswer = () => {}, budgetMs = Infinity,
  sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), clock = Date.now, random = Math.random,
}) {
  const counts = { jobs: 0, ok: 0, empty: 0, failed: 0, blocked: 0 };
  const started = clock();
  let state = stop;
  for (const job of jobs) {
    if (isStopped(state, clock()) || clock() - started > budgetMs) break;
    const t = clock();
    const r = await source.ask(job);
    counts.jobs += 1;
    state = afterAnswer(state, { ok: r.ok, blocked: r.blocked, reason: r.reason, ms: clock() - t, of: job.o + job.d }, clock(), rule);
    if (r.blocked) { counts.blocked += 1; break; }
    counts[!r.ok ? 'failed' : r.flights.length ? 'ok' : 'empty'] += 1;
    await onAnswer(job, r);
    await sleep(gapFor(state, gap, random()));
  }
  return { asked: counts.jobs, stop: state, counts };
}
