/*
 * The words of a trip on Plan home (moved from PlanHome in Plan round 1):
 * its dates or months, "edited 2 days ago", its nights. Each takes `t` and
 * the language, so the components stay thin.
 */

const day = (iso, bcp47) => new Intl.DateTimeFormat(bcp47, { day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00`));

/** The trip's months as names, or ''. */
export function monthsText(months, bcp47) {
  if (!months?.length) return '';
  const fmt = new Intl.DateTimeFormat(bcp47, { month: 'long' });
  return months.map((m) => fmt.format(new Date(2026, m - 1, 1))).join(', ');
}

/** The trip's dates, its months, or "No dates yet". */
export function whenLine(t, trip, bcp47) {
  if (trip.start && trip.end) return t('pf.home.tripDates', { start: day(trip.start, bcp47), end: day(trip.end, bcp47) });
  if (trip.start) return day(trip.start, bcp47);
  return monthsText(trip.months, bcp47) || t('pf.home.noDates');
}

/** A draft's When fact: the first date, else its months, else ''. */
export function whenFact(trip, bcp47) {
  if (trip.start) return day(trip.start, bcp47);
  return monthsText(trip.months, bcp47);
}

/** "Edited 2 days ago" from a time in ms, or ''. */
export function editedText(t, ms, lang, now = Date.now()) {
  if (!ms) return '';
  const days = Math.floor((now - ms) / 86400000);
  if (days < 1) return t('pf.home.editedToday');
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const text = days < 7 ? rtf.format(-days, 'day') : days < 30 ? rtf.format(-Math.round(days / 7), 'week') : rtf.format(-Math.round(days / 30), 'month');
  return t('pf.home.edited', { when: text });
}

/** "7 nights", or '' when the trip has none or its name already says it (the nights once). */
export function nightsText(t, trip) {
  if (!(trip.nights > 0)) return '';
  const s = t(trip.nights === 1 ? 'saved.nights1' : 'saved.nightsN', { n: trip.nights });
  return String(trip.name || '').includes(s) ? '' : s;
}
