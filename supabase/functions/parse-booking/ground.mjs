/**
 * Grounding for text imports (a12, ROADMAP E6): a code, date or amount the
 * model returns must stand in the text it read. One that does not is emptied,
 * and the sheet already asks the traveller to check an empty field: better
 * empty than wrong.
 *
 * It cannot tell the right number from another printed one (net or gross, per
 * person or in total). The city is never looked for in the document: a
 * faithful answer names "Rome" where a Dutch mail says "Rom" or only prints
 * the hotel's address.
 *
 * Pure: no Deno globals, so continent-app/tests/bookingGround.test.mjs imports
 * it as is. For a PDF or photo there is no text to check against; index.ts
 * skips it then.
 */

const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
const fold = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const two = (n) => String(n).padStart(2, '0');

// Month names and their short forms -> 1 to 12. Printed mails cut names in
// their own way ("Sept.", "Mrz."), so the first three and four letters count
// too, unless an earlier month has them already ("mar" is March, "mai" May).
/** @type {Record<string, number>} */
const MONTHS = { mrz: 3, mrt: 3, maa: 3, okt: 10, dez: 12, dic: 12, set: 9, sett: 9, ott: 10, gen: 1, ene: 1, ago: 8 };
for (const lang of LANGS) {
  for (let m = 1; m <= 12; m += 1) {
    const day = new Date(Date.UTC(2027, m - 1, 15));
    for (const month of /** @type {const} */ (['long', 'short'])) {
      const name = fold(new Intl.DateTimeFormat(lang, { month, timeZone: 'UTC' }).format(day)).replace(/\./g, '');
      MONTHS[name] ??= m;
      // French juin and juillet share "jui": three letters would guess.
      if (month === 'long' && name.length > 4) { MONTHS[name.slice(0, 4)] ??= m; if (!name.startsWith('jui')) MONTHS[name.slice(0, 3)] ??= m; }
    }
  }
}
const MONTH_WORD = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');

const ISO_RE = /(?<!\d)(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/g;
const COMPACT_RE = /(?<!\d)(20\d{2})(\d{2})(\d{2})(?=t\d{4}|(?!\d))/g;
// A year of two digits only without spaces: in "12.05 - 14.05.2027" the 14 is a day.
const NUMERIC_RE = /(?<![\d.,])(\d{1,2}) ?[./-] ?(\d{1,2})(?:[./-](\d{4}|\d{2})(?![./-]\d(?!\d?[./-]\d{1,2}[./-]\d{2}(?!\d)))| ?[./-] ?(\d{4}))?(?!\d)/g;
const DAY_MONTH_RE = new RegExp(String.raw`(?<!\d)(\d{1,2})(?:st|nd|rd|th|er|o|a|º|ª|°|\.)? ?(?:de |of |[-/] ?)?(${MONTH_WORD})(?![a-z])\.?,?(?: ?(?:de |del |[-/] ?)?(\d{4}|'?\d{2}(?![\d:.]| ?(?:de |of |- ?)?(?:${MONTH_WORD})(?![a-z])| ?(?:h|uhr|uur|am|pm|ore|horas?|heures?)(?![a-z])| ?h\d)))?`, 'g');
const MONTH_DAY_RE = new RegExp(String.raw`(?<![a-z])(${MONTH_WORD})\.? (\d{1,2})(?:st|nd|rd|th)?(?![\d:])(?:,? (\d{4}))?`, 'g');

// The first day of a range shares its month: "12-14 May 2027", "van 12 t/m 14 mei", "dal 12 al 14 maggio".
const WEEKDAY = [...new Set(LANGS.flatMap((lang) => ['long', 'short'].flatMap((weekday) => [3, 4, 5, 6, 7, 8, 9].map((d) =>
  fold(new Intl.DateTimeFormat(lang, { weekday: /** @type {'long'|'short'} */ (weekday), timeZone: 'UTC' }).format(new Date(Date.UTC(2027, 4, d)))).replace(/\./g, '')))))]
  .sort((a, b) => b.length - a.length).join('|');
const RANGE_RE = new RegExp(String.raw`(?<![\d.,/])(\d{1,2})(?:st|nd|rd|th|er|o|º|°|\.)? ?(?:-|–|—|/|&|to|until|till|through|and|bis|und|t/m|tot en met|tot|en|au|et|al?|hasta|y|e)(?: zum| de[nr]?| the| le| el| il)?(?: ?(?:${WEEKDAY})(?![a-z])\.?,?)?(?: de[nr]?| the| le| el| il)? ?(?=\d{1,2}(?:st|nd|rd|th|er|o|a|º|ª|\.)? ?(?:de |of |- ?)?(?:${MONTH_WORD})(?![a-z]))`, 'g');

// "12-14.05.2027", "vom 03. bis 06.07.2027", "3 t/m 6-7-2027": two days of one month in digits.
const NUMERIC_RANGE_RE = /(?<![\d.,/-])(\d{1,2})\.? ?(?:[-–]|bis(?: zum)?|und|t\/m|tot en met|tot|au|et|al|hasta|to|until|y|e) ?(\d{1,2})([./]|(?<=[a-z] ?\d{1,2})-)(\d{1,2})\3(\d{4})(?!\d)/g;

/**
 * Every date the text prints: full as YYYY-MM-DD, and md as MM-DD for a day
 * and month without a year. "03/04/2027" is read both ways; the trip decides.
 * @param {string} text
 */
export function printedDates(text) {
  const t = fold(text);
  /** @type {Set<string>} */ const full = new Set();
  /** @type {Set<string>} */ const md = new Set();
  const add = (y, m, d) => {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return;
    const x = `${two(m)}-${two(d)}`;
    if (y) full.add(`${y < 100 ? 2000 + y : y}-${x}`); else md.add(x);
  };
  for (const m of t.matchAll(ISO_RE)) add(+m[1], +m[2], +m[3]);
  for (const m of t.matchAll(COMPACT_RE)) add(+m[1], +m[2], +m[3]);
  for (const m of t.matchAll(NUMERIC_RE)) {
    const y = +(m[3] || m[4] || 0);
    add(y, +m[2], +m[1]); add(y, +m[1], +m[2]);
  }
  for (const m of t.matchAll(NUMERIC_RANGE_RE)) if (+m[1] < +m[2]) { add(+m[5], +m[4], +m[1]); add(+m[5], +m[4], +m[2]); }
  for (const m of t.matchAll(DAY_MONTH_RE)) add(+(m[3] || '').replace("'", ''), MONTHS[m[2]], +m[1]);
  for (const r of t.matchAll(RANGE_RE)) {
    DAY_MONTH_RE.lastIndex = r.index + r[0].length;
    const m = DAY_MONTH_RE.exec(t);
    if (m && +r[1] < +m[1]) add(+(m[3] || '').replace("'", ''), MONTHS[m[2]], +r[1]);
  }
  DAY_MONTH_RE.lastIndex = 0;
  for (const m of t.matchAll(MONTH_DAY_RE)) add(+(m[3] || 0), MONTHS[m[1]], +m[2]);
  return { full, md };
}

/** Is this date printed? A day and month without a year is enough, unless the
 *  same day stands there with another year. */
function dateStands(iso, { full, md }) {
  if (full.has(iso)) return true;
  const day = iso.slice(5);
  return md.has(day) && ![...full].some((x) => x.slice(5) === day);
}

/**
 * Every number the text prints, in each reading it allows: "1.234,56",
 * "1,234.56", "1 234,56", "1'180.00", and "45.000" as 45 and as 45000.
 * @param {string} text
 */
export function printedNumbers(text) {
  /** @type {Set<number>} */ const out = new Set();
  const read = (s) => {
    const v = s.replace(/['’]/g, '');
    const seps = v.match(/[.,]/g) || [];
    if (!seps.length) { out.add(Number(v)); return; }
    const last = Math.max(v.lastIndexOf('.'), v.lastIndexOf(','));
    if (v.length - last - 1 !== 3) { out.add(Number(`${v.slice(0, last).replace(/[.,]/g, '')}.${v.slice(last + 1)}`)); return; }
    out.add(Number(v.replace(/[.,]/g, '')));
    if (seps.length === 1) out.add(Number(v.replace(',', '.')));
  };
  const s = String(text ?? '');
  for (const m of s.matchAll(/\d+(?:[.,'’]\d+)*/g)) read(m[0]);
  for (const m of s.matchAll(/(?<![\d.,])\d{1,3}(?:[   ]\d{3})+(?:[.,]\d{1,2})?(?!\d)/g)) read(m[0].replace(/[   ]/g, ''));
  return out;
}

/** @type {Record<string, RegExp>} How a currency is printed when its code is not. */
const SYMBOL = {
  EUR: /€|\beuros?\b/i, GBP: /£|\bpounds?\b/i, USD: /\$|\bdollars?\b/i, CHF: /\bs?fr\.|\bSFr\b|\bfranken\b|\bfrancs?\b/i,
  SEK: /\bkr\b|\bkronor\b/i, NOK: /\bkr\b|\bkroner?\b/i, DKK: /\bkr\b|\bkroner?\b/i, ISK: /\bkr\b|\bkr[oó]nur\b/i,
  PLN: /zł|\bzl\b|\bzlot(?:y|ys|ych|e)\b/i, CZK: /Kč|\bkorun[ay]?\b/i, HUF: /\bFt\b|\bforints?\b/i, RSD: /\bdin\.|\bdinars?\b/i, JPY: /¥/,
  RON: /\blei\b/i, BGN: /лв/i, TRY: /₺|\bTL\b/,
};
// In small letters a code counts only beside a number: "eur 100", "100 gbp"; "try 2" is English.
const currencyStands = (text, c) => new RegExp(`(?<![A-Z])${c}(?![A-Z])`).test(text)
  || (c !== 'TRY' && new RegExp(String.raw`(?<![a-z])${c} ?\d|\d ?${c}(?![a-z])`, 'i').test(text)) || !!SYMBOL[c]?.test(text);

/** The code as a whole: "AB 12" matches "AB12", "AB1" never matches in "AB12". */
export function codeStands(text, code) {
  const chars = [...String(code).toUpperCase()].filter((ch) => /[A-Z0-9]/.test(ch)).join('[^A-Za-z0-9]{0,2}');
  return !!chars && new RegExp(`(?<![A-Za-z0-9])${chars}(?![A-Za-z0-9])`, 'i').test(text);
}

/**
 * @template {{ code: string, date: string, eur: number|null, amount: number|null, currency: string }} B
 * @param {B[]} bookings   as guardBookingOutput left them
 * @param {string} sourceText   the text the model read
 * @returns {{ bookings: B[], cleared: Record<string, number> }}
 */
export function groundBookings(bookings, sourceText) {
  const text = String(sourceText ?? '');
  const dates = printedDates(text);
  const numbers = printedNumbers(text);
  const euro = currencyStands(text, 'EUR');
  const stands = (n) => [...numbers].some((x) => Math.abs(x - n) <= 0.005);
  /** @type {Record<string, number>} */ const cleared = {};
  const drop = (field) => { cleared[field] = (cleared[field] || 0) + 1; };
  const out = bookings.map((b) => {
    const g = { ...b };
    if (g.code && !codeStands(text, g.code)) { g.code = ''; drop('code'); }
    if (g.date && !dateStands(g.date, dates)) { g.date = ''; drop('date'); }
    if (g.currency && g.currency !== 'EUR') {
      // The euros of a foreign price are a conversion and stand nowhere in the
      // text; the app works them out from the printed amount (settleEuro).
      if (!currencyStands(text, g.currency) || (g.amount != null && !stands(g.amount))) {
        g.amount = null; g.eur = null; g.currency = ''; drop('amount');
      }
    } else if (g.eur != null && (!stands(g.eur) || !euro)) {
      // No euro mark anywhere: a foreign price with its currency left out.
      g.eur = null; drop('eur');
    }
    return g;
  });
  return { bookings: out, cleared };
}
