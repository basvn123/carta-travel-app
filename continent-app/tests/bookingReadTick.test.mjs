// K1 owner's answer 2 (2026-12-04): a booking confirmation the app read ticks
// the row it matched in Bookings; a typed price does not; the traveller's own
// tick or untick always stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyParsedBookings, readTick, handTick } from '../src/planner/bookingImportLogic.js';

const rowKeys = ['flight-out', 'flight-home', 'stay-0', 'stay-1'];
const cities = ['Lisbon', 'Porto'];
const flight = { kind: 'flight_out', title: 'TAP', code: 'TP123', eur: 180 };

test('a read that matched a row ticks it, from the read', () => {
  const { bookings, ticked, filled } = applyParsedBookings([flight], { bookings: {}, rowKeys, cities });
  assert.equal(ticked, 1);
  assert.equal(filled, 1);
  assert.equal(bookings['flight-out'].done, true);
  assert.equal(bookings['flight-out'].doneFrom, 'read');
});

test('"1 of 2 booked": a read flight ticks, a typed hotel price does not', () => {
  const typed = { 'stay-0': { price: '420' } };
  const { bookings } = applyParsedBookings([flight], { bookings: typed, rowKeys: ['flight-out', 'stay-0'], cities: ['Lisbon'] });
  const done = ['flight-out', 'stay-0'].filter((k) => bookings[k]?.done).length;
  assert.equal(done, 1);
  assert.equal(bookings['stay-0'].done, undefined);
});

test('a row whose fields were all typed is still ticked by a read, its fields untouched', () => {
  const cur = { 'flight-out': { ref: 'X', price: '99', url: 'https://x.y' } };
  const { bookings, filled, ticked } = applyParsedBookings([flight], { bookings: cur, rowKeys, cities });
  assert.equal(filled, 0);
  assert.equal(ticked, 1);
  assert.deepEqual(bookings['flight-out'], { ref: 'X', price: '99', url: 'https://x.y', done: true, doneFrom: 'read' });
});

test('a row the traveller unticked by hand stays unticked after a read', () => {
  const cur = { 'flight-out': handTick(false) };
  const { bookings, ticked } = applyParsedBookings([flight], { bookings: cur, rowKeys, cities });
  assert.equal(ticked, 0);
  assert.equal(bookings['flight-out'].done, false);
});

test('a booking that matched no row (a custom row) is not ticked', () => {
  const { bookings, ticked } = applyParsedBookings([{ kind: 'activity', title: 'Fado night', eur: 30 }], { bookings: {}, rowKeys, cities, stamp: 1 });
  assert.equal(ticked, 0);
  const custom = Object.keys(bookings).find((k) => k.startsWith('custom:'));
  assert.ok(custom);
  assert.equal(bookings[custom].done, undefined);
});

test('readTick and handTick', () => {
  assert.equal(readTick({}, 'custom:1-0'), null);
  assert.equal(readTick({ done: true }, 'stay-0'), null);
  assert.equal(readTick({ doneByHand: true, done: false }, 'stay-0'), null);
  assert.deepEqual(readTick({}, 'stay-0'), { done: true, doneFrom: 'read' });
  assert.deepEqual(handTick(true), { done: true, doneByHand: true });
});
