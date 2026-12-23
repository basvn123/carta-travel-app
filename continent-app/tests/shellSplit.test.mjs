// K1 (reel tabs v2): two splits. The layout splits at 768 px, the shell at
// 1024 px: below it there is no header at all, the dock navigates and the
// page face is the way to Account; from it the header does both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const shell = read('src/styles/10-shell.css');
const v6 = read('src/styles/60-v6-shell.css');

test('two hooks: the layout at 769 px, the shell at 1024 px', () => {
  const hook = read('src/hooks/useIsDesktop.js');
  assert.match(hook, /const LAYOUT_QUERY = '\(min-width: 769px\)';/);
  assert.match(hook, /const SHELL_QUERY = '\(min-width: 1024px\)';/);
  assert.match(hook, /export function useHasHeader\(\) \{\s*return useMediaQuery\(SHELL_QUERY\);/);
});

test('no header is drawn below 1024 px; the bar stays as the measured, bare top', () => {
  const app = read('src/App.jsx');
  assert.match(app, /const hasHeader = useHasHeader\(\);\s*const appHeader = !hasHeader \? null : \(/);
  assert.match(app, /className=\{`top-bar\$\{hasHeader \? '' : ' is-bare'\}/);
  assert.match(app, /ref=\{filterBarRef\}/);
  const band = read('src/browse/band/ExploreBand.jsx');
  assert.match(band, /<>\s*\{head\}\s*<div ref=\{ref\}/);
  assert.doesNotMatch(band, /isDesktop && head/);
  assert.match(v6, /\.top-bar\.is-bare \{ border-bottom: 0; \}/);
  assert.match(v6, /\.top-bar \{\s*padding-top: var\(--safe-top\);/);
});

test('the dock hides from 1024 px and the header keeps no room below it', () => {
  assert.match(shell, /@media \(min-width: 1024px\) \{\s*:root \{ --bottom-nav-h: 0px; --dock-clear: 0px; \}\s*\.bottom-nav, \.bottom-nav-edge \{ display: none; \}\s*\}/);
  assert.match(shell, /@media \(max-width: 1023px\) \{\s*:root \{ --header-h: 0px; \}\s*\}/);
  assert.doesNotMatch(shell, /@media \(min-width: 769px\) \{\s*:root \{ --bottom-nav-h: 0px; \}/);
  // The + rises over the line where a page over a tab ends: the dock is above those pages.
  assert.match(shell, /\n\.bottom-nav \{[^}]*z-index: calc\(var\(--z-shell\) \+ 2\);/);
  // The dock floats (owner 2026-12-10): the page runs to the bottom edge under
  // it, and every panel ends with the dock's strip free.
  assert.match(read('src/styles/25-feature-pages.css'), /\.saved-shell, \.account-shell \{[^}]*left: 0; right: 0; bottom: 0;/);
  assert.match(read('src/styles/14-filters-panels.css'), /\.panel::after \{ content: ''; display: block; height: var\(--bottom-nav-h\); \}/);
});

test('a bar that floats centred over the dock stands clear of the +', () => {
  const tokens = read('src/styles/01-tokens.css');
  assert.match(tokens, /--dock-clear:\s+var\(--dock-rise\);/);
  assert.match(shell, /@media \(min-width: 1024px\) \{\s*:root \{ --bottom-nav-h: 0px; --dock-clear: 0px; \}/);
  assert.match(v6, /html\.kbd-open \{ --bottom-nav-h: 0px; --dock-clear: 0px; \}/);
  // K1 all-tabs polish (note 87): the trip page has no dock, so its pill sits at the foot and the dock's edge leaves with it.
  const trip = read('src/styles/99-polish-t.css');
  assert.match(trip, /\.tpg-dock \{[^}]*bottom: 0;[^}]*padding: 0 [^;]*var\(--space-5\) \+ var\(--safe-bottom\)/);
  assert.match(trip, /\.tpg-reel\) \.bottom-nav-edge \{ display: none; \}/);
  assert.match(read('src/planner/days/AutoPlanBar.css'), /var\(--bottom-nav-h, 64px\) \+ var\(--dock-clear, 0px\)/);
});

test('the phone header\'s rules are gone; the header\'s tablet rules start at 1024 px', () => {
  assert.doesNotMatch(shell, /\.app-header \{ display: none; \}/);
  assert.doesNotMatch(v6, /@media \(max-width: 768px\) \{[^@]*\.app-header/);
  assert.doesNotMatch(v6, /@media \(min-width: 769px\) and \(max-width: 1279px\)/);
  assert.match(v6, /@media \(min-width: 1024px\) and \(max-width: 1279px\) \{\s*\.app-header \{/);
  // My trips, Friends and Account start at the top on a phone, not under 60 px of header.
  const acct = read('src/styles/69-v6-account.css');
  assert.match(acct, /\.account-panel\.account-panel \{ top: var\(--safe-top\); padding-top: 0; \}/);
  assert.doesNotMatch(acct, /top: calc\(60px/);
});

test('the face shows where the header does not', () => {
  assert.match(v6, /\.page-face \{ display: none; \}\s*@media \(max-width: 1023px\) \{\s*\.page-face \{ display: inline-flex;/);
  assert.match(v6, /\.page-face\.is-photo \{ top: calc\(var\(--safe-top\) \+ var\(--space-3\)\); \}/);
});

test('the keyboard and Ask follow the shell split; the dock stays inside a wizard step', () => {
  assert.match(read('src/hooks/useKeyboardOpen.js'), /matchMedia\('\(max-width: 1023px\) and \(pointer: coarse\)'\)/);
  // Explore's final round (K1): the chat keeps the room the keyboard leaves.
  assert.match(read('src/browse/ask/AskChat.jsx'), /const vv = window\.visualViewport;[\s\S]*?el\.style\.height = less \? `\$\{Math\.round\(vv\.height\)\}px` : '';/);
  assert.match(v6, /html\.kbd-open :is\(\.bottom-nav, \.bottom-nav-edge\) \{ display: none; \}/);
  // With no header below 1024 px the dock is the way out of a step with no Back.
  assert.doesNotMatch(v6, /guide-foot[^{]*\.bottom-nav \{ display: none; \}/);
});

test('on Home the header lies on the film only where there is a header', () => {
  const home = read('src/styles/61-v6-home.css');
  assert.match(home, /@media \(min-width: 1024px\) \{\s*:root\[data-home-film\] \.top-bar \{/);
  assert.match(home, /:root\[data-home-film\] \.hv-page \{ top: 0; \}/);
});
