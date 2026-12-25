/**
 * Opening hours on one date (E8, rows I-3 and I-7).
 *
 * Reads the part of OpenStreetMap's opening_hours text that sights really use:
 * weekdays, months and dates, several spans a day, off, 24/7, sunrise and
 * sunset. Everything else (week numbers, Easter, "by appointment", the second
 * Monday of a month) answers "unknown", because a wrong "open" sends somebody
 * to a shut door and an honest "unknown" does not.
 *
 * Public holidays are not known here: a rule for PH is skipped, so the answer
 * is the one for an ordinary day.
 *
 * Pure: no import, no Date.now(), no locale. Runs in Node, in the browser and
 * in an Edge Function alike.
 */

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Daylight every month in most of Europe, on the short side: a park that shuts
// at sunset is never called open in the dusk.
const LIGHT = [
  [510, 990], [465, 1050], [405, 1110], [405, 1200], [350, 1245], [330, 1290],
  [345, 1275], [385, 1230], [430, 1160], [475, 1090], [465, 1000], [510, 975],
];
const UNREADABLE = /week|easter|\|\||appointment|unknown|"|\[|\bSH\b(?! off)/i;

const UNKNOWN = Object.freeze({ state: 'unknown', spans: [] });

/** 'YYYY-MM-DD' to { year, month, day, weekday } (Monday is 0), or null. */
export function dateParts(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime()) || d.getUTCDate() !== Number(m[3])) return null;
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: (d.getUTCDay() + 6) % 7 };
}

const within = (x, a, b) => (a <= b ? x >= a && x <= b : x >= a || x <= b);

/** Does a weekday list ("Mo-Fr,Su") hold this weekday; null when unreadable. */
function dayListHolds(list, weekday) {
  let hit = false;
  for (const part of list.split(',')) {
    if (part === 'PH' || part === 'SH') continue;
    const [a, b = a] = part.split('-').map((d) => DAYS.indexOf(d));
    if (a < 0 || b < 0) return null;
    if (within(weekday, a, b)) hit = true;
  }
  return hit;
}

/** Does a date list ("Apr-Oct", "Dec 20-Jan 5", "Jun,Jul") hold this date; null when unreadable. */
function dateListHolds(list, { year, month, day }) {
  let hit = false;
  let carried = null; // "Mar 1-15,20-31": a bare day belongs to the month before it
  for (const raw of list.split(',')) {
    // "2026 Feb 09-2028 Dec 02 off": a place under repair names the years.
    const years = /^(\d{4}) (.*?)(?:-(?:(\d{4}) )?(.*))?$/.exec(raw.trim());
    if (/\b\d{4}\b/.test(raw) && !years) return null;
    const m = /^(?:([A-Z][a-z]{2}) ?)?(\d{1,2})?(?:-(?:([A-Z][a-z]{2}) ?)?(\d{1,2})?)?$/.exec(raw.trim().replace(/\b\d{4} /g, ''));
    if (!m || !raw.trim()) return null;
    const from = m[1] ? MONTHS.indexOf(m[1]) + 1 : carried;
    if (!from) return null;
    const ranged = raw.includes('-');
    const to = m[3] ? MONTHS.indexOf(m[3]) + 1 : from;
    if (!to) return null;
    carried = to;
    const start = from * 100 + Number(m[2] || 1);
    const end = ranged ? to * 100 + Number(m[4] || 31) : from * 100 + Number(m[2] || 31);
    if (years) {
      const at = year * 10000 + month * 100 + day;
      if (at >= Number(years[1]) * 10000 + start && at <= Number(years[3] || years[1]) * 10000 + end) hit = true;
    } else if (within(month * 100 + day, start, end)) hit = true;
  }
  return hit;
}

function clock(text, month) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (m) return Number(m[1]) <= 48 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
  const s = /^\(?(sunrise|sunset|dawn|dusk)(?:([+-])(\d{1,2}):(\d{2})\)?)?$/.exec(text);
  if (!s) return null;
  const base = LIGHT[month - 1][s[1] === 'sunrise' || s[1] === 'dawn' ? 0 : 1];
  return s[2] ? base + (s[2] === '+' ? 1 : -1) * (Number(s[3]) * 60 + Number(s[4])) : base;
}

const TIME = String.raw`(?:\d{1,2}:\d{2}|\(?(?:sunrise|sunset|dawn|dusk)(?:[+-]\d{1,2}:\d{2}\))?)`;
const SPANS = new RegExp(`${TIME}-${TIME}\\+?(?:,${TIME}-${TIME}\\+?)*`);
const DAY_LIST = /(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)(?:[-,](?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH))*$/;

const SAYS_HOURS = /\d:\d\d|24\/7|sun(?:rise|set)|dawn|dusk/;
const NEXT_RULE = /(?<=\d|off|closed|Mo|Tu|We|Th|Fr|Sa|Su|PH|[a-z]{3}),\s*(?=(?:\d{4} )?(?:Mo|Tu|We|Th|Fr|Sa|Su|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b)/;

/**
 * The rules of one block. A comma before a day or a month either adds a rule
 * ("Mo-Fr 10:00-12:00, Sa 10:00-14:00") or goes on with a list whose hours come
 * last ("Dec 25, Jan 1 off", "Mar 1-Jun 30, Sep 1-Oct 31 09:30-17:00").
 */
function rulesOf(block) {
  const out = [];
  let list = [];
  for (const part of block.trim().replace(/\s*([-,])\s*(?=[\d(a-z])/g, '$1').split(NEXT_RULE)) {
    const shut = /\b(off|closed)\b/.test(part);
    if (!SAYS_HOURS.test(part) && !shut) list.push(part);
    else {
      if (shut) list.forEach((x) => out.push(`${x} off`));
      out.push(shut ? part : [...list, part].join(','));
      list = [];
    }
  }
  return [...out, ...list].map((x) => x.replace(/\s*-\s*/g, '-').replace(/\s*,\s*/g, ',').trim());
}

/** One rule on one date: { applies, spans } or null when it cannot be read. */
function readRule(text, date) {
  let rest = text;
  const shut = /\b(off|closed)\b/.test(rest);
  rest = rest.replace(/\b(off|closed|open)\b/g, '').trim();
  let spans = null;
  if (/24\/7/.test(rest)) { spans = [[0, 1440]]; rest = rest.replace('24/7', '').trim(); }
  const at = SPANS.exec(rest);
  if (at) {
    spans = [];
    for (const span of at[0].split(',')) {
      // The dash that parts two times is the one a time follows, not the one in "(sunset-00:30)".
      const cut = new RegExp(`^(${TIME})-(${TIME})\\+?$`).exec(span);
      if (!cut) return null;
      const from = clock(cut[1], date.month);
      const to = clock(cut[2], date.month);
      if (from == null || to == null) return null;
      spans.push([from, to > from ? to : to + 1440]);
    }
    rest = `${rest.slice(0, at.index)}${rest.slice(at.index + at[0].length)}`.trim();
  }
  rest = rest.replace(/:$/, '').trim();
  let applies = true;
  const days = DAY_LIST.exec(rest);
  if (days) {
    const list = days[0].split(',');
    if (list.every((d) => d === 'PH' || d === 'SH')) return { applies: false, spans: [], shut };
    const holds = dayListHolds(days[0], date.weekday);
    if (holds == null) return null;
    applies = holds;
    rest = rest.slice(0, days.index).replace(/[:,]\s*$/, '').trim();
  }
  if (rest) {
    const holds = dateListHolds(rest, date);
    if (holds == null) return null;
    applies = applies && holds;
  }
  if (!spans && !shut) return null;
  return { applies, spans: shut ? [] : spans, shut };
}

/**
 * The hours of one date.
 *   hoursOn('Tu-Su 10:00-18:00', '2027-07-12') -> { state: 'closed', spans: [] }
 * state: 'open' | 'closed' | 'unknown'; spans: [[600, 1080]] in minutes after
 * midnight, an end past midnight is over 1440.
 */
export function hoursOn(text, iso) {
  const date = dateParts(iso);
  const src = String(text || '').trim();
  if (!src || !date || UNREADABLE.test(src)) return UNKNOWN;
  let spans = null; // null: no rule has said anything about this date yet
  let spoke = false; // a rule that opens some other day makes silence mean "shut"
  for (const block of src.split(';')) {
    const rules = rulesOf(block);
    for (let k = 0; k < rules.length; k += 1) {
      if (rules[k]) {
        const r = readRule(rules[k], date);
        if (!r) return UNKNOWN;
        if (!r.shut) spoke = true;
        if (r.applies) spans = k > 0 && spans && !r.shut ? [...spans, ...r.spans] : r.spans;
      }
    }
  }
  // Hours of a year that is over say nothing about this one.
  if (spans == null && /\b20\d\d (?=[A-Z])/.test(src)) return UNKNOWN;
  if (spans == null) return spoke ? { state: 'closed', spans: [] } : UNKNOWN;
  return spans.length ? { state: 'open', spans: [...spans].sort((a, b) => a[0] - b[0]) } : { state: 'closed', spans: [] };
}

/** A whole visit against the hours: 'open' | 'closed_day' | 'closed_at_time' | 'unknown'. */
export function openFor(text, iso, fromMin, toMin) {
  const h = hoursOn(text, iso);
  if (h.state === 'unknown') return 'unknown';
  if (h.state === 'closed') return 'closed_day';
  return h.spans.some(([a, b]) => fromMin >= a && toMin <= b) ? 'open' : 'closed_at_time';
}

const dayAfter = ({ year, month, day }, k) => new Date(Date.UTC(year, month - 1, day + k)).toISOString().slice(0, 10);

/** The first date after `iso` the place is open at all, within `days`, or null. */
export function nextOpen(text, iso, days = 14) {
  const date = dateParts(iso);
  if (!date) return null;
  for (let k = 1; k <= days; k += 1) {
    const next = dayAfter(date, k);
    if (hoursOn(text, next).state === 'open') return next;
  }
  return null;
}

/**
 * Shut on this date because of its weekday: shut a week earlier and later too, and open on a day
 * just before and just after. A winter closure, a holiday and hours nobody can read are not that.
 */
export function shutThatWeekday(text, iso) {
  const date = dateParts(iso);
  if (!date) return false;
  const state = (k) => hoursOn(text, dayAfter(date, k)).state;
  const near = [1, 2, 3, 4, 5, 6];
  return [-7, 0, 7].every((k) => state(k) === 'closed')
    && near.some((k) => state(-k) === 'open') && near.some((k) => state(k) === 'open');
}
