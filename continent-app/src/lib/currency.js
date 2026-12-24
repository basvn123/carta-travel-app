/**
 * currency.js, the app's small set of European currencies and near-enough
 * rates.
 *
 * Two surfaces need the same numbers: the group expense ledger (splitting a
 * dinner in Krakow) and a past trip's spend (what the week actually cost). The
 * rates are approximate mid-market values on purpose, so both stay offline and
 * neither pretends to be a bank. Anything that has to be exact is stored in
 * the currency it was paid in, and only the totals are converted.
 */

import { isOn } from './flags.js';

/** Approximate EUR value of one unit of each supported currency. */
export const EUR_RATES = {
  EUR: 1, GBP: 1.17, CHF: 1.05, PLN: 0.23, CZK: 0.041, HUF: 0.0025,
  SEK: 0.088, NOK: 0.086, DKK: 0.134, RON: 0.20, BGN: 0.51, TRY: 0.022,
};

export const CURRENCIES = Object.keys(EUR_RATES);

/**
 * An amount in `currency`, valued in euro. A code with no rate here is not
 * converted: null with E1 on (price/gaps.js rule 6), never valued at par as it
 * was; `isConverted` tells a caller to say so.
 */
export function toEur(amount, currency) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return 0;
  if (EUR_RATES[currency] == null && isOn('E1')) return null;
  return n * (EUR_RATES[currency] ?? 1);
}

/** True when `currency` has a rate here (EUR counts). */
export const isConverted = (currency) => EUR_RATES[currency] != null;

/**
 * A typed amount as a number, or null when it isn't one. Both ways of writing
 * are read: "12,50", "1.234,56" and "1,234.56". One mark with exactly three
 * digits behind it parts thousands ("1.234" is 1234), since no price has three
 * decimals; "0.125" stays a fraction.
 */
export function parseAmount(input) {
  if (input == null) return null;
  let s = String(input).trim().replace(/[\s\u00a0\u202f]/g, '');
  if (!s) return null;
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (last >= 0) {
    const whole = s.slice(0, last).replace(/[.,]/g, '');
    const tail = s.slice(last + 1);
    const mixed = s.includes('.') && s.includes(',');
    const thousands = !mixed && /^[1-9]\d{0,2}([.,]\d{3})+$/.test(s);
    s = thousands ? whole + tail : `${whole}.${tail}`;
  }
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
