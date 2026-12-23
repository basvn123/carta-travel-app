// K1 Friends round 3: a group's page as data (src/together/circle/hubFacts.js):
// the five steps, Wie kan wanneer, who paid what, and the group's trips.
// Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nightsBetween, stepStates, datesLine, paidBars, tripsOf } from '../src/together/circle/hubFacts.js';

test('nights between two days, null when either is missing or reversed', () => {
  assert.equal(nightsBetween('2027-01-03', '2027-01-09'), 6);
  assert.equal(nightsBetween('2027-01-03', null), null);
  assert.equal(nightsBetween('2027-01-09', '2027-01-03'), null);
});

test('steps: done with a fact, the first without one is now, the rest open', () => {
  const s = stepStates({ joined: 3, win: null, lead: 'Gent' });
  assert.deepEqual(s.map((x) => x.view), ['circle', 'circledates', 'circlevote', 'circleflights', 'circlepick']);
  assert.deepEqual(s.map((x) => x.state), ['done', 'now', 'done', 'open', 'open']);
  const made = stepStates({ joined: 2, win: { start: 'a' }, lead: 'Split', decided: true });
  assert.deepEqual(made.map((x) => x.state), ['done', 'done', 'done', 'done', 'done']);
});

test('Wie kan wanneer: me first, invited people do not count', () => {
  const members = [
    { userId: 'me', status: 'joined' }, { userId: 'ana', status: 'joined' },
    { userId: 'sam', status: 'joined' }, { userId: 'lea', status: 'invited' },
  ];
  const a = datesLine(members, [{ user_id: 'sam' }], 'me');
  assert.equal(a.meMissing, true);
  assert.deepEqual(a.others.map((m) => m.userId), ['ana']);
  assert.equal(a.everyone, false);
  const b = datesLine(members, [{ user_id: 'me' }, { user_id: 'ana' }, { user_id: 'sam' }], 'me');
  assert.equal(b.everyone, true);
  assert.equal(b.others.length, 0);
});

test('paid bars: the tallest at 1, nobody paid is 0 for all', () => {
  const bars = paidBars([{ id: 'a' }, { id: 'b' }, { id: 'c' }], { a: 61200, b: 30600 });
  assert.deepEqual(bars.map((x) => [x.cents, x.share]), [[61200, 1], [30600, 0.5], [0, 0]]);
  assert.deepEqual(paidBars([{ id: 'a' }], {}).map((x) => x.share), [0]);
});

test('trips: no purse, upcoming soonest first then earlier latest first, cost a person', () => {
  const cost = (paidBy, amountCents, splitAmong) => ({ paidBy, amountCents, splitAmong });
  const trips = tripsOf([
    { groupId: 'old', start: '2025-05-01', end: '2025-05-05', expenses: [cost('a', 30000, ['a', 'b', 'c'])] },
    { groupId: 'older', start: '2024-03-01', end: '2024-03-02', expenses: [] },
    { groupId: 'soon', start: '2027-06-01', end: '2027-06-04', expenses: [] },
    { groupId: 'now', start: '2026-12-10', end: '2026-12-15', expenses: [cost('a', 1000, ['a', 'b'])] },
    { groupId: 'purse', purse: true, expenses: [cost('a', 999, ['a'])] },
  ], '2026-12-12');
  assert.deepEqual(trips.map((x) => x.groupId), ['now', 'soon', 'old', 'older']);
  assert.deepEqual(trips.map((x) => x.earlier), [false, false, true, true]);
  assert.equal(trips[2].nights, 4);
  assert.equal(trips[2].perPersonCents, 10000);
  assert.equal(trips[0].perPersonCents, 500);
  assert.equal(trips[1].perPersonCents, null);
});
