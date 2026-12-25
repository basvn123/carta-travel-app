/**
 * Weeks 27 to 45 inside the Worker's own searches (D10, owner 2026-12-25: the
 * box's late sweep is off, and the Worker takes those weeks over without
 * asking Google more than it does today).
 *
 * Three parts, all off until SWEEP_LATE is "on" (wrangler.toml):
 *
 *   known empties   a route's weekday that keeps coming back without a flight
 *                   is asked on one date in four. Summer and winter are kept
 *                   apart, and one fare on that weekday ends it at once. The
 *                   counting itself runs always, so it has learned by the time
 *                   the switch goes on.
 *   one in three    of the busiest routes' days 61 to 104 is left out; the app
 *                   takes the nearest day, and those prices move slowly.
 *   the late fill   what a minute plans under DAY_BUDGET is saved up and spent
 *                   on weeks 27 to 45, busiest routes first, in the room a
 *                   minute has left after its own and its owed searches. After
 *                   LATE_TURN_DAYS it starts at the busiest route again, so as
 *                   many routes are covered as fit, and near days never wait.
 *
 * Pure; index.mjs keeps the state. Measured in .work/2026-11-19-fix-logic4.
 */
import {
  isoDay, lateJobsForRoute, slotsAt, FAR_WEEKS, LATE_WEEKS, MINUTE_CAP, SLOTS_PER_DAY,
} from './plan.mjs';

const DAY = 86400000;
// The searches a day the plan before made on average, without finds.
export const DAY_BUDGET = 25943;
// The busiest calm day of the plan before. Above it no late search is added.
export const LATE_DAY_CAP = 29250;
// Nothing at all is asked past this. The replays with refusals peaked at 38,900,
// on the day after a long stop; only a fault gets here.
export const DAY_STOP = 40000;
// One day under flights.max_age_days.late (32), so a fare is renewed in time.
export const LATE_TURN_DAYS = 31;
export const LATE_ROUTES = 5000; // more than fit; the turn decides how many
const CREDIT_DAYS = 7; // what a pause costs is made up at most this long, like OWED_DAYS
const FILL_LOOK = 400; // places in the list looked at in one minute

/** A weekday of a half year: bits 0 to 6 winter, 7 to 13 April to October, when airlines fly their summer plan. */
export function weekdayNo(date) {
  const month = Number(date.slice(5, 7));
  return new Date(`${date}T00:00:00Z`).getUTCDay() + (month >= 4 && month <= 10 ? 7 : 0);
}

const spread = (text) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1000003, 7);
const dayNo = (date) => Date.parse(`${date}T00:00:00Z`) / DAY;

/**
 * What a planned search is left out for, or null. The answer hangs on the date and the
 * route alone, so a date is always in or always out and an owed minute gives the same.
 * @param {Map<string, number>} known   'BRUBCN' -> weekdayNo bits that keep coming back empty
 */
export function leftOut(job, known, nowMs) {
  if (job.tier === 'find') return null;
  const at = dayNo(job.date) + spread(job.o + job.d);
  if (((known.get(job.o + job.d) || 0) >> weekdayNo(job.date)) & 1 && at % 4) return 'empty';
  return job.tier === 'dense' && job.date > isoDay(nowMs + 60 * DAY) && at % 3 === 0 ? 'thin' : null;
}

/** What an answer teaches about its weekday: 1 a fare, 0 a normal page without one, null nothing. */
export function teaches(r) {
  if (!r || r.blocked || r.normal === false) return null;
  if (r.ok) return r.flights.length ? 1 : 0;
  return r.reason === 'empty-unproven' && r.normal === true ? 0 : null;
}

/** The saved-up late searches after a minute that planned `own` searches; `s` is { credit, left, at, since }. */
export function saveUp(s, minute, lastMinute, own) {
  const share = DAY_BUDGET / (SLOTS_PER_DAY / 2);
  const { credit = 0, left = 0 } = s || {};
  // Minutes a pause took were not planned here: they count as the usual minute did.
  const missed = lastMinute > 0 ? Math.min(CREDIT_DAYS * SLOTS_PER_DAY, slotsAt(minute) - slotsAt(lastMinute + 1)) / 2 : 0;
  const max = Math.max(0, CREDIT_DAYS * left * (SLOTS_PER_DAY / 2));
  const usual = left + (share - own - left) / 1000;
  return { ...s, left: usual, credit: Math.max(-SLOTS_PER_DAY / 2, Math.min(Math.max(max, share), credit + share - own + Math.max(0, missed) * left)) };
}

/**
 * The late searches this minute has room for.
 * @param {Array<[string,string,number]>} list   flattenRoutes() output
 * @param {number[]} order   route indices, busiest first
 * @param {{credit:number, at:number, since:number}} s
 * @param {number} used      searches this minute already holds
 * @param {number} today     searches asked today, this minute included
 * @returns {{jobs:Array<{job:object, at:number}>, at:number, since:number}} at: where to go on when all ran
 */
export function lateFill(list, order, s, nowMs, used, today, out) {
  const end = order.length * LATE_WEEKS;
  let { at = 0, since = nowMs } = s || {};
  if (nowMs - since >= LATE_TURN_DAYS * DAY) { at = 0; since = nowMs; }
  const room = Math.min(MINUTE_CAP - used, Math.floor(s?.credit || 0), LATE_DAY_CAP - today);
  const jobs = [];
  let turn = null; // one route's searches, by week
  for (let look = 0; jobs.length < room && at < end && look < FILL_LOOK; look++) {
    const r = order[Math.floor(at / LATE_WEEKS)];
    if (!turn || turn.r !== r) turn = { r, jobs: lateJobsForRoute(list, r, nowMs) };
    const from = isoDay(nowMs + (14 + 7 * (FAR_WEEKS + (at % LATE_WEEKS))) * DAY);
    const to = isoDay(nowMs + (20 + 7 * (FAR_WEEKS + (at % LATE_WEEKS))) * DAY);
    const job = turn.jobs.find((j) => j.date >= from && j.date <= to);
    if (job && !out(job)) jobs.push({ job, at });
    at += 1;
  }
  return { jobs, at, since };
}
