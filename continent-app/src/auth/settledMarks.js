/**
 * The sync's marks after retired place ids were resolved on this device
 * (ROADMAP D15).
 *
 * The account sync knows what it last had in sync by a hash of the thing's
 * text. When a place page is retired, lib/placeBoot.js rewrites the text, so an
 * untouched old copy would read as an edit made now, and win over a newer edit
 * or a removal from another device. This carries the marks over: a thing that
 * was in sync before the rewrite is in sync after it. A thing that was not (a
 * real edit the account has not seen) keeps its old mark and still counts as one.
 */
import { settleKeys } from '../lib/placeBoot.js';
import { resolvePlaceText } from '../lib/placeAlias.js';

/** These keys in front of the device's own. */
const over = (storage, keys) => ({ getItem: (k) => (k in keys ? keys[k] : storage.getItem(k)) });

/** The sync state with its marks carried over; the same state when there is nothing to carry. */
export function carryMarks(storage, state, { adapters, hash, syncKey }) {
  const { was } = state;       // what lib/placeBoot.js found here; the next record is written without it
  if (!was || typeof was !== 'object') return state;
  let before;
  try { before = JSON.parse(was[syncKey]); } catch { return state; }
  if (!before?.seen || before.owner !== state.owner) return state;
  const old = over(storage, was);
  const now = over(storage, settleKeys(was));
  const seen = { ...state.seen };
  for (const { kind, read } of adapters) {
    const marks = { ...seen[kind] };
    const things = read(now);
    // Two kept things can have become one: it was in sync when both were.
    const clean = new Map();
    for (const [id, x] of read(old)) {
      const to = resolvePlaceText(id);
      clean.set(to, clean.get(to) !== false && before.seen[kind]?.[id]?.h === hash(x.body));
    }
    for (const [id, ok] of clean) if (ok && marks[id] && things.has(id)) marks[id] = { ...marks[id], h: hash(things.get(id).body) };
    seen[kind] = marks;
  }
  return { ...state, seen };
}
