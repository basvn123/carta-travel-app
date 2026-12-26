// The one line that says whether the decided photos are live (D17): scripts/quality/photos_live.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { says } from '../../scripts/quality/photos_live.mjs';

const at = (name, w) => ({ url: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${name}/${w}px-${name}` });
const list = (on) => ({ on, places: { lagos: { hero: at('Harbour.jpg', 960), was: at('Nigeria.jpg', 960) }, siano: { hero: null, was: at('Flag.png', 960) }, eu: { article: 'x' } } });
const places = { lagos: { image: at('Harbour.jpg', 960) }, siano: { image: null }, eu: { image: at('Other.jpg', 960) } };

test('cards and pages as decided, at any width: OK', () => {
  const r = says({ places, pages: { lagos: { gallery: [at('Harbour.jpg', 500)] }, siano: {} }, list: list(true) });
  assert.deepEqual([r.ok, r.cards, r.all, r.old], [true, 2, 2, []]);
  assert.match(r.line, /^photos live: OK, list on, 2 of 2 cards as decided; 0 place pages/);
});

test('an old card or an old page is named', () => {
  const r = says({ places: { ...places, siano: { image: at('Flag.png', 960) } }, pages: { lagos: { gallery: [at('Nigeria.jpg', 500)] } }, list: list(true) });
  assert.deepEqual([r.ok, r.wrong, r.old], [false, ['siano'], ['lagos']]);
});

test('with the list off the photos of before must be back', () => {
  const old = { lagos: { image: at('Nigeria.jpg', 960) }, siano: { image: at('Flag.png', 960) } };
  assert.equal(says({ places: old, pages: {}, list: list(false) }).ok, true);
  assert.equal(says({ places, pages: {}, list: list(false) }).ok, false);
  // Bacau's old photo was not free: it keeps the new one, on the card and on its page.
  const l = list(false);
  l.places.bacau = { hero: at('Bacau.jpg', 960) };
  const r = says({ places: { ...old, bacau: { image: at('Bacau.jpg', 960) } }, pages: { bacau: { gallery: [at('Bacau.jpg', 500)] } }, list: l });
  assert.deepEqual([r.ok, r.cards, r.all, r.old], [true, 3, 3, []]);
});
