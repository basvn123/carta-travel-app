// K1, trip overview (decision 2026-12-10): a trip opened from My trips is a
// layer of Reizen. These pin the rules in src/shell/tripsLayer.js: which
// moves open, keep and leave the layer, and where Back goes from it.
// Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { layerOf, layerState, layerStep, stepsToList, dayBackIsStep } from '../src/shell/tripsLayer.js';

test('a My trips door opens the layer over the list', () => {
  assert.deepEqual(layerStep({ key: 'trip', from: 'map', via: 'trips', current: null, listOpen: true, pushed: true }), { depth: 1, list: true });
  assert.deepEqual(layerStep({ key: 'day', from: 'trip', via: 'trips', current: null, listOpen: true, pushed: true }), { depth: 1, list: true });
});

test("Plan's saved trip opens the layer with no list under it", () => {
  assert.deepEqual(layerStep({ key: 'trip', from: 'planstart', via: 'trips', current: null, listOpen: false, pushed: true }), { depth: 1, list: false });
});

test('a move between the trip page and its days keeps the layer', () => {
  const cur = { depth: 1, list: true };
  assert.deepEqual(layerStep({ key: 'day', from: 'trip', current: cur, listOpen: false, pushed: true }), { depth: 2, list: true });
  assert.deepEqual(layerStep({ key: 'trip', from: 'trip', current: cur, listOpen: false, pushed: false }), { depth: 1, list: true });
});

test('any other door leaves the layer', () => {
  const cur = { depth: 2, list: true };
  assert.equal(layerStep({ key: 'planstart', from: 'trip', current: cur, listOpen: false, pushed: true }), null);
  assert.equal(layerStep({ key: 'map', from: 'day', current: cur, listOpen: false, pushed: true }), null);
  assert.equal(layerStep({ key: 'trip', from: 'trip', via: 'plan', current: cur, listOpen: false, pushed: false }), null);
  // From the list without the My trips word (Plan this trip on a kept trip): Plan, not the layer.
  assert.equal(layerStep({ key: 'trip', from: 'trip', current: cur, listOpen: true, pushed: true }), null);
  assert.equal(layerStep({ key: 'trip', from: 'map', current: null, listOpen: false, pushed: true }), null);
});

test('the history entry carries the layer and reads it back', () => {
  const lay = { depth: 2, list: true };
  assert.deepEqual(layerOf({ cartaTab: 'day', ...layerState(lay) }), lay);
  assert.deepEqual(layerState(null), {});
  assert.equal(layerOf({ cartaTab: 'trip' }), null);
  assert.equal(layerOf(null), null);
});

test('Back from the trip page steps over the whole layer to the list', () => {
  assert.equal(stepsToList({ depth: 3, list: true }), 3);
  assert.equal(stepsToList({ depth: 1, list: false }), 0);
  assert.equal(stepsToList(null), 0);
});

test("a day's Back is one step when the trip page is under it, else the list", () => {
  assert.equal(dayBackIsStep({ depth: 2, list: true }), true);
  assert.equal(dayBackIsStep({ depth: 1, list: true }), false);
  assert.equal(dayBackIsStep(null), false);
});
