// K1, Plan round 1 (comp v5, owner notes 73 to 76): the ticket, the style fan
// and Snel starten option B on Plan home. Pure helpers, source contracts and
// the words in six languages.
// Run: node --test tests/planTicket.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fitSize } from '../src/planner/flow/home/fitText.js';
import { coverOf } from '../src/browse/styles/studioSteps.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('fitSize: a long place shrinks to fit, then wraps at the floor, never cut', () => {
  assert.deepEqual(fitSize(100, 140, 30, 18), { size: 30, wrap: false });
  assert.deepEqual(fitSize(280, 140, 30, 18), { size: 18, wrap: true });
  assert.deepEqual(fitSize(200, 140, 30, 18), { size: 21, wrap: false });
  assert.deepEqual(fitSize(0, 140, 30, 18), { size: 30, wrap: false });
});

test('the Stijl row wears one cover per style: its party, else its tone, and a ground of its own for each', () => {
  assert.equal(coverOf({ who: { adults: 1 } }), 'solo');
  assert.equal(coverOf({ who: { adults: 2 } }), 'couple');
  assert.equal(coverOf({ who: { adults: 2, kids: 1 } }), 'family');
  assert.equal(coverOf({ who: { adults: 4 } }), 'friends');
  assert.equal(coverOf({ who: { kind: 'group' } }), 'group');
  assert.equal(coverOf({ tone: 'sea' }), 'family');
  // The ground comes with the cover (99-explore-base.css), so every screen wears the same one.
  const base = read('src/styles/99-explore-base.css');
  for (const k of ['solo', 'couple', 'family', 'friends', 'group']) assert.ok(base.includes(`.xs-${k} { --c1: var(--x-${k}-a);`), k);
  assert.ok(read('src/browse/styles/StyleCover.jsx').includes('className={`scv xs-${k}'));
});

test('the ticket: Van, Naar, Stijl and the stub, each a door only with its callback', () => {
  const src = read('src/planner/flow/home/Ticket.jsx');
  for (const k of ['pf.tk.from', 'pf.tk.to', 'pf.tk.where', 'pf.tk.pick', 'pf.tk.style']) assert.match(src, new RegExp(`t\\('${k.replace(/\./g, '\\.')}'\\)`));
  assert.match(src, /if \(!onClick\) return <span/, 'a part without a callback is words, not a button');
  assert.match(src, /\{onGo && \(/, 'no onGo, no stub (the Tell step)');
  assert.match(src, /styleName != null && \(/);
  assert.doesNotMatch(src, /pf\.tk\.typeOrPick/, 'round 1b: an empty Naar says only "Waar?"');
  assert.match(src, /styleName \|\| t\('pf\.tk\.stylePick'\)/, 'no style yet asks for one');
  assert.match(src, /import '\.\.\/\.\.\/\.\.\/styles\/99-polish-p\.css';/, 'the ticket brings its own CSS');
});

test('the style stack: a pick is the Studio\'s own switch, the foot opens the Studio after the sheet has gone', () => {
  const src = read('src/planner/flow/home/StyleStack.jsx');
  // K1 Plan round 2 (lane F): on a question the pick is for this trip (onPick); on Plan home the Studio's own switch.
  assert.match(src, /if \(onPick\) onPick\(s\.id\); else ts\.switchTo\(s\.id\); \} close\(\);/);
  assert.match(src, /close\(\(\) => ts\.setOpen\(\{ view: 'create' \}\)\)/, 'a new style opens the Studio once the sheet is gone');
  assert.match(src, /close\(\(\) => openStudio\(ts\)\)/);
  assert.match(src, /list\.length < MAX_STYLES/, 'no new style when the list is full');
  assert.match(src, /useFocusTrap\(panelRef/, 'focus stays in the sheet; Escape closes it');
  assert.match(src, /role="dialog" aria-modal="true"/);
  assert.match(src, /styleSummary\(t, s\)/, 'each card says what sets it apart');
  assert.match(src, /GroupStyleHost/, 'a group style opens its page, as on Reisstijlen');
  assert.match(src, /prefersReducedMotion\(\)/, 'reduced motion: the list stands open');
  const home = read('src/planner/flow/PlanHome.jsx');
  assert.match(home, /onStyle=\{ts \? \(\) => \(ts\.list\?\.length \? setStackOpen\(true\) : openStudio\(ts\)\) : null\}/, 'no styles yet: the Studio makes the first');
  assert.doesNotMatch(home, /usePullStretch/, 'the page does not bounce, so nothing stretches (note 86)');
  assert.doesNotMatch(home, /<StyleTab/, 'the Stijl row replaces the edge tab on Plan home');
});

test('Snel starten: four fixed clay tiles, Verras me wide over a row that shares its width, no hole, no photo', () => {
  const src = read('src/planner/flow/home/QuickTiles.jsx');
  assert.match(src, /style=\{\{ '--pq-n': small\.length \}\}/);
  assert.match(src, /\]\.filter\(Boolean\);/);
  for (const k of ['dice', 'table', 'cards', 'trunk']) assert.match(src, new RegExp(`assets/clay/${k}\\.webp`));
  assert.doesNotMatch(src, /HeroImage|setInterval/, 'the same pictures for every traveller, no cross-fade (note 86)');
  const css = read('src/styles/99-polish-p.css');
  assert.match(css, /grid-template-columns: repeat\(var\(--pq-n, 3\), minmax\(0, 1fr\)\);/);
  assert.match(css, /\.pq-item\.is-wide \{ grid-column: 1 \/ -1; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(css.replace(/:root \{[\s\S]*?\n\}/, ''), /#[0-9a-f]{3,8}\b|var\(--surface\)[;,) ]/i, 'no hex and no paper white outside :root');
});

test('every new string stands in six languages, without a dash', () => {
  const keys = ['pf.tk.from', 'pf.tk.to', 'pf.tk.where', 'pf.tk.pick', 'pf.tk.style',
    'pf.fan.title', 'pf.fan.new', 'pf.fan.studio', 'pf.fan.close', 'pf.kind.nowDay', 'pf.kind.nowDayOnly'];
  for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
    const src = read(`src/i18n/${lang}.js`);
    for (const key of keys) {
      const v = new RegExp(`^  "${key.replace(/\./g, '\\.')}": "(.*)",\\r?$`, 'm').exec(src)?.[1];
      assert.ok(v, `${lang} ${key}`);
      assert.doesNotMatch(v, /[–—·]/, `${lang} ${key}`);
    }
    assert.match(src, /"pf\.kind\.nowDay": "[^"]*\{name\}[^"]*\{day\}[^"]*\{days\}/, `${lang} keeps {name}, {day}, {days}`);
  }
});
