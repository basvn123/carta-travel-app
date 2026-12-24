// A10, A11 (ROADMAP E1): awkward sentences never edit a day, never get a trip note they did not ask for, and never leave a code or address in.
// Run: node --test tests/tripAwkward.test.mjs (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { halfOf, runAwkward } from '../scripts/eval/trip-awkward.mjs';

const set = JSON.parse(readFileSync(new URL('./fixtures/trip-awkward.json', import.meta.url), 'utf8'));
const LANGS = ['de', 'en', 'es', 'fr', 'it', 'nl'];

test('the set is large enough, in six languages, and no text is in it twice', () => {
  for (const [name, at] of [['commands', 3], ['questions', 2], ['scrub', 1]]) {
    assert.ok(set[name].length >= 60, name);
    assert.deepEqual([...new Set(set[name].map((r) => r[0]))].sort(), LANGS, name);
    assert.equal(new Set(set[name].map((r) => r.slice(0, at + 1).join('|'))).size, set[name].length, name);
  }
  // The half is a property of the text, so nobody can move a row to the easy side.
  assert.equal(halfOf('Move the castle to the next day'), halfOf('Move the castle to the next day'));
  assert.deepEqual([...new Set(set.commands.map((r) => halfOf(r[3])))].sort(), ['apart', 'build']);
});

test('every row of both halves is right, the plain ones too', async () => {
  const got = await runAwkward();
  for (const [name, rows] of Object.entries(got)) {
    assert.ok(rows.length > 0, name);
    assert.deepEqual(rows.filter((r) => !r.right).map((r) => `${name}: ${r.lang} ${r.said} -> ${r.got}`), []);
  }
});
