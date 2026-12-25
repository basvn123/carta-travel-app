/**
 * When a scraped source must be asked slower, and when not at all (D10, owner
 * 2026-12-24): one rule for the sweep Worker and the box.
 *
 * Blocks are prevented by asking less and never by getting round them: no
 * other address, no other identity, no solved challenge. While a source is
 * stopped nothing is asked; the last measured fare stays until its own age
 * limit and then goes.
 *
 *   a sign      a slow answer, several odd pages in a row, or a refusal:
 *               the gap between searches doubles, up to slow_max times
 *   a refusal   403, 429, a challenge page, or odd pages that go on at the
 *               slowest pace (a block that says nothing): stopped for the
 *               next step of days_ladder, a day to begin with
 *
 * Odd pages are counted per route: a route without a readable page is no sign
 * that the source is refusing us.
 *
 * State is plain JSON: { slow, calm, odd, oddOf, until, hits: [ms, ...], reason }.
 * Numbers: config/fare-sweep.json `stop`. Pure.
 */
const DAY = 86400000;

export const isStopped = (s, now) => (s?.until || 0) > now;

/**
 * The state after one answer.
 * @param {object|null} s
 * @param {{ok:boolean, blocked?:boolean, reason?:string, ms?:number, of?:string}} a  `of`: the route asked
 */
export function afterAnswer(s, a, now, cfg) {
  const slow = s?.slow || 1;
  const next = { slow, calm: s?.calm || 0, odd: s?.odd || 0, oddOf: s?.oddOf || null, until: s?.until || 0, hits: (s?.hits || []).filter((t) => now - t < cfg.forget_days * DAY), reason: s?.reason || null };
  const slower = () => { next.slow = Math.min(cfg.slow_max, slow * 2); next.calm = 0; };
  if (a.ok) [next.odd, next.oddOf] = [0, null];
  else if (!a.blocked && !(a.of && a.of === next.oddOf)) [next.odd, next.oddOf] = [next.odd + 1, a.of || null];
  const oddRun = next.odd >= cfg.odd_in_a_row;
  if (a.blocked || (oddRun && slow >= cfg.slow_max)) {
    slower();
    next.until = now + cfg.days_ladder[Math.min(next.hits.length, cfg.days_ladder.length - 1)] * DAY;
    next.hits.push(now);
    next.reason = a.blocked ? a.reason || 'refused' : 'odd-pages';
    [next.odd, next.oddOf] = [0, null];
    return next;
  }
  if ((a.ms || 0) > cfg.slow_ms || oddRun) { slower(); next.odd = 0; return next; }
  next.calm += 1;
  if (next.calm >= cfg.calm_after && next.slow > 1) { next.slow /= 2; next.calm = 0; }
  return next;
}

/** The pause before the next search, in ms. `r` is 0 to 1, from the caller's Math.random(). */
export const gapFor = (s, [lo, hi], r) => (lo + r * (hi - lo)) * (s?.slow || 1);
