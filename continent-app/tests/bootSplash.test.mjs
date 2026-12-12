// G5, K1: the opening screen, "De poort" (HANDBOOK "Opening screen"). The
// splash is static markup in index.html run by src/lib/bootSplash.js; these
// pin the parts that break quietly: the prerender's root, the CSP, the
// colours, the launch images matching the first frame, the words and when the
// gate opens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  openDelay, isRecent, coverScale, NAME_MS, RECENT_MS, SPLASH_OFF, PANE_AT,
} from '../src/lib/bootSplash.js';
import { GROUND, MARK, MARK_PT, MARK_Y } from '../scripts/make_splash.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles/06-boot-splash.css', import.meta.url), 'utf8');
const tokens = readFileSync(new URL('../src/styles/01-tokens.css', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
const token = (name) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(tokens)?.[1].toLowerCase();

const splashBlock = () => {
  const start = html.indexOf('<div id="boot-splash"');
  return html.slice(start, html.indexOf('<script', start));
};

test('the opening is on', () => {
  assert.equal(SPLASH_OFF, false);
});

test('the prerender still finds an empty root, and the splash sits after it', () => {
  const root = html.indexOf('<div id="root"></div>');
  const splash = html.indexOf('<div id="boot-splash"');
  assert.ok(root > 0, 'prerenderShell.spliceShell needs <div id="root"></div> exactly');
  assert.ok(splash > root, 'the splash is a sibling after #root, so the CSS can hide it on a prerendered page');
});

test('the splash markup carries no inline style (the CSP allows none) and the old name is gone', () => {
  const block = splashBlock();
  assert.doesNotMatch(block, /\sstyle=/);
  assert.doesNotMatch(block, /Carta/);
  assert.match(block, /<span class="sr-only">Viantra<\/span>/, 'a screen reader hears the name');
  for (const part of ['boot-pane-t', 'boot-pane-b', 'boot-pane-l', 'boot-pane-r', 'boot-frame', 'boot-mark', 'boot-wordmark', 'data-boot="slow"']) {
    assert.ok(block.includes(part), `splash has ${part}`);
  }
});

test('the browser bar starts terracotta and goes back to the stone ground', () => {
  const meta = /<meta name="theme-color" content="(#[0-9a-f]{6})" data-app="(#[0-9a-f]{6})"/i.exec(html);
  assert.ok(meta, 'theme-color meta with data-app');
  assert.equal(meta[1].toLowerCase(), token('brand-mark'));
  assert.equal(meta[2].toLowerCase(), token('neutral-50'));
});

test('the launch images and the manifest match the first frame', () => {
  // iOS shows the PNG, Android paints background_color: both must be the splash's own ground.
  assert.equal(GROUND, token('brand-mark'));
  assert.equal(MARK, token('brand-cream'));
  assert.equal(manifest.background_color.toLowerCase(), token('brand-mark'));
  assert.equal(manifest.theme_color.toLowerCase(), token('brand-mark'));
  // The mark's size and height on a phone in the CSS are the ones the PNGs are drawn with.
  assert.match(css, new RegExp(`--boot-aw:\\s*${MARK_PT}px`), 'phone mark width');
  assert.match(css, new RegExp(`--boot-my:\\s*${Math.round(MARK_Y * 100)}%`), 'phone mark height');
});

test('the panes rest where the open moves them from, inside the frame and clear of the mark', () => {
  // CSS places each pane's inner edge at a fraction of the mark width from its centre; the JS moves it from PANE_AT.
  const frac = (re) => Number(re.exec(css)?.[1]);
  assert.equal(frac(/\.boot-pane-t[^}]*var\(--boot-my\) - var\(--boot-aw\) \* ([0-9.]+)/), (256 - PANE_AT.t) / 320);
  assert.equal(frac(/\.boot-pane-b[^}]*var\(--boot-my\) \+ var\(--boot-aw\) \* ([0-9.]+)/), (PANE_AT.b - 256) / 320);
  assert.equal(frac(/\.boot-pane-l[^}]*50% - var\(--boot-aw\) \* ([0-9.]+)/), (256 - PANE_AT.l) / 320);
  assert.equal(frac(/\.boot-pane-r[^}]*50% - var\(--boot-aw\) \* ([0-9.]+)/), (PANE_AT.r - 256) / 320);
  // Inside the frame's box (16 -16 496 528), outside the mark (96 64 416 448).
  assert.ok(PANE_AT.t > -16 && PANE_AT.t < 64 && PANE_AT.b > 448 && PANE_AT.b < 528);
  assert.ok(PANE_AT.l > 16 && PANE_AT.l < 96 && PANE_AT.r > 416 && PANE_AT.r < 496);
});

test('the in-app logo tile is the Gate V of the favicon, not the old blaze', () => {
  // The error screen the gate can open onto and the Costs summary draw Logo.jsx.
  const logo = readFileSync(new URL('../src/components/Logo.jsx', import.meta.url), 'utf8');
  const favicon = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  assert.match(logo, /'M6 28V15A10 10 0 0 1 26 15V28Z M10 28L15 17H17L22 28Z'/, 'Gate V in the 32 box');
  assert.match(favicon, /d="M3 14V7\.5A5 5 0 0 1 13 7\.5V14Z M5 14L7\.5 8\.5H8\.5L11 14Z"/, 'the favicon it doubles');
  assert.match(logo, /fill="var\(--brand-mark\)"/);
  assert.match(logo, /fill="var\(--brand-cream\)"/);
  assert.doesNotMatch(logo, /var\(--action\)|var\(--surface\)/, 'no blaze paint stripe or halo');
});

test('the PDFs and the share receipt sign with the same Gate V tile', async () => {
  const pdf = readFileSync(new URL('../src/lib/pdfKit.js', import.meta.url), 'utf8');
  const fn = (name) => {
    const i = pdf.indexOf(`const ${name} = (`);
    assert.ok(i > 0, `pdfKit has ${name}`);
    return pdf.slice(i, pdf.indexOf('\n  };', i));
  };
  for (const part of ['wordmark', 'footer']) {
    assert.match(fn(part), /logoTile\(/, `the PDF ${part} draws the logo tile`);
    assert.doesNotMatch(fn(part), /blaze\(/, `the PDF ${part} no longer draws the blaze`);
  }
  // The print fallbacks (no DOM) come from the token mirror, which design-lint checks against 01-tokens.css.
  assert.match(pdf, /'--brand-mark': TOKEN_COLOURS\['--brand-mark'\]/);
  assert.match(pdf, /'--brand-cream': TOKEN_COLOURS\['--brand-cream'\]/);
  const { TOKEN_COLOURS } = await import('../src/map/tokenColors.js');
  assert.equal(TOKEN_COLOURS['--brand-mark'], token('brand-mark'));
  assert.equal(TOKEN_COLOURS['--brand-cream'], token('brand-cream'));

  const receipt = readFileSync(new URL('../src/lib/share/receipt.js', import.meta.url), 'utf8');
  assert.doesNotMatch(receipt, /blazeOps/);
  const { logoTileOps, GATE_ARCH_16, GATE_V_16 } = await import('../src/lib/share/receipt.js');
  const favicon = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  assert.ok(favicon.includes(GATE_ARCH_16) && favicon.includes(GATE_V_16), 'the receipt tile is the favicon');
  const ops = logoTileOps(10, 20, 32);
  assert.deepEqual(ops.map((o) => o.fill), ['brand-mark', 'brand-cream', 'brand-mark']);
  assert.ok(ops.slice(1).every((o) => o.scale === 2 && o.tx === 10 && o.ty === 20));
  // The year card (My trips): its export and its preview sign with the Gate V, not the old plate and stripe.
  const recap = readFileSync(new URL('../src/auth/mytrips/YearRecap.jsx', import.meta.url), 'utf8');
  const studio = readFileSync(new URL('../src/auth/mytrips/YearStudio.jsx', import.meta.url), 'utf8');
  const atlas = readFileSync(new URL('../src/styles/72-atlas.css', import.meta.url), 'utf8');
  assert.match(recap, /new Path2D\(`\$\{GATE_ARCH_16\} \$\{GATE_V_16\}`\), 'evenodd'\)/);
  assert.doesNotMatch(recap, /fillRect\(18, y \+ 4\.5/, 'no stripe on the export');
  assert.match(studio, /fillRule="evenodd" d=\{`\$\{GATE_ARCH_16\} \$\{GATE_V_16\}`\}/);
  assert.doesNotMatch(atlas, /\.atlas-yc3-mk i\b/, 'no plate in the preview');
  assert.match(atlas, /\.atlas-yc3 \.atlas-yc3-mk svg \{[^}]*width: 8\.5px/);
  const { SHARE_TOKENS } = await import('../src/lib/share/draw.js');
  assert.ok(SHARE_TOKENS.includes('brand-mark') && SHARE_TOKENS.includes('brand-cream'));
});

test('the slow line exists in all six languages, without dashes', () => {
  for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
    const src = readFileSync(new URL(`../src/i18n/${lang}.js`, import.meta.url), 'utf8');
    const m = /'shell\.slowLoad':\s*'([^']+)'/.exec(src);
    assert.ok(m, `${lang}: shell.slowLoad`);
    assert.doesNotMatch(m[1], /[–—]/, `${lang}: no en or em dash`);
  }
});

test('the name is seen on a first open, never waited for otherwise', () => {
  const first = { shownAt: 100, recent: false, skip: false, automated: false };
  // First open: wait for what is left of the name's dwell.
  assert.equal(openDelay({ ...first, now: 400 }), NAME_MS - 300);
  // The dwell is over: open at once.
  assert.equal(openDelay({ ...first, now: 5000 }), 0);
  // A recent open, a tap, or a test browser: never wait for the name.
  assert.equal(openDelay({ ...first, now: 400, recent: true }), 0);
  assert.equal(openDelay({ ...first, now: 400, skip: true }), 0);
  assert.equal(openDelay({ ...first, now: 400, automated: true }), 0);
  // Never longer than the dwell itself, whatever the clocks say.
  assert.ok(openDelay({ ...first, now: 0, shownAt: 9000 }) <= NAME_MS);
});

test('an open counts as recent for half an hour, and junk never does', () => {
  const now = 10 * RECENT_MS;
  assert.equal(isRecent(String(now - 60_000), now), true);
  assert.equal(isRecent(String(now - RECENT_MS - 1), now), false);
  assert.equal(isRecent(null, now), false);
  assert.equal(isRecent('nonsense', now), false);
  assert.equal(isRecent(String(now + 5000), now), false, 'a clock set back is not recent');
});

test('the gate always grows far enough to clear every screen, and no further than it must', () => {
  const screens = [[390, 844, 96], [360, 640, 96], [820, 1180, 144], [1180, 820, 127], [1440, 900, 140], [844, 390, 72]];
  for (const [W, H, aw] of screens) {
    const s = aw / 320;
    const ox = W / 2;
    const cy = H * 0.42;
    const oy = cy + (150 - 256) * s;
    const k = coverScale({ W, H, aw, ox, oy });
    assert.ok(Number.isFinite(k) && k > 2, `${W}x${H}: k ${k}`);
    assert.ok(k < 160, `${W}x${H}: k ${k} under the cap, so the window really covers`);
  }
  // A bigger screen with the same mark needs a bigger zoom.
  const at = (W, H) => coverScale({ W, H, aw: 96, ox: W / 2, oy: H * 0.42 - 106 * 0.3 });
  assert.ok(at(1440, 900) > at(390, 844));
});
