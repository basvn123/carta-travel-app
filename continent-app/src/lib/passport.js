/**
 * passport.js, which passport group the traveller travels on (K1, account
 * round, owner note 89).
 *
 * Only the group is asked and kept, never a number, a country or a copy: it
 * is one of the four groups public/entry_rules.json holds a line for, so a
 * country page can show the reader's own line first (browse/CountryEntry.jsx).
 *
 * Local first, in this browser's storage, and carried to the account inside
 * user_settings by useAccountSync (no migration). It stays out of the price
 * choices on purpose: those travel in shared links and saved trips, and a
 * passport is nobody else's business.
 *
 *   { group: 'eu' | 'uk' | 'visa_free' | 'visa', at: ms }   or null
 */
import { useEffect, useState } from 'react';
import { ENTRY_GROUPS } from './entryRules.js';

export const PASSPORT_KEY = 'carta.passport.v1';

/** The flags on each passport's cover, in the order the cover shows them. */
export const PASSPORT_FLAGS = Object.freeze({
  eu: ['BE', 'EU', 'FR'],
  uk: ['GB'],
  visa_free: ['US', 'CA', 'JP'],
  visa: ['IN', 'TR', 'MA'],
});

/** The one flag that stands for a group on a tile. */
export function passportFlag(group) {
  if (group === 'eu') return 'EU';
  return PASSPORT_FLAGS[group]?.[0] || null;
}

/** A stored or synced value as { group, at }, or null when it is not one. */
export function normalizePassport(v) {
  if (!v || typeof v !== 'object' || !ENTRY_GROUPS.includes(v.group)) return null;
  return { group: v.group, at: Number.isFinite(v.at) && v.at > 0 ? v.at : 0 };
}

/**
 * This device's answer and the account's: the later one wins, so an answer
 * given just before a reload is never undone by the older account copy. A
 * side without an answer never clears the other.
 */
export function mergePassport(local, incoming) {
  const a = normalizePassport(local);
  const b = normalizePassport(incoming);
  if (!a || !b) return a || b;
  return a.at > b.at ? a : b;
}

/** True when the account does not hold this device's answer yet. */
export function passportNeedsWriteBack(local, account) {
  const merged = mergePassport(local, account);
  return !!merged && merged.group !== normalizePassport(account)?.group;
}

/**
 * The entry rows for a reader: their own group's row alone, or every row when
 * the group is unknown, `all` is asked for, or the file holds no row for it.
 */
export function rowsForPassport(rows, group, all = false) {
  if (all || !group) return rows;
  const mine = rows.filter((r) => r.group === group);
  return mine.length ? mine : rows;
}

const listeners = new Set();
const browserStorage = () => {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
};

export function loadPassport(store = browserStorage()) {
  try { return normalizePassport(JSON.parse(store?.getItem(PASSPORT_KEY) ?? 'null')); } catch { return null; }
}

function write(next, store = browserStorage()) {
  try { store?.setItem(PASSPORT_KEY, JSON.stringify(next)); } catch { /* full or blocked: this visit only */ }
  listeners.forEach((fn) => fn(next));
  return next;
}

/** Keep the traveller's group. Anything that is not a group is ignored. */
export function setPassportGroup(group, { now = Date.now(), store } = {}) {
  const next = normalizePassport({ group, at: now });
  return next ? write(next, store) : loadPassport(store);
}

/** The account's answer joins this device's (sign-in). */
export function mergePassportIntoDevice(incoming, { store } = {}) {
  const had = loadPassport(store);
  const next = mergePassport(had, incoming);
  if (!next || (had && had.group === next.group && had.at === next.at)) return had;
  return write(next, store);
}

/** The answer, live, across every component and tab that shows it. */
export function usePassport() {
  const [value, setValue] = useState(() => loadPassport());
  useEffect(() => {
    // A cleared storage event names no key, so read again on those too.
    const onStorage = (e) => { if (!e.key || e.key === PASSPORT_KEY) setValue(loadPassport()); };
    listeners.add(setValue);
    window.addEventListener('storage', onStorage);
    return () => { listeners.delete(setValue); window.removeEventListener('storage', onStorage); };
  }, []);
  return value;
}
