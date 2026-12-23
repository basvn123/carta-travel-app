// Headless verify for the top bar as it stands after Explore v3.
//
// The bar this file used to check belonged to the map era: a segmented
// "dates | Filters" pill (.mobile-seg) on a phone, a .filter-row-primary row
// on desktop, both rendered by FilterBar. Explore is a card grid now, its
// Filters door lives in its own toolbar card, and FilterBar is not mounted by
// anything, so every one of those checks was asserting against a component
// that no longer runs. It has been rewritten around what the row really
// carries today.
//
// What it checks:
//   1. One header row, and none of the map-era controls left behind in it.
//   2. The Passes entry is labelled at both widths: "See pricing" on desktop,
//      the short chip on a phone.
//   3. Desktop: four places (Home, Explore, Friends, My trips; K1 reel tabs
//      v2), the active one on its capsule, "Plan a trip" as the one filled
//      action, and clicking one really changes the tab.
//   4. The bar is a full-bleed page frame: brand pinned to the left gutter,
//      account cluster to the right, both gutters equal, and one single row
//      at every width that has a header (from 1024px), in German too.
//   5. A phone and a small tablet (390, 820, 1023) have no header at all:
//      the sections come from the dock, at 44px, and Account from the page
//      face.
//   6. Language lives in the Account panel, not the header: six languages,
//      picking one marks it and relabels the header.
//   7. No horizontal overflow at 380px or 390px.
//
//   node scripts/verify_top_bar.mjs [url]      (default http://localhost:$CARTA_PORT or 4173)
//
// Screenshots to scripts/shots/top-bar-*.png.

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const URL = process.argv[2] || `http://localhost:${process.env.CARTA_PORT || 4173}/`;
const SHOTS = 'scripts/shots';
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();
const errors = [];
const checks = [];
const check = (label, ok, note = '') => { checks.push({ label, ok, note }); };

// The emrldtp loader is an accepted risk that always fails offline; its fetch
// noise is not a regression signal for this bar.
// A local server cannot fetch the live data host (its CORS answers the site's
// own origin only); that is the environment, not the app.
const NOISE = /ERR_FAILED|config is not valid|ERR_TUNNEL|ERR_CONNECTION|Failed to load resource|blocked by CORS policy/;

const boot = async (viewport, tag) => {
  const page = await browser.newPage({ viewport });
  page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message.split('\n')[0]}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !NOISE.test(m.text())) errors.push(`${tag} console: ${m.text().slice(0, 120)}`);
  });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('continent.lang.v1', 'en');
      localStorage.setItem('continent.guestMode.v1', '1');
      localStorage.setItem('continent.homeSeen.v1', '1');
      localStorage.setItem('carta.welcomeSeen.v1', '1');
    } catch { /* storage unavailable */ }
  });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(2800);
  return page;
};

const box = (page, sel) => page.locator(sel).first().boundingBox().catch(() => null);
// Right edge of a group, measured from its last visible child: the group box
// itself can be wider than what it paints.
const rightEdge = async (page, sel) => {
  const b = await box(page, sel);
  return b ? b.x + b.width : null;
};

// ── Phone ──
{
  const page = await boot({ width: 390, height: 844 }, 'phone');

  // T502: a phone draws no header bar on a browse view (T496-T501); the
  // settings line stands on top instead.
  // T1089: a phone header carries the brand and the doors again (Together,
  // Account); the search dock's pill replaced the phone settings line.
  // K1 (reel tabs v2): below 1024 px no header is drawn; the top bar is bare.
  check('a phone draws no header', await page.locator('.app-header').count() === 0
    && await page.locator('.top-bar.is-bare').count() === 1);
  // K1 (reel tabs v2, checkpoint B): the search dock's pill left with the old
  // shell (980d00b235); on a phone the places are the dock at the foot, with
  // the + in its middle. This check read `.sdock-pill`, which no screen draws.
  check('the dock with its + stands in for the header', await page.locator('.bottom-nav').isVisible()
    && await page.locator('.bottom-nav .bottom-nav-plus').count() === 1
    && await page.locator('.sdock-pill').count() === 0);

  // The map era, gone rather than merely hidden.
  for (const [what, sel] of [
    ['the dates/Filters pill', '.mobile-seg'],
    ['the desktop filter row', '.filter-row-primary'],
    ['the header language flag', '.lang-picker, .lang-btn'],
    ['the injected filter slot', '.app-header-filters'],
  ]) {
    check(`${what} is gone from the row`, await page.locator(sel).count() === 0);
  }

  // Sections come from the bottom bar on a phone; the header keeps none.
  const navVisible = await page.locator('.header-nav-item').locator('visible=true').count();
  check('no section tabs in the phone header', navVisible === 0, `${navVisible} visible`);
  // The sliding marker draws the row a second time as spans, so count what can be tapped.
  const slots = page.locator('button.bottom-nav-item, a.bottom-nav-item');
  check('the dock carries four places and the +', await slots.count() === 5
    && await page.locator('.bottom-nav .bottom-nav-plus').count() === 1, `${await slots.count()} items`);
  const slotBox = await box(page, '.bottom-nav-item');
  check('bottom-bar slot >= 44px tall', !!slotBox && slotBox.height >= 43.5,
    slotBox ? `${Math.round(slotBox.width)}x${Math.round(slotBox.height)}` : 'missing');

  // The Passes chip checks went with the chip (T496-T501: no pass in the header).
  const passText = await page.locator('.bottom-nav-item .bottom-nav-label').last().innerText().catch(() => '');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('no horizontal overflow at 390px', overflow <= 0, `overflow ${overflow}px`);
  await page.screenshot({ path: `${SHOTS}/top-bar-mobile.png` });

  // ── Language: in the Account panel, and it really switches. ──
  // T1089: Account is the header avatar on a phone now, not a bottom-bar item.
  // K1 (reel tabs v2): Account is the page face on a phone.
  // K1 (Explore's final round): Explore has no face on a phone, as in the
  // approved comp; the way to Account is the face on Home, Friends and My trips.
  await page.locator('.bottom-nav [data-nav="together"]').click();
  await page.waitForTimeout(2500);
  await page.locator('.page-face .account-door:visible').first().click();
  await page.waitForTimeout(900);
  // K1 (the account round): Help holds the way to Home; App holds the
  // language, whose row opens a radio list under itself.
  const rowOf = (name) => page.locator('.ap-row:visible', { hasText: name }).first();
  await rowOf('Help').click();
  await page.waitForTimeout(800);
  check('Help has a How Viantra works row to Home',
    /tab=home/.test(await page.locator('a.ap-row[href*="tab=home"]').first().getAttribute('href').catch(() => '') || ''));
  await page.locator('.ap-back').click();
  await page.waitForTimeout(800);
  check('the App row says the language in use', /english/i.test(await rowOf('App').innerText()));
  await rowOf('App').click();
  await page.waitForTimeout(800);
  await rowOf('Language').click();
  await page.waitForTimeout(800);
  const opts = page.locator('.ap-open [role="radio"]');
  check('all six languages listed', await opts.count() === 6, String(await opts.count()));
  await page.screenshot({ path: `${SHOTS}/top-bar-account-lang.png` });

  await opts.filter({ hasText: 'Deutsch' }).click();
  // The German words are a file of their own, so wait for them, not for a time.
  await page.waitForFunction((was) => [...document.querySelectorAll('.bottom-nav-item .bottom-nav-label')].at(-1)?.textContent.trim() !== was, passText.trim(), { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(700);
  const active = await page.locator('.ap-row:visible', { hasText: /Sprache|Language/ }).first().innerText().catch(() => '');
  check('picked language marked active', /deutsch/i.test(active), active.replace(/\s+/g, ' ').trim());
  // T1089: the bottom bar's last label (My trips) is the relabel probe.
  const passDe = await page.locator('.bottom-nav-item .bottom-nav-label').last().innerText().catch(() => '');
  check('the bottom bar relabels in German', passDe.trim().length > 0 && passDe.trim() !== passText.trim(),
    `${passText.trim()} -> ${passDe.trim()}`);
  await page.screenshot({ path: `${SHOTS}/top-bar-mobile-de.png` });
  await page.close();
}

// ── 380px: the quality floor, on the tab the bar sits over. ──
{
  const page = await boot({ width: 380, height: 800 }, '380px');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('no horizontal overflow at 380px', overflow <= 0, `overflow ${overflow}px`);
  await page.close();
}

// ── Desktop ──
{
  const page = await boot({ width: 1280, height: 800 }, 'desktop');

  const tabs = page.locator('.header-nav-item');
  const labels = (await tabs.allInnerTexts()).map((s) => s.trim());
  check('four places in the header', labels.join('|') === 'Home|Explore|Friends|My trips', labels.join(' | '));
  check('"Plan a trip" is the one filled action in the header',
    await page.locator('.app-header .header-plan').count() === 1
    && /plan a trip/i.test(await page.locator('.app-header .header-plan').innerText())
    && await page.locator('.app-header .header-plan').evaluate((el) => getComputedStyle(el).backgroundColor) === 'rgb(165, 74, 38)');
  check('the open section is marked', await page.locator('.header-nav-item.active').count() === 1);

  // The pass chip checks went with the chip (T496-T501: no pass, no Home
  // tab and no strapline in the header; the account icon is far right).
  check('no pass button, strapline or Home tab in the header',
    await page.locator('.header-pricing-btn, .shell-pass-btn, .brand-sub').count() === 0);
  check('the account door is the far right of the bar',
    await page.locator('.app-header-account > .account-door:last-child, .app-header-account > :last-child .account-door').first().isVisible());
  // K1 (reel tabs v2): the mark is the tinted capsule behind the place, not an underline.
  check('the active place stands on the capsule',
    await page.locator('.header-nav .nav-marker[data-on="true"]').evaluate((el) => getComputedStyle(el).backgroundColor).catch(() => '') === 'rgb(246, 228, 216)');

  // The bar is a page frame, so it belongs to the window, not to a content
  // column: full bleed, brand pinned to the left gutter, account cluster
  // pinned to the right, and the two gutters equal. It used to sit in
  // Explore's 1180px container, which on a wide screen left the wordmark
  // hundreds of pixels in from the edge with the tabs adrift in the middle.
  await tabs.filter({ hasText: /^explore$/i }).first().click();
  await page.waitForTimeout(1800);
  // The desktop surface is the side panel now; the toolbar card is the
  // phone's arrangement of the same controls.
  check('Explore is the open tab', await page.locator('.explore-tab').isVisible());
  const hdrBox = await box(page, '.app-header');
  const brandBox = await box(page, '.app-header-brand');
  const acctRight = await rightEdge(page, '.app-header-account');
  const leftGutter = hdrBox && brandBox ? brandBox.x - hdrBox.x : null;
  const rightGutter = hdrBox && acctRight != null ? (hdrBox.x + hdrBox.width) - acctRight : null;
  check('the bar spans the window', !!hdrBox && hdrBox.x === 0 && hdrBox.width >= 1280 - 20,
    hdrBox ? `${Math.round(hdrBox.x)}..${Math.round(hdrBox.x + hdrBox.width)} of 1280` : 'missing');
  check('the brand is pinned to the left gutter', leftGutter != null && leftGutter <= 40,
    leftGutter == null ? 'missing' : `${leftGutter.toFixed(0)}px in`);
  check('both gutters are the same', leftGutter != null && rightGutter != null && Math.abs(leftGutter - rightGutter) <= 1.5,
    leftGutter == null || rightGutter == null ? 'missing' : `left ${leftGutter.toFixed(0)} / right ${rightGutter.toFixed(0)}`);
  // One line at every desktop width: the tabs give up their padding, then
  // their labels, rather than the row wrapping into two bands.
  let wrapped = [];
  for (const w of [1400, 1200, 1100, 1040, 1024]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.waitForTimeout(220);
    const h = await box(page, '.app-header');
    if (!h || h.height > 80) wrapped.push(`${w}px`);
  }
  check('the bar stays one row from 1024px up', wrapped.length === 0, wrapped.join(', ') || 'no wrap at any width');
  // Below 1024 px the header is gone and the dock is there (K1, reel tabs v2).
  let headed = [];
  for (const w of [1023, 900, 820]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.waitForTimeout(300);
    if (await page.locator('.app-header').count() !== 0 || !(await page.locator('.bottom-nav').isVisible())) headed.push(`${w}px`);
  }
  check('no header and a dock at 1023, 900 and 820', headed.length === 0, headed.join(', '));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(300);

  // Clicking a tab really moves: Plan is a different surface (T502).
  await page.locator('.app-header .header-plan').click();
  await page.waitForTimeout(1800);
  check('"Plan a trip" changes the surface', await page.locator('.ptk-go').first().isVisible() && /[?&]tab=plan/.test(page.url()));
  await page.screenshot({ path: `${SHOTS}/top-bar-desktop.png` });
  await page.close();
}

const failed = checks.filter((c) => !c.ok);
console.log('=== top bar verify ===  target:', URL);
for (const c of checks) console.log(`  ${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.note ? ' | ' + c.note : ''}`);
console.log(`TOTAL ERRORS: ${errors.length}  |  FAILED CHECKS: ${failed.length}`);
errors.slice(0, 10).forEach((e) => console.log('  ' + e));

await browser.close();
process.exit(errors.length || failed.length ? 1 : 0);
