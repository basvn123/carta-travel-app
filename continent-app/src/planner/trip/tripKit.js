/**
 * The trip kit's data rules (K1 round 2, L11 and L12): the Paklijst's
 * progress and who packs a row, the tips deck's categories and its kept
 * tips, and the bookings' kind. Pure, so tests/tripKit.test.mjs reads them
 * without a browser.
 */

/** The packing basics a tap adds, as i18n keys. */
export const BASICS_KEYS = ['extras.basic1', 'extras.basic2', 'extras.basic3', 'extras.basic4', 'extras.basic5', 'extras.basic6'];

/** Packed, total and the rounded share; an empty list is 0 of 0 at 0. */
export function packStats(list = []) {
  const rows = Array.isArray(list) ? list : [];
  const done = rows.filter((c) => c && c.done).length;
  const total = rows.length;
  return { done, total, pct: total ? Math.round((100 * done) / total) : 0 };
}

/**
 * The next packer when a row's face is tapped: nobody, then each id of the
 * crew in order, then nobody again. A `who` that is no longer on the crew
 * (a member removed) starts the round from the top.
 */
export function nextWho(who, ids = []) {
  if (!ids.length) return null;
  if (who == null) return ids[0];
  const at = ids.indexOf(who);
  return at < 0 || at === ids.length - 1 ? null : ids[at + 1];
}

/** A new packing row; `who` only when someone was picked, so old readers see the old shape. */
export function packRow(text, n = 0, now = Date.now()) {
  const clean = String(text || '').trim();
  if (!clean) return null;
  return { id: `${now}-${n}`, text: clean, done: false };
}

/**
 * Rule V4: no tilde before a figure or a price. The researched tip texts say
 * "~7 EUR/100 km" and "~25%"; the figure stays, the tilde goes.
 */
export function dropTildes(text) {
  // The euro and pound as escapes: money never appears as a literal sign in code (design lint).
  return String(text || '').replace(/~\s*(?=[\u20ac$\u00a3\d])/g, '');
}

/** The deck's chips: every category that has a tip, in the order the tips come. */
export function tipCats(cards = []) {
  const seen = [];
  for (const c of cards) if (c && c.cat && !seen.includes(c.cat)) seen.push(c.cat);
  return seen;
}

/** A tip kept or let go; the kept list holds tip keys, newest last, no repeats. */
export function toggleKept(kept = [], key) {
  const list = Array.isArray(kept) ? kept : [];
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}

/** A booking row's kind from its key, for its icon (flight-out, stay-0, leg-1, car, custom:...). */
export function bookingKind(key = '') {
  if (key.startsWith('flight')) return 'flight';
  if (key.startsWith('stay-')) return 'stay';
  if (key.startsWith('leg-')) return 'leg';
  if (key === 'car') return 'car';
  return 'other';
}
