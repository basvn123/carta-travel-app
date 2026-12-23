/*
 * Shared pieces of the booking golden set (golden-labels program, wave 5): the fixed conversion
 * rates, the languages' month and weekday names, and the readers that find a date, a number or a
 * link in a document text. The generator writes with the names, the reachability test reads with
 * the readers: a gold value that no reader can find in its document is a bug in the gold.
 */

/** Fixed rates, euros per unit. The shipped prompt asks the model to convert "approximately"; the adapter allows 10 percent. */
export const RATES = { GBP: 1.17, CHF: 1.065, SEK: 0.09, NOK: 0.087, DKK: 0.134, PLN: 0.235, CZK: 0.0405, HUF: 0.0025 };
export const CURRENCIES = ['EUR', ...Object.keys(RATES)];
export const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];

/** The gold eur of an amount printed in a currency: whole euros from 100 up, one decimal below. */
export function toEur(amount, currency) {
  if (!currency || currency === 'EUR') return amount;
  const x = amount * RATES[currency];
  return x >= 100 ? Math.round(x) : Math.round(x * 10) / 10;
}

export const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  nl: ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
};
export const WEEKDAYS = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  nl: ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'],
  de: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
  fr: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
  es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
  it: ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'],
};

export const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const MONTH_NUMBER = (() => {
  const m = new Map();
  for (const names of Object.values(MONTHS)) names.forEach((n, i) => { const f = fold(n); m.set(f, i + 1); m.set(f.slice(0, 3), i + 1); });
  m.set('sept', 9);
  return m;
})();

const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null);
const year4 = (y) => (y < 100 ? 2000 + y : y);

/** Every date printed in the text, as ISO strings (numeric d.m.y, written "14 May 2027" / "May 14th, 2027" / "14 de mayo de 2027", and "11JUN27"). */
export function datesIn(text) {
  const t = String(text);
  const out = new Set();
  for (const m of t.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/g)) out.add(iso(year4(Number(m[3])), Number(m[2]), Number(m[1])));
  const word = '([A-Za-zÀ-ÿ]{3,10})\\.?';
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th|\\.)?\\s+(?:de\\s+|of\\s+)?${word}(?:\\s+de)?,?\\s+(\\d{4})\\b`, 'g'))) out.add(iso(Number(m[3]), MONTH_NUMBER.get(fold(m[2])) ?? MONTH_NUMBER.get(fold(m[2]).slice(0, 3)) ?? 0, Number(m[1])));
  for (const m of t.matchAll(new RegExp(`\\b${word}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'g'))) out.add(iso(Number(m[3]), MONTH_NUMBER.get(fold(m[1])) ?? MONTH_NUMBER.get(fold(m[1]).slice(0, 3)) ?? 0, Number(m[2])));
  for (const m of t.matchAll(/\b(\d{1,2})([A-Za-z]{3})(\d{2})\b/g)) out.add(iso(year4(Number(m[3])), MONTH_NUMBER.get(fold(m[2])) ?? 0, Number(m[1])));
  out.delete(null);
  return out;
}

/** Candidate numeric values of one digit group written with separators: "1.043,50", "1,260.00", "1'180.00", "4.800", "7,056". */
function valuesOf(piece) {
  const s = piece.replace(/['’]/g, '');
  if (/^\d+$/.test(s)) return [Number(s)];
  const dots = (s.match(/\./g) || []).length;
  const commas = (s.match(/,/g) || []).length;
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  const tail = s.slice(last + 1);
  const cands = [];
  if (dots && commas) {
    const dec = s[last];
    const other = dec === '.' ? ',' : '.';
    cands.push(Number(s.split(other).join('').replace(dec, '.')));
  } else if (dots + commas > 1) {
    cands.push(Number(s.replace(/[.,]/g, '')));
  } else {
    cands.push(Number(s.replace(',', '.')));
    if (tail.length === 3) cands.push(Number(s.replace(/[.,]/g, '')));
  }
  return cands.filter(Number.isFinite);
}

/** Every number the text can be read as printing (decimal comma or point, thousands marks of every kind, spaced groups). */
export function numbersIn(text) {
  const out = new Set();
  for (const m of String(text).matchAll(/\d+(?:[.,'\u2019\u00a0\u202f ]\d+)*/g)) {
    const whole = m[0];
    const pieces = whole.split(/[\s\u00a0\u202f]+/);
    for (const p of pieces) for (const v of valuesOf(p)) out.add(v);
    if (pieces.length > 1) for (const v of valuesOf(whole.replace(/[\s\u00a0\u202f]+/g, ''))) out.add(v);
  }
  return out;
}

/** Every http(s) URL in the text, trailing punctuation removed. */
export const urlsIn = (text) => [...String(text).matchAll(/https?:\/\/[^\s)<>"']+/g)].map((m) => m[0].replace(/[.,;]+$/, ''));
/** Every address that looks like an email. */
export const emailsIn = (text) => [...String(text).matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)].map((m) => m[0]);
export const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
/** True when a URL's host is on the RFC 2606 `.example` top-level domain. */
export const isExampleUrl = (u) => hostOf(u).endsWith('.example');

const squash = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Does the document print this code, ignoring spaces and punctuation (the guard's own test)? */
export const printsCode = (text, code) => squash(text).includes(squash(code));

/**
 * The reachability problems of one gold booking in its document text; an empty list means every
 * value can be found. A gold eur for a non-EUR document is a conversion: the amount and currency
 * are printed, and eur is within 5 percent of amount times the fixed rate.
 */
export function unreachable(text, b) {
  const bad = [];
  const dates = datesIn(text);
  const nums = numbersIn(text);
  const hasNum = (v) => [...nums].some((n) => Math.abs(n - v) <= 0.005);
  if (b.code && !printsCode(text, b.code)) bad.push(`code ${b.code} is not printed`);
  if (b.date && !dates.has(b.date)) bad.push(`date ${b.date} is not printed in any form`);
  if (b.link && !text.includes(b.link)) bad.push(`link ${b.link} is not printed`);
  if (b.link && !isExampleUrl(b.link)) bad.push(`link ${b.link} is not on a .example domain`);
  if (b.currency) {
    if (!text.includes(b.currency)) bad.push(`currency ${b.currency} is not printed`);
    if (b.amount == null || !hasNum(b.amount)) bad.push(`amount ${b.amount} is not printed`);
    const rate = RATES[b.currency];
    if (!rate) bad.push(`currency ${b.currency} has no fixed rate`);
    else if (b.eur != null && b.amount != null && Math.abs(b.eur - b.amount * rate) > 0.05 * b.eur) bad.push(`eur ${b.eur} is not ${b.amount} ${b.currency} at ${rate}`);
  } else {
    if (b.amount != null) bad.push('amount set without a currency');
    if (b.eur != null && !hasNum(b.eur)) bad.push(`eur ${b.eur} is not printed`);
  }
  return bad;
}

const sameName = (a, b) => { const x = fold(a); const y = fold(b); return !!x && !!y && (x.includes(y) || y.includes(x)); };
/** Is an activity's name printed in the text (accents and case ignored)? */
export const printsName = (text, name) => sameName(text, name);
