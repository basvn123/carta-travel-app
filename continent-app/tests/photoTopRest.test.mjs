// Plan round 1 (K1): when My trips or Friends closes over Plan home, the
// status-bar strip goes back to the photo's tone, not to the app's stone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { restingThemeColor } from '../src/lib/photoTop.js';

const root = (tone) => ({ style: { getPropertyValue: (k) => (k === '--photo-top' ? tone : '') } });
const meta = { dataset: { app: '#eef0ea' } };

test('a photo header still on screen keeps its tone', () => {
  assert.equal(restingThemeColor(root(' #d3d6d9 '), meta), '#d3d6d9');
});

test('with no photo header the strip goes back to the stone', () => {
  assert.equal(restingThemeColor(root(''), meta), '#eef0ea');
});

test('missing pieces give an empty string, never a throw', () => {
  assert.equal(restingThemeColor(null, null), '');
});
