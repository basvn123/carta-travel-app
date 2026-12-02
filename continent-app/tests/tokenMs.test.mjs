// K1: tokenMs() reads a time token with its unit. The built CSS is minified,
// so '4000ms' arrives as '4s'; a bare parseFloat read 4 ms and the kept
// toast after the cross left at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenMs } from '../src/lib/motion.js';

const withRoot = (vars, fn) => {
  const g = globalThis;
  const was = { document: g.document, getComputedStyle: g.getComputedStyle };
  g.document = { documentElement: {} };
  g.getComputedStyle = () => ({ getPropertyValue: (k) => vars[k] ?? '' });
  try { fn(); } finally { g.document = was.document; g.getComputedStyle = was.getComputedStyle; }
};

test('seconds and milliseconds both read as milliseconds', () => {
  withRoot({ '--dur-note': ' 4s', '--dur-save': '.24s', '--dur-2': '200ms' }, () => {
    assert.equal(tokenMs('--dur-note', 1), 4000);
    assert.equal(tokenMs('--dur-save', 1), 240);
    assert.equal(tokenMs('--dur-2', 1), 200);
  });
});

test('an empty, unitless or missing token falls back', () => {
  withRoot({ '--a': '', '--b': '12', '--c': 'auto' }, () => {
    assert.equal(tokenMs('--a', 7), 7);
    assert.equal(tokenMs('--b', 7), 7);
    assert.equal(tokenMs('--c', 7), 7);
    assert.equal(tokenMs('--none', 7), 7);
  });
  assert.equal(tokenMs('--dur-note', 4000), 4000);
});
