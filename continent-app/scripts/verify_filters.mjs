// K1, Explore's final round: the filter pane in a browser, for the six kinds.
// Per kind, width and language: the pane opens on what the list holds; every
// option's own count is what the foot then says; a handle moves with the
// arrow keys and with a finger; when nothing fits the foot names one filter
// and taking it off brings rows back; Clear empties the pane; Show leaves the
// same number in the address and one chip per filter above the list; a chip
// taken off by key keeps the focus in the row; Escape closes the pane; no
// target under 44 px, no word cut, nothing scrolls sideways.
//
//   CARTA_PORT=5221 node scripts/verify_filters.mjs
//   KINDS=places,trails SIZES=390x844 LANGS=nl,de SHOTS_DIR=...
import { chromium } from 'playwright';
import path from 'node:path';
import { mirrorData } from './lib/dataMirror.mjs';

const PORT = Number(process.env.CARTA_PORT) || 5182;
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS_DIR || '';
const list = (name, fallback) => (process.env[name] || fallback).split(',');
let fails = 0;
const check = (name, ok, extra = '') => {
  if (!ok) fails += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `  ${extra}` : ''}`);
};
const figure = (s) => Number((s || '').replace(/[^\d]/g, '') || 0);
const PANE = '.xg-sheet';

/** What the foot says once its number stands still. */
async function total(page) {
  let last = null;
  for (let i = 0; i < 20; i += 1) {
    await page.waitForTimeout(120);
    const now = await page.locator('.xg-show').textContent();
    if (now === last) return (await page.locator('.xg-show.is-fix').count()) ? 0 : figure(now);
    last = now;
  }
  return figure(last);
}
async function open(page) {
  await page.locator('[data-filters-door]:visible').first().click();
  await page.waitForSelector(PANE, { timeout: 15000 });
  await page.waitForFunction((q) => document.querySelector(q).getAnimations().length === 0, PANE);
}
const gone = (page) => page.waitForSelector(PANE, { state: 'detached', timeout: 3000 }).then(() => true, () => false);

async function run(browser, kind, width, height, lang) {
  const touch = width < 1200;
  const tag = `${kind} ${width} ${lang}`;
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', hasTouch: touch, isMobile: width < 700 });
  if (!process.env.NO_MIRROR) await mirrorData(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
  await page.route(/supabase\.co\//, (r) => (/\/auth\/v1\/user/.test(r.request().url())
    ? r.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"no session"}' })
    : r.fulfill({ status: 200, contentType: 'application/json', body: '[]' })));
  await page.addInitScript((l) => {
    try {
      for (const k of ['continent.guestMode.v1', 'continent.homeSeen.v1', 'carta.welcomeSeen.v1', 'continent.mapGuideDismissed.v1', 'carta.styleStudio.seen.v1']) localStorage.setItem(k, '1');
      localStorage.setItem('continent.lang.v1', l);
    } catch { /* storage unavailable */ }
  }, lang);
  await page.goto(`${BASE}?tab=explore&lang=${lang}${kind === 'places' ? '' : `&cat=${kind}`}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-filters-door]:visible', { timeout: 60000 });
  await page.waitForTimeout(2500);

  await open(page);
  const base = await total(page);
  check(`${tag}: the pane opens on what the list holds`, base > 100, String(base));
  const box = await page.locator(PANE).boundingBox();
  check(`${tag}: the pane fits the window`, box.x >= 0 && box.x + box.width <= width + 1 && box.y >= 0 && box.y + box.height <= height + 1, JSON.stringify(box));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `filter-${kind}-${width}-${lang}.png`) });

  await page.locator('.xg-more-door').click();
  await page.waitForTimeout(600);
  const drawn = await page.evaluate((q) => {
    const s = document.querySelector(q);
    const seen = (n) => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden';
    return {
      small: [...s.querySelectorAll('button')].filter((n) => seen(n) && (n.offsetHeight < 44 || n.offsetWidth < 44)).map((n) => n.className),
      cut: [...s.querySelectorAll('button span, h3, .xg-value')].filter((n) => {
        const a = n.getBoundingClientRect();
        const c = (n.closest('button') || n.parentElement).getBoundingClientRect();
        return a.width && (a.right > c.right + 1 || a.bottom > c.bottom + 1 || (getComputedStyle(n).display !== 'inline' && n.scrollWidth > n.clientWidth + 1));
      }).map((n) => n.textContent),
      sideways: document.documentElement.scrollWidth - window.innerWidth,
    };
  }, PANE);
  check(`${tag}: no target under 44 px`, drawn.small.length === 0, drawn.small.join(' | '));
  check(`${tag}: no word cut`, drawn.cut.length === 0, drawn.cut.join(' | '));
  check(`${tag}: nothing scrolls sideways`, drawn.sideways <= 0, String(drawn.sideways));

  // Every option by itself: on narrows, off brings the count back. Timed in
  // the page, from the tap to the frame after it.
  const names = await page.locator(`${PANE} [data-o]:not(.is-none)`).evaluateAll((all) => all.map((n) => n.dataset.o));
  const ms = [];
  const wrong = [];
  for (const id of names) {
    ms.push(await page.evaluate((o) => new Promise((done) => {
      const t0 = performance.now();
      document.querySelector(`.xg-sheet [data-o="${o}"]`).click();
      requestAnimationFrame(() => setTimeout(() => done(performance.now() - t0), 0));
    }), id));
    const on = await total(page);
    await page.evaluate((o) => document.querySelector(`.xg-sheet [data-o="${o}"]`).click(), id);
    const off = await total(page);
    if (!(on > 0 && on <= base && off === base)) wrong.push(`${id} ${base} > ${on} > ${off}`);
  }
  ms.sort((a, b) => a - b);
  check(`${tag}: ${names.length} options narrow and reverse`, names.length >= 8 && wrong.length === 0, wrong.join(' | '));
  check(`${tag}: a tap is answered within 100 ms`, ms[Math.floor(ms.length * 0.9)] < 100, `median ${Math.round(ms[ms.length >> 1])}, slowest ${Math.round(ms[ms.length - 1])}`);

  // A range: arrow keys, then a drag.
  const first = page.locator(`${PANE} .xg-knob`).first();
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const keyed = await total(page);
  const said = await first.getAttribute('aria-valuetext');
  check(`${tag}: a handle moves with the keys and says its value`, keyed <= base && (await first.getAttribute('aria-valuenow')) === '2' && !!said, `${keyed}, ${said}`);
  await page.keyboard.press('Home');
  check(`${tag}: Home puts it back`, (await total(page)) === base);
  await first.scrollIntoViewIfNeeded();
  const knob = await first.boundingBox();
  await page.mouse.move(knob.x + 22, knob.y + 22);
  await page.mouse.down();
  await page.mouse.move(knob.x + 102, knob.y + 22, { steps: 8 });
  await page.mouse.up();
  check(`${tag}: a drag moves it`, Number(await first.getAttribute('aria-valuenow')) > 1 && (await page.locator(PANE).count()) === 1);
  await page.locator('.xg-clear').click();
  check(`${tag}: Clear empties the pane`, (await total(page)) === base);

  // Nothing fits: options one after another until the foot names one to drop.
  let fix = false;
  for (const id of [...names].reverse()) {
    const tile = page.locator(`${PANE} [data-o="${id}"]`);
    if (/is-none/.test(await tile.getAttribute('class')) || (await tile.getAttribute('aria-pressed')) === 'true') continue;
    await tile.click();
    if (await page.locator('.xg-show[data-fix]').count()) { fix = true; break; }
  }
  if (fix) {
    const promised = figure((await page.locator('.xg-show b').textContent()).split(':').pop());
    await page.locator('.xg-show').click();
    check(`${tag}: the foot names one filter, and without it that many are left`, (await total(page)) === promised, String(promised));
  }
  await page.locator('.xg-clear').click();
  await total(page);

  // Two filters and Show: the address, the chips, the way back in.
  await page.locator(`${PANE} [data-o="${names[0]}"]`).click();
  await first.focus();
  await page.keyboard.press('ArrowRight');
  const two = await total(page);
  await page.locator('.xg-show').click();
  check(`${tag}: Show closes the pane`, await gone(page));
  await page.waitForTimeout(800);
  const chips = page.locator('.xg-tag');
  check(`${tag}: one chip per filter`, (await chips.count()) === 2, String(await chips.count()));
  const there = page.url();
  await open(page);
  check(`${tag}: the pane opens on the same filters`, (await total(page)) === two, `${two}, ${there.split('?')[1]}`);
  await page.keyboard.press('Escape');
  check(`${tag}: Escape closes it`, await gone(page));
  await chips.first().focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  check(`${tag}: a chip goes and the focus stays in the row`, (await chips.count()) === 1 && await page.evaluate(() => !!document.activeElement?.closest('.xg-tags')));
  check(`${tag}: no page errors`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}

const browser = await chromium.launch();
for (const lang of list('LANGS', 'en,de')) {
  for (const size of list('SIZES', '360x740,390x844,820x1180,1440x900')) {
    const [w, h] = size.split('x').map(Number);
    for (const kind of list('KINDS', 'places,trails,beaches,lakes,mountains,cycling')) {
      try { await run(browser, kind, w, h, lang); } catch (e) { fails += 1; console.log(`FAIL ${kind} ${w} ${lang}: ${e.message.split('\n')[0]}`); }
    }
  }
}
await browser.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
