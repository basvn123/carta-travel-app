/**
 * ticketText.js (K1 Plan round 2, comp v4 final-00 to 05): the short words on
 * the ticket's pills. Pure, so node tests hold it (tests/planR2Flow.test.mjs).
 *
 *   whenShort(when, { t, locale, monthName })
 *     exact dates     "1 tot 6 mei", "28 apr. tot 3 mei" (bug 19: never "mei tot 5 nachten")
 *     months          "mei, 5 nachten"
 *     cheapest / any  "Goedkoopst, 7 nachten"
 *     nothing yet     '' (the pill then reads as open)
 */
const day = (iso) => new Date(`${iso}T12:00:00Z`);

export function nightsBetween(a, b) {
  if (!a || !b) return 0;
  return Math.max(0, Math.round((day(b) - day(a)) / 86400000));
}

export function rangeText(start, end, { t, locale = 'nl' } = {}) {
  if (!start) return '';
  const fmt = (iso, o) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...o }).format(day(iso));
  if (!end || end === start) return fmt(start, { day: 'numeric', month: 'short' });
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const a = sameMonth ? fmt(start, { day: 'numeric' }) : fmt(start, { day: 'numeric', month: 'short' });
  return t('pf.r2.range', { a, b: fmt(end, { day: 'numeric', month: 'short' }) });
}

export function whenShort(w, { t, locale = 'nl', monthName = (m) => String(m) } = {}) {
  if (!w) return '';
  const nights = Number(w.nights) || 0;
  if (w.mode === 'exact') return w.start ? rangeText(w.start, w.end, { t, locale }) : '';
  if (w.mode === 'months' && (w.months || []).length) {
    const names = w.months.slice(0, 2).map(monthName).join(', ');
    return nights ? t('pf.r2.whenNights', { when: names, n: nights }) : names;
  }
  if (w.mode === 'any') return nights ? t('pf.r2.whenNights', { when: t('pf.r2.cheapest'), n: nights }) : t('pf.r2.cheapest');
  return '';
}
