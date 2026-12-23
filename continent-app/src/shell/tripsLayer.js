/**
 * A trip opened from My trips stays in Reizen (K1, trip overview, decision
 * 2026-12-10, reels.md note 44): the trip page and the day planner open as a
 * layer of My trips. The dock marks Reizen, Back returns to the list, and the
 * top strip is the page's sand. Plan's own "open a saved trip" lands here too.
 *
 * The layer rides in the history entries the planner tabs write, so Back,
 * Forward and a reload keep it:
 *   cartaFrom  'trips' on every entry of the layer
 *   cartaDepth how many entries of the layer, this one included
 *   cartaList  whether the entry under the first one is the My trips list
 */
export const LAYER_VIEWS = ['trip', 'day'];

/** The layer a history entry names, or null. */
export function layerOf(state) {
  if (!state || state.cartaFrom !== 'trips') return null;
  return { depth: Math.max(0, Number(state.cartaDepth) || 0), list: Boolean(state.cartaList) };
}

/** The history fields of a layer (none outside it). */
export function layerState(layer) {
  return layer ? { cartaFrom: 'trips', cartaDepth: layer.depth, cartaList: layer.list } : {};
}

/**
 * The layer after a move to the view `key`, or null outside it.
 *   via      who asked: 'trips' (a My trips door or Plan's saved trip), any
 *            other word for a door that leaves the layer, absent for a move
 *            inside the planners (trip to day and back)
 *   current  the layer now, or null
 *   listOpen whether the My trips list stands open as the move starts
 *   pushed   whether the move writes a history entry
 */
export function layerStep({ key, from, via, current, listOpen, pushed }) {
  if (!LAYER_VIEWS.includes(key)) return null;
  if (via === 'trips') return { depth: 1, list: Boolean(listOpen) };
  if (via) return null;
  if (!current || listOpen || !LAYER_VIEWS.includes(from)) return null;
  return { depth: current.depth + (pushed ? 1 : 0), list: current.list };
}

/** How many entries Back steps to reach the list; 0 when it is not under the layer. */
export function stepsToList(layer) {
  return layer && layer.list && layer.depth > 0 ? layer.depth : 0;
}

/** Whether the day planner's Back is one step to the trip page (else the list). */
export function dayBackIsStep(layer) {
  return Boolean(layer && layer.depth > 1);
}
