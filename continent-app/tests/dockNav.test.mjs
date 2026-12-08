// K1 (reel tabs v2; flat since the owner's note 12 on checkpoint F): the dock.
// A flat bar flush on the bottom edge, two places each side of a + that stands
// half above the bar's straight edge on its own, the place showing in
// a capsule that slides. These read the source; scripts/verify_bottom_nav.mjs
// measures the same things in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
const nav = read('src/components/BottomNav.jsx');
const shell = read('src/styles/10-shell.css');
const tokens = read('src/styles/01-tokens.css');

test('two places each side of the +, from the one list the header reads', () => {
  const header = read('src/components/AppHeader.jsx');
  const items = [...header.slice(header.indexOf('export const PLACE_ITEMS'), header.indexOf('export const PLAN_ITEM'))
    .matchAll(/key: '(\w+)'.*side: '(\w)'/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(items, ['home:l', 'explore:l', 'together:r', 'trips:r']);
  assert.match(nav, /import \{ SectionLink, PLACE_ITEMS, PLAN_ITEM, useWaiting \} from '\.\/AppHeader\.jsx';/);
  const order = ['bottom-nav-ind', 'bottom-nav-side is-l', 'bottom-nav-mid', 'bottom-nav-plus', 'bottom-nav-side is-r'].map((c) => nav.indexOf(`"${c}`));
  assert.ok(order.every((at) => at > 0), 'every part is drawn');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'in the order left, middle, right');
  assert.match(nav, /PLACE_ITEMS\.filter\(\(p\) => p\.side === 'l'\)\.map\(item\)/);
  assert.match(nav, /PLACE_ITEMS\.filter\(\(p\) => p\.side === 'r'\)\.map\(item\)/);
  assert.match(nav, /className=\{`bottom-nav-item \$\{on \? 'active' : ''\}`\}/);
  assert.match(nav, /<span className="bottom-nav-label">\{t\(dockLabelKey\)\}<\/span>/);
});

test('the + opens Plan, carries its word, and says when a draft waits', () => {
  const plus = nav.slice(nav.indexOf('tab="plan"'), nav.indexOf('</SectionLink>', nav.indexOf('tab="plan"')));
  assert.match(plus, /data-nav="plan"/);
  assert.match(plus, /className=\{`bottom-nav-plus\$\{planOn \? ' active' : ''\}`\}/);
  assert.match(plus, /<span className="bottom-nav-plus-label">\{t\(planInProgress \? 'nav\.continue' : 'nav\.plan'\)\}<\/span>/);
  assert.match(plus, /\{planInProgress && <span className="bottom-nav-draft" aria-hidden="true" \/>\}/);
  assert.match(plus, /\{planInProgress && <span className="sr-only">\{`, \$\{t\('nav\.planInProgress'\)\}`\}<\/span>\}/);
  assert.match(plus, /<span className="bottom-nav-rip" aria-hidden="true" \/>/);
});

test('the bar is flat: no paper rises round the + (owner, note 12 on checkpoint F)', () => {
  assert.doesNotMatch(nav, /bottom-nav-shape|RISE_PATH|<svg/);
  assert.doesNotMatch(shell, /bottom-nav-shape/);
  // The middle's paper starts at the bar's top edge, level with the sides.
  assert.match(shell, /\.bottom-nav-mid::before \{[^}]*top: var\(--dock-rise\);\s*bottom: 0;\s*background: var\(--surface\);/);
  // The bar's shadow follows the bar, the disc casts its own.
  const bar = shell.match(/\n\.bottom-nav \{([^}]*)\}/)[1];
  assert.doesNotMatch(bar, /filter:/);
  assert.match(shell, /\.bottom-nav::before \{[^}]*inset: var\(--dock-rise\) 0 0;[^}]*box-shadow: var\(--elev-dock\);/);
  assert.match(shell, /\.bottom-nav-plus-disc \{[^}]*box-shadow: var\(--elev-plus\);/);
});

test('the capsule is the place showing, placed by the nav marker', () => {
  assert.match(nav, /useNavMarker\(navRef, indRef, `\$\{place\}:\$\{lang\}:\$\{waiting\}`, \{\s*itemSelector: '\.bottom-nav-item\.active', fit: 'item',\s*\}\);/);
  assert.match(shell, /\.bottom-nav-ind \{[^}]*border-radius: var\(--radius-dock-cap\);[^}]*background: var\(--dock-tint\);[^}]*opacity: 0;/);
  assert.match(shell, /\.bottom-nav-ind\[data-slide="true"\] \{ transition: transform var\(--dur-dock\) var\(--ease-out\), width var\(--dur-dock\) var\(--ease-out\); \}/);
  assert.match(shell, /\.bottom-nav-item\.active \{ color: var\(--action\); font-weight: 800; --icon-cut: var\(--dock-tint\); \}/);
});

test('a press ticks once, on click and never on pointerdown; the ripple restarts', () => {
  assert.match(nav, /const tick = \(\) => haptic\('tick'\);/);
  assert.match(nav, /onClickCapture=\{tick\}/);
  assert.match(nav, /onClickCapture=\{ripple\}/);
  assert.doesNotMatch(nav, /onPointerDown|onTouchStart/);
  assert.match(nav, /disc\.classList\.remove\('is-rip'\);\s*void disc\.offsetWidth;[^\n]*\n\s*disc\.classList\.add\('is-rip'\);/);
  // The global click delegation ticks for toggles only (aria-pressed and the
  // like): a place is a link, so nothing ticks twice.
  assert.doesNotMatch(nav, /aria-pressed|role="tab"|role="switch"/);
});

test('flush on the bottom edge; the strip it reserves leaves the + out', () => {
  const bar = shell.match(/\n\.bottom-nav \{([^}]*)\}/)[1];
  assert.match(bar, /position: fixed;\s*left: 0;\s*right: 0;\s*bottom: 0;/);
  assert.match(bar, /pointer-events: none;/);
  assert.match(shell, /\.bottom-nav-side,\n\.bottom-nav-mid \{ pointer-events: auto; \}/);
  assert.match(shell, /\.bottom-nav-side \{[^}]*height: calc\(var\(--dock-h\) \+ var\(--dock-safe\)\);\s*padding-bottom: var\(--dock-safe\);\s*background: var\(--surface\);/);
  assert.match(shell, /\.bottom-nav-mid \{[^}]*width: var\(--dock-mid-w\);\s*height: calc\(var\(--dock-h\) \+ var\(--dock-rise\) \+ var\(--dock-safe\)\);/);
  assert.match(tokens, /--dock-h:\s+64px;/);
  assert.match(tokens, /--bottom-nav-h: calc\(var\(--dock-h\) \+ var\(--dock-safe\)\);/);
  // Owner 2026-12-08: the places sit 20 px into the home indicator's inset.
  assert.match(tokens, /--dock-safe:\s+max\(0px, calc\(var\(--safe-bottom\) - 20px\)\);/);
  assert.match(tokens, /--safe-bottom:\s+env\(safe-area-inset-bottom, 0px\);/);
  assert.match(tokens, /--dock-rise:\s+34px;/);
  assert.match(tokens, /--dock-plus:\s+64px;/);
  assert.doesNotMatch(tokens, /--dock-inset/);
});

test('one source for the dock: no later layer restyles it', () => {
  const later = read('src/styles/60-v6-shell.css');
  const rules = [...later.matchAll(/^[^\n{}]*\.bottom-nav[\w-]*[^\n{}]*\{[^}]*\}/gm)].map((m) => m[0]);
  // What may stay: the link reset, the view transition's name, and the bar
  // stepping aside for the keyboard.
  const allowed = [/text-decoration: none/, /view-transition-name: shell-nav/, /^html\.kbd-open \.bottom-nav \{ display: none; \}/];
  const extra = rules.filter((r) => !allowed.some((a) => a.test(r.trim())));
  assert.deepEqual(extra, []);
  assert.doesNotMatch(later, /nav-count/);
  assert.doesNotMatch(shell, /backdrop-filter: var\(--glass-blur\);\s*box-shadow: var\(--elev-lift\);/);
});

test('reduced motion: the capsule and the ripple are at their end state', () => {
  const reduced = shell.slice(shell.indexOf('.bottom-nav-ind[data-slide="true"] { transition: none; }') - 200);
  assert.match(reduced, /@media \(prefers-reduced-motion: reduce\) \{\s*\.bottom-nav-item, \.bottom-nav-plus-disc, \.header-nav-item \{ transition: none; \}\s*\.bottom-nav-ind\[data-slide="true"\] \{ transition: none; \}/);
  assert.match(reduced, /\.bottom-nav-plus-disc\.is-rip \.bottom-nav-rip \{ animation: none; \}/);
});

test('the dock words exist in six languages and the retired ones are gone', () => {
  for (const l of LANGS) {
    const src = read(`src/i18n/${l}.js`);
    for (const k of ['nav.dockHome', 'nav.dockTrips', 'nav.continue', 'nav.planTrip', 'nav.plan', 'nav.map', 'nav.planInProgress']) {
      assert.match(src, new RegExp(`['"]${k.replace('.', '\\.')}['"]: `), `${l} ${k}`);
    }
    for (const k of ['nav.myTripsCount', 'nav.planNew', 'tg.doorAria']) {
      assert.doesNotMatch(src, new RegExp(`['"]${k.replace('.', '\\.')}['"]: `), `${l} ${k}`);
    }
  }
});

test('the Map corner says Map', () => {
  const map = read('src/components/dock/MapCorner.jsx');
  assert.match(map, /<HouseIcon\.map size=\{22\} \/>\s*<span className="corner-map-word">\{t\('nav\.map'\)\}<\/span>/);
  assert.doesNotMatch(map, /aria-label/);
});
