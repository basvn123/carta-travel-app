// The house rail (owner 2026-11-18, G12): its arrows, See all as a word with
// its disc, the theme words, and the guest's split pill. Explore's own rails
// were deleted on 2026-12-23 (K1): the front is one list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the new rail titles and the named See all exist in all six languages', () => {
  const keys = ['rail.oldtown', 'rail.island', 'rail.mountain', 'rail.unesco', 'rail.lake', 'rail.food', 'rail.views',
    'rail.castles', 'rail.village', 'rail.city', 'rail.family', 'rail.romantic', 'rail.art', 'rail.seeAllNamed'];
  for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
    const cat = read(`src/i18n/${lang}.js`);
    for (const k of keys) assert.match(cat, new RegExp(`"${k.replace('.', '\\.')}": "[^"]+"`), `${lang} ${k}`);
    assert.match(cat, /"rail\.seeAllNamed": "[^"]*\{title\}/, `${lang} placeholder`);
  }
});

// G12, Explore top round 2 (owner: "the arrows move to the middle of the
// images"): out of the head, onto the photos, mouse and keyboard only, dimmed
// rather than disabled at an end so keyboard focus stays on them. The
// geometry in a browser is scripts/verify_rail_arrows.mjs.
test('rail arrows sit on the photos, before the strip, and dim at the ends', () => {
  const rail = read('src/components/ui/Rail.jsx');
  assert.match(rail, /export const Rail = React\.memo\(function Rail\(/);
  const head = rail.slice(rail.indexOf('<div className="hs-rail-head">'), rail.indexOf('hs-rail-frame'));
  assert.doesNotMatch(head, /RoundButton|hs-rail-arrows/, 'no arrows in the head');
  const frame = rail.slice(rail.indexOf('hs-rail-frame'));
  assert.ok(frame.indexOf('<RoundButton') < frame.indexOf('className="hs-rail"'), 'arrows come before the strip');
  assert.match(rail, /aria-disabled=\{atEnd \|\| undefined\}/);
  assert.doesNotMatch(rail, /disabled=\{pos\./, 'never the disabled attribute');
  const css = read('src/styles/05-house.css');
  assert.doesNotMatch(css, /hs-rail-arrows/);
  assert.match(css, /\.hs-rail-arrow \{ display: none; \}/, 'hidden by default, so never on touch');
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\) \{\s+\.hs-rail-frame \{\s+container-type: inline-size;/);
  assert.match(css, /top: calc\(2px \+ var\(--rail-card-w\) \* 0\.375 - var\(--tap\) \/ 2\);/);
  assert.match(css, /\.hs-rail-frame:has\(:focus-visible\) > \.hs-rail-arrow \{ opacity: 1; \}/);
  assert.match(css, /> \.hs-rail-arrow\[aria-disabled="true"\] \{ opacity: 0\.45; \}/);
});

test('See all keeps its word, wears the disc and is named with its rail', () => {
  const rail = read('src/components/ui/Rail.jsx');
  assert.match(rail, /className="hs-see-all-word"/);
  assert.match(rail, /className="hs-go-disc"/);
  assert.match(rail, /t\('rail\.seeAllNamed', \{ title \}\)/);
});

// Explore's final round (K1): no rails, no rail chips and no question above
// the list; the themes live in the filter and the search screen.
test('no rails and no rail chips on the front: the themes live in the filter and the search', () => {
  const tab = read('src/browse/ExploreTab.jsx');
  assert.doesNotMatch(tab, /<TripDock/);
  assert.doesNotMatch(tab, /xsub--rails|xsub-chip|quickRails|<ExploreRails|<OverviewHero/);
  assert.match(read('src/browse/search/FindScreen.jsx'), /filters\.applyShortcut\(s\.id, !s\.on\)/);
});

test('signed out, Account and Sign in share one split pill', () => {
  const src = read('src/components/AppHeader.jsx');
  const acc = src.slice(src.indexOf('function AccountLink'), src.indexOf('// The header: the logo'));
  assert.match(acc, /<span className="acct-split">\s*\{door\}\s*<Button[^>]*signin-pill/);
  const css = read('src/styles/90-together.css');
  // Solid terracotta since the owner's choice of 2026-11-28 (K1 step C).
  assert.match(css, /:is\(\.app-header, \.page-face\) \.acct-split \{[^}]*border: 1px solid var\(--action\);[^}]*background: var\(--action\)/);
});

test('one spacing rule for Explore: T983 no longer squeezes the rails', () => {
  assert.doesNotMatch(read('src/styles/80-story-rail.css'), /\.xrails\.xrails \{ gap: var\(--space-4\); \}/);
  // The desktop strip grows its cards (max, not minmax, in an overflowing strip).
  assert.match(read('src/styles/05-house.css'), /grid-auto-columns: max\(256px,/);
});
