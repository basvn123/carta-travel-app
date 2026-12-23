/*
 * The line between Explore's bar (the app's top bar) and the list under it
 * (K1, the final round). The bar lives outside the tabs, the list in one of
 * the two browse tabs, so what one shows of the other goes through here.
 *
 *   kind      the kind on screen: places, trails, beaches, lakes, mountains, cycling
 *   query     the name its list is narrowed to
 *   past      the list has scrolled past the tiles: the small row and the
 *             dark Map button stand
 *   map       the map is on; lifted: its sheet is pulled up
 *   find      the search screen is open
 *   count     how many filters are on, for the Filter button
 *   near      { name, lat, lon, cc } a list is measured from, every kind but places
 *   given     { kind, state, map } a filter another part hands to a kind's list
 *             (the guide's "Show all"); that list takes it and clears it
 */
import { useSyncExternalStore } from 'react';
import { setMapViewOn } from '../mapViewStore.js';

let state = Object.freeze({
  kind: 'places', query: '', past: false, map: false, lifted: false, find: false, count: 0, near: null, given: null,
});
// What the tab on screen answers for: its map, its scroller, its priced places.
let doors = { openMap: null, closeMap: null, scroller: null, places: null };
let land = null;
const subs = new Set();

export function setFront(next) {
  if (Object.keys(next).every((k) => Object.is(state[k], next[k]))) return;
  state = Object.freeze({ ...state, ...next });
  if ('map' in next) setMapViewOn(state.map);
  subs.forEach((f) => f());
}
export const frontState = () => state;
export function useFront() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}
export const setFrontDoors = (next) => { doors = { ...doors, ...next }; };
export const openMap = () => doors.openMap?.();
export const closeMap = () => doors.closeMap?.();
/** Explore's places with today's prices, for the search screen's rows. */
export const pricedPlaces = () => doors.places?.() || [];
export const openFind = () => setFront({ find: true });
export const closeFind = () => setFront({ find: false });

/** How far the tiles may be scrolled away when a new list starts. */
export const HEAD_AT = 196;
/** Another kind opens where the tiles stood, on the map if that was on:
 *  called just before the change. */
export function noteLanding() {
  land = { at: Math.min(doors.scroller?.()?.scrollTop ?? 0, HEAD_AT), map: state.map };
}
/** The list that opens asks once; null when it opens by itself (Back). */
export function takeLanding() {
  const at = land;
  land = null;
  return at;
}
