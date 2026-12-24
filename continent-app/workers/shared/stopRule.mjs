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
 *   a refusal   403, 429 or a challenge page: stopped first_hours; one more
 *               within repeat_hours stops it for a day, then 2, 4 and 7 days
 *
 * State is plain JSON: { slow, calm, odd, until, hits: [ms, ...], step, reason }.
 * Numbers: config/fare-sweep.json `stop`. Pure.
 */
const HOUR = 3600000;
const DAY = 24 * HOUR;

export const isStopped = (s, now) => (s?.until || 0) > now;

/**
 * The state after one answer.
 * @param {object|null} s
 * @param {{ok:boolean, blocked?:boolean, reason?:string, ms?:number}} a
 */
export function afterAnswer(s, a, now, cfg) {
  const slow = s?.slow || 1;
  const next = { slow, calm: s?.calm || 0, odd: s?.odd || 0, until: s?.until || 0, hits: (s?.hits || []).filter((t) => now - t < cfg.forget_days * DAY), step: s?.step || 0, reason: s?.reason || null };
  if (!next.hits.length) next.step = 0;
  const slower = () => { next.slow = Math.min(cfg.slow_max, slow * 2); next.calm = 0; };
  if (a.blocked) {
    slower();
    const last = next.hits[next.hits.length - 1];
    const again = last != null && now - last < cfg.repeat_hours * HOUR + (next.until > last ? next.until - last : 0);
    if (again || next.step > 0) {
      next.until = now + cfg.days_ladder[Math.min(next.step, cfg.days_ladder.length - 1)] * DAY;
      next.step += 1;
    } else next.until = now + cfg.first_hours * HOUR;
    next.hits.push(now);
    next.reason = a.reason || 'refused';
    next.odd = 0;
    return next;
  }
  next.odd = a.ok ? 0 : next.odd + 1;
  if ((a.ms || 0) > cfg.slow_ms || next.odd >= cfg.odd_in_a_row) { slower(); next.odd = 0; return next; }
  next.calm += 1;
  if (next.calm >= cfg.calm_after && next.slow > 1) { next.slow /= 2; next.calm = 0; }
  return next;
}

/** The pause before the next search, in ms. `r` is 0 to 1, from the caller's Math.random(). */
export const gapFor = (s, [lo, hi], r) => (lo + r * (hi - lo)) * (s?.slow || 1);
