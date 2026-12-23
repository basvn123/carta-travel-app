// K1 Plan round 2, lane S (comp final-13): where "Plan vandaag" goes on the
// day page's start (src/planner/days/dayNow.js).
// Run: node --test tests/dayNow.test.mjs (from continent-app/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayGoal } from '../src/planner/days/dayNow.js';

const today = '2027-05-01';

test('with no start yet the search takes the focus, the label still says the day', () => {
  assert.deepEqual(dayGoal({ hasStart: false, date: today, today }), { day: 'today', step: 'start' });
  assert.deepEqual(dayGoal({ hasStart: false, date: '2027-05-02', today }), { day: 'tomorrow', step: 'start' });
});

test('today or tomorrow with a start goes straight to the ideas', () => {
  assert.deepEqual(dayGoal({ hasStart: true, date: today, today }), { day: 'today', step: 'ideas' });
  assert.deepEqual(dayGoal({ hasStart: true, date: '2027-05-02', today }), { day: 'tomorrow', step: 'ideas' });
});

test('another day, or a day outside a stay, goes to the days step', () => {
  assert.equal(dayGoal({ hasStart: true, date: '2027-05-09', today }).step, 'when');
  assert.equal(dayGoal({ hasStart: true, date: today, today, window: { min: '2027-05-04', max: '2027-05-08' } }).step, 'when');
  assert.equal(dayGoal({ hasStart: true, date: today, today, window: { min: '2027-04-28', max: '2027-05-03' } }).step, 'ideas');
});
