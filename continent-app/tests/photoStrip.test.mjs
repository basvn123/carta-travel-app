// The strip under the clock wears the photo's tone only while the photo is there (owner note 86).
import test from 'node:test';
import assert from 'node:assert/strict';
import { photoUnderStrip, STRIP_REACH } from '../src/lib/photoTop.js';

test('at rest the photo is under the strip', () => {
  assert.equal(photoUnderStrip({ top: 0, bottom: 300, height: 300 }), true);
});
test('scrolled past, the strip lets go before the photo is a sliver', () => {
  assert.equal(photoUnderStrip({ top: -260, bottom: STRIP_REACH, height: 300 }), false);
  assert.equal(photoUnderStrip({ top: -400, bottom: -100, height: 300 }), false);
});
test('no box or an empty one never colours the strip', () => {
  assert.equal(photoUnderStrip(null), false);
  assert.equal(photoUnderStrip({ top: 0, bottom: 0, height: 0 }), false);
});
