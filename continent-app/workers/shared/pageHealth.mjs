/**
 * Is a source still giving us pages, or refusing without saying so (D10, I5,
 * owner 2026-12-25)?
 *
 * A 429 or a challenge page is easy to see. On 2026-12-16 the box's fares for
 * weeks 27 to 45 fell from about 3,000 a day to under 300 and nothing said so:
 * an answer without a price counted as "failed", like a route whose page has
 * no list ready, and the box went on asking.
 *
 * So every answer also says whether it was a normal page (searchDay `normal`):
 * one with Google's data and a session id in it, or one that gave a price or a
 * proven "no flight". No normal page is a refusal once it goes on:
 *   RULE.run in a row, or under RULE.share of the last RULE.last searches.
 * Then the source pauses like after a 429, and a second time for a day or more
 * (plan.mjs pauseAfter). An answer that never came (a timeout) counts in the
 * hours below and not in the rule: that is as often our own line.
 *
 * The Worker is another case than the box (2026-12-26). Each of its minutes is a
 * run of its own, and in the week of 19 to 25 December 11% of them got nothing
 * readable, twice as many in busy hours as in quiet ones, and three times in
 * four the next one was fine. So such a run ends itself after RULE.start pages
 * (isDead). Whether one dead run is also the source
 * refusing is the owner's choice: refusingRuns looks at the last RULE.runs runs
 * and is only used with SWEEP_STOP "runs" (flight-sweep/wrangler.toml).
 *
 * Pure; the state is plain JSON, kept by the caller.
 */
export const RULE = { run: 20, last: 60, share: 0.2, hours: 3, longMs: 8 * 3600000, start: 5, runs: 15, warn: 0.25, warnMs: 8 * 3600000 };
const HOUR = 3600000;
const KEEP_HOURS = 48;
const DAY = 24 * HOUR;

/** The state after one answer: { run: pages in a row that were not normal, last: '0110...' }. */
export function seen(s, normal) {
  if (typeof normal !== 'boolean') return s || null;
  return { run: normal ? 0 : (s?.run || 0) + 1, last: `${s?.last || ''}${normal ? 1 : 0}`.slice(-RULE.last) };
}

/** Why this source is refusing us, or null. */
export function refusing(s) {
  if (!s) return null;
  if (s.run >= RULE.run) return 'no-normal-pages';
  const good = s.last.replaceAll('0', '').length;
  return s.last.length >= RULE.last && good < RULE.share * RULE.last ? 'few-normal-pages' : null;
}
/** A run whose first pages were all without Google's data: `c` holds its counts so far. */
export const isDead = (c) => !c.normal && c.refused >= RULE.start;

/** The state after searches that were left out because their run was dead: they count as pages without data. */
export const unasked = (s, n) => (n > 0
  ? { run: (s?.run || 0) + n, last: `${s?.last || ''}${'0'.repeat(n)}`.slice(-RULE.last) } : s);

/** The last runs, [pages, normal ones] each. A run without a single page says nothing. */
export function seenRun(runs, c) {
  const pages = c.normal + c.refused;
  return pages ? [...(runs || []), [pages, c.normal]].slice(-RULE.runs) : runs || [];
}
/** The share of normal pages over the last runs together, or null with too few to say. */
export function runsShare(runs) {
  if (!runs || runs.length < RULE.runs) return null;
  const [pages, normal] = [0, 1].map((i) => runs.reduce((n, r) => n + r[i], 0));
  return normal / pages;
}
/** Why the last runs together are a refusal, or null. */
export const refusingRuns = (runs) => {
  const share = runsShare(runs);
  return share !== null && share < RULE.share ? 'few-normal-pages' : null;
};
/** The warning before that stop: `low` is the last time the share was at or under RULE.warn, { at, share }.
 * Said for 8 hours: GitHub really starts the monitor every 4 to 7. */
export const lowAlarm = (name, low, now) => (low && now - low.at < RULE.warnMs
  ? [`${name} came close to a stop: ${Math.round(100 * low.share)}% normal pages over its last ${RULE.runs} runs at ${minute(low.at)} UTC, it stops under ${100 * RULE.share}%`] : []);
export const isQuiet = (reason) => /-normal-pages$/.test(reason || '');

export const COUNTS = ['asked', 'ok', 'empty', 'failed', 'refused', 'normal'];
export const noCounts = () => Object.fromEntries(COUNTS.map((k) => [k, 0]));

/** Add one answer of searchDay to the counts. A page that is not normal is refused, not failed. */
export function count(c, r) {
  c.asked += 1;
  if (r.normal === true) c.normal += 1;
  c[r.blocked || r.normal === false ? 'refused' : !r.ok ? 'failed' : r.flights.length ? 'ok' : 'empty'] += 1;
  return c;
}

/** Counts sent by the box, or null when they are not counts. */
export function cleanCounts(v, max = 1000) {
  if (!v || !COUNTS.every((k) => Number.isInteger(v[k]) && v[k] >= 0 && v[k] <= max)) return null;
  return Object.fromEntries(COUNTS.map((k) => [k, v[k]]));
}

/** A stop sent by the box, or null when it cannot be one: it goes into dates, and the longest stop is 7 days. */
export function cleanPause(p, now) {
  if (!p || !Number.isSafeInteger(p.since) || !Number.isSafeInteger(p.until) || typeof p.reason !== 'string') return null;
  if (p.since <= 0 || p.since > now + DAY || p.until < p.since || p.until > now + 8 * DAY) return null;
  return { since: p.since, until: p.until, reason: p.reason.slice(0, 40) };
}

/** Per hour, the last two days: { 'YYYY-MM-DDTHH': [asked, ok, empty, failed, refused, normal] }. */
export function addHour(hours, c, now) {
  if (!c.asked) return hours || {};
  const from = new Date(now - KEEP_HOURS * HOUR).toISOString().slice(0, 13);
  const out = Object.fromEntries(Object.entries(hours || {}).filter(([h]) => h > from));
  const at = new Date(now).toISOString().slice(0, 13);
  out[at] = COUNTS.map((k, i) => (out[at]?.[i] || 0) + c[k]);
  return out;
}

const hourMs = (h) => Date.parse(`${h}:00:00Z`);
const minute = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');

/**
 * What one source did in the last 24 hours, and what is wrong with it.
 * @param {string} name
 * @param {{hours?:object, pause?:{since:number, until:number, reason:string}|null, off?:boolean, mayEnd?:boolean}} s
 *   mayEnd: a source that can be switched off for good, so its silence is said for a day and then no more
 * @returns {{day:object, hours:object, share:number|null, paused:object|null, alarm:string[]}} hours: the same counts, one line an hour
 */
export function sourceReport(name, { hours, pause = null, off = false, mayEnd = false } = {}, now) {
  const all = Object.entries(hours || {}).sort(([a], [b]) => (a < b ? 1 : -1));
  const day = noCounts();
  const perHour = {};
  for (const [h, v] of all) {
    if (now - hourMs(h) >= DAY) continue;
    perHour[h] = Object.fromEntries(COUNTS.map((k, i) => [k, v[i]]));
    COUNTS.forEach((k, i) => { day[k] += v[i]; });
  }
  const paused = pause && pause.until > now
    ? { since: new Date(pause.since).toISOString(), until: new Date(pause.until).toISOString(), reason: pause.reason } : null;
  const alarm = [];
  if (!off) {
    if (paused && pause.until - pause.since >= RULE.longMs) {
      alarm.push(`${name} is refused by Google (${pause.reason}) and stopped until ${minute(pause.until)} UTC`);
    }
    const last = all.slice(0, RULE.hours).filter(([h]) => now - hourMs(h) < 2 * DAY);
    const [asked, good] = [0, 5].map((i) => last.reduce((n, [, v]) => n + v[i], 0));
    // Three hours with one timeout each are no refusal; one 429 each are: it ends the hour's searches.
    const enough = asked >= RULE.run || last.every(([, v]) => v[4] > 0);
    if (last.length === RULE.hours && enough && last.every(([, v]) => v[5] < RULE.share * v[0])) {
      alarm.push(`${name} got a normal page on ${good} of its last ${asked} searches, over ${RULE.hours} hours`);
    }
    // A stop is no silence, so the day starts when the stop ends.
    const silent = all.length && !paused ? now - Math.max(hourMs(all[0][0]), pause?.until || 0) : 0;
    if (silent > DAY && !(mayEnd && silent > 2 * DAY)) alarm.push(`${name} has asked nothing since ${all[0][0].replace('T', ' ')}:00 UTC`);
  }
  return { day, hours: perHour, share: day.asked ? Math.round((100 * day.normal) / day.asked) / 100 : null, paused, alarm };
}
