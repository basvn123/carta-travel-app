// G12 (Explore top, decision.md APPROVED 2026-11-18): the search field is the
// band's, "Search a place, region or country", with Ask inside it; the
// phone search dock and its "Choose where to go" pill left, and their words
// with them (retired in tests/home.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
const value = (lang, key) => {
  const m = read(`src/i18n/${lang}.js`).match(new RegExp(`['"]${key.replace('.', '\\.')}['"]:\\s*(['"])(.*?)\\1,`));
  return m ? m[2] : null;
};

// Explore's final round (K1): the bar's field is a door to the search screen;
// the guide's button is where you ask, so the bar has no Ask of its own.
test('the bar opens the search screen and names what the list is narrowed to', () => {
  const band = read('src/browse/band/ExploreBand.jsx');
  assert.match(band, /aria-label=\{query \? `\$\{t\('xf\.search'\)\}: \$\{query\}` : undefined\}/);
  assert.match(band, /<span>\{query \|\| t\('xf\.search'\)\}<\/span>/);
  assert.doesNotMatch(band, /band-ask|openAsk/);
  const find = read('src/browse/search/FindScreen.jsx');
  assert.match(find, /<input ref=\{input\} type="search"[^>]*aria-label=\{t\('xf\.search'\)\} enterKeyHint="search"/);
  assert.match(find, /<Pressable type="submit" className="xf-go" aria-label=/);
  assert.equal(fs.existsSync(new URL('../src/components/SearchDock.jsx', import.meta.url)), false);
});

test('the results are said, and the arrows walk them from the field and back', () => {
  const find = read('src/browse/search/FindScreen.jsx');
  assert.match(find, /<p className="sr-only" role="status">\{typed \? t\(countKey\(/);
  assert.match(find, /onKeyDown=\{walk\}/);
  assert.match(find, /const all = \[input\.current, \.\.\.panel\.current\.querySelectorAll\(/);
  assert.match(find, /useFocusTrap\(panel, \(\) => leave\(\), /);
});

test('the band strings, in six languages, the old dock pill strings gone', () => {
  assert.equal(value('en', 'band.searchPh'), 'Search a place, region or country');
  for (const l of LANGS) {
    for (const k of ['band.searchPh', 'band.searchPhShort', 'band.searchPhTiny', 'band.settings', 'band.clear']) assert.ok(value(l, k), `${l} ${k}`);
    for (const k of ['dock.choose', 'dock.openAria', 'explore.chooseOrAsk']) assert.equal(value(l, k), null, `${l} ${k}`);
  }
});
