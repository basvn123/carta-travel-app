// The JavaScript twin of the rolling refresh rules gives the same answers as the Python
// one (tests/test_refresh_engine.py reads the same file).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ageLimit, backOff, budgetLeft, value } from '../functions/_lib/refresh.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const vectors = read('../../tests/fixtures/refresh_vectors.json');
const { config } = vectors;

const near = (got, want, name) => assert.ok(Math.abs(got - want) < 1e-9, `${name}: ${got} is not ${want}`);

test('the vector file holds cases for all four rules', () => {
  for (const rule of ['value', 'age_limit', 'budget_left', 'back_off']) assert.ok(vectors[rule].length > 4, rule);
});

test('value', () => {
  for (const c of vectors.value) near(value(c.facts, config), c.expected, c.name);
});

test('age limit', () => {
  for (const c of vectors.age_limit) {
    assert.deepEqual(ageLimit(c.pairs, c.start_days, config.drift), c.expected, c.name);
  }
});

test('budget left', () => {
  for (const c of vectors.budget_left) assert.equal(budgetLeft(c.pages_per_day, c.margin, c.spent), c.expected, c.name);
});

test('back-off', () => {
  for (const c of vectors.back_off) assert.deepEqual(backOff(c.signs, config.back_off), c.expected, c.name);
});

test('the rules read the shipped config', () => {
  const shipped = read('../config/refresh.json');
  const facts = { class: 'city', age_days: null, limit_days: 60, held: 0, points_per_1000: null, pages: 1 };
  near(value(facts, shipped), shipped.demand.class_score.city, 'a city that was never asked');
  assert.deepEqual(ageLimit([], 60, shipped.drift), { days: 60, measured: false });
  const signs = { answers: [{ status: 'blocked', seconds: 1 }], normal_s: null, factor: 1, pace_s: [3, 6], blocks_days_ago: [] };
  assert.equal(backOff(signs, shipped.back_off).stop_days, shipped.back_off.block_days);
});
