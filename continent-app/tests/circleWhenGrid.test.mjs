// K1 Friends round 5: Wanneer's month heat grid (src/together/circle/whenGrid.js):
// the week starts on Monday, the counts per day, the four tints, the best
// window with its two ends, the months the ranges span, and who gave no dates.
// Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthGrid, heatLevel, heatSteps, leadOf, monthsSpan, notYet, addMonths, daysIn } from '../src/together/circle/whenGrid.js';
import { dayCounts, bestWindow } from '../src/lib/circles/window.js';

// Comp v13 board D: December 2026, four joined, Mo gave no dates.
const ids = ['bas', 'ciska', 'ana', 'mo'];
const av = [
  { user_id: 'bas', start_date: '2026-12-01', end_date: '2026-12-25' },
  { user_id: 'bas', start_date: '2026-12-29', end_date: '2026-12-31' },
  { user_id: 'ciska', start_date: '2026-12-02', end_date: '2026-12-11' },
  { user_id: 'ana', start_date: '2026-12-03', end_date: '2026-12-08' },
  { user_id: 'ana', start_date: '2026-12-14', end_date: '2026-12-19' },
];

test('the week starts on Monday: the first day sits in its weekday column', () => {
  assert.equal(leadOf('2026-12'), 1, 'December 2026 starts on a Tuesday');
  assert.equal(leadOf('2027-02'), 0, 'February 2027 starts on a Monday');
  assert.equal(leadOf('2026-11'), 6, 'November 2026 starts on a Sunday, the last column');
  assert.equal(leadOf('2027-05'), 5, 'May 2027 starts on a Saturday');
  assert.equal(daysIn('2028-02'), 29);
});

test('counts per day and the tint steps darken with more people free', () => {
  const counts = dayCounts(av, ids);
  const win = bestWindow(av, ids, { minNights: 1 });
  assert.deepEqual([win.start, win.end, win.count, win.total], ['2026-12-03', '2026-12-08', 3, 4]);
  const g = monthGrid('2026-12', counts, win.total, win);
  assert.equal(g.lead, 1);
  assert.equal(g.cells.length, 31);
  const at = (d) => g.cells[d - 1];
  assert.equal(at(1).count, 1);
  assert.equal(at(2).count, 2);
  assert.equal(at(5).count, 3);
  assert.equal(at(15).count, 2);
  assert.equal(at(26).count, 0);
  assert.deepEqual([at(26).level, at(1).level, at(2).level, at(5).level], [0, 1, 2, 3]);
  // The best window: solid days with a rounded first and last day.
  assert.deepEqual(g.cells.filter((c) => c.best).map((c) => c.day), [3, 4, 5, 6, 7, 8]);
  assert.equal(at(3).edge, 'a');
  assert.equal(at(8).edge, 'b');
  assert.equal(at(5).edge, '');
  assert.equal(at(9).best, false);
});

test('a one-day window is both ends; no window lights nothing', () => {
  const g = monthGrid('2026-12', new Map([['2026-12-10', 2]]), 2, { start: '2026-12-10', end: '2026-12-10' });
  assert.equal(g.cells[9].edge, 'ab');
  assert.equal(monthGrid('2026-12', new Map(), 2, null).cells.some((c) => c.best), false);
});

test('heat levels in thirds of the group, and the legend says what each covers', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => heatLevel(n, 4)), [0, 1, 2, 3, 3]);
  assert.deepEqual([1, 2].map((n) => heatLevel(n, 2)), [2, 3]);
  assert.equal(heatLevel(3, 0), 0);
  assert.deepEqual(heatSteps(4), [{ level: 1, from: 1, to: 1 }, { level: 2, from: 2, to: 2 }, { level: 3, from: 3, to: 4 }]);
  assert.deepEqual(heatSteps(2), [{ level: 2, from: 1, to: 1 }, { level: 3, from: 2, to: 2 }]);
  assert.deepEqual(heatSteps(6).map((s) => [s.from, s.to]), [[1, 2], [3, 4], [5, 6]]);
});

test('months the ranges span, and who has not answered', () => {
  assert.deepEqual(monthsSpan(av, ids), ['2026-12']);
  assert.deepEqual(monthsSpan([...av, { user_id: 'mo', start_date: '2027-01-30', end_date: '2027-02-02' }], ids), ['2026-12', '2027-01', '2027-02']);
  assert.deepEqual(monthsSpan([{ user_id: 'x', start_date: '2027-01-01', end_date: '2027-01-02' }], ids), []);
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.deepEqual(notYet(ids, av), ['mo']);
});
