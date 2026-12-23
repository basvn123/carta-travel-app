// Shared date helpers (UTC-safe, ISO 'YYYY-MM-DD' in/out), used by the
// planners so each tab doesn't re-implement its own copy.

import { useEffect, useState } from 'react';
import { activeLocale } from './localeState.js';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Add `n` days to an ISO 'YYYY-MM-DD' date (UTC-safe).
 *
 *  Memoized: the pricing pass calls this for every destination with the SAME
 *  few dates (trip window sweeps, fare-window scans), which at full catalogue
 *  scale meant millions of Date allocations for a handful of distinct inputs.
 *  The input domain per session is tiny, so a simple bounded map wins. */
const addDaysCache = new Map();
export function addDays(iso, n) {
  if (!iso) return '';
  const key = `${iso}|${n}`;
  const hit = addDaysCache.get(key);
  if (hit !== undefined) return hit;
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  const out = d.toISOString().slice(0, 10);
  if (addDaysCache.size > 20000) addDaysCache.clear();
  addDaysCache.set(key, out);
  return out;
}

// G12, D10 (audit-perf.md cause 4): building an Intl.DateTimeFormat is slow
// (monthName was the largest single function of an Explore load, called for
// every list card on every render), so each language and shape is built once.
const formatters = new Map();
function formatter(loc, key, opts) {
  const k = `${loc}|${key}`;
  let f = formatters.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat(loc, opts);
    formatters.set(k, f);
  }
  return f;
}
const monthNames = new Map();

/** '2026-09-04' -> '04 Sep 2026', or 'Fri 04 Sep' with `withWeekday`. */
export function fmtDate(iso, withWeekday = false) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  // Other languages read their own month and weekday names (T458); English
  // keeps the compact stamp below exactly as it was.
  const loc = activeLocale();
  if (loc && !loc.toLowerCase().startsWith('en')) {
    try {
      return formatter(loc, withWeekday ? 'stamp-wd' : 'stamp', withWeekday
        ? { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }
        : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
        .format(new Date(Date.UTC(y, m - 1, d)));
    } catch { /* fall back to the English stamp */ }
  }
  const base = `${String(d).padStart(2, '0')} ${MONTHS[m - 1]}`;
  if (!withWeekday) return `${base} ${y}`;
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${wd} ${base}`;
}

/**
 * The name of a month, 1..12, in the language the app is showing.
 *
 * The rest of this file prints English abbreviations from a fixed table, which
 * is fine for a compact date stamp ("04 Sep 2026" reads the same everywhere)
 * but not for a sentence: "Best in September" has to be a German September in
 * German. Intl has the names for all six locales already, so nothing is added
 * to the six locale files for this.
 */
export function monthName(m, lang = 'en', long = true) {
  const n = Number(m);
  if (!n || n < 1 || n > 12) return '';
  const key = `${lang || 'en'}|${long ? 'l' : 's'}|${n}`;
  const hit = monthNames.get(key);
  if (hit !== undefined) return hit;
  let out;
  try {
    out = formatter(lang || 'en', long ? 'month-l' : 'month-s', { month: long ? 'long' : 'short' })
      .format(new Date(Date.UTC(2021, n - 1, 15)));
  } catch {
    out = MONTHS[n - 1];
  }
  monthNames.set(key, out);
  return out;
}

/** Today's local date as ISO 'YYYY-MM-DD'. */
export function todayISO() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

/**
 * K-4 (logic wave 0a, G4): the day "Plan one day here" opens on: the
 * traveller's own depart date, else the app's default start (the date the
 * place card prices), when it is today or later; else null (the day planner
 * then starts today, as before).
 */
export function daySeedDate(departDate, defaultStart, today = todayISO()) {
  const d = departDate || defaultStart || null;
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today ? d : null;
}

/** [5,6,9] -> 'May, Jun, Sep'. */
export function fmtMonths(nums) {
  return (nums || []).map((n) => MONTHS[n - 1]).filter(Boolean).join(', ');
}

/** How far ahead a trip may be dated: the later of the fare window's end
 *  and fifteen months from today.
 *
 *  Both planners used to cap their calendars at meta.end_date, the day the
 *  harvested fares run out, which in September puts May of next year out of
 *  reach. The planners stopped pricing fares themselves (transport is booked
 *  outside Viantra), so the fare window no longer bounds what can be PLANNED;
 *  it only bounds the fare hints, which already say nothing past it. */
export function planningHorizon(fareEndIso, todayIso) {
  const base = todayIso || todayISO();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + 15, Math.min(d, 28)));
  const far = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  return laterISO(fareEndIso, far);
}

/** The later of two ISO dates, ignoring blanks. ISO sorts lexically, so a
 *  string compare is the whole job. */
export function laterISO(a, b) {
  if (!a) return b || '';
  if (!b) return a;
  return a > b ? a : b;
}

/** Today's ISO date, kept current while the app stays open.
 *
 *  The catalogue's fare window starts on the day the fares were harvested,
 *  which is in the PAST by the time anyone opens the app. Every date bound in
 *  the planners therefore has to be `laterISO(meta.start_date, today)`, and
 *  `today` has to be a live value: a tab left open overnight would otherwise
 *  keep offering yesterday. Re-checks at the next midnight and whenever the
 *  tab is shown again.
 */
export function useToday() {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    let timer;
    const sync = () => setToday((prev) => {
      const now = todayISO();
      return now === prev ? prev : now;
    });
    const schedule = () => {
      const now = new Date();
      // A few seconds past midnight, so a clock that is a touch fast doesn't
      // fire while it is still yesterday.
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
      timer = window.setTimeout(() => { sync(); schedule(); }, Math.max(1000, next - now));
    };
    const onVisible = () => { if (!document.hidden) sync(); };
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return today;
}
