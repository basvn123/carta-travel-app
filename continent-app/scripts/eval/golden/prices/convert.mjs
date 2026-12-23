/*
 * Money and food rules of the price truth set (golden-labels program, wave 3), written once so
 * every row is built the same way. The same rates and formula are written in
 * evals/golden/prices/GUIDE.md ("One rate per currency", "The one food formula").
 *
 *   RATES   one rate per currency, units of the currency per 1 EUR. `dated` is true when the
 *           drafts documented the rate with a date or a source (a Banque de France parity of
 *           2026-12-04, a fixed peg, or the ratio the Numbeo page itself shows on its update
 *           date of 2026-12-05 or 2026-12-06). The others are approximate: a row that needs one
 *           of them is flagged `currency approximate`.
 *   recomputeBed()  puts a quote's USD and GBP amounts on the one rate, from the source amount
 *           found in the evidence; a value that cannot be traced to a source amount is not
 *           changed and the row is flagged.
 *   foodFromMeals() the one food formula, from the meal prices a Numbeo-style page shows.
 * No network.
 */

export const RATE_DATE = '2026-12-04';
export const RATES = {
  EUR: { rate: 1, dated: true, src: 'euro' },
  USD: { rate: 1.0801, dated: true, src: 'Banque de France parity 2026-12-04' },
  GBP: { rate: 0.8341, dated: true, src: 'Banque de France parity 2026-12-04' },
  PLN: { rate: 4.449, dated: true, src: 'Banque de France 2026-12-04' },
  RON: { rate: 5.351, dated: true, src: 'Numbeo ratio on the Bucharest page, 2026-12-05' },
  RSD: { rate: 117.65, dated: true, src: 'Numbeo ratio on the Belgrade page, 2026-12-05' },
  BAM: { rate: 1.95583, dated: true, src: 'fixed peg' },
  MKD: { rate: 61.53, dated: true, src: 'Numbeo ratio on the Skopje page, 2026-12-05' },
  CZK: { rate: 24.4, dated: true, src: 'Numbeo ratio on the Prague page, 2026-12-05' },
  HUF: { rate: 369, dated: true, src: 'Numbeo ratio on the Budapest page, 2026-12-06' },
  DKK: { rate: 7.46, dated: true, src: 'ERM II peg, near fixed' },
  CHF: { rate: 0.9346, dated: false, src: 'about 1 CHF = 1.07 EUR, approximate' },
  SEK: { rate: 11.0, dated: false, src: 'about 11.0 SEK per EUR, approximate' },
  NOK: { rate: 11.7, dated: false, src: 'about 11.7 NOK per EUR, approximate' },
  ISK: { rate: 145, dated: false, src: 'about 145 ISK per EUR, approximate' },
  ALL: { rate: 96, dated: false, src: 'about 96 ALL per EUR, assumed, not verified' },
};

const UNIT_CODE = { EUR: 'EUR', zl: 'PLN', lei: 'RON', RON: 'RON', din: 'RSD', KM: 'BAM', Kc: 'CZK', Ft: 'HUF', den: 'MKD', lek: 'ALL', 'Fr.': 'CHF', GBP: 'GBP' };
const KR = { DK: 'DKK', SE: 'SEK', NO: 'NOK', IS: 'ISK' };
const codeOf = (unit, iso2) => (unit === 'kr' ? KR[iso2] : UNIT_CODE[unit]) || null;
const toNum = (s) => Number.parseFloat(String(s).replace(/,/g, ''));
const r1 = (x) => Math.round(x * 100) / 100;

/* ---- the one food formula ---- */

export const FOOD_FORMULA = 'per person per day from the meal prices: typical = 2.5 x the inexpensive-restaurant meal; low = 2.5 x that meal\'s range low (2 x the meal when the page shows no range); high = 1.5 x the meal + 0.5 x the mid-range meal for two (3 x the meal when the page shows none); converted to euro at the one rate of the currency, rounded to whole euro';

const UNITS = 'EUR|zl|lei|din|KM|Kc|Ft|den|lek|kr|Fr\\.|GBP|RON';
const AMOUNT = new RegExp(`^[^0-9A-Za-z]{0,6}(?:(?:about|roughly)\\s+)?(?:(EUR|RON)\\s*)?(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNITS})?(?![A-Za-z])`);
const RANGE = /^[\s,.(]*(?:range\s*)?(\d[\d,]*(?:\.\d+)?)\s*(?:[A-Za-z.]{0,4}\s*)?(?:-|to)\s*(\d[\d,]*(?:\.\d+)?)/;

function after(text, re) {
  const m = re.exec(text);
  return m ? text.slice(m.index + m[0].length) : null;
}

/** The meal prices a page shows: { code, m, lo, hi, m2 } in the source currency, or null. */
export function parseMeals(evidence, iso2) {
  const text = String(evidence || '');
  const tail = after(text, /inexpensive restaurant/i);
  if (tail == null) return null;
  const skip = tail.replace(/^\s*(?:meal)?\s*/i, '');
  const a = AMOUNT.exec(skip);
  if (!a) return null;
  const code = codeOf(a[3] || a[1], iso2) || (a[1] ? codeOf(a[1], iso2) : null);
  if (!code) return null;
  const m = toNum(a[2]);
  const rest = skip.slice(a[0].length);
  const rg = RANGE.exec(rest.slice(0, 40));
  const lo = rg ? toNum(rg[1]) : null;
  const hi = rg ? toNum(rg[2]) : null;
  let m2 = null;
  const t2 = after(text, /(?:mid-range meal for two|meal for (?:2|two),?\s*mid-range|three-course meal for two)/i);
  if (t2 != null) {
    const b = AMOUNT.exec(t2);
    if (b && codeOf(b[3] || b[1], iso2) === code) m2 = toNum(b[2]);
  }
  return { code, m, lo, hi, m2 };
}

/** The food row from the meal prices, or null when the evidence does not show them. */
export function foodFromMeals(evidence, iso2) {
  const p = parseMeals(evidence, iso2);
  if (!p) return null;
  const rate = RATES[p.code];
  if (!rate || !(p.m > 0)) return null;
  const eur = (x) => x / rate.rate;
  const m = eur(p.m);
  const low = p.lo > 0 ? 2.5 * eur(p.lo) : 2 * m;
  const high = p.m2 > 0 ? 1.5 * m + 0.5 * eur(p.m2) : 3 * m;
  const typical = 2.5 * m;
  return {
    low: Math.round(low), typical: Math.round(typical), high: Math.round(high),
    approx: !rate.dated,
    conversion: `${p.code} at ${rate.rate} per EUR (${rate.src})${rate.dated ? '' : ': no dated rate, approximate'}; inexpensive meal ${p.m} ${p.code}${p.lo > 0 ? ` (${p.lo}-${p.hi})` : ' (no range shown)'}${p.m2 > 0 ? `, mid-range meal for two ${p.m2} ${p.code}` : ', no mid-range price shown'}; meal = ${r1(m)} EUR`,
  };
}

/* ---- USD and GBP amounts onto the one rate ---- */

const usdAmounts = (t) => [...t.matchAll(/(?:\$|USD\s?)(\d[\d,]*(?:\.\d+)?)/g)].map((m) => toNum(m[1]));
const gbpAmounts = (t) => [...t.matchAll(/(?:£|GBP\s?)(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s?GBP/g)].map((m) => toNum(m[1] ?? m[2]));
const eurAmounts = (t) => [...t.matchAll(/(?:EUR\s?(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s?EUR)/g)].map((m) => toNum(m[1] ?? m[2]));
// The rates the drafts used besides the standard one, as units of the currency per EUR.
const ALT = { USD: [1.15, 1 / 0.87], GBP: [1 / 1.15] };
const TOL = 0.6;

/** One value traced to a source amount: { value, matched, changed }. */
function trace(v, evidence) {
  const std = { USD: RATES.USD.rate, GBP: RATES.GBP.rate };
  const amts = { USD: usdAmounts(evidence), GBP: gbpAmounts(evidence) };
  for (const code of ['USD', 'GBP']) {
    for (const u of amts[code]) {
      if (Math.abs(u / std[code] - v) <= TOL) return { value: v, matched: true, changed: false };
    }
  }
  for (const code of ['USD', 'GBP']) {
    for (const u of amts[code]) {
      for (const alt of ALT[code]) {
        if (Math.abs(u / alt - v) <= TOL) return { value: Math.round(u / std[code]), matched: true, changed: true, from: v, source: `${code} ${u}` };
      }
    }
  }
  if (eurAmounts(evidence).some((e) => Math.abs(e - v) <= TOL)) return { value: v, matched: true, changed: false };
  return { value: v, matched: false, changed: false };
}

const NONSTD = /1\.15|0\.87|approx|assumed|about|my assumption|not checked|1\.07|11\.0|11\.7|\b145\b|\b96 lek/i;

/**
 * Put a quote's low, typical and high on the one USD and GBP rate. Only a value that traces to
 * a source amount in the evidence is recomputed. `approx` is true when the row's rate was not a
 * dated one and some value could not be traced.
 */
export function recomputeQuote(part) {
  const evidence = String(part.evidence || '');
  const out = { low: part.low ?? null, typical: part.typical ?? null, high: part.high ?? null };
  const changes = [];
  let untraced = 0;
  for (const k of ['low', 'typical', 'high']) {
    if (part[k] == null) continue;
    const t = trace(part[k], evidence);
    out[k] = t.value;
    if (t.changed) changes.push(`${k} ${t.from} to ${t.value} (from ${t.source})`);
    if (!t.matched) untraced += 1;
  }
  const nonstd = NONSTD.test(part.currency_note || '') || /\b(assumed|approximate)\b/i.test(evidence);
  return { ...out, changes, approx: nonstd && untraced > 0 };
}
