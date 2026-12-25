// Calendar (.ics) export for the Day planner, mirroring openDayPlanKml's walk
// over the whole trip: every planned day becomes timed VEVENTs, one per stop,
// scheduled with the clock the timeline shows (dayClock.js: the way from the
// stay, the walks, the parts of the day, a lunch pause). Opening
// the file drops the whole plan into Google Calendar, Apple Calendar or
// Outlook; no account, no sync, no service. The days come in timed
// (days/timedDays.js), the same ones the PDF prints.
import { addDays } from '../lib/dates.js';
import { poiKind } from './dayDraft.js';
import { fmtClock } from './daySchedule.js';
import { vevent, esc, fold, downloadIcs } from '../lib/icsExport.js';

// A day that somehow schedules past midnight must not emit an event that ends
// "before" it starts; clamp to the last minute of the day instead.
const clampMin = (m) => Math.min(m, 23 * 60 + 59);

/** Build and download the ICS; false when no day has any picks yet.
 *  T389: every word goes through ctx.t (six languages, as the PDF and the KML
 *  do), and the day starts at the plan's own start time (the one the chat or
 *  the AI modal set) instead of a fixed 09:30. */
export function openDayPlanIcs(ctx) {
  const lines = dayPlanIcsLines(ctx);
  if (!lines) return false;
  downloadIcs(icsLabel(ctx), lines.flatMap(fold).join('\r\n') + '\r\n');
  return true;
}

const icsLabel = ({ plan, stop, t }) => plan?.label || stop?.dest?.city || (t ? t('dayws.kmlFallback') : '');

/** The file's lines, or null when no day has any picks. ctx.dayOf is timedDays()'s answer. */
export function dayPlanIcsLines(ctx) {
  const { stop, stops, dayOf } = ctx;
  const t = ctx.t || ((k) => k);
  if (!stop) return null;

  const stamp = Date.now();
  const events = [];
  stops.forEach((s, si) => {
    const cityName = s.dest?.city || '';
    Array.from({ length: s.nights }).forEach((_, di) => {
      const day = dayOf(si, di);
      const date = day && addDays(s.arrive_date, di);
      if (!date) return;
      const { schedule: sched } = day;
      day.items.forEach((it, i) => {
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
