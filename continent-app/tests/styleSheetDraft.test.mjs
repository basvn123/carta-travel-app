// K1, Explore's final round: the style sheet's own rules. What moves a price
// goes to the choices, the rest is written into the style on close, a name is
// never double. Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { choicesFromStyle, draftFromTemplate, normalizeStyle } from '../src/lib/travelStyles.js';
import {
  baseOf, draftOf, freeName, isAdapted, isDefault, pricedOf, restToStore, sameAnswers, withExplore, withParty, withPriority,
} from '../src/browse/styles/sheet/sheetDraft.js';
import { dayOf } from '../src/browse/styles/sheet/dayOf.js';

const mk = (id, kind, x = {}) => normalizeStyle({ ...draftFromTemplate(kind), id, name: id, ...x });
const us = mk('us', 'couple', { stay: 'home' });

test('the style a trip holds goes before the one in use', () => {
  const gang = mk('gang', 'friends');
  assert.equal(baseOf({ list: [us, gang], active: us, heldFor: 'gang' }).id, 'gang');
  assert.equal(baseOf({ list: [us, gang], active: us, heldFor: '' }).id, 'us');
  assert.equal(baseOf({ list: [], active: null }), null);
});

test('a draft is the style with the choices over it, and says when they differ', () => {
  const same = choicesFromStyle(us);
  assert.equal(isAdapted(us, same), false);
  assert.ok(sameAnswers(draftOf(us, same), us));
  const other = { ...same, stay_tier: 'hotel4' };
  assert.equal(isAdapted(us, other), true);
  assert.equal(draftOf(us, other).stay, 'hotel4');
  assert.equal(pricedOf(draftOf(us, other)).stay_tier, 'hotel4');
});

test('no style: the choices alone, and whether they are still the first ones', () => {
  assert.equal(draftOf(null, {}).id, '');
  assert.equal(isDefault({}), true);
  assert.equal(isDefault({ stay_tier: 'dorm' }), false);
});

test('the picture follows who comes', () => {
  const kind = (p) => withParty(us, p).who.kind;
  assert.equal(kind({ adults: 1 }), 'solo');
  assert.equal(kind({ adults: 4 }), 'friends');
  assert.equal(kind({ adults: 7 }), 'group');
  assert.equal(kind({ kids: 1 }), 'family');
});

test('what counts most brings its own trade-offs', () => {
  assert.notDeepEqual(withPriority(us, 'price').tradeoffs, withPriority(us, 'comfort').tradeoffs);
});

test('closing writes only what was touched and no price shows', () => {
  assert.equal(restToStore(us, withPriority(us, 'price'), new Set()), null);
  const next = restToStore(us, { ...withPriority(us, 'price'), stay: 'dorm' }, new Set(['priority']));
  assert.equal(next.priority, 'price');
  assert.equal(next.stay, 'home', 'a priced answer is not written on close');
  const emptied = restToStore(us, withExplore(us, { likes: [] }), new Set(['explore']));
  assert.ok(emptied.explore.answered.includes('likes'), 'a list left empty on purpose is an answer');
});

test('a name is free or gets the next number, whatever its case', () => {
  assert.equal(freeName('Herfst', ['Zomer']), 'Herfst');
  assert.equal(freeName('Herfst', ['herfst', 'Herfst 2']), 'Herfst 3');
  assert.ok(freeName('x'.repeat(40), ['x'.repeat(40)]).length <= 40);
});

test("a place's day: whole parts that add up to the figure, each person or the group", () => {
  const cost = { dayEur: 114.17, stayEur: 69.51, foodEur: 44.66 };
  for (const model of [{}, { price_view: 'total', group_size: 3 }]) {
    const d = dayOf(cost, model);
    assert.equal(d.bedEur + d.foodEur, Math.round(d.total));
  }
  assert.equal(dayOf(null, {}).total, null);
});
