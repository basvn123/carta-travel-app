// Calendar (.ics) export for the Day planner, mirroring openDayPlanKml's walk
// over the whole trip: every planned day becomes timed VEVENTs, one per stop,
// scheduled with the clock the timeline shows (dayClock.js: the way from the
// stay, the walks, the parts of the day, a lunch pause). Opening
// the file drops the whole plan into Google Calendar, Apple Calendar or
// Outlook; no account, no sync, no service. Takes the same ctx bag as the
// PDF/KML so the call site stays a one-liner.
import { addDays } from '../lib/dates.js';
import { knownRouteDay } from '../lib/dayRoute.js';
import { poiKind, itemDwell } from './dayDraft.js';
import { fmtClock } from './daySchedule.js';
import { dayTimes, startsWithRide, stayAnchorFor } from './dayClock.js';
import { vevent, esc, fold, downloadIcs } from '../lib/icsExport.js';

// A day that somehow schedules past midnight must not emit an event that ends
// "before" it starts; clamp to the last minute of the day instead.
const clampMin = (m) => Math.min(m, 23 * 60 + 59);

/** Build and download the ICS; false when no day has any picks yet.
 *  T389: every word goes through ctx.t (six languages, as the PDF and the KML
 *  do), and the day starts at the plan's own start time (ctx.startMin, the
 *  one the chat or the AI modal set) instead of a fixed 09:30. */
export function openDayPlanIcs(ctx) {
  const lines = dayPlanIcsLines(ctx);
  if (!lines) return false;
  downloadIcs(icsLabel(ctx), lines.flatMap(fold).join('\r\n') + '\r\n');
  return true;
}

const icsLabel = ({ plan, stop, t }) => plan?.label || stop?.dest?.city || (t ? t('dayws.kmlFallback') : '');

/** The file's lines, or null when no day has any picks.
 *  pinsOf(si, di), paceOfDay(si, di), dayTripMinOf(si) and party are optional: what the
 *  screen knows of the day beyond its places, so the calendar says the screen's times. */
export function dayPlanIcsLines(ctx) {
  const {
    stop, stops, assignments, plan, visitFactor, itemsForStop, party = {},
    pinsOf = () => null, paceOfDay = () => null, dayTripMinOf = () => 0,
  } = ctx;
  const t = ctx.t || ((k) => k);
  const startMin = Number.isFinite(ctx.startMin) ? ctx.startMin : undefined;
  if (!stop) return null;

  const stamp = Date.now();
  const events = [];
  stops.forEach((s, si) => {
    const { items } = itemsForStop(s);
    const cityName = s.dest?.city || '';
    Array.from({ length: s.nights }).forEach((_, di) => {
      const order = (assignments[si]?.[di] || []).filter((i) => items[i]);
      const dayItems = order.map((i) => items[i]);
      if (!dayItems.length) return;
      const date = addDays(s.arrive_date, di);
      if (!date) return;
      // The footpaths this session has looked up (every day that was on screen); a day
      // that was never opened gets the same straight-line estimate the screen starts with.
      const stay = plan?.stayPoint || null;
      const anchor = stayAnchorFor(stay, s.dest);
      const placed = dayItems.filter((it) => it.lat != null && it.lon != null);
      const route = knownRouteDay(placed, {
        start: anchor, startsAtStart: Boolean(anchor) && !startsWithRide(anchor, placed[0]), pace: paceOfDay(si, di) || undefined, ...party,
      });
      const pins = pinsOf(si, di) || {};
      const { schedule: sched } = dayTimes({
        items: dayItems, dest: s.dest, stay, route, party, startMin,
        dwellMin: (it) => itemDwell(it, visitFactor),
        pinOf: (_, i) => pins[order[i]] || null, dayTripMin: dayTripMinOf(si) || 0,
      });
      dayItems.forEach((it, i) => {
        const row = sched.rows[i];
        const descBits = [poiKind(it) || t('dayws.pdfPlace')];
        if (it.desc) descBits.push(String(it.desc).slice(0, 180));
        events.push(vevent({
          uid: `${stamp}-day-${si}-${di}-${i}@carta`,
          startDate: date,
          startTime: fmtClock(clampMin(row.arriveMin)),
          endDate: date,
          endTime: fmtClock(clampMin(Math.max(row.departMin, row.arriveMin + 5))),
          summary: it.name,
          location: [it.name, cityName].filter(Boolean).join(', '),
          description: `${descBits.join('. ')}. ${t('dayws.icsPlanned')}`,
        }));
      });
      if (sched.lunch) {
        events.push(vevent({
          uid: `${stamp}-day-${si}-${di}-lunch@carta`,
          startDate: date,
          startTime: fmtClock(clampMin(sched.lunch.startMin)),
          endDate: date,
          endTime: fmtClock(clampMin(sched.lunch.endMin)),
          summary: cityName ? t('dayws.icsLunchIn', { city: cityName }) : t('dayws.icsLunch'),
        }));
      }
    });
  });
  if (!events.length) return null;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Viantra//Day Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(icsLabel(ctx))}`,
    ...events.flat(),
    'END:VCALENDAR',
  ];
}
