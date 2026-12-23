// K1, Plan round 1 (owner notes 72 d and 76, option 1): the status bar strip
// takes the hero photo's top tone, lightened until the dark clock reads.
// Run: node --test tests/photoTone.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { averageTop, contrast, readableTone, toneCss, sampleTopTone } from '../src/planner/flow/home/photoTone.js';

const INK = [30, 36, 33];

test('averageTop reads only the top rows and skips transparent pixels', () => {
  // 2 px wide, 3 rows: row 0 sky blue, row 1 a transparent pixel and white, row 2 black.
  const px = [
    100, 150, 200, 255, 100, 150, 200, 255,
    0, 0, 0, 0, 255, 255, 255, 255,
    0, 0, 0, 255, 0, 0, 0, 255,
  ];
  assert.deepEqual(averageTop(px, 2, 1), [100, 150, 200]);
  assert.deepEqual(averageTop(px, 2, 2), [152, 185, 218]);
  assert.equal(averageTop([0, 0, 0, 0], 1, 1), null);
  assert.equal(averageTop(null, 2, 2), null);
});

test('readableTone keeps a light sky and lightens a dark top until ink reads at 4.5:1', () => {
  const sky = [196, 214, 232];
  assert.deepEqual(readableTone(sky), sky);
  const night = [20, 30, 50];
  const out = readableTone(night);
  assert.ok(contrast(out, INK) >= 4.5, `contrast ${contrast(out, INK)}`);
  // The least lightening: one step less does not reach it.
  const less = night.map((v, i) => Math.round(v + (255 - v) * (((out[i] - v) / (255 - v)) - 0.05)));
  assert.ok(contrast(less, INK) < 4.5);
  // The hue is kept: blue stays the largest channel.
  assert.ok(out[2] >= out[0] && out[2] >= out[1]);
  assert.equal(readableTone(null), null);
});

test('toneCss writes a CSS colour or nothing', () => {
  assert.equal(toneCss([1, 2, 3]), 'rgb(1 2 3)');
  assert.equal(toneCss(null), '');
});

test('sampleTopTone gives nothing without a browser, so the fallback holds', async () => {
  assert.equal(await sampleTopTone('https://upload.wikimedia.org/x.jpg'), '');
  assert.equal(await sampleTopTone(''), '');
});
