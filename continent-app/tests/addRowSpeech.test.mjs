// K1 add row (spend/AddRow.jsx): what each recogniser error tells the
// traveller, and that every notice it can show has words in all six
// languages. The hold-to-talk flow itself runs in scripts/verify_addrow.mjs.
// Run: npm test (continent-app/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { speechErrKind, troubleKeys } from '../src/auth/mytrips/spend/device.js';

const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];

test('recogniser errors map to the notice the traveller sees', () => {
  // Nothing heard, or a stop, is the gentle "Niets gehoord", not a failure.
  assert.equal(speechErrKind(''), 'nothing');
  assert.equal(speechErrKind('no-speech'), 'nothing');
  assert.equal(speechErrKind('aborted'), 'nothing');
  assert.equal(speechErrKind('not-allowed'), 'blocked');
  // Off iOS, service-not-allowed is a blocked mic too (node has no iPhone).
  assert.equal(speechErrKind('service-not-allowed'), 'blocked');
  assert.equal(speechErrKind('audio-capture'), 'noMic');
  assert.equal(speechErrKind('network'), 'offline');
  assert.equal(speechErrKind('start'), 'failed');
  assert.equal(speechErrKind('language-not-supported'), 'failed');
});

test('every speech notice has its title and line in six languages', async () => {
  const kinds = ['nothing', 'blocked', 'dictation', 'noMic', 'offline', 'failed', 'whatever'];
  const keys = new Set(kinds.flatMap(troubleKeys));
  // The iOS blocked line is chosen at run time; it must exist as well.
  keys.add('qa.blockedIos');
  for (const code of LANGS) {
    const cat = (await import(`../src/i18n/${code}.js`))[code];
    for (const k of keys) assert.ok(cat[k] && cat[k].trim(), `${code} is missing ${k}`);
  }
});
