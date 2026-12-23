// K1 Plan round 2, lane S (comp final-10): the words Reisinstellingen shows
// for a value. Plain JS so tests/planSettingsSheet.test.mjs can read it.
import { fmtShort } from '../../together/dates.js';

/** Everyone who travels: adults, children and babies. */
export function partySize(party) {
  const p = party || {};
  return (Number(p.adults) || 0) + (Number(p.kids) || 0) + (Number(p.babies) || 0);
}

/**
 * When, as the ticket says it (bug 19): "1 tot 6 mei" for fixed dates,
 * "5 nachten in mei of juni" for months, "Flexibel, 5 nachten" for any time,
 * '' while it is still open.
 *
 *   t        the catalogue
 *   w        settings.when ({ mode, start, end, months, nights })
 *   lang     the app's language code (the date's words)
 *   bcp47    the language's tag (the list of months)
 *   months   [{ m, label }] the twelve months from this one (useMonths)
 */
export function whenValue(t, w, { lang, bcp47, months = [] } = {}) {
  if (!w) return '';
  if (w.mode === 'exact' && w.start) return fmtShort(w.start, w.end || null, lang, t('friends.dateJoin'));
  if (w.mode === 'months' && w.months?.length) {
    const names = months.filter((x) => w.months.includes(x.m)).map((x) => x.label);
    if (!names.length) return '';
    let list = names.join(', ');
    try { list = new Intl.ListFormat(bcp47 || lang, { type: 'disjunction' }).format(names); } catch { /* an old engine: the plain list */ }
    return t('ps.r2.whenMonths', { n: w.nights, months: list });
  }
  if (w.mode === 'any') return t('ps.r2.whenAny', { n: w.nights });
  return '';
}

/** "2 personen", "1 persoon". */
export function peopleValue(t, party) {
  const n = partySize(party);
  return n === 1 ? t('ps.r2.person') : t('ps.r2.people', { n });
}
