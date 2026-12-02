// verify_plan_trips.mjs (K1, reel tabs v2, checkpoint D2+D3): the wait and the
// trips list at one width and language. Checks from build-plan-trips.md section 4
// that apply to these screens: 2 the Style tab, 3 one main button in a sheet,
// 4 44 px targets below 769, 6 no "AI" text, 9 the dock on the list, 12 the
// card menu (two items, Not for me hides, Undo restores, two ticks raise the
// Compare line), 15 reduced motion on the wait, 16 one vibrate a tap, 17 no
// sideways scroll. Prices: every card figure is money or "Not yet".
// The judge's fixes (judgement-trips-1.md): at most four facts in one row,
// the price before the intro, no empty band under the head (phone), no live
// check line on the page, no alternative card over its label, no strip under
// the pinned row at the scroll end.
//
// Build (fast build), serve it with the data, then from continent-app/:
//   node scripts/serve_static.mjs ../.fastbuild public 5873
//   node scripts/verify_plan_trips.mjs <width> <base> [lang] [shotdir]
// Screenshots go to the shot folder (gitignored), never into the repo.
// Exits 1 on a failed check.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const W = Number(process.argv[2] || 390);
const BASE = process.argv[3] || 'http://localhost:5873';
const LANG = process.argv[4] || 'en';
const OUT = path.resolve(process.argv[5] || 'scripts/shots/plan-trips');
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: W < 769 ? 844 : 900 }, serviceWorkers: 'block', hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript((lang) => {
  try {
    localStorage.setItem('continent.lang.v1', lang);
    localStorage.setItem('continent.homeSeen.v1', '1');
    localStorage.setItem('continent.mapGuideDismissed.v1', '1');
    localStorage.setItem('carta.fareNoticeSeen', '1');
  } catch { /* none */ }
}, LANG);
await page.addInitScript(() => { window.__vib = 0; navigator.vibrate = () => { window.__vib += 1; return true; }; });
const shot = (n, full = false) => page.screenshot({ path: `${OUT}/${W}-${LANG}-${n}.png`, fullPage: full }).catch(() => {});
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`[${W} ${LANG}] ${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `  (${extra})` : ''}`); };
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

await page.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-quick="surprise"]', { timeout: 60000 });
await page.locator('[data-quick="surprise"]').click();
// The wait.
let sawWait = false;
for (let i = 0; i < 60; i++) {
  await page.waitForTimeout(250);
  if (await page.locator('.tff-wait').count()) {
    sawWait = true;
    if (i % 3 === 0) await shot(`wait-${i}`);
  }
  if (await page.locator('.tff-trips').count()) break;
}
check('the wait showed', sawWait);
await page.waitForSelector('.tff-trips', { timeout: 120000 }).catch(() => {});
await page.waitForFunction(() => !document.querySelector('.tff-trips .tff-pricing'), null, { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(800);
await shot('list');
for (let i = 1; i <= 3; i++) { await page.mouse.wheel(0, 700); await page.waitForTimeout(400); await shot(`list-s${i}`); }
await page.mouse.wheel(0, -5000); await page.waitForTimeout(400);
check('list: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
const styleTab = await page.locator('.tff-trips > .style-tab').count();
check(W < 1024 ? 'list: the Style tab' : 'list: no Style tab from 1024', W < 1024 ? styleTab === 1 : styleTab === 0);
const facts = await page.locator('.tff-facts .pf-abar-chip').count();
check('list: three fact cells', facts === 3, String(facts));
check('list: Trip settings in the quiet row', (await page.locator('.tff-tset').count()) === 1);
check('list: no gear in the head', (await page.locator('.tff-trips > .pf-head .pf-round:not(.pf-head-back)').count()) === 0);
const cards = await page.locator('.tff-list > li .tff-card').count();
check('list: cards', cards > 0, String(cards));
check('list: one best fit', (await page.locator('.tff-card.is-feat').count()) <= 1);
check('list: no "AI" text', !(await page.evaluate(() => [...document.querySelectorAll('.tff-trips *')].some((e) => e.childElementCount === 0 && e.textContent.trim() === 'AI'))));
// Targets under 769.
if (W < 769) {
  const small = await page.evaluate(() => [...document.querySelectorAll('.tff-trips button, .tff-trips a, .tff-trips [role="radio"]')]
    .filter((e) => !e.matches('.tff-card-open') && !e.closest('.pf-refine')).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.width < 43.5 || r.height < 43.5) && getComputedStyle(e).visibility !== 'hidden'; })
    .map((e) => `${e.className || e.tagName}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
  check('list: every control 44 by 44', small.length === 0, small.slice(0, 6).join(' | '));
}
// Every printed total equals formatMoney of a number (no NaN, no bare symbol).
const figs = await page.locator('.tff-card-fig b').allTextContents();
check('list: figures are money or Not yet', figs.every((f) => /\d/.test(f) || /Not yet|Nog niet|Noch nicht|Pas encore|Todavía no|Non ancora/i.test(f)), figs.slice(0, 4).join(', '));
// The card menu: two items.
const dots = page.locator('.tff-list .tff-card-dots').first();
if (await dots.count()) {
  const v0 = await page.evaluate(() => window.__vib);
  await dots.tap();
  await page.waitForTimeout(500);
  await shot('menu');
  const items = await page.locator('.tff-card-sheet .tff-card-item').count();
  check('card menu: exactly two items', items === 2, String(items));
  const names = () => page.locator('.tff-list .tff-card-name').allTextContents();
  const first = (await names())[0];
  await page.locator('.tff-card-sheet .tff-card-item').nth(1).tap();
  await page.waitForTimeout(600);
  check('Not for me hides the card', !(await names()).includes(first), first);
  check('the dark line "hidden" shows', (await page.locator('.tff-dline').count()) >= 1);
  await shot('hidden');
  await page.locator('.tff-dline .tff-dline-act').first().tap();
  await page.waitForTimeout(500);
  check('Undo brings it back', (await names()).includes(first));
  const v1 = await page.evaluate(() => window.__vib);
  check('one vibrate a tap (dots, Not for me, Undo)', v1 - v0 === 3, String(v1 - v0));
}
// Compare: two ticks raise the dark line.
const ticks = page.locator('.tff-list .tff-card-cmp');
if ((await ticks.count()) >= 2) {
  await ticks.nth(0).click();
  await ticks.nth(1).click();
  await page.waitForTimeout(400);
  check('two ticks: the dark line with Compare', (await page.locator('.tff-dline .tff-cmp-open').count()) === 1);
  await shot('ticked');
  await ticks.nth(0).click();
  await ticks.nth(1).click();
}
// The sort sheet and the filters sheet.
await page.locator('.tff-sortbtn').click();
await page.waitForTimeout(500);
check('sort sheet: five sorts', (await page.locator('.tff-sort-sheet [role="radio"]').count()) === 5);
await shot('sort');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
await page.locator('.tff-filters').click();
await page.waitForTimeout(500);
check('filters sheet: one main button', (await page.locator('.tff-filters-sheet [data-foot="main"]').count()) === 1);
await shot('filters');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
// Map view below 1024.
if (W < 1024) {
  const tabs = page.locator('.tff-trips > .pf-head .tff-viewtabs');
  check('head: List and Map', (await tabs.count()) === 1);
  if (await tabs.count()) {
    await tabs.getByRole('radio').nth(1).click();
    await page.waitForTimeout(2500);
    await shot('map');
    check('map view shows', await page.locator('.tff-map, .tff-mapview').first().isVisible().catch(() => false));
    await tabs.getByRole('radio').nth(0).click();
    await page.waitForTimeout(500);
  }
}
if (W < 1024) check('dock: the bottom nav shows on the list', await page.locator('.bottom-nav').first().isVisible().catch(() => false));
// A found trip (plan section 4, checks 3, 5, 8, 9): one main button, no
// flight source line or Rounding line, the lines add up, no dock below 1024,
// back left-most.
const SOURCE = /Google Flights|checked \d|may have changed|Rounding|Live check/i;
await page.locator('.tff-list .tff-card').first().click({ position: { x: 30, y: 200 } });
await page.waitForSelector('.tff-tp', { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1200);
await shot('found');
if (await page.locator('.tff-tp').count()) {
  const ft = await page.locator('.tff-tp').innerText();
  check('found trip: no source, checked time or Rounding line', !SOURCE.test(ft), (ft.match(SOURCE) || [''])[0]);
  check('found trip: one main button', (await page.locator('.tff-tp [data-foot="main"]:visible').count()) === 1);
  check('found trip: no button in the price block', (await page.locator('.tff-tp-price .btn-primary, .tff-tp-acts').count()) === 0);
  if (W < 1024) check('found trip: no dock', !(await page.locator('.bottom-nav').first().isVisible().catch(() => false)));
  check('found trip: back is the left-most control', await page.evaluate(() => document.querySelector('.tff-tp-bar button')?.classList.contains('tff-tp-back')));
  const sums = await page.evaluate(() => {
    const num = (x) => Number(String(x).replace(/[^\d]/g, ''));
    const lines = [...document.querySelectorAll('.tff-tp-price .tff-tp-line-fig .money')].map((e) => num(e.textContent));
    return { lines, total: num(document.querySelector('.tff-tp-dock .money')?.textContent || '') };
  });
  check('found trip: the printed lines add up to the total', sums.lines.reduce((a, b) => a + b, 0) === sums.total, JSON.stringify(sums));
  check('found trip: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
  // The judge's fixes (judgement-trips-1.md): the order, the discs, the band, the line, the cards, the strip.
  const lay = await page.evaluate(() => {
    const r = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const facts = [...document.querySelectorAll('.tff-tp .tff-tp-fact')].map((e) => Math.round(e.getBoundingClientRect().top));
    const price = r('.tff-tp-price');
    const intro = r('.tff-tp-intro > *');
    const hero = r('.tff-tp-hero');
    const band = r('.tff-tp-facts');
    return {
      facts,
      priceTop: price ? Math.round(price.top) : null,
      introTop: intro ? Math.round(intro.top) : null,
      gap: hero && band ? Math.round(band.top - hero.bottom) : null,
      liveLine: document.querySelectorAll('.tff-tp:not(.is-picking) .tff-tp-flightday').length,
    };
  });
  check('found trip: at most four facts, in one row', lay.facts.length > 0 && lay.facts.length <= 4 && new Set(lay.facts).size === 1, lay.facts.join(','));
  check('found trip: the price comes before the intro', lay.introTop == null || (lay.priceTop != null && lay.priceTop <= lay.introTop), `${lay.priceTop} / ${lay.introTop}`);
  if (W < 769) check('found trip: no empty band under the head', lay.gap != null && lay.gap <= 40, `${lay.gap}px`);
  check('found trip: no live check line on the page', lay.liveLine === 0 && !/Live check/i.test(ft), String(lay.liveLine));
  // The alternatives: no label under its own card.
  const alts = page.locator('.tff-tp-alts');
  if (await alts.count()) {
    await alts.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await shot('found-alts');
    const hits = await page.evaluate(() => {
      const rects = (s) => [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect());
      const cards = rects('.tff-tp-alts .tff-card');
      const labels = rects('.tff-tp-alts .tff-alt-rel');
      const meet = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
      return labels.filter((l) => cards.some((c) => meet(l, c))).length;
    });
    check('found trip: no alternative card over a label', hits === 0, String(hits));
  }
  // The page's end: the pinned row sits on the scroller's bottom, no strip under it.
  const strip = await page.evaluate(async () => {
    const dock = document.querySelector('.tff-tp-dock');
    if (!dock || getComputedStyle(dock).display === 'none') return null;
    let el = dock.parentElement;
    while (el && !(el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    const sc = el || document.scrollingElement;
    sc.scrollTop = sc.scrollHeight;
    window.scrollTo(0, document.scrollingElement.scrollHeight);
    await new Promise((res) => setTimeout(res, 400));
    const end = el ? Math.min(el.getBoundingClientRect().bottom, window.innerHeight) : window.innerHeight;
    return Math.round(end - dock.getBoundingClientRect().bottom);
  });
  await shot('found-end');
  if (strip != null) check('found trip: no strip under the pinned row', Math.abs(strip) <= 1, `${strip}px`);
}
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
// 15: under reduced motion the wait's cards stand still and the lines still come.
const ctxR = await browser.newContext({ viewport: { width: W, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
const pr = await ctxR.newPage();
await pr.addInitScript((lang) => { try { localStorage.setItem('continent.lang.v1', lang); localStorage.setItem('continent.homeSeen.v1', '1'); } catch { /* none */ } }, LANG);
await pr.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
await pr.waitForSelector('[data-quick="surprise"]', { timeout: 60000 });
await pr.locator('[data-quick="surprise"]').click();
await pr.waitForSelector('.tff-wait-line', { timeout: 60000 }).catch(() => {});
const anim = await pr.evaluate(() => [...document.querySelectorAll('.tff-wait-photo, .tff-wait-line')].map((e) => getComputedStyle(e).animationName));
check('reduced motion: nothing on the wait animates', anim.length > 0 && anim.every((a) => a === 'none'), anim.join(','));
await ctxR.close();
console.log(JSON.stringify({ width: W, failed: results.filter((r) => !r.ok).map((r) => r.name) }));
await browser.close();
process.exit(results.some((r) => !r.ok) ? 1 : 0);
