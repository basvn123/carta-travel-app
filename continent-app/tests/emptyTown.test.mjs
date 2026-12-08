// K1 owner's answer 1: the trip page's empty town box shows only when none of
// the town's days has a stop, and its button opens the town's first day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyTownFirstDay } from '../src/planner/trip/emptyTown.js';

const plan = [
  { dayNum: 1, stopIndex: 0, dayOfStay: 1 },
  { dayNum: 2, stopIndex: 0, dayOfStay: 2 },
  { dayNum: 3, stopIndex: 1, dayOfStay: 1 },
  { dayNum: 4, stopIndex: 1, dayOfStay: 2 },
];

test('a town with no stops gives its first day', () => {
  const d = emptyTownFirstDay(plan, 1, () => false);
  assert.equal(d.dayNum, 3);
  assert.equal(d.dayOfStay, 1);
});

test('one stop on any day of the town hides the box', () => {
  const planned = (s, day) => s === 1 && day === 2;
  assert.equal(emptyTownFirstDay(plan, 1, planned), null);
  assert.equal(emptyTownFirstDay(plan, 0, planned).dayNum, 1);
});

test('a town with no days, or no plan, shows nothing', () => {
  assert.equal(emptyTownFirstDay(plan, 5, () => false), null);
  assert.equal(emptyTownFirstDay(null, 0, () => false), null);
});
