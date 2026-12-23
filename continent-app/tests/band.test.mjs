// G12 (Explore top, decision.md APPROVED 2026-11-18): the band, its chips,
// the heart, the new glyphs, the removed filter doors and the frozen order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reorder } from '../src/browse/band/frozenOrder.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the band sits in the top bar on Explore and its layers, Settings mounted once', () => {
  const app = read('src/App.jsx');
  assert.match(app, /<ExploreBand head=\{appHeader\} places=\{activeTab === 'map'\}/);
  assert.doesNotMatch(app, /<SearchDock /);
  assert.equal(app.match(/<SettingsSheet \/>/g)?.length, 1);
});

// K1, Explore's final round (owner notes 90 to 100): the bar holds the search,
// the filter and, on a computer, the map. What Settings held lives on in the
// style sheet, the filter's months and Account.
test('the bar holds the search, the filter and, on a computer, the map', () => {
  const band = read('src/browse/band/ExploreBand.jsx');
  assert.match(band, /className=\{`xf-ask\$\{query \? ' has-words' : ''\}`\} aria-haspopup="dialog" aria-expanded=\{find\}/);
  assert.match(band, /\{listed && \(\s*<Pressable className=\{`xf-filter\$\{count \? ' is-on' : ''\}`\} data-filters-door/);
  assert.match(band, /\{wide && listed && \(\s*<Pressable className="xf-pill is-bar" \{\.\.\.mapDoor\}>/);
  assert.doesNotMatch(band, /toggleSettings/);
  const chips = read('src/browse/band/SummaryChips.jsx');
  assert.match(chips, /settingsSummary\(s\.model \?\? s, style, t/);
});

test('the style door is always the heart', () => {
  for (const f of ['src/components/dock/StyleDock.jsx']) {
    const s = read(f);
    assert.match(s, /<HeartIcon size=/, f);
    assert.doesNotMatch(s, /styleIcon\(/, f);
  }
});

test('the fader, the euro and six tab glyphs on one ground line', () => {
  const icons = read('src/components/HouseIcons.jsx');
  for (const k of ['fader', 'euro', 'places', 'trails', 'beaches', 'lakes', 'mountains', 'cycling']) {
    assert.match(icons, new RegExp(`\\n  ${k}: glyph\\('${k}'`), k);
  }
  assert.match(read('src/browse/ExploreCategories.jsx'), /shortKey: 'band\.peaks'/);
});

test('the filter pane and its doors left the top of Explore', () => {
  const tab = read('src/browse/ExploreTab.jsx');
  for (const re of [/<ExploreFilterRail/, /<PlacesFilterSheet/, /<ExploreQuickFilters/, /<PriceViewSwitch/, /strongToggle/, /<TripDock/]) {
    assert.doesNotMatch(tab, re);
  }
  assert.doesNotMatch(read('src/browse/explore/OverviewHero.jsx'), /allFilters|<TripDock|strongChip/);
  assert.match(tab, /useFrozenOrder\(isActive && \(settingsOpen \|\| styleOpen\), /);
});

test('the frozen order keeps known rows in place and new ones after', () => {
  const snap = new Map([['a', 0], ['b', 1], ['c', 2]]);
  const rows = [{ id: 'c' }, { id: 'x' }, { id: 'a' }, { id: 'b' }];
  assert.deepEqual(reorder(rows, snap).map((r) => r.id), ['a', 'b', 'c', 'x']);
  assert.equal(reorder(rows, null), rows);
});

// G12 round 2, m1: the phone fold resized its rows, so the top bar and the
// list's column moved with it (CLS 0.42 at 360 de over one scroll).
// K1, Explore's final round: the six kinds fold into a small row that hangs
// outside the bar's own box, so the list under it still never moves.
test('the folded row slides in with a transform; the list never moves', () => {
  const css = read('src/styles/99-explore-f.css');
  const row = css.match(/\.xf-minis\.is-folded \{([^}]*)\}/)[1];
  assert.match(row, /position: absolute;/);
  assert.match(row, /transform: translateY\(-14px\); pointer-events: none; visibility: hidden;/);
  assert.match(css, /\.explore-tab\.xf-tab, \.places-tab\.xf-tab \{[^}]*padding: var\(--filter-h\) 0 0;/);
  const band = read('src/browse/band/ExploreBand.jsx');
  assert.match(band, /<FrontMinis className="is-folded" current=\{kind\} onPick=\{pickKind\} hidden=\{!past && !map\} \/>/);
  assert.match(band, /setProperty\('--filter-h', `\$\{bar\.offsetHeight\}px`\)/);
});

// G12 judgement-9: the desktop tab row was overflow hidden (the phone rule),
// so its end fade hid a tab nobody could slide to; and the phone map's chip
// rows clipped their chips' shadows into a pale box on the map.
test('the tab row scrolls when over; the phone map rows keep their shadows whole', () => {
  const css = read('src/styles/80-band.css');
  assert.match(css, /\.xcats-line \.ui-tabs\.xcats-row \{[^}]*overflow-x: auto;[^}]*scrollbar-width: none;/);
  assert.match(css, /max-width: 799px\) \{\s*\.xcats-line \{ gap: var\(--space-3\); \}/);
  const map = read('src/styles/86-map-view.css');
  assert.match(map, /\.band\.is-map \.band-quick > \.xquick\.is-swipe \{\s*padding-block: var\(--space-2\) var\(--space-6\);\s*margin-block: calc\(var\(--space-2\) \* -1\) calc\(var\(--space-6\) \* -1\);\s*background: transparent;/);
  assert.match(map, /\.band\.is-map \.band-quick > \.xquick\.is-swipe \{ pointer-events: none; \}/);
});

// Owner 2026-11-21: an icon beside a word sits on the word's capitals, and
// the word's box keeps one line height (so no chip changes height).
test('every chip word is trimmed to its capitals and padded back to one line', () => {
  const css = read('src/styles/03-button.css');
  const block = css.match(/@supports \(text-box: trim-both cap alphabetic\) \{([\s\S]*?)\n\}/)[1];
  const [list] = block.split('{');
  // Judgement-10: Settings, the List/Map switch and the applied row's Clear
  // all joined the list (Together's door word left with the door, K1).
  for (const sel of ['.band-chip-text', '.band-filters-word', '.band-ask-word', '.band-settings-word', '.xquick-word', '.xap-text',
    '.xap-clear > .btn-label', '.seg-icon + .seg-word']) assert.ok(list.includes(sel), sel);
  assert.match(block, /^\s*text-box: trim-both cap alphabetic;\s*padding-block: calc\(\(1lh - 1cap\) \/ 2\);/m);
  // The tabs and the header nav only where the icon stands beside the word.
  assert.match(block, /@media \(min-width: 769px\) \{\s*\.xcats-tab-label \{\s*text-box: trim-both cap alphabetic;\s*padding-block: calc\(\(1lh - 1cap\) \/ 2\);/);
  assert.match(block, /@media \(min-width: 1280px\) \{\s*\.header-nav-label \{\s*text-box: trim-both cap alphabetic;\s*padding-block: calc\(\(1lh - 1cap\) \/ 2\);/);
  assert.match(read('src/components/ui/Segmented.jsx'), /<span className="seg-word">\{o\.label\}<\/span>/);
});
