// All-tabs polish (K1, owner notes 86 (14) and 87): a group without a photo
// wears one of four clay covers and keeps it. Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../src/together/ui/ClayCover.jsx', import.meta.url), 'utf8');
// The hash alone, cut out of the component (node cannot import a .webp).
const body = /export function clayOf\(id\) \{([\s\S]*?)\n\}/.exec(src)[1].replace('COVERS.length', '4');
const clayOf = new Function('id', body);

test('a group keeps its cover, and the four are all used', () => {
  const ids = Array.from({ length: 200 }, (_, i) => `c-${i}`);
  const seen = ids.map(clayOf);
  assert.deepEqual(seen, ids.map(clayOf));
  assert.deepEqual([...new Set(seen)].sort(), [0, 1, 2, 3]);
  for (const n of [0, 1, 2, 3]) assert.ok(seen.filter((x) => x === n).length > 25, `cover ${n} is rare`);
  assert.equal(clayOf(undefined), clayOf(''));
});

test('the drawn hills are gone from Friends, and Groepen reads the group\'s own photo', () => {
  assert.equal(fs.existsSync(new URL('../src/together/ui/PaperHorizon.jsx', import.meta.url)), false);
  const cards = fs.readFileSync(new URL('../src/together/home/GroupCards.jsx', import.meta.url), 'utf8');
  assert.match(cards, /useCircleCovers\(ex \? \[\] :/);
});
