// The one line that says whether the live bed prices are the new ones (D10): scripts/quality/beds_live.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { says } from '../../scripts/quality/beds_live.mjs';

const NEW = '<html><meta name="bed-prices" content="2" /><div id="root"></div></html>';
const boot = { rank: { key: 'k' }, d: [['ARN'], ['gem:kiruna'], ['STN']] };
const rank = (est) => ({ v: 1, key: 'k', fields: ['accommodation', 'gateway_of'], rows: [[0, -1], [-1, -1], [0, 0]],
  pools: [[{ beds: { bnb_home: { 2: 131 } }, q: 'measured', captured: '2026-12-26', charges: 'out', ...(est ? { est: ['bnb_home'] } : {}) }], ['ARN']] });

test('site, country files and wire of the new method: OK, with the count and the price of a stay', () => {
  const r = says({ page: NEW, manifest: { model: 2, built: '2027-01-02T03:00:00Z' }, boot, rank: rank(true) });
  assert.deepEqual([r.ok, r.priced, r.all], [true, 1, 2]);          // Kiruna has no price; an airport row is no place
  assert.ok(Math.abs(r.stockholm - (3 * 131 + 65.5) * 1.14) < 0.05, String(r.stockholm));
  assert.match(r.line, /^beds live: OK, .*1 of 2 places with a price we found; Stockholm, 3 nights for two: 522\.\d\d euro$/);
});

test('one of the three still old: NOT TOGETHER', () => {
  const at = (page, model, est) => says({ page, manifest: { model, built: 'x' }, boot, rank: rank(est) }).ok;
  assert.deepEqual([at('<div id="root">', 2, true), at(NEW, undefined, true), at(NEW, 2, false), at('<div id="root">', undefined, false)], [false, false, false, true]);
});

test('an index that does not belong to the wire is no answer', () => {
  assert.throws(() => says({ page: NEW, manifest: { model: 2 }, boot: { ...boot, rank: { key: 'other' } }, rank: rank(true) }), /do not belong together/);
});
