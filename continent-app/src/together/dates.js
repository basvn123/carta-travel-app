// Friends' dates, day first in every language (K1, the Fable judge of
// Friends, fix 4: the pictures read "15 to 18 September", the app read
// "Sep 15 to 18"). Plain JS so tests/friendsDates.test.mjs can read it.

// An en dash, an em dash or a hyphen with the space around it, by code point.
const DASH = new RegExp(`\\s*[${String.fromCharCode(0x2013, 0x2014)}-]\\s*`, 'g');

/** The locale Friends writes a date in: the app's language, with English as
 *  en-GB so the day comes first (as lib/asOf.js and lib/dayPdf.js do). */
export const dateLocale = (lang) => (!lang || lang === 'en' ? 'en-GB' : lang);

/** "22 to 24 November", "28 November to 2 December", "30 December 2026 to
 *  1 January 2027": the month in full as the pictures write it, the word for
 *  the joiner from the catalogue (no en dash, PRODUCT.md). */
export function fmtShort(startIso, endIso, lang, joiner = 'to') {
  if (!startIso) return '';
  const s = new Date(`${startIso}T12:00:00Z`);
  if (Number.isNaN(s.getTime())) return '';
  const fmt = new Intl.DateTimeFormat(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const e = endIso ? new Date(`${endIso}T12:00:00Z`) : null;
  if (!e || Number.isNaN(e.getTime()) || +e === +s) return fmt.format(s);
  // Intl joins a range with a dash (thin spaces around it in some languages)
  // and pads the day in an Italian range ("02 dicembre").
  return fmt.formatRange(s, e).replace(DASH, ` ${joiner} `).replace(/\b0(\d)\b/g, '$1');
}
