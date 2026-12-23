/**
 * ticketWhen.js, the dates a Plan ticket prints (K1 Plan round 2, bugs 17
 * and 19). Pure and light (no engine), so TripFlow's own chunk can read it
 * for Je concept as well as the trips list.
 */

/**
 * A short date range, the way the comp writes it: "12 to 19 May" inside one
 * month, "30 Apr to 6 May" across two; no year. Through `t('plan.dateRange')`
 * so each language keeps its own word for "to".
 */
export function dateSpan(t, out, back, lang = 'en') {
  if (!out || !back) return '';
  const d = (iso) => new Date(`${iso}T12:00:00Z`);
  // English cards read day first ("19 May"), as every English date in the app.
  const dm = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const sameMonth = out.slice(0, 7) === back.slice(0, 7);
  const a = sameMonth ? String(d(out).getUTCDate()) : dm.format(d(out));
  return t('plan.dateRange', { a, b: dm.format(d(back)) });
}

const nightsOf = (w) => (w?.mode === 'exact' && w.start && w.end
  ? Math.max(1, Math.round((Date.parse(`${w.end}T12:00:00Z`) - Date.parse(`${w.start}T12:00:00Z`)) / 86400000))
  : w?.nights || null);

/**
 * The dates on a ticket.
 *   settings   the trip's answers (settings.when)
 *   trips      the priced trips ([] when there are none)
 *   opts       { t, lang, monthNames: [{ m, label }] }
 * -> exact dates as "1 tot 6 mei"; else the dates every trip was priced on,
 *    when they share them (bug 17); else the months with the nights ("mei,
 *    5 nachten", never "mei tot 5 nachten", bug 19); else the nights; else
 *    "Weet ik nog niet".
 */
export function ticketWhen(settings, trips, { t, lang = 'en', monthNames = [] } = {}) {
  const w = settings?.when || {};
  if (w.mode === 'exact' && w.start && w.end) return dateSpan(t, w.start, w.end, lang);
  const first = trips?.[0]?.dates;
  if (first?.out && first?.back && trips.every((x) => x.dates?.out === first.out && x.dates?.back === first.back)) {
    return dateSpan(t, first.out, first.back, lang);
  }
  const n = nightsOf(w);
  const nights = n ? t('pf.nightsN', { n }) : '';
  if (w.mode === 'months' && w.months?.length) {
    const names = monthNames.filter((x) => w.months.includes(x.m)).map((x) => x.label).join(', ');
    if (names) return nights ? `${names}, ${nights}` : names;
  }
  return nights || t('pf.when.unsure');
}
