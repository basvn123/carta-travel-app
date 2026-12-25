/**
 * The one line under "Day done": "Home about 17:40", or "Closed on Monday: Prado"
 * when a stop is shut that day (owner, 2026-12-24). Behind its own switch, 'day-home'
 * in config/flags.json (on since 2026-12-25), so it runs without E8.
 *
 * Home is the end of the day on whichever clock runs plus the way back to the stay.
 * The old clock guesses every way back as a walk, also from 8 km out, so the way back
 * is always the measured one (a ride past what this party walks); "about" covers the rest.
 *
 * Without a stay the line is silent, closed or not. Closed is only said of hours with a
 * source and a recent month, and only when the place is shut every such weekday: a wrong
 * "closed" costs somebody the visit. Unknown or old hours and a shut season say nothing.
 *
 * Pure but for the flag: no React, no fetch, no Date.now().
 */
import { isOn } from '../lib/flags.js';
import { shutThatWeekday } from '../lib/openHours.js';
import { rule } from '../lib/price/config.js';
import { returnLegFor } from './dayClock.js';

export const HOME_STEP_MIN = 10;
const DONE_STEP_MIN = 15; // fmtClockLoose: how "Day done" prints its own time

/** When the traveller is back at the stay, to ten minutes, or null without a stay or a place to leave from. */
export function homeAboutMin({ endMin, stay, last, stayLeg = null, party = {} }) {
  if (!Number.isFinite(endMin)) return null;
  const back = returnLegFor({ stay, last, stayLeg, party, measured: true });
  if (!back) return null;
  const home = Math.round((endMin + back.min) / HOME_STEP_MIN) * HOME_STEP_MIN;
  // Two roundings may not put home before the end the row prints beside it.
  const printed = Math.round(endMin / DONE_STEP_MIN) * DONE_STEP_MIN;
  return home >= printed ? home : Math.ceil(printed / HOME_STEP_MIN) * HOME_STEP_MIN;
}

const monthNo = (iso) => {
  const m = /^(\d{4})-(0[1-9]|1[0-2])(-\d{2})?$/.exec(iso || '');
  return m ? Number(m[1]) * 12 + Number(m[2]) : null;
};

/** Hours read in `month` still count on `date`: not too long before it, and not in a month that has yet to come. */
function recentHours(month, date, today) {
  const read = monthNo(month);
  const visit = monthNo(date);
  if (read == null || visit == null) return false;
  return read <= Math.min(visit, monthNo(today) ?? visit) && visit - read <= rule('hours.max_age_months');
}

/**
 * The names of the stops that are shut that weekday.
 *   item.hours        OpenStreetMap opening_hours text
 *   item.hoursSource  who says so
 *   item.hoursMonth   'YYYY-MM' (or a full date) the hours were read
 */
export function closedStops(items, date, today = null) {
  return (items || [])
    .filter((it) => it?.name && it.hours && String(it.hoursSource || '').trim()
      && recentHours(it.hoursMonth, date, today) && shutThatWeekday(it.hours, date))
    .map((it) => it.name);
}

/** What the slot says: { closed: [names] }, { homeMin } or null. A shut door goes before the way home. */
export function dayEndNote({ items, date = null, today = null, schedule = null, stay = null, stayLeg = null, party = {} }) {
  if (!isOn('day-home') || !schedule || !items?.length || !stay) return null;
  const closed = closedStops(items, date, today);
  if (closed.length) return { closed };
  const homeMin = homeAboutMin({ endMin: schedule.endMin, stay, last: items[items.length - 1], stayLeg, party });
  return homeMin == null ? null : { homeMin };
}
