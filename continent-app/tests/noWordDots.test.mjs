// K1 Reizen round 3 (owner W2): never join words with a middle dot or a
// bullet, written or drawn. A line break, a comma or layout does it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];

test('no middle dot or bullet in any of the six languages', () => {
  for (const lang of LANGS) {
    const text = readFileSync(join(SRC, 'i18n', `${lang}.js`), 'utf8');
    const bad = text.split('\n').filter((l) => /[·•]|\\u00b7|\\u2022/i.test(l));
    assert.deepEqual(bad, [], `${lang}: a dot between words`);
  }
});

test('no drawn dot between words (the old sp-dot) in the app', () => {
  const walk = (dir) => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(jsx|css)$/.test(f) ? [p] : [];
  });
  const hits = walk(SRC).filter((p) => /\bsp-dot\b/.test(readFileSync(p, 'utf8')));
  assert.deepEqual(hits, []);
});

test('Vraag Viantra joins the day and its facts with a comma', () => {
  const src = readFileSync(join(SRC, 'planner', 'days', 'DayBotChat.jsx'), 'utf8');
  assert.match(src, /bot\.factsNone'\)\]\.filter\(Boolean\)\.join\(', '\)/);
});
