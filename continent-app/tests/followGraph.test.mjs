// K1 (reel tabs v2, the owner's note 7 on checkpoint F): the followed price's
// time chart. Round ticks that hold every price, the lowest point's mark and
// the one insight line, all from the stored points only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { priceTicks, graphGeometry, lowMark, followInsight } from '../src/auth/mytrips/followGraph.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const day = (d) => new Date(Date.UTC(2026, 10, 30) + d * 86400000).toISOString();
const pts = (...rows) => rows.map(([d, eur]) => ({ at: day(d), eur }));

test('three round ticks hold every price, with room under the lowest', () => {
  assert.deepEqual(priceTicks(118, 146), [100, 125, 150]);
  assert.deepEqual(priceTicks(38, 44), [35, 40, 45]);
  assert.deepEqual(priceTicks(134, 134), [130, 140, 150]);
  for (const [lo, hi] of [[1, 1], [2, 3], [9, 11], [94, 94], [100, 100], [118, 146], [199, 201], [480, 1250], [2990, 3010]]) {
    const [a, b, c] = priceTicks(lo, hi);
    assert.ok(a >= 0 && a <= lo && c >= hi, `${lo} to ${hi}: ${a}, ${b}, ${c}`);
    assert.equal(b - a, c - b, 'even steps');
    assert.ok(Number.isInteger(a) && Number.isInteger(c), 'whole euros at the ends');
    assert.ok(a === 0 || lo - a >= 0.18 * (c - a) - 1e-9, `${lo} to ${hi}: the lowest stands clear of the bottom tick (${a})`);
  }
});

test('the plot keeps real dates and real prices', () => {
  const g = graphGeometry(pts([-30, 146], [-17, 141], [-6, 133], [0, 118]), 350, 200, { now: Date.parse(day(0)) });
  assert.deepEqual(g.ticks, [100, 125, 150]);
  const [a, b, c, d] = g.dots;
  assert.ok(Math.abs((b.x - a.x) / (c.x - b.x) - 13 / 11) < 0.01, 'gaps between dots are the gaps between days');
  assert.ok(a.y < b.y && b.y < c.y && c.y < d.y, 'a lower price is lower on the plot');
  assert.equal(g.Y(150), g.pad.t);
  assert.equal(g.Y(100), 200 - g.pad.b);
  assert.equal(graphGeometry([], 350, 200), null);
});

test('the lowest point is marked only when it is not the first or the latest', () => {
  assert.equal(lowMark(pts([-30, 146], [-17, 113], [0, 118])), 1);
  assert.equal(lowMark(pts([-30, 146], [-17, 141], [0, 118])), -1, 'the latest is the lowest: its own figure says so');
  assert.equal(lowMark(pts([-30, 100], [-17, 141], [0, 118])), -1, 'the first is the lowest');
  assert.equal(lowMark(pts([-30, 146], [-17, 118], [0, 118])), -1, 'as low as now is not lower');
  assert.equal(lowMark(pts([-30, 146], [0, 118])), -1);
});

test('one insight from the points, or none', () => {
  assert.deepEqual(followInsight(pts([-30, 146], [-17, 141], [0, 118])), { kind: 'lowNow' });
  assert.deepEqual(followInsight(pts([-26, 38], [-12, 41], [0, 44])), { kind: 'highNow' });
  assert.deepEqual(followInsight(pts([-30, 146], [-17, 113], [0, 118])), { kind: 'aboveLow', eur: 5 });
  assert.equal(followInsight(pts([-20, 134], [-2, 134])), null, 'steady says nothing more');
  assert.equal(followInsight(pts([-4, 94])), null, 'one point says nothing');
});

test('the sheet draws the axes and no "Scale from" line, in six languages', () => {
  const sheet = read('src/auth/mytrips/FollowSheet.jsx');
  assert.doesNotMatch(sheet, /scaleFrom|mte-graph-note|mte-graph-base/);
  assert.match(sheet, /className="mte-graph-ytick"/);
  assert.match(sheet, /className="mte-graph-area"/);
  assert.match(sheet, /data-mte="insight"/);
  for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
    const src = read(`src/i18n/${lang}.js`);
    assert.doesNotMatch(src, /"mte\.scaleFrom"/, `${lang}: the dead string is gone`);
    for (const key of ['mte.lowSince', 'mte.highSince', 'mte.aboveLow', 'mte.graphLow']) assert.match(src, new RegExp(`"${key.replace('.', '\\.')}": "[^"]+"`), `${lang}: ${key}`);
    assert.doesNotMatch(src.match(/"mte\.(lowSince|highSince|aboveLow|graphLow)": "[^"]+"/g).join(' '), /[–—·]/);
  }
});
