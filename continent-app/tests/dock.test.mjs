// G12 (explore polish, decision.md "Dock semantics"): the style disc in the
// bottom-left corner opens the Style Studio. The Trip dock's card and the
// store of which dock was open went in K1's final pass (reel tabs v2): the
// Trip dock was retired in G12 and nothing rendered the card. The browser
// half (the disc opens the studio, Escape closes it and gives focus back;
// Settings from the band's chips, the Trip dock's new home) is
// scripts/verify_docks.mjs.
// Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true } });
test.after(() => vite.close());

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

async function render(props) {
  const [{ default: React }, server, dock] = await Promise.all([
    import('react'), import('react-dom/server'),
    vite.ssrLoadModule('/src/components/dock/Dock.jsx'),
  ]);
  return server.renderToStaticMarkup(React.createElement(dock.Dock, { glyph: 'G', label: 'Travel style: Slow, changed', ...props }));
}

test('the disc is one trigger in the left corner slot that opens a dialog elsewhere', async () => {
  const html = await render({ changed: true, className: 'style-dock tone-2', title: 'Slow', onActivate: () => {} });
  assert.match(html, /^<div class="dock dock--corner corner-slot corner-slot--left style-dock tone-2">/);
  assert.match(html, /class="[^"]*dock-trigger dock-trigger--corner corner-btn is-changed"/);
  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(html, /aria-label="Travel style: Slow, changed"/);
  assert.match(html, /title="Slow"/);
  assert.match(html, /class="dock-badge"/, 'the chevron badge');
  assert.match(html, /class="dock-dot"/, 'the changed mark');
  assert.doesNotMatch(html, /aria-expanded|aria-controls|role="dialog"|dock-card|dock-scrim/, 'it grows no card of its own');
  assert.doesNotMatch(await render({}), /dock-dot/, 'no mark when unchanged');
  assert.equal(await render({ hidden: true }), '', 'hidden renders nothing');
});

test('the card, its rows and the dock store are gone, with nothing left reading them', () => {
  assert.equal(existsSync(new URL('../src/components/dock/dockStore.js', import.meta.url)), false);
  const dock = src('components/dock/Dock.jsx');
  assert.doesNotMatch(dock, /DockRowButton|DockRowField|useDockBack|dockStore|createPortal|useFocusTrap/);
  assert.match(dock, /onClick=\{onActivate\}/);
  const css = src('styles/89-dock.css');
  assert.doesNotMatch(css, /\.dock-card|\.dock-row|\.dock-scrim|\.dock-head|\.dock-body|trip-dock|aria-expanded/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'no hex in the dock');
  for (const m of css.matchAll(/transition:[^;]+;/g)) {
    assert.doesNotMatch(m[0].replace(/0s|calc\([^)]*\)/g, ''), /\d+m?s\b|cubic-bezier/, m[0]);
  }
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
  // K1, trip overview: not on a trip opened from My trips (the Reizen layer).
  assert.match(app, /<StyleDock hidden=\{!\(place === 'explore' \|\| \(place === 'trips' && !inTripsLayer\)\) \|\| !!selectedDest/);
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
  // The scrollers end with room for a slot and scroll focus clear of it;
  // they run under the glass dock (owner 2026-12-10), so the dock's strip
  // is added.
  assert.match(css, /\.explore-shell \.explore-tab,\s+\.places-tab \{[^}]*padding-bottom: calc\(var\(--corner-room\) \+ var\(--bottom-nav-h\)\);\s+scroll-padding-bottom: calc\(var\(--corner-room\) \+ var\(--bottom-nav-h\)\);/);
  const dock = src('components/dock/Dock.jsx');
  assert.doesNotMatch(dock, /discClear|useDiscClear|MutationObserver/);
  assert.match(dock, /className=\{`dock dock--corner corner-slot corner-slot--left \$\{className\}`\.trim\(\)\}/);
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
