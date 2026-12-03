// K1 commit 9 (N12): Your Europe's photo stamps (atlas/layers.js europeStamps):
// the three newest past trips with a placed stop and a photo, then the next
// trip as "Next"; fewer when fewer exist, never a made-up place.
// Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { europeStamps } from '../src/auth/mytrips/atlas/layers.js';

const trip = (id, start, stop) => ({ id, start, stops: stop ? [stop] : [] });
const LAGOS = { city: 'Lagos', lat: 37.1, lon: -8.67 };
const GHENT = { city: 'Ghent', lat: 51.05, lon: 3.72, img: 'ghent.jpg' };
const BLED = { city: 'Bled', lat: 46.37, lon: 14.11 };
const OSLO = { city: 'Oslo', lat: 59.91, lon: 10.75 };

test('the three newest trips with a place and a photo, newest first', () => {
  const trips = [trip('a', '2022-05-01', LAGOS), trip('b', '2025-08-01', LAGOS), trip('c', '2024-03-01', GHENT), trip('d', '2023-01-01', BLED), trip('e', '2026-01-01', OSLO)];
  const past = [
    { id: 'a', img: 'a.jpg' }, { id: 'b', img: 'b.jpg' }, { id: 'c', img: '' }, { id: 'd', img: 'd.jpg' },
    // A trip without a photo of its own or of its stop has no stamp.
    { id: 'e', img: '' },
  ];
  const out = europeStamps({ past, trips });
  assert.deepEqual(out.map((s) => s.key), ['b', 'c', 'd']);
  assert.equal(out[0].name, 'Lagos');
  // The stop's own photo stands in when the row has none.
  assert.equal(out[1].img, 'ghent.jpg');
  out.forEach((s) => assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y)));
});

test('a trip without a placed stop has no stamp; the next trip comes last as "Next"', () => {
  const out = europeStamps({
    past: [{ id: 'x', img: 'x.jpg' }],
    trips: [trip('x', '2025-01-01', null)],
    next: { x: 500, y: 600, img: 'n.jpg' },
    nextWord: 'Next',
  });
  assert.deepEqual(out, [{ key: 'next', img: 'n.jpg', name: 'Next', x: 500, y: 600, next: true }]);
  assert.deepEqual(europeStamps({ next: { x: 1, y: 2, img: '' } }), []);
});
