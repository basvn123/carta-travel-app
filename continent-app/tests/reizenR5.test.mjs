// K1 round 5, lane R (owner notes 67p and 67q, comp v13 L): Reizen's head
// and the card of the trip you are on. The card opens the WHOLE trip, a day
// opens from there, and Back walks day, trip, Reizen in that order, in the
// app and in the browser (the trip layer's history entries).
// Run: npm test (continent-app/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { layerOf, layerState, layerStep, stepsToList, dayBackIsStep } from '../src/shell/tripsLayer.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test("the head: a calm title, Add a booking as a named icon button, then the face", () => {
  const head = read('src/auth/mytrips/MtHead.jsx');
  // No "Hoi Bas" (note 67p); one visible h1 with the dock's word for the place.
  assert.doesNotMatch(head, /mt\.hi/);
  assert.match(head, /<h1 className="r5-title">\{t\('nav\.dockTrips'\)\}<\/h1>/);
  assert.doesNotMatch(head, /className="sr-only">\{t\('saved\.title'\)\}/);
  // The booking button: the same import, an aria-label that names the action, a page with a plus.
  assert.match(head, /<Pressable className="r5-book" haptic="tick" onClick=\{onAddBooking\} data-mte="book" aria-label=\{t\('mt\.addBooking'\)\}/);
  assert.match(head, /<HouseIcon\.docPlus /);
  // The order on the row: title, booking, face.
  const row = head.slice(head.indexOf('<div className="mte-top r5-top">'));
  assert.ok(row.indexOf('r5-title') < row.indexOf('r5-book') && row.indexOf('r5-book') < row.indexOf('<HeadAccount />'));
  assert.match(read('src/components/HouseIcons.jsx'), /docPlus: solid\('docPlus'/);
});

test("the trip you are on: the photo and Open reis open the whole trip, not today", () => {
  const today = read('src/auth/mytrips/TodayCard.jsx');
  const card = read('src/auth/mytrips/TripNowCard.jsx');
  assert.match(today, /<TripNowCard[\s\S]*?onOpen=\{onOpenTrip\}/);
  assert.doesNotMatch(today, /onOpen=\{openToday\}/);
  // Both doors on the card are the one onOpen.
  assert.match(card, /<div className="r5-now-media" onClick=\{onOpen\}/);
  assert.match(card, /<Pressable className="r5-now-go" haptic="tick" onClick=\{onOpen\} data-mte="open-trip">\s*\{t\('saved\.openTrip'\)\}/);
  // The words that added nothing went (note 67).
  for (const src of [today, card]) {
    assert.doesNotMatch(src, /mte\.tapToday/);
    assert.doesNotMatch(src, /saved\.goingYou/);
  }
});

test('every function of the old ticket stays: menu, today, share, prices, remove', () => {
  const today = read('src/auth/mytrips/TodayCard.jsx');
  const card = read('src/auth/mytrips/TripNowCard.jsx');
  // More keeps Open trip first and gains Open today (today's day one tap away).
  assert.match(today, /const menuActions = \[\s*\{ key: 'open', label: t\('saved\.openTrip'\)[^\n]*onClick: onOpenTrip \},\s*\{ key: 'today', label: t\('mt\.openToday'\)[^\n]*onClick: openToday \},\s*\.\.\.\(ticket\?\.menuActions \|\| \[\]\),/);
  // The Vandaag row still opens today's start.
  assert.match(today, /onPlanDay\?\.\(today\.stopIndex, today\.dayIndex, \{ start: true \}\)\}>\{t\('mt\.planYourDay'\)\}/);
  // Share and Show prices moved into the menu; Remove stays its last row.
  assert.match(card, /key: 'share', label: t\('mte\.shareTitle'\)/);
  assert.match(card, /key: 'prices', label: t\('ac\.showPrices'\)[^\n]*onClick: onUnit/);
  assert.match(card, /data-share="route"[\s\S]*data-share="invite"[\s\S]*data-share="receipt"/);
  assert.match(card, /<CardMenu actions=\{rows\} onRemove=\{onRemove\} removeLabel=\{removeLabel\}/);
  for (const k of ['onRemove', 'removeLabel', 'onImage', 'onShare', 'onReceipt', 'onUnit']) {
    assert.match(today, new RegExp(`${k}=\\{`), `TodayCard passes ${k}`);
  }
  // The chips: today's weather and "Dag x van y".
  assert.match(card, /t\('mt\.dayOf', \{ n: dayNum, m: of \}\)/);
});

// A browser history of the trip layer: each entry carries its layer the way
// App's goToTab writes it (layerState), and a step back reads it (layerOf).
function history() {
  const entries = [{ overlay: 'trips' }];
  let at = 0;
  return {
    push(state) { entries.splice(at + 1); entries.push(state); at += 1; },
    back(n = 1) { at = Math.max(0, at - n); return entries[at]; },
    get now() { return entries[at]; },
  };
}

test('Open reis, a day, Back, Back: the trip, the day, the trip, Reizen', () => {
  const h = history();
  // The card's door (onLoadTripPlan, `from` 'trips') opens the trip page over the list.
  let layer = layerStep({ key: 'trip', from: 'map', via: 'trips', current: null, listOpen: true, pushed: true });
  h.push({ cartaTab: 'trip', ...layerState(layer) });
  assert.deepEqual(layerOf(h.now), { depth: 1, list: true });
  // A day from the trip page (App's planDay: goToTab('day'), no `from`) stays in the layer, one deeper.
  layer = layerStep({ key: 'day', from: 'trip', current: layer, listOpen: false, pushed: true });
  h.push({ cartaTab: 'day', ...layerState(layer) });
  assert.deepEqual(layerOf(h.now), { depth: 2, list: true });
  // The day's Back (and the browser's, and a swipe) is one step: the trip, not Reizen.
  assert.equal(dayBackIsStep(layerOf(h.now)), true);
  const trip = h.back();
  assert.equal(trip.cartaTab, 'trip');
  assert.deepEqual(layerOf(trip), { depth: 1, list: true });
  // Back from the trip steps over the layer to the list.
  const n = stepsToList(layerOf(trip));
  assert.equal(n, 1);
  assert.deepEqual(h.back(n), { overlay: 'trips' });
});

test("Plan je dag's day goes straight back to Reizen, as before", () => {
  // The Vandaag row opens one day from the list: its Back is the list, not a trip page that never opened.
  const layer = layerStep({ key: 'day', from: 'trip', via: 'trips', current: null, listOpen: true, pushed: true });
  assert.equal(dayBackIsStep(layer), false);
  assert.equal(stepsToList(layer), 1);
});
