// K1: My trips' staged arrival plays once a session, only from the tab,
// never under reduced motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldArrive, markArrival, ARRIVAL_KEY } from '../src/auth/mytrips/arrival.js';

const env = ({ reduce = false, store = new Map(), throws = false } = {}) => ({
  matchMedia: () => ({ matches: reduce }),
  sessionStorage: {
    getItem: (k) => { if (throws) throw new Error('blocked'); return store.get(k) ?? null; },
    setItem: (k, v) => store.set(k, v),
  },
});

test('plays once a session when opened from the tab', () => {
  const store = new Map();
  markArrival();
  assert.equal(shouldArrive(env({ store })), true);
  assert.equal(store.get(ARRIVAL_KEY), '1');
  markArrival();
  assert.equal(shouldArrive(env({ store })), false);
});

test('never on a deep link or first paint (no tab mark)', () => {
  const store = new Map();
  assert.equal(shouldArrive(env({ store })), false);
  assert.equal(store.has(ARRIVAL_KEY), false);
});

test('reduced motion and blocked storage show the end state', () => {
  markArrival();
  assert.equal(shouldArrive(env({ reduce: true })), false);
  markArrival();
  assert.equal(shouldArrive(env({ throws: true })), false);
  markArrival();
  assert.equal(shouldArrive({}), false);
});
