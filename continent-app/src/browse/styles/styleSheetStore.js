/*
 * The style sheet's one door (K1, Explore's final round). Any price or style
 * card opens it; browse/styles/StyleSheet.jsx is the one host.
 *
 *   openStyleSheet({ dest, step, make })   dest: a place whose day price stands
 *       on top; step: 'who' | 'stay' | 'way' | 'extras' | 'taste'; make: true
 *       opens on "a new style"
 *   closeStyleSheet()
 *   useStyleSheet() -> { open, dest, step, make, n }
 */
import { useSyncExternalStore } from 'react';

const CLOSED = { open: false, dest: null, step: null, make: false, n: 0 };
let state = CLOSED;
const subs = new Set();
const emit = () => subs.forEach((f) => f());

export function openStyleSheet({ dest = null, step = null, make = false } = {}) {
  state = { open: true, dest, step, make, n: state.n + 1 };
  emit();
}
export function closeStyleSheet() {
  if (!state.open) return;
  state = { ...state, open: false };
  emit();
}
export const styleSheetState = () => state;
export function useStyleSheet() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}
