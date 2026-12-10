// K1 (the floating glass tab bar since the owner's screen recording of
// 2026-12-10: "keep everything the same, only the colour"): the dock. One
// capsule of glass that floats low over the page, five places of equal
// weight in it (Home, Explore, the +, Friends, My trips), the place showing
// on a grey pill in terracotta, and a lens that lifts, slides, magnifies and
// settles on a change of place. These read the source;
// scripts/verify_bottom_nav.mjs measures the same things in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
const nav = read('src/components/BottomNav.jsx');
const shell = read('src/styles/10-shell.css');
const tokens = read('src/styles/01-tokens.css');
// A rule of its own: the selector opens its line and the line before ends a
// rule or a comment, not a selector list.
const rule = (sel) => {
  let at = -1;
  for (let i = shell.indexOf(`\n${sel} {`); i >= 0; i = shell.indexOf(`\n${sel} {`, i + 1)) {
    if (shell[i - 1] !== ',') { at = i; break; }
  }
  assert.ok(at >= 0, `${sel} is drawn`);
  return shell.slice(at, shell.indexOf('}', at));
};

test('five places in one row, the + in the middle, from the one list the header reads', () => {
  const header = read('src/components/AppHeader.jsx');
  const items = [...header.slice(header.indexOf('export const PLACE_ITEMS'), header.indexOf('export const PLAN_ITEM'))
    .matchAll(/key: '(\w+)'.*side: '(\w)'/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(items, ['home:l', 'explore:l', 'together:r', 'trips:r']);
  assert.match(nav, /import \{ SectionLink, PLACE_ITEMS, PLAN_ITEM, useWaiting \} from '\.\/AppHeader\.jsx';/);
  assert.match(nav, /const ORDER = \[\s*\.\.\.PLACE_ITEMS\.filter\(\(p\) => p\.side === 'l'\),\s*\{ \.\.\.PLAN_ITEM, dockLabelKey: 'nav\.plan', plan: true \},\s*\.\.\.PLACE_ITEMS\.filter\(\(p\) => p\.side === 'r'\),\s*\];/);
  const order = ['bottom-nav-ind', 'bottom-nav-row', 'bottom-nav-lens'].map((c) => nav.indexOf(`"${c}"`));
  assert.ok(order.every((at) => at > 0), 'every part is drawn');
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'the pill under the places, the lens over them');
  assert.match(nav, /\{ORDER\.map\(item\)\}/);
  assert.match(nav, /className=\{`bottom-nav-item\$\{plan \? ' bottom-nav-plus' : ''\}\$\{on \? ' active' : ''\}`\}/);
  assert.match(nav, /<span className="bottom-nav-label">\{plan \? t\(planInProgress \? 'nav\.continue' : 'nav\.plan'\) : t\(dockLabelKey\)\}<\/span>/);
  assert.doesNotMatch(nav, /bottom-nav-side|bottom-nav-mid|bottom-nav-plus-disc|bottom-nav-rip/, 'no raised disc, no ripple');
});

test('the + opens Plan, carries its word, and says when a draft waits', () => {
  assert.match(nav, /tab=\{key\}\s*data-nav=\{key\}/);
  assert.match(nav, /\{plan && planInProgress && <span className="bottom-nav-draft" aria-hidden="true" \/>\}/);
  assert.match(nav, /\{plan && planInProgress && <span className="sr-only">\{`, \$\{t\('nav\.planInProgress'\)\}`\}<\/span>\}/);
});

test('the bar is a floating capsule of glass, as low as the home indicator allows', () => {
  const bar = rule('.bottom-nav');
  assert.match(bar, /position: fixed;\s*left: 0;\s*right: 0;\s*bottom: var\(--dock-float\);/);
  assert.match(bar, /width: min\(calc\(100% - 2 \* max\(var\(--dock-inset\), env\(safe-area-inset-left, 0px\), env\(safe-area-inset-right, 0px\)\)\), var\(--dock-max-w\)\);/);
  assert.match(bar, /height: var\(--dock-h\);\s*margin-inline: auto;/);
  assert.match(bar, /border-radius: var\(--radius-pill\);\s*background: var\(--dock-glass\);/);
  assert.match(bar, /backdrop-filter: var\(--dock-blur\);\s*box-shadow: var\(--elev-dock\);/);
  // The gloss is a ring, so the glass inside stays clear.
  assert.match(rule('.bottom-nav::before'), /background: var\(--dock-rim\);[^}]*mask:/);
  assert.match(shell, /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\) \{\s*\.bottom-nav \{ background: var\(--dock-solid\); \}/);
  // Measured from the recording at 390 px.
  assert.match(tokens, /--dock-h:\s+62px;/);
  assert.match(tokens, /--dock-inset:\s+21px;/);
  assert.match(tokens, /--dock-cap-h:\s+54px;/);
  assert.match(tokens, /--dock-pill-w:\s+74px;/);
  assert.match(tokens, /--dock-float:\s+max\(10px, calc\(var\(--safe-bottom\) - 13px\)\);/);
  assert.match(tokens, /--bottom-nav-h: calc\(var\(--dock-h\) \+ var\(--dock-float\)\);/);
  assert.match(tokens, /--safe-bottom:\s+env\(safe-area-inset-bottom, 0px\);/);
  // Nothing rises over the bar any more.
  assert.match(tokens, /--dock-rise:\s+0px;/);
  assert.match(tokens, /--dock-clear:\s+var\(--dock-rise\);/);
  assert.doesNotMatch(tokens, /--dock-safe:|--dock-mid-w:|--dock-plus:/);
});

test('five equal slots; the first and last pill sit --dock-pad from the ends', () => {
  const row = rule('.bottom-nav-row');
  assert.match(row, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\);/);
  assert.match(row, /padding-inline: max\(0px, calc\(\(5 \* var\(--dock-pill-w\) - 100%\) \/ 8\)\);/);
  assert.match(rule('.bottom-nav'), /padding: var\(--dock-pad\);/);
  const item = rule('.bottom-nav-item');
  assert.match(item, /height: var\(--dock-cap-h\);/);
  assert.match(item, /font-size: var\(--text-micro\);/);
});

test('the pill and the lens: one box, the pill grey under the places, the lens over them', () => {
  assert.match(shell, /\n\.bottom-nav-ind,\n\.bottom-nav-lens \{[^}]*width: var\(--dock-pill-w\);\s*height: var\(--dock-cap-h\);\s*border-radius: var\(--radius-pill\);\s*pointer-events: none;/);
  assert.match(rule('.bottom-nav-ind'), /z-index: 0;\s*background: var\(--dock-pill\);\s*opacity: 0;/);
  assert.match(shell, /\.bottom-nav-ind\[data-on="true"\] \{ opacity: 1; \}/);
  const lens = rule('.bottom-nav-lens');
  assert.match(lens, /z-index: 2;\s*background: var\(--lens-sheen\);\s*box-shadow: var\(--lens-edge\);/);
  assert.match(lens, /opacity: 0;/);
  assert.match(rule('.bottom-nav-lens::before'), /background: var\(--lens-fringe\);/);
  assert.match(shell, /\.bottom-nav-item\.active \{ --icon-cut: var\(--dock-pill\); color: var\(--dock-ink\);/);
  assert.match(shell, /\.bottom-nav-item\.active \.bottom-nav-icon \{ color: var\(--dock-ink\);/);
  // The bar in Viantra's colours (owner 2026-12-10: of five bars rendered
  // on the app, "I like this" for terracotta): terracotta glass, the place
  // showing in terracotta 700 on a white pill; the page fades into a light
  // edge under it, as in the recording.
  assert.match(tokens, /--dock-ink:\s+var\(--umber-700\);/);
  assert.match(tokens, /--dock-pill:\s+rgb\(255 255 255 \/ 0\.95\);/);
  assert.match(tokens, /--dock-glass:\s+rgb\(165 74 38 \/ 0\.94\);/);
  assert.match(rule('.bottom-nav-badge'), /background: var\(--dock-badge\);\s*color: var\(--dock-badge-text\);/);
  assert.match(rule('.bottom-nav-item'), /color: var\(--dock-word\);/);
  assert.match(shell, /\.bottom-nav-icon \{[^}]*color: var\(--dock-mark\);/);
  assert.match(nav, /<div className="bottom-nav-edge" aria-hidden="true" \/>/);
  assert.match(rule('.bottom-nav-edge'), /position: fixed;[^}]*bottom: 0;[^}]*background: var\(--dock-edge\);[^}]*pointer-events: none;/);
});

test('the lens runs on a change of place only, with motion allowed, through Web Animations', () => {
  // It leaves on the tap itself, as in the recording; the render that
  // follows starts it only when no tap did (Back, a link elsewhere).
  assert.match(nav, /lens\(from\.x, to\.x, from\.item, to\.item\);\s*sentRef\.current = key;/);
  assert.match(nav, /if \(last\.key && last\.key !== place && last\.x !== null && !prefersReducedMotion\(\) && sentRef\.current !== place\) \{/);
  assert.match(nav, /lens\(last\.x, m\.x, from, m\.item\);/);
  // A click that opens a new tab moves nothing.
  assert.match(nav, /e\.button !== 0 \|\| e\.metaKey \|\| e\.ctrlKey \|\| e\.shiftKey \|\| e\.altKey\) return;/);
  // The end state is the inline transform placeAt wrote; the animations add
  // nothing that stays.
  assert.match(nav, /el\.style\.transform = `translateX\(\$\{x\}px\)`;/);
  assert.doesNotMatch(nav, /fill: 'forwards'|fill: "forwards"/);
  // No eased timeline: easing goes on each step.
  assert.doesNotMatch(nav, /\{ duration, easing: 'cubic-bezier/);
  assert.match(nav, /const opts = \{ duration, easing: 'linear' \};/);
  // A resize places it again without the lens.
  assert.match(nav, /new ResizeObserver\(\(\) => \{\s*const again = measure\(\);/);
});

test('a press ticks once, on click and never on pointerdown', () => {
  assert.match(nav, /haptic\('tick'\);/);
  assert.match(nav, /onClickCapture=\{tap\(key\)\}/);
  assert.doesNotMatch(nav, /onPointerDown|onTouchStart/);
  // The global click delegation ticks for toggles only (aria-pressed and the
  // like): a place is a link, so nothing ticks twice.
  assert.doesNotMatch(nav, /aria-pressed|role="tab"|role="switch"/);
});

test('one source for the dock: no later layer restyles it', () => {
  const later = read('src/styles/60-v6-shell.css');
  const rules = [...later.matchAll(/^[^\n{}]*\.bottom-nav[\w-]*[^\n{}]*\{[^}]*\}/gm)].map((m) => m[0]);
  // What may stay: the link reset, the view transition's name, and the bar
  // stepping aside for the keyboard.
  const allowed = [/text-decoration: none/, /view-transition-name: shell-nav/, /^html\.kbd-open :is\(\.bottom-nav, \.bottom-nav-edge\) \{ display: none; \}/];
  const extra = rules.filter((r) => !allowed.some((a) => a.test(r.trim())));
  assert.deepEqual(extra, []);
  assert.doesNotMatch(later, /nav-count/);
  assert.doesNotMatch(shell, /backdrop-filter: var\(--glass-blur\);\s*box-shadow: var\(--elev-lift\);/);
});

test('reduced motion: no lens, no transitions, the pill at its end state', () => {
  assert.match(nav, /if \(prefersReducedMotion\(\) \|\|/);
  const reduced = shell.slice(shell.indexOf('.bottom-nav, .bottom-nav-label, .bottom-nav-item, .bottom-nav-icon, .bottom-nav-glyph, .header-nav-item { transition: none; }') - 200);
  assert.match(reduced, /@media \(prefers-reduced-motion: reduce\) \{\s*\.bottom-nav, \.bottom-nav-label, \.bottom-nav-item, \.bottom-nav-icon, \.bottom-nav-glyph, \.header-nav-item \{ transition: none; \}\s*\.bottom-nav-item:active \.bottom-nav-glyph \{ scale: none; \}/);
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

test('the bar shrinks while the page scrolls on and grows on a tap, the way back up or a new place', () => {
  // Instagram's bar (owner 2026-12-10): one capture listener reads whichever
  // box scrolled; a run of travel in one direction decides, never a jitter.
  assert.match(nav, /document\.addEventListener\('scroll', onScroll, \{ capture: true, passive: true \}\)/);
  assert.match(nav, /if \(run > SHRINK_AFTER\) size\(true\);\s*else if \(run < -GROW_AFTER\) size\(false\);/);
  assert.match(nav, /if \(y <= TOP\) \{ run = 0; size\(false\); return; \}/);
  assert.match(nav, /useEffect\(\(\) => \{ size\(false\); \}, \[place\]\);/);
  // The tap ticks once and grows the bar; it never ticks on a scroll.
  assert.match(nav, /haptic\('tick'\);\s*const wasSmall = smallRef\.current;\s*size\(false\);/);
  assert.equal((nav.match(/haptic\(/g) || []).length, 1);
  // Scale, from the bottom edge, so a place stays 44 px tall (54 x 0.82).
  assert.match(tokens, /--dock-small:\s+0\.82;/);
  assert.match(shell, /\.bottom-nav\.is-small \{ scale: var\(--dock-small\); \}/);
  assert.match(shell, /\.bottom-nav\.is-small \.bottom-nav-label \{ opacity: 0; \}/);
  assert.match(rule('.bottom-nav'), /transform-origin: 50% 100%;\s*transition: scale var\(--dur-3\) var\(--ease-out\);/);
});
