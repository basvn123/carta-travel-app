// G12 round 2 (decision.md APPROVED 2026-11-19, O1 to O5): the search panel's
// retired words, Ask as a panel or sheet and the desktop List | Map switch.
// The panel itself was deleted on 2026-12-23 (K1): FindScreen took its place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
const has = (lang, key) => new RegExp(`["']${key.replace(/\./g, '\\.')}["']:`).test(read(`src/i18n/${lang}.js`));

test('suggestions say a name and its place: no counts, no "in Viantra", no "not covered" (O4, O5)', () => {
  for (const k of ['search.subPlace', 'search.subNear', 'search.nPlaces', 'search.onePlace', 'search.youSearchAs']) {
    for (const l of LANGS) assert.equal(has(l, k), false, `${l} ${k}`);
  }
  for (const l of LANGS) assert.doesNotMatch(read(`src/i18n/${l}.js`), /Viantra does not cover yet/);
});

test('Ask grows out of the guide: the whole screen on a phone, a panel beside the page from 700 px', () => {
  const chat = read('src/browse/ask/AskChat.jsx');
  assert.match(chat, /role=\{isPhone \? 'dialog' : 'complementary'\}/);
  assert.match(chat, /placeSpot\(el\)/);
  const css = read('src/styles/99-explore-c-chat.css');
  assert.match(css, /\.xc \{[^}]*position: fixed/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('the chat draws before the part that reads: that one is loaded after, and waited for', () => {
  const chat = read('src/browse/ask/AskChat.jsx');
  // The names it knows are 290 KB gzipped; the greeting needs none of them.
  assert.match(chat, /const loadReader = \(\) => import\('\.\/reader\.jsx'\);/);
  for (const f of ['src/browse/ask/AskChat.jsx', 'src/browse/ask/AskTurn.jsx']) assert.doesNotMatch(read(f), /import [^;]*from '[^']*(?:ask\/(?:read|names|intent|scope|compose)|useAnswer|answerView|reader)\.jsx?'/, f);
  assert.match(read('src/browse/ask/AskTurn.jsx'), /if \(!reader\) return <Turn /);
});

test('the desktop tab row closes with the List | Map switch; tabs take their word width', () => {
  const cats = read('src/browse/ExploreCategories.jsx');
  assert.match(cats, /<div ref=\{lineRef\} className=\{`xcats-line\$\{more\.start \? ' has-start' : ''\}\$\{more\.end \? ' has-end' : ''\}`\}>/);
  assert.match(cats, /value=\{view === 'map' \? 'map' : 'list'\} onChange=\{onView\}/);
});
