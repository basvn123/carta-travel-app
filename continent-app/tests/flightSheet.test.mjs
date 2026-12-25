// K1 Reizen round 2 (L7): the flight sheet reads the sweep's own days and
// never shows a figure the sweep or the live search does not hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cheaperDay, dayFlights, shiftIso, sweptStrip } from '../src/planner/trip/changeFlight.js';

const NOW = Date.parse('2026-12-11T12:00:00Z');
const at = Math.round(NOW / 60000) - 60; // checked an hour ago, in minutes
const file = {
  from: 'BRU',
  to: { LIS: { '2027-01-06': [89, 'FR', '07:00', '09:00', 0, at], '2027-01-07': [96, 'FR', '13:40', '15:25', 0, at], '2027-01-08': [74, 'TP', '07:05', '08:50', 0, at] } },
  back: {},
  none: { to: { LIS: { '2027-01-09': [at, 'n'] } }, back: {} },
};
const query = { o: 'BRU', d: 'LIS', date: '2027-01-07' };

test('the strip: five days, the sweep\'s fare, none, or unknown', () => {
  const strip = sweptStrip({ file, dir: 'out', query, now: NOW });
  assert.deepEqual(strip.map((d) => d.date), ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09']);
  assert.deepEqual(strip.map((d) => d.state), ['unknown', 'fare', 'fare', 'fare', 'none']);
  assert.deepEqual(strip.map((d) => d.price), [null, 89, 96, 74, null]);
  // An empty day from before the proof existed is not checked, never "no flight" (l9).
  const old = { ...file, none: undefined, to: { LIS: { ...file.to.LIS, '2027-01-09': null } } };
  assert.equal(sweptStrip({ file: old, dir: 'out', query, now: NOW })[4].state, 'unknown');
});

test('a stale fare is not shown', () => {
  const old = { ...file, to: { LIS: { '2027-01-07': [50, 'FR', '07:00', '09:00', 0, at - 60 * 24 * 60] } } };
  const strip = sweptStrip({ file: old, dir: 'out', query, now: NOW });
  assert.equal(strip.find((d) => d.date === '2027-01-07').state, 'unknown');
});

test('the way home reads the back file at the departure airport', () => {
  const f = { from: 'BRU', to: {}, back: { LIS: { '2027-01-14': [80, 'IB', '06:30', '22:35', 1, at] } } };
  const strip = sweptStrip({ file: f, dir: 'back', query: { o: 'LIS', d: 'BRU', date: '2027-01-14' }, now: NOW });
  assert.equal(strip.find((d) => d.shift === 0).price, 80);
});

test('the cheaper day: only a day the trip may move to, only when it beats the trip\'s own day', () => {
  const strip = sweptStrip({ file, dir: 'out', query, now: NOW });
  assert.deepEqual({ date: cheaperDay(strip).date, saving: cheaperDay(strip).saving }, { date: '2027-01-08', saving: 22 });
  const blocked = sweptStrip({ file, dir: 'out', query, now: NOW, minDate: '2027-01-07', maxDate: '2027-01-07' });
  assert.equal(cheaperDay(blocked), null);
  const noOwn = sweptStrip({ file, dir: 'out', query: { ...query, date: '2027-01-05' }, now: NOW });
  assert.equal(cheaperDay(noOwn), null);
});

test('a day\'s flights: live first-class, the swept one added once, cheapest first, prefs kept', () => {
  const swept = { price: 96, airline: 'FR', dep: '13:40', arr: '15:25', stops: 0, checked: NOW };
  assert.deepEqual(dayFlights({ swept }).map((r) => r.source), ['swept']);
  const answer = { flights: [{ price: 112, airline: 'TP', dep: '07:05', arr: '08:50', stops: 0, min: 165 }, { price: 96, airline: 'FR', dep: '13:40', arr: '15:25', stops: 0, min: 165 }, { price: 60, airline: 'IB', dep: '05:00', arr: '12:00', stops: 1, min: 420 }] };
  const rows = dayFlights({ answer, swept, prefs: { direct: true, after: 0, before: 24 } });
  assert.deepEqual(rows.map((r) => [r.leg.airline, r.source]), [['FR', 'live'], ['TP', 'live']]);
  const current = { price: 112, airline: 'TP', dep: '07:05', arr: '08:50', stops: 0 };
  assert.equal(dayFlights({ answer, current }).find((r) => r.current).leg.airline, 'TP');
  assert.deepEqual(dayFlights({}), []);
});

test('shiftIso moves a day across a month', () => {
  assert.equal(shiftIso('2027-01-31', 1), '2027-02-01');
  assert.equal(shiftIso('2027-03-01', -1), '2027-02-28');
});
