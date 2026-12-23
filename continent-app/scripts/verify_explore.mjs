// K1, Explore's final round: the places list in a browser, on a phone and a
// desktop. Rewritten with the front (browse/explore/front/): six tiles, one
// search pill with the Filter button, cards with the Score's arch, the travel
// style line, the price's own sheet, the map with photo pins, the search
// screen. The five outdoor kinds are in verify_explore_kinds.mjs, the filter
// pane in verify_filters.mjs, the page in verify_destination_page.mjs, the
// guide and the chat in verify_ask.mjs.
//
//   node scripts/verify_explore.mjs [url]      (default http://localhost:$CARTA_PORT or 4173)
//   ONLY=phone node scripts/verify_explore.mjs    (phone, desktop, map, search, links)
//
// Every pass has a browser context of its own and closes it, also when it
// fails: pages left open once filled the browser's memory until one crashed.
// With a network the photo and map checks are real; without, they are skipped.

import { chromium } from 'playwright';
import { mirrorData } from './lib/dataMirror.mjs';

const URL = process.argv[2] || `http://localhost:${process.env.CARTA_PORT || 4173}/`;
const at = (rest) => new globalThis.URL(rest, URL).href;
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const DESK = { viewport: { width: 1440, height: 900 } };
// The live data host answers the site's own origin only; that is the setup.
const NOISE = /ERR_FAILED|config is not valid|blocked by CORS|Failed to load resource/;
const ONLINE = await fetch('https://upload.wikimedia.org/', { method: 'HEAD', signal: AbortSignal.timeout(5000) }).then(() => true, () => false);

const browser = await chromium.launch();
let fails = 0;
let ran = 0;
const check = (label, ok, note = '') => {
  ran += 1;
  if (!ok) fails += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${note ? `  (${note})` : ''}`);
};
const netCheck = (label, ok, note = '') => check(label, ok || !ONLINE, !ok && !ONLINE ? 'SKIP, needs a network' : note);

const CARD = '.xf-card:not(.xf-bone):visible';
const ready = async (page) => {
  await page.locator(`${CARD}, .xf-tab .xf-row:visible`).first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(1200);
};
const list = (page) => page.evaluate(() => [...document.querySelectorAll('.xf-card:not(.xf-bone), .xf-tab .xf-row')]
  .filter((c) => c.getClientRects().length).map((c) => ({
    id: c.dataset.id,
    name: c.querySelector('b')?.textContent.trim() || '',
    land: c.querySelector('.xf-land')?.textContent.trim() || '',
    score: Number(c.querySelector('.xs-arch')?.dataset.score) || null,
    price: c.querySelector('.xf-fig')?.textContent.trim() || '',
    src: c.querySelector('img')?.getAttribute('src') || '',
    href: c.querySelector('a')?.getAttribute('href') || '',
  })));
const euros = (s) => Number((s.match(/€\s?([\d.,]+)/) || [])[1]?.replace(/[.,]/g, '')) || null;
const scroll = (page, to) => page.evaluate((y) => {
  const el = [...document.querySelectorAll('.xf-tab')].find((e) => e.getClientRects().length);
  if (y != null) el.scrollTop = y;
  return el.scrollTop;
}, to);

async function pass(name, opts, run) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) return;
  const ctx = await browser.newContext({ serviceWorkers: 'block', ...opts });
  await mirrorData(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
  page.on('crash', () => errors.push('the page crashed'));
  page.on('console', (m) => { if (m.type() === 'error' && !NOISE.test(m.text())) errors.push(m.text().slice(0, 140)); });
  await page.addInitScript(() => {
    try {
      for (const k of ['continent.guestMode.v1', 'continent.homeSeen.v1', 'carta.welcomeSeen.v1', 'carta.styleStudio.seen.v1']) localStorage.setItem(k, '1');
      localStorage.setItem('continent.lang.v1', 'en');
    } catch { /* storage unavailable */ }
  });
  try { await run(page); } catch (e) { check(`${name}: the pass ran`, false, e.message.split('\n').slice(0, 3).join(' ')); }
  check(`${name}: no page errors`, !errors.length, [...new Set(errors)].slice(0, 3).join(' | '));
  await ctx.close();
}

/** What the list owes a reader, at any width. */
async function theList(page, tag) {
  const tiles = await page.locator('.xf-tile:visible').evaluateAll((x) => x.map((e) => [e.dataset.kind, e.getAttribute('aria-current')]));
  check(`${tag}: six kinds, Places chosen`, tiles.map((x) => x[0]).join() === 'places,trails,beaches,lakes,mountains,cycling' && tiles[0][1] === 'page', tiles.map((x) => x[0]).join());
  check(`${tag}: one heading of the page, read not drawn`, await page.locator('h1').evaluateAll((x) => x.filter((e) => e.getClientRects().length).length) === 1);
  check(`${tag}: the search pill and Filter stand in the bar`, await page.locator('.xf-bar .xf-ask').isVisible() && await page.locator('.xf-bar [data-filters-door]').isVisible());
  const rows = await list(page);
  check(`${tag}: a real page of cards`, rows.length >= 12, `${rows.length}`);
  check(`${tag}: a card names its place, its country and its Score`, rows.every((r) => r.name && r.land && r.score), rows.find((r) => !(r.name && r.land && r.score))?.name);
  check(`${tag}: best first`, rows.every((r, i) => !i || rows[i - 1].score >= r.score - 0.05), rows.slice(0, 6).map((r) => r.score).join(' '));
  check(`${tag}: every card says a price in euros or that it is not known yet`, rows.every((r) => euros(r.price) || /not yet/i.test(r.price)) && rows.filter((r) => euros(r.price)).length >= rows.length * 0.9, rows.slice(0, 3).map((r) => r.price).join(' | '));
  check(`${tag}: no plus sign and no estimate word at a price`, rows.every((r) => !/\+|\best\./.test(r.price)));
  check(`${tag}: a card is a link to its place`, rows.every((r) => /^#dest=/.test(r.href)));
  check(`${tag}: cards carry photographs`, rows.filter((r) => r.src).length >= rows.length * 0.9);
  // An unlisted Wikimedia width answers 400, which is how this breaks silently.
  const widths = rows.flatMap((r) => r.src.match(/\/(\d+)px-/)?.[1] || []);
  check(`${tag}: photos ask only for widths Wikimedia renders`, widths.every((w) => ['250', '330', '500', '960', '1280', '1920'].includes(w)), [...new Set(widths)].join(' '));
  netCheck(`${tag}: the first photo loads`, await page.waitForFunction(() => [...document.querySelectorAll('.xf-card img')].some((i) => i.getClientRects().length && i.complete && i.naturalWidth > 0), null, { timeout: 20000 }).then(() => true, () => false));
  check(`${tag}: nothing scrolls sideways`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  check(`${tag}: no map is drawn before it is asked for`, await page.locator('.maplibregl-canvas').count() === 0);
  return rows;
}

/** The price opens the place's own price sheet, with the same figure. */
async function thePrice(page, tag, rows) {
  const row = rows.find((r) => euros(r.price));
  await page.locator(`.xf-card[data-id="${row.id}"]:visible .xf-price`).click();
  const sheet = page.locator('[role="dialog"]:visible').first();
  await sheet.waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  const words = await sheet.innerText();
  check(`${tag}: a price opens that place's prices`, words.includes(row.name) && words.includes(`€${euros(row.price)}`), `${row.name}, ${row.price}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  check(`${tag}: Escape closes it onto the list`, await page.locator('[role="dialog"]:visible').count() === 0 && await page.locator('.xp-page').count() === 0);
}

async function theSort(page, tag) {
  await page.locator('.xf-sort:visible').click();
  const radios = page.locator('.xf-sheet .xf-radio');
  await radios.first().waitFor({ timeout: 5000 });
  check(`${tag}: the orders are one choice, with one chosen`, await radios.count() >= 3 && await page.locator('.xf-sheet .xf-radio[aria-checked="true"]').count() === 1, (await radios.allInnerTexts()).join(' | '));
  await page.locator('.xf-sheet .xf-radio[data-sort="cost"]').click();
  await page.locator('.xf-sheet').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const days = (await list(page)).map((r) => euros(r.price)).filter(Boolean).slice(0, 12);
  check(`${tag}: by price the cheapest stands first`, days.length >= 5 && days.every((d, i) => !i || d >= days[i - 1]), days.join(' '));
}

/** A card further down opens its page; Back lands where the list was. */
async function thereAndBack(page, tag) {
  await scroll(page, 900);
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => history.length);
  const id = await page.evaluate(() => [...document.querySelectorAll('.xf-card')].filter((c) => { const r = c.getBoundingClientRect(); return r.width && r.top > 150 && r.bottom < innerHeight - 80; })[0]?.dataset.id);
  const card = page.locator(`.xf-card[data-id="${id}"]:visible`);
  const name = (await card.locator('b').innerText()).trim();
  await card.locator('.xf-hit').click();
  await page.locator('.xp-page .xp-head h1').waitFor({ timeout: 30000 });
  await page.waitForTimeout(900);
  check(`${tag}: a card opens its page, one step in the history`, (await page.locator('.xp-page .xp-head h1').innerText()).trim() === name
    && page.url().includes('#dest=') && await page.evaluate(() => history.length) === before + 1, name);
  await page.goBack();
  await page.locator('.xp-page').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(700);
  const top = await scroll(page);
  check(`${tag}: Back lands where the list was`, Math.abs(top - 900) <= 2, String(top));
}

await pass('phone', PHONE, async (page) => {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await ready(page);
  const rows = await theList(page, 'phone');
  const save = page.locator('.xf-save:visible').first();
  await save.click();
  await page.waitForTimeout(400);
  check('phone: a save sticks on the card', await save.getAttribute('aria-pressed') === 'true');
  await thePrice(page, 'phone', rows);
  // Scrolled past the tiles, the small kinds fold into the bar and take over.
  await scroll(page, 900);
  await page.waitForTimeout(600);
  check('phone: past the tiles the small ones stand in the bar', await page.locator('.xf-band .xf-minis:not([inert])').isVisible());
  check('phone: and the Map pill floats', await page.locator('.xf-pill.is-float:not([inert])').isVisible());
  await page.locator('.xf-band .xf-mini[data-kind="lakes"]').click();
  await page.locator('.xf-card[data-id]:visible .xf-hit[href^="#lake="]').first().waitFor({ timeout: 60000 });
  check('phone: a small tile changes the kind', /[?&]cat=lakes/.test(page.url()));
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await ready(page);
  await thereAndBack(page, 'phone');
  await scroll(page, 0);
  await theSort(page, 'phone');
});

await pass('desktop', DESK, async (page) => {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await ready(page);
  const rows = await theList(page, 'desktop');
  await thePrice(page, 'desktop', rows);
  await thereAndBack(page, 'desktop');
  await scroll(page, 0);
  await theSort(page, 'desktop');
});

await pass('map', PHONE, async (page) => {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await ready(page);
  await page.locator('.xf-tomap:visible').click();
  await page.locator('.xf-map:not(.is-off)').waitFor({ timeout: 30000 });
  const pins = page.locator('.xf-map:not(.is-off) .xf-pin');
  await pins.first().waitFor({ timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const n = await pins.count();
  netCheck('map: places stand on it as photo pins', n >= 5, `${n} pins`);
  check('map: it is in the address', /[?&]xw=map/.test(page.url()));
  check('map: the pane lists what is in view', !n || await page.locator('.xf-map .xf-panerows .xf-row').count() >= 1);
  if (n) {
    // The map opens with its best place chosen, and a tap on the chosen pin opens
    // its page, so another one is tapped.
    const id = await page.evaluate(() => {
      for (const p of document.querySelectorAll('.xf-map:not(.is-off) .xf-pin:not(.is-on)')) {
        const r = p.getBoundingClientRect();
        if (p.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) return p.dataset.pin;
      }
      return null;
    });
    await page.locator(`.xf-pin[data-pin="${id}"]`).click();
    await page.waitForTimeout(1200);
    check('map: a tapped pin is chosen, on the map and in the pane', await page.locator(`.xf-pin[data-pin="${id}"].is-on`).count() === 1
      && await page.locator(`.xf-panerows .xf-row.is-on[data-id="${id}"]`).count() === 1, id);
    await page.locator(`.xf-panerows .xf-row[data-id="${id}"] .xf-rowhit`).click();
    await page.locator('.xp-page .xp-head h1').waitFor({ timeout: 30000 });
    check('map: its row opens the place', page.url().includes(`#dest=${encodeURIComponent(id)}`));
    await page.goBack();
    await page.locator('.xp-page').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(500);
    check('map: Back is the map again', await page.locator('.xf-map:not(.is-off)').isVisible());
  }
  await page.locator('.xf-tolist:visible').click();
  await page.waitForTimeout(800);
  check('map: List is the list again', await page.locator('.xf-map:not(.is-off)').count() === 0 && await page.locator(CARD).first().isVisible());
});

await pass('search', DESK, async (page) => {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await ready(page);
  await page.locator('.xf-bar .xf-ask').click();
  const field = page.locator('.xf-find input');
  await field.waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  check('search: it opens with the field ready and named', await field.evaluate((e) => e === document.activeElement) && !!(await field.getAttribute('aria-label')));
  await page.keyboard.type('Rome', { delay: 15 });
  await page.locator('.xf-hits .xf-row').first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  check('search: the place leads its suggestions', /Rome/.test(await page.locator('.xf-hits .xf-row:not(.is-ask)').first().innerText()));
  await field.press('Enter');
  await page.locator('.xf-find').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const onPage = await page.locator('.xp-page').count();
  const hits = await list(page);
  check('search: Enter goes to what was typed', onPage ? /Rome/.test(await page.locator('.xp-head h1').innerText()) : hits.length >= 1 && hits.length < 24 && /Rome/.test(hits[0].name),
    onPage ? 'its page' : hits.slice(0, 4).map((h) => h.name).join('|'));
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await ready(page);
  await page.locator('.xf-bar .xf-ask').click();
  await field.waitFor({ timeout: 15000 });
  await page.keyboard.press('Escape');
  await page.locator('.xf-find').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  check('search: Escape closes it and the focus is on the pill again', await page.locator('.xf-find').count() === 0 && await page.evaluate(() => !!document.activeElement?.closest('.xf-ask')));
});

// Links people already have: an older map link, a filter, a kind, a place.
await pass('links', PHONE, async (page) => {
  await page.goto(at('?tab=map'), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await ready(page);
  check('links: ?tab=map still opens Explore', await page.locator('.xf-tile:visible').count() === 6);
  await page.goto(at('?xv=excellent'), { waitUntil: 'domcontentloaded' });
  await ready(page);
  check('links: a filter in a link stands as a chip', await page.locator('.xg-tag:visible').count() >= 1 && (await list(page)).every((r) => r.score >= 8.5), (await page.locator('.xg-tag:visible').allInnerTexts()).join('|'));
  await page.goto('about:blank');
  await page.goto(at('?cat=mountains'), { waitUntil: 'domcontentloaded' });
  await page.locator('.xf-card:visible .xf-hit[href^="#mtn="]').first().waitFor({ timeout: 60000 });
  check('links: a kind in a link opens its list', await page.locator('.xf-tile[data-kind="mountains"][aria-current="page"]:visible').count() === 1);
});

await browser.close();
console.log(`\n${ran - fails}/${ran} checks passed`);
process.exit(fails ? 1 : 0);
