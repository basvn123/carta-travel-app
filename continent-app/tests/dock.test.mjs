// G12 (explore polish, decision.md "Dock semantics"): the Trip dock's card
// and the style disc share one component and one store; the disc opens the
// Style Studio instead of a card (Style Studio, G12). A phone
// card is a real modal (aria-modal, focus trap, inert app, scrim), a desktop
// card a non-modal popover that closes on Escape, a press outside and focus
// leaving; reduced motion shows the end state. The browser half (Escape,
// focus, the trap) is scripts/verify_docks.mjs.
// Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true } });
test.after(() => vite.close());

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('only the Trip dock opens a card; close by id; focus is a one-shot', async () => {
  const s = await vite.ssrLoadModule('/src/components/dock/dockStore.js');
  let calls = 0;
  const off = s.subscribeDock(() => { calls += 1; });
  s.openDock('trip', { focus: 'from' });
  assert.deepEqual(s.getDock(), { open: 'trip', focus: 'from' });
  s.closeDock('style');
  assert.equal(s.getDock().open, 'trip', 'closing another id leaves the open one');
  s.clearDockFocus();
  assert.deepEqual(s.getDock(), { open: 'trip', focus: null });
  s.toggleDock('trip');
  assert.equal(s.getDock().open, null);
  // The style disc opens the Style Studio, never a dock card (G12).
  s.openDock('style');
  assert.equal(s.getDock().open, null, 'the style disc has no card');
  s.toggleDock('trip');
  s.closeDock();
  assert.equal(s.getDock().open, null, 'closeDock() closes whichever is open');
  off();
  assert.ok(calls >= 4);
});

async function render(desktop, open) {
  const [{ default: React }, server, i18n, dock, store] = await Promise.all([
    import('react'), import('react-dom/server'),
    vite.ssrLoadModule('/src/i18n/index.jsx'),
    vite.ssrLoadModule('/src/components/dock/Dock.jsx'),
    vite.ssrLoadModule('/src/components/dock/dockStore.js'),
  ]);
  const had = globalThis.window;
  globalThis.window = { matchMedia: () => ({ matches: desktop, addEventListener() {}, removeEventListener() {} }) };
  try {
    store.closeDock();
    if (open) store.openDock('trip');
    const el = React.createElement(i18n.I18nProvider || React.Fragment, null,
      React.createElement(dock.Dock, { id: 'trip', glyph: 'G', label: 'Trip settings: any time', heading: 'Trip', changed: true },
        React.createElement(dock.DockRowField, { index: 0, rowKey: 'when', label: 'When' }, 'x')));
    return server.renderToStaticMarkup(el);
  } finally {
    store.closeDock();
    if (had === undefined) delete globalThis.window; else globalThis.window = had;
  }
}

test('a phone card is modal, a desktop card is not', async () => {
  const phone = await render(false, true);
  assert.match(phone, /role="dialog" aria-modal="true"/);
  assert.match(phone, /class="dock-card dock-card--under-tabs is-modal is-open"/);
  const desk = await render(true, true);
  assert.match(desk, /role="dialog" aria-modal="false"/);
  assert.doesNotMatch(desk, /is-modal/);
});

test('the trigger names its card and says whether it is open', async () => {
  const closed = await render(true, false);
  assert.match(closed, /aria-haspopup="dialog" aria-expanded="false" aria-controls="[^"]+" aria-label="Trip settings: any time"/);
  assert.match(closed, /inert=""/, 'a closed card is out of the tab order');
  assert.match(closed, /class="dock-dot"/, 'the changed mark');
  const open = await render(true, true);
  assert.match(open, /aria-expanded="true"/);
  assert.match(open, /data-dock-row="when"/);
});

test('the dock CSS moves on tokens only and has a reduced-motion end state', () => {
  const css = readFileSync(new URL('../src/styles/89-dock.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.dock-card,\s*\.dock-card\.is-open \{ transform: none; \}/);
  assert.match(css, /transition-delay: calc\(min\(var\(--i, 0\), 8\) \* 24ms \+ 40ms\)/, 'rows arrive 24 ms apart, eight at most');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'no hex in the dock');
  for (const m of css.matchAll(/transition:[^;]+;/g)) {
    assert.doesNotMatch(m[0].replace(/0s|calc\([^)]*\)/g, ''), /\d+m?s\b|cubic-bezier/, m[0]);
  }
  // Phone: the card spans the full width of the screen.
  assert.match(css, /\.dock-card\.is-modal \{[^}]*left: 0;[^}]*right: 0;[^}]*width: 100%;/);
});

test('the dock binds Escape, outside press and focus out on desktop, and a trap on a phone', () => {
  const dock = src('components/dock/Dock.jsx');
  assert.match(dock, /useFocusTrap\(cardRef, close, \{ enabled: isOpen && modal/);
  assert.match(dock, /root\?\.setAttribute\('inert', ''\)/);
  assert.match(dock, /if \(e\.key !== 'Escape'\) return;/);
  assert.match(dock, /addEventListener\('pointerdown', onDown, true\)/);
  assert.match(dock, /onBlur=\{onBlur\}/);
});

test('the three new house glyphs exist', () => {
  const icons = src('components/HouseIcons.jsx');
  for (const k of ['tune', 'ret', 'bookmark']) assert.match(icons, new RegExp(`\\n  ${k}: glyph\\('${k}'`));
  assert.match(icons, /className="tune-plane"/);
  assert.match(icons, /className="tune-k1"/);
  assert.match(icons, /className="tune-k2"/);
});

// Steps 3 and 4: what each dock holds and where it sits (decision.md change 1).
test('the Trip dock is gone: Settings holds the trip (G12 Explore top)', async () => {
  const { existsSync } = await import('node:fs');
  assert.equal(existsSync(new URL('../src/components/dock/TripDock.jsx', import.meta.url)), false);
  for (const f of ['browse/explore/OverviewHero.jsx', 'browse/explore/ExploreToolbar.jsx', 'browse/ExploreTab.jsx', 'browse/DestinationsTab.jsx', 'App.jsx']) {
    assert.doesNotMatch(src(f), /TripDock/, f);
  }
  assert.doesNotMatch(src('App.jsx'), /<SettingsLine /, 'the header settings line left Explore and Destinations');
});

test('the style disc opens the Style Studio and stays off Plan and full pages', () => {
  // Style Studio (G12): the disc keeps its glyph, changed dot and hidden
  // rules, and a tap opens the studio's overview; it has no panel.
  const app = src('App.jsx');
  assert.match(app, /<StyleDock hidden=\{!\(place === 'explore' \|\| place === 'trips'\) \|\| !!selectedDest/);
  assert.match(app, /<StyleStudio onClose=\{\(\) => travelStyles\.setOpen\(false\)\} \/>/, 'the studio is the one style sheet');
  const dock = src('components/dock/StyleDock.jsx');
  assert.match(dock, /onActivate=\{\(\) => openStudio\(ts\)\}/);
  assert.match(dock, /changed=\{changed\}/);
  assert.doesNotMatch(dock, /rowKey=|DockRowField|editAll/, 'no inline editors left in the disc');
  assert.doesNotMatch(src('styles/89-dock.css'), /style-dock-|dock-card--corner/, 'the panel CSS is gone');
});

// G12, Explore top round 2 (owner: the disc "often disappears or appears
// higher"): two fixed slots above the bottom nav, the style disc bottom left
// and the phone's Map bottom right, the same 48 px, moved by nothing but the
// nav's height. No measuring code is left. The browser half (the slot never
// moves while scrolling, nothing covered at the list end) is
// scripts/verify_band.mjs.
test('the corners are two fixed slots that nothing measures or moves', () => {
  const css = src('styles/89-dock.css');
  assert.match(css, /--corner-size: var\(--tap-main\);/, '48 px');
  const slot = css.match(/\.corner-slot \{[^}]*\}/)[0];
  assert.match(slot, /position: fixed;/);
  assert.match(slot, /bottom: calc\(var\(--bottom-nav-h\) \+ var\(--corner-gap\)\);/);
  assert.match(slot, /transition: bottom var\(--dur-2\)/, 'follows the nav with a transition');
  assert.doesNotMatch(slot, /transform/);
  assert.match(css, /\.corner-slot--left \{ left: max\(var\(--space-4\), env\(safe-area-inset-left, 0px\)\); \}/);
  assert.match(css, /\.corner-slot--right \{ right: max\(var\(--space-4\), env\(safe-area-inset-right, 0px\)\); \}/);
  assert.doesNotMatch(css, /data-tucked|--disc-lift/, 'no tuck, no lift');
  // The scrollers end with room for a slot and scroll focus clear of it.
  assert.match(css, /\.explore-shell \.explore-tab,\s+\.places-tab \{\s+padding-bottom: var\(--corner-room\);\s+scroll-padding-bottom: var\(--corner-room\);/);
  const dock = src('components/dock/Dock.jsx');
  assert.doesNotMatch(dock, /discClear|useDiscClear|MutationObserver/);
  assert.match(dock, /anchor === 'corner' \? ' corner-slot corner-slot--left' : ''/);
  assert.throws(() => src('components/dock/discClear.js'), /ENOENT/, 'discClear.js is deleted');
  const map = src('components/dock/MapCorner.jsx');
  assert.match(map, /className="corner-slot corner-slot--right corner-map"/);
  // K1 (reel tabs v2): the corner carries the word Map, which is its name.
  assert.match(map, /<span className="corner-map-word">\{t\('nav\.map'\)\}<\/span>/);
  assert.match(map, /onFocus=\{onPrefetch\}/);
  // A desktop chooses the view in the tab row, so the Map corner is a phone's.
  assert.match(css, /@media \(min-width: 769px\) \{\s+\.corner-map \{ display: none; \}/);
});

// Judgement-8 (G12): the Explore foot bar only from 769 to 1023 px, 80 px,
// one ending; from 1024 px the disc floats again (the dock rule).
test('the Explore list ends on an 80 px foot bar from 769 to 1023 px only', () => {
  const css = src('styles/89-dock.css');
  const bar = css.match(/@media \(min-width: 769px\) and \(max-width: 1023px\) \{\s+html:not\(\.has-map-corner\) \.explore-shell \{[^}]*\}\s+html:not\(\.has-map-corner\) \.explore-shell \.explore-tab \{([^}]*)\}/);
  assert.ok(bar, 'scoped to 769 to 1023 px');
  assert.match(bar[0], /\.explore-shell \{ background: var\(--surface-page\); \}/, "the top band's ground");
  assert.match(bar[1], /margin-bottom: calc\(var\(--corner-size\) \+ var\(--corner-gap\) \+ var\(--space-2\)\);/, '48 + 24 + 8');
  assert.match(bar[1], /padding-bottom: 0;/, 'the footer ends on the hairline');
  assert.doesNotMatch(css, /@media \(min-width: 769px\) \{\s+html:not\(\.has-map-corner\) \.explore-shell \.explore-tab/, 'no band from 1024 px');
});

// Judge 1 (G12 round 2): at 360x640 the corners covered the phone search
// panel and its Filters and Ask ran under the nav.
test('the corners fade out while the phone search is open; the panel ends above the nav and the keyboard', () => {
  const css = src('styles/89-dock.css');
  assert.match(css, /html\.band-searching \.corner-slot,[^{]*\{ opacity: 0; visibility: hidden; \}/);
  assert.match(css, /opacity var\(--dur-1\) var\(--ease-out\), visibility var\(--dur-1\)/, 'a fade, not a jump');
  const band = src('browse/band/ExploreBand.jsx');
  assert.match(band, /root\.classList\.add\('band-searching'\)/);
  assert.match(band, /window\.visualViewport/);
  assert.match(band, /'--sp-kbd': `\$\{kbdInset\}px`/);
  const bandCss = src('styles/80-band.css');
  assert.match(bandCss, /bottom: calc\(var\(--bottom-nav-h\) \+ var\(--sp-kbd, 0px\)\);/);
  const sp = src('styles/82-search-panel.css');
  assert.match(sp, /\.sp\.is-phone \.sp-actions \{\s+position: sticky;[^}]*bottom: calc\(var\(--space-4\) \* -1\);/);
});
