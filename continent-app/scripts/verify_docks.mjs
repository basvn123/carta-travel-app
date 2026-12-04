// G12 (explore polish, decision.md steps 3 and 4): the style disc in the
// bottom-left corner, and the trip the retired Trip dock held, in a browser.
// The Trip dock (a pill under the category tabs with style, from, when and
// prices rows) went in G12, Explore top: those rows live in the band's chips
// and Settings now, so this script checks them there (K1 reel tabs v2, final
// pass, when the dock's card code left). The disc and the style chip open
// the Style Studio; the disc grows no card.
//
//   node scripts/verify_docks.mjs      (a server at CARTA_PORT, default 5182)
//
// At 390 and 1440: the chips carry the old rows (style, start, when, and
// prices), the start chip opens Settings at its step (a sheet the width of a
// phone screen, inside the screen on a desktop), Back steps to the overview,
// Escape closes it and gives focus back to the chip; the style chip and the
// disc open the studio (full width on a phone, at most 560 px wide on a
// desktop), Escape closes it and gives focus back; nothing scrolls sideways;
// the chips show on Destinations; the disc is absent on Plan. Supabase is
// answered locally (signed out).
// Shots go to SHOTS_DIR when it is set: shot-dock-{settings,style}-{width}.png.
import { chromium } from 'playwright';
import path from 'node:path';
import { mirrorData } from './lib/dataMirror.mjs';

const PORT = Number(process.env.CARTA_PORT) || 5182;
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS_DIR || '';

const checks = [];
const check = (label, ok, note = '') => checks.push({ label, ok: !!ok, note });

const browser = await chromium.launch();

async function noOverflow(page) {
  return page.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth);
}

async function run(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await mirrorData(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
  await page.route(/supabase\.co\//, (r) => {
    const url = r.request().url();
    if (/\/auth\/v1\/user/.test(url)) return r.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"no session"}' });
    return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('continent.lang.v1', 'en');
      localStorage.setItem('continent.guestMode.v1', '1');
      localStorage.setItem('continent.homeSeen.v1', '1');
      localStorage.setItem('carta.welcomeSeen.v1', '1');
    } catch { /* storage unavailable */ }
  });
  await page.goto(BASE + '?tab=map', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('.app', { timeout: 60000 });
  const startChip = page.locator('.band .band-chip[data-band-step="start"]:visible').first();
  const chipsShown = await startChip.waitFor({ state: 'visible', timeout: 60000 }).then(() => true).catch(() => false);
  check(`${width}: the band's chips on the Explore overview`, chipsShown);
  const styleBtn = page.locator('.dock--corner .dock-trigger');
  check(`${width}: style disc on Explore`, await styleBtn.isVisible().catch(() => false));
  check(`${width}: no sideways scroll, nothing open`, await noOverflow(page));
  if (!chipsShown) { await page.close(); return; }
  await page.waitForTimeout(800);

  // The Trip dock's four rows, now the chips (style, start, when, prices;
  // the way sits among them).
  const steps = await page.locator('.band .band-chip[data-band-step]:visible').evaluateAll((els) => [...new Set(els.map((e) => e.dataset.bandStep))]);
  check(`${width}: the chips are style, start, when (and the way, prices)`,
    steps.slice(0, 3).join() === 'style,start,when' && steps.includes('prices') && steps.every((s) => ['style', 'start', 'when', 'way', 'prices'].includes(s)), steps.join());

  // The start chip opens Settings at its step (the Trip dock's From row).
  const settings = page.locator('.set[role="dialog"], .set.set-dock');
  await startChip.click();
  check(`${width}: the start chip opens Settings at its step`, await page.locator('.set .set-start').waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false));
  await page.waitForTimeout(500);
  const box = await settings.first().boundingBox();
  const modal = await settings.first().getAttribute('aria-modal');
  if (width < 769) {
    check(`${width}: Settings spans the screen`, box && box.width >= width - 16, `${box?.width}`);
    check(`${width}: Settings is a modal`, modal === 'true');
  } else {
    check(`${width}: Settings inside the screen`, box && box.x >= 0 && box.x + box.width <= width, `${box?.x},${box?.width}`);
  }
  check(`${width}: no sideways scroll, Settings open`, await noOverflow(page));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `shot-dock-settings-${width}.png`) });

  // Back steps to the overview; Escape closes and returns focus to the chip.
  await page.locator('.set .set-back').click();
  check(`${width}: Back steps to the Settings overview`, await page.locator('.set.is-overview').waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  check(`${width}: Escape closes Settings`, (await page.locator('.set .set-body').count()) === 0);
  check(`${width}: focus back on the start chip`, await startChip.evaluate((el) => el === document.activeElement));

  // The style (Style Studio, G12, 2026-11-18): the style chip (the Trip
  // dock's style row) and the corner disc both open the studio's overview;
  // the disc grows no card of its own, so the studio is the one place a
  // style changes.
  const studio = page.locator('.fsheet.sst[role="dialog"]');
  const styleChip = page.locator('.band .band-chip.is-style:visible').first();
  if (await styleChip.count()) {
    await styleChip.click();
    check(`${width}: the style chip opens the studio`, await studio.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false));
    check(`${width}: Settings stays closed`, (await page.locator('.set .set-body').count()) === 0);
    await page.keyboard.press('Escape');
    await studio.waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
    check(`${width}: focus back on the style chip`, await styleChip.evaluate((el) => el === document.activeElement));
  } else {
    check(`${width}: the band has a style chip`, false);
  }

  await styleBtn.click();
  check(`${width}: the disc opens the studio`, await studio.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false));
  check(`${width}: on its overview`, !/\bis-wizard\b/.test((await studio.getAttribute('class').catch(() => '')) || ''));
  check(`${width}: the disc grows no card`, (await page.locator('.dock-card').count()) === 0);
  await page.waitForTimeout(500);
  const sbox = await studio.boundingBox();
  if (width < 769) check(`${width}: the studio spans the screen`, sbox && sbox.width >= width - 1, `${sbox?.width}`);
  else check(`${width}: the studio inside the screen`, sbox && sbox.x >= 0 && sbox.y >= 0 && sbox.x + sbox.width <= width && sbox.width <= 560, `${sbox?.x},${sbox?.width}`);
  check(`${width}: no sideways scroll, studio open`, await noOverflow(page)
    && await studio.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `shot-dock-style-${width}.png`) });
  await page.keyboard.press('Escape');
  await studio.waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  check(`${width}: Escape closes the studio`, (await studio.count()) === 0);
  check(`${width}: focus back on the Style disc`, await styleBtn.evaluate((el) => el === document.activeElement));

  // The old Destinations key (?tab=places) opens Explore's trails layer now
  // (urlState.js); a layer keeps the search but shows no chips and no
  // Settings (G12), so the trip is set from the places list checked above.
  await page.goto(BASE + '?tab=places', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app', { timeout: 60000 });
  const layer = await page.locator('.band-input').first().waitFor({ state: 'visible', timeout: 30000 }).then(() => true).catch(() => false)
    && await page.waitForURL(/cat=trails/, { timeout: 10000 }).then(() => true).catch(() => false);
  check(`${width}: the old Destinations key opens a layer with the search and no chips`, layer
    && /cat=trails/.test(page.url())
    && (await page.locator('.band .band-chip:visible').count()) === 0
    && (await page.locator('.band-settings').count()) === 0, page.url().split('?')[1]?.slice(0, 40));
  check(`${width}: no sideways scroll on Destinations`, await noOverflow(page));
  if (width >= 769) check(`${width}: no header settings line on Destinations`, (await page.locator('.top-bar .settings-line').count()) === 0);

  // Plan: the corner belongs to the planner.
  await page.goto(BASE + '?tab=plan', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.app', { timeout: 60000 });
  await page.waitForTimeout(1500);
  check(`${width}: style disc absent on Plan`, (await page.locator('.dock--corner').count()) === 0);

  check(`${width}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await page.close();
}

// WIDTHS=390,768,1440 adds widths (768 is a phone layout: modal sheets).
const WIDTHS = (process.env.WIDTHS || '390,1440').split(',').map(Number);
for (const w of WIDTHS) await run(w, w < 769 ? 844 : 900);
await browser.close();

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.note ? ` (${c.note})` : ''}`);
}
console.log(`\n${checks.length - failed}/${checks.length} passed`);
process.exit(failed ? 1 : 0);
