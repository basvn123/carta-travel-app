// K1 Friends round 4, lane G (lane S's open item, decision-b.md section 3):
// a composed Places trip (src/lib/price/compose.js) adds the travel style's
// own extras the way a planned trip does (lib/price/trip.js): the souvenirs
// for every seat, then the margin on every other part, as their own fields
// that add up to the total. Without extras nothing changes. Uses
// public/app_data.json (the price fixture has no coordinates, so no drive)
// and skips without it. Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { quoteComposed } from '../src/lib/price/compose.js';

const DATA = new URL('../public/app_data.json', import.meta.url);
const have = existsSync(DATA);
const data = have ? JSON.parse(readFileSync(DATA, 'utf8')) : null;
const skip = have ? false : 'public/app_data.json is not on this machine';
const START = '2027-05-08';
const END = '2027-05-13';
const BASE = { group_size: 2, stay_tier: 'home', transport_mode: 'car', drive_home: { name: 'Brussel', lat: 50.85, lon: 4.35 } };

test('the extras join the composed total as their own fields, and add up', { skip }, () => {
  const ALL = data.destinations;
  let checked = 0;
  for (const id of ['LIS', 'PAR', 'AMS', 'BCN', 'BER', 'LYS', 'CGN', 'LUX', 'BRU', 'MRS']) {
    if (!ALL[id]) continue;
    const plain = quoteComposed(ALL[id], START, END, BASE, ALL);
    if (!plain) continue;
    const withX = quoteComposed(ALL[id], START, END, { ...BASE, extras: { souvenirs: 50, buffer_pct: 10 } }, ALL);
    const souv = 50 * 2;
    const margin = Math.round((plain.grand_total + souv) * 10) / 100;
    assert.equal(plain.souvenirs_total, 0, `${id} none without extras`);
    assert.equal(plain.margin_total, 0, `${id} none without extras`);
    assert.equal(withX.souvenirs_total, souv, `${id} souvenirs for both seats`);
    assert.ok(Math.abs(withX.margin_total - margin) < 0.011, `${id} margin on the rest`);
    assert.ok(Math.abs(withX.grand_total - (plain.grand_total + souv + withX.margin_total)) < 0.011, `${id} adds up`);
    // The stay itself does not move: the extras are not in the day lines it reads.
    assert.equal(withX.accom_total, plain.accom_total, `${id} stay`);
    checked += 1;
  }
  assert.ok(checked > 0, 'a place within driving reach priced');
});
