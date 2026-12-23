// K1 Friends round 4, lane G (decision-b.md section 5): a trip made from a
// group keeps the group's style in Plan (src/lib/groupTripStyle.js, read by
// hooks/useTripPlanner.js as `styleOverride`). Two members with their own
// bed, table and extras price and save the same trip the same way.
// Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pricedWith, styleOverrideOf } from '../src/lib/groupTripStyle.js';
import { tripChoicesOf, groupStyleOf } from '../src/together/circle/groupPricer.js';
import { normalizeStyle } from '../src/lib/travelStyles.js';

const STYLE = normalizeStyle({ name: 'Met de vrienden', tone: 'mist', stay: 'dorm', lifestyle: { dinners_per_week: 3, cadence: 'week' }, extras: { souvenirs: 25, buffer_pct: 0 } });
const CHOICES = tripChoicesOf(groupStyleOf(STYLE, 4), 4, { circleId: 'c-family', groupName: 'Familie' });

const SAM = { stayTier: 'hotel4', lifestyle: { dinners_per_week: 7, cadence: 'week' }, extras: { souvenirs: 100, buffer_pct: 15 } };
const ANA = { stayTier: 'private', lifestyle: null, extras: null };

test('a trip from a group holds an override: the group\'s bed, table, extras and label', () => {
  const o = styleOverrideOf(CHOICES);
  assert.equal(o.stay, 'dorm');
  assert.equal(o.lifestyle.dinners_per_week, 3);
  assert.deepEqual(o.extras, { souvenirs: 25, buffer_pct: 0 });
  assert.equal(o.groupSize, 4);
  assert.equal(o.label.name, 'Met de vrienden');
  assert.equal(o.label.group.name, 'Familie');
});

test('two members with their own settings price and save the group trip the same', () => {
  const o = styleOverrideOf(CHOICES);
  const a = pricedWith(o, SAM);
  const b = pricedWith(o, ANA);
  assert.deepEqual(a, b);
  // What a save writes back (useTripPlanner savePlan's priceRequest).
  const save = (p) => ({ stay: p.stayTier, lifestyle: p.lifestyle, extras: p.extras });
  assert.deepEqual(save(a), { ...CHOICES.priceRequest, extras: { souvenirs: 25, buffer_pct: 0 } });
});

test('a trip of one\'s own has no override and prices at the traveller\'s own', () => {
  assert.equal(styleOverrideOf({ priceRequest: { stay: 'home' } }), null);
  assert.equal(styleOverrideOf({ style: { name: 'Mine' }, priceRequest: { stay: 'home' } }), null);
  assert.equal(styleOverrideOf(null), null);
  assert.deepEqual(pricedWith(null, SAM), SAM);
});
