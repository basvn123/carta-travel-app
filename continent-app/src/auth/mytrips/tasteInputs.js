/**
 * What Account's interests read (choices/InterestsChoice.jsx), published by My
 * trips, because Account has no trips or saves of its own. The last inputs are kept for the session and in localStorage, so the
 * studio shows the profile on a fresh load too.
 */
const KEY = 'carta.tasteInputs.v1';
let current = null;
const subs = new Set();

function read() {
  if (current) return current;
  try { current = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { current = null; }
  return current;
}

export function publishTasteInputs(v) {
  current = { saves: v.saves || [], trips: v.trips || [], userId: v.userId || null };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode: the session copy is enough */ }
  subs.forEach((fn) => fn(current));
}

export function getTasteInputs() { return read() || { saves: [], trips: [], userId: null }; }

export function subscribeTasteInputs(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}
