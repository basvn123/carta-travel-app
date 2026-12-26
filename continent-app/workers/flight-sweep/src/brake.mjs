/**
 * Half pace when Google is getting less willing (D10, 2026-12-26), next to the
 * stops in shared/pageHealth.mjs. More than BRAKE.up of the last day's runs
 * dead (isDead), or BRAKE.said refusals in so many words in a day, and the
 * sweep asks half for the next 24 hours. It goes back up only after a day with
 * fewer than BRAKE.down.
 *
 * In the week of 19 to 25 December 2026 a day held 6 to 16% dead runs, counted
 * as minutes where 95% failed. This counts runs whose first 5 pages were odd,
 * which can be more (15 to 19%) or fewer; `deadRuns` on /status says it.
 *
 * At half pace every route has every second turn (plan.mjs putOff) and nothing
 * is made up. What is put off is owed like the minutes of a stop: days 1 to 14
 * only for a day (OWED_NEAR_DAYS), so most of those are never made up. Asking
 * only the next two weeks looked kinder and was not: with a bad month the days
 * after them fell from 62 to 5% (replay, 2026-12-26), every second turn keeps
 * a share of every day.
 *
 * Always counted, only used with SWEEP_STOP "runs" (the owner's yes of 2026-12-26). Pure;
 * index.mjs keeps the state:
 * { hours: { 'YYYY-MM-DDTHH': [runs, dead ones] }, said: [ms], from, until,
 *   why: 'dead' | 'said', past: [[from, to, why]] }.
 * `until` is the first moment it may end; 0 or none: whole pace. `past`, next to
 * the table `runs`, is there to see afterwards whether half pace did anything.
 */
const DAY = 86400000;
export const BRAKE = { up: 0.18, down: 0.14, said: 3, runs: 400 }; // 400 is most of a working day: dead runs come in the busy hours
const PAST = 40;

/** The counts after one run: how many pages it asked for, was it dead, was it refused in so many words. */
export function brakeCount(s, now, { asked = 0, dead = false, said = false } = {}) {
  const hour = (ms) => new Date(ms).toISOString().slice(0, 13);
  const hours = Object.fromEntries(Object.entries(s?.hours || {}).filter(([h]) => h > hour(now - DAY)));
  // Fewer than 5 pages cannot show a dead run.
  if (asked >= 5) {
    const [runs, gone] = hours[hour(now)] || [0, 0];
    hours[hour(now)] = [runs + 1, gone + (dead ? 1 : 0)];
  }
  return { ...s, hours, said: [...(s?.said || []), ...(said ? [now] : [])].filter((t) => t > now - DAY) };
}

/** The share of dead runs in the last day, or null with too few runs to say. */
export function deadShare(s) {
  const [runs, dead] = [0, 1].map((i) => Object.values(s.hours).reduce((n, h) => n + h[i], 0));
  return runs >= BRAKE.runs ? dead / runs : null;
}

/** The state with its half pace begun, kept on for another day, or ended. */
export function brake(s, now) {
  const share = deadShare(s);
  if (!s.until) {
    const why = share !== null && share > BRAKE.up ? 'dead' : s.said.length >= BRAKE.said ? 'said' : null;
    return why ? { ...s, from: now, until: now + DAY, why } : s;
  }
  if (s.until > now) return s;
  // Too few runs to say is no reason to speed up.
  const good = share !== null && share < BRAKE.down && s.said.length < BRAKE.said;
  return good ? whole(s, now) : { ...s, until: now + DAY };
}

/** The state back at whole pace, with the half pace that ended kept in `past`. */
export const whole = (s, now) => (s.until ? { ...s, until: 0, past: [...(s.past || []), [s.from, now, s.why]].slice(-PAST) } : s);

/** For _health.json and /status: the last day's share, and the alarm while the sweep runs at half pace. */
export function brakeReport(state, now) {
  const s = brakeCount(state, now);
  const share = deadShare(s);
  const deadRuns = share === null ? null : Math.round(100 * share) / 100;
  const halfBefore = (s.past || []).map(([a, b, why]) => ({ since: new Date(a).toISOString(), until: new Date(b).toISOString(), why }));
  if (!s.until) return { deadRuns, half: null, halfBefore, alarm: [] };
  const [since, until] = [s.from, s.until].map((ms) => new Date(ms).toISOString());
  return {
    deadRuns,
    half: { since, until, why: s.why },
    halfBefore,
    alarm: [`worker runs at half pace since ${since.slice(0, 16).replace('T', ' ')} UTC, until ${until.slice(0, 16).replace('T', ' ')} UTC or later (last 24 hours: ${
      deadRuns === null ? 'too few runs to say' : `${Math.round(100 * share)}% dead runs`}, ${s.said.length} refusals)`],
  };
}
