// K1, Explore's final round: the list and the page of the five outdoor kinds
// (trails, beaches, lakes, mountains, cycling) in a browser. The screen half
// of verify_beaches, verify_lakes and verify_mountains moved here, since the
// five kinds share one list (browse/explore/front/OutdoorFront.jsx) and one
// page frame (browse/frame/PlaceFrame.jsx); those three keep the data checks.
// The filter pane has its own script, verify_filters.mjs.
//
//   node scripts/verify_explore_kinds.mjs [url]     (default http://localhost:$CARTA_PORT or 4173)
//   KINDS=lakes,beaches node scripts/verify_explore_kinds.mjs
//
// Per kind on a phone: the list opens on its kind with photos, names, the
// country, the Score and the kind's figure, best first; a typed country gives
// that country's list; another order gives rows; a save sticks; a card opens
// its page; every tab of the page opens and holds something; the page carries
// its photo's credit, a map and no untranslated key; Back lands where the
// list was. On a desktop: the list, the page and the way back. Then two edge
// records: one without a point, one with a 100 character name at 360 px.

import { chromium } from 'playwright';
import { mirrorData } from './lib/dataMirror.mjs';

const URL = process.argv[2] || `http://localhost:${process.env.CARTA_PORT || 4173}/`;
const at = (rest) => new globalThis.URL(rest, URL).href;
// `photos`: the least share of cards with a photo; many walks and most cycling
// routes have none in the data, and their card shows the kind's drawing. `why`:
// a written explanation of the Score exists, so the arch opens it. `utm`: the
// published cycling files still carry utm_ marks on photo links (ROADMAP K1).
const SPEC = {
  trails: { hash: 'trail', land: 'tc', figure: /^[\d.,]+ km$/, gpx: true, photos: 0.5 },
  beaches: { hash: 'beach', land: 'bc', why: true, figure: /^-?\d+°$/, edge: ['es-es-trenc-Q11919677', 'ES'] },
  lakes: { hash: 'lake', land: 'lc', why: true, figure: /^-?\d+°$/, edge: ['at-attersee-Q698516', 'AT'], mind: '#ox-swim' },
  mountains: { hash: 'mtn', land: 'mc', why: true, figure: /^[\d.,]+ m$/, edge: ['at-hoher-dachstein-Q686841', 'AT'] },
  cycling: { hash: 'cycle', land: 'cc', why: true, utm: true, figure: /^[\d.,]+ km$/, gpx: true, photos: 0.3 },
};
// The live data host answers the site's own origin only; that is the setup.
const NOISE = /ERR_FAILED|config is not valid|blocked by CORS|Failed to load resource/;

const browser = await chromium.launch();
let fails = 0;
const check = (label, ok, note = '') => {
  if (!ok) fails += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${note ? `  [${note}]` : ''}`);
};

async function fresh(opts) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', ...opts });
  await mirrorData(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.split('\n')[0]));
  page.on('crash', () => errors.push('the page crashed'));
  page.on('console', (m) => { if (m.type() === 'error' && !NOISE.test(m.text())) errors.push(m.text().slice(0, 140)); });
  await page.addInitScript(() => {
    try {
      for (const k of ['continent.guestMode.v1', 'continent.homeSeen.v1', 'carta.welcomeSeen.v1', 'continent.mapGuideDismissed.v1', 'carta.styleStudio.seen.v1']) localStorage.setItem(k, '1');
      localStorage.setItem('continent.lang.v1', 'en');
    } catch { /* storage unavailable */ }
  });
  return { ctx, page, errors };
}

const CARD = '.xf-card:not(.xf-bone):visible';
const openList = async (page, kind) => {
  await page.goto(at(`?tab=explore&cat=${kind}`), { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator(CARD).first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(1200);
};
/** The list on screen (Explore keeps the other one mounted, hidden). */
const readList = (page) => page.evaluate(() => {
  const seen = (n) => n.getClientRects().length > 0;
  return [...document.querySelectorAll('.xf-card:not(.xf-bone), .xf-tab .xf-row')].filter(seen).map((c) => ({
    name: c.querySelector('b')?.textContent.trim() || '',
    land: c.querySelector('.xf-land')?.textContent.trim() || '',
    flag: !!c.querySelector('.xf-land img, .xf-land svg, .xf-land [class*="flag"]'),
    score: Number(c.querySelector('.xs-arch')?.dataset.score) || null,
    figure: c.querySelector('.xf-fig [aria-hidden]')?.textContent.trim() || '',
    src: c.querySelector('img')?.getAttribute('src') || '',
    href: c.querySelector('a')?.getAttribute('href') || '',
  }));
});

/** A name without its marks: a page may write a dash where a card has a comma. */
const bare = (s) => s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Opens every tab of the page on screen and says which stayed empty. */
async function readPage(page) {
  await page.locator('.xp-page .xp-head h1').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('.xp-page .xp-sk'), null, { timeout: 30000 }).catch(() => {});
  // A route's Score comes with its country's file, a moment after the page.
  await page.locator('.xp-page .xs-arch.is-xl').waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(700);
  const tabs = await page.locator('.xp-page .xp-tabs [role="tab"]').evaluateAll((x) => x.map((e) => e.dataset.tab));
  const empty = [];
  for (const key of tabs) {
    await page.locator(`.xp-page .xp-tabs [data-tab="${key}"]`).click();
    await page.waitForTimeout(450);
    const words = await page.locator('.xp-page .xp-pane:visible').first().innerText().catch(() => '');
    if (words.trim().length < 12) empty.push(key);
  }
  const facts = await page.evaluate(() => {
    const p = document.querySelector('.xp-page');
    return {
      h1: p.querySelector('.xp-head h1')?.textContent.trim() || '',
      where: p.querySelector('.xp-where')?.textContent.trim() || '',
      facts: p.querySelectorAll('.xp-facts dt').length,
      hero: !!p.querySelector('.xp-gal img, .xp-blank, .xp-hero img, .xp-hero canvas'),
      credit: p.querySelector('.xp-credit')?.textContent.trim() || '',
      photos: p.querySelectorAll('.xp-gal img').length,
      score: p.querySelector('.xs-arch.is-xl')?.tagName || '',
      text: p.textContent,
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  return { tabs, empty, ...facts };
}

async function phone(kind) {
  const spec = SPEC[kind];
  const { ctx, page, errors } = await fresh({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  try {
    await openList(page, kind);
    check(`${kind}: the tile of the kind is the chosen one`, await page.locator(`.xf-tile[data-kind="${kind}"][aria-current="page"]:visible`).count() === 1);
    const rows = await readList(page);
    check(`${kind}: the list holds cards`, rows.length >= 12, `${rows.length} cards`);
    check(`${kind}: every card names its place, its country and its flag`, rows.every((r) => r.name && r.land && r.flag),
      rows.filter((r) => !(r.name && r.land && r.flag)).slice(0, 3).map((r) => r.name).join(', '));
    check(`${kind}: every card carries a Score, best first`, rows.every((r) => r.score) && rows.every((r, i) => !i || rows[i - 1].score >= r.score - 0.05),
      rows.slice(0, 6).map((r) => r.score).join(' '));
    const photos = rows.filter((r) => /^https:\/\//.test(r.src));
    check(`${kind}: cards carry photographs, without tracking`, photos.length >= rows.length * (spec.photos || 0.8) && (spec.utm || photos.every((r) => !/utm_/.test(r.src))), `${photos.length} of ${rows.length}`);
    const figs = rows.filter((r) => r.figure);
    check(`${kind}: the kind's figure stands on the cards`, figs.length >= rows.length * 0.6 && figs.every((r) => spec.figure.test(r.figure)),
      `${figs.length} of ${rows.length}: ${figs.slice(0, 3).map((r) => r.figure).join(', ')}`);
    check(`${kind}: a card is a link to its page`, rows.every((r) => r.href.startsWith(`#${spec.hash}=`)), rows[0].href);
    check(`${kind}: nothing scrolls sideways`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    // Save, on and off again.
    const save = page.locator('.xf-save:visible').first();
    await save.click();
    await page.waitForTimeout(400);
    check(`${kind}: a save sticks on the card`, await save.getAttribute('aria-pressed') === 'true');
    await save.click();

    // Another order gives rows, and stays in the address.
    await page.locator('.xf-sort:visible').click();
    await page.locator('.xf-sheet .xf-radio[aria-checked="false"]').first().click();
    await page.locator('.xf-sheet').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(900);
    check(`${kind}: another order lists rows`, await page.locator('.xf-tab .xf-row:visible').count() >= 8);

    // A typed country gives that country's list.
    await openList(page, kind);
    const country = rows[0].land;
    await page.locator('.xf-ask:visible').first().click();
    await page.locator('.xf-find input').fill(country);
    const only = page.locator('.xf-find .xf-row.is-plain', { hasText: new RegExp(country, 'i') }).first();
    await only.waitFor({ timeout: 8000 });
    await only.locator('.xf-rowhit').click();
    await page.locator('.xf-find').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const own = await readList(page);
    check(`${kind}: a typed country gives that country's list`, own.length > 0 && own.every((r) => r.land.includes(country)), `${country}, ${own.length} on screen`);
    check(`${kind}: the country stands as a chip that comes off`, await page.locator('.xg-tag:visible', { hasText: country }).count() === 1);

    // A card further down opens its page; Back lands where the list was.
    await openList(page, kind);
    await page.evaluate(() => { [...document.querySelectorAll('.xf-tab')].find((e) => e.getClientRects().length).scrollTop = 900; });
    await page.waitForTimeout(500);
    const pick = await page.evaluate(() => [...document.querySelectorAll('.xf-card')].filter((c) => { const r = c.getBoundingClientRect(); return r.width && r.top > 150 && r.bottom < innerHeight - 80; })[0]?.dataset.id);
    const card = page.locator(`.xf-card[data-id="${pick}"]:visible`);
    const name = (await card.locator('b').innerText()).trim();
    await card.locator('.xf-hit').click();
    const p = await readPage(page);
    check(`${kind}: the page is the card's`, bare(p.h1) === bare(name), `${name} / ${p.h1}`);
    check(`${kind}: the page opens on its photo, place and facts`, p.hero && p.where.length > 1 && p.facts >= 2, `${p.where}, ${p.facts} facts, ${p.photos} photos`);
    check(`${kind}: a photo carries its maker or licence`, !p.photos || p.credit.length > 3, p.credit.slice(0, 80));
    check(`${kind}: the page carries the Score${spec.why ? ', which opens why' : ''}`, p.score === (spec.why ? 'BUTTON' : 'SPAN'), p.score);
    check(`${kind}: every tab holds something`, p.tabs.length >= 2 && !p.empty.length, `${p.tabs.join('|')}${p.empty.length ? `, empty: ${p.empty.join()}` : ''}`);
    check(`${kind}: no untranslated key on the page`, !/\b(xp|xf|ox|mtn|lake|beach|trail|cycle|detail|dest)\.[a-z][A-Za-z.]+\b/.test(p.text), p.text.match(/\b(xp|xf|ox|mtn|lake|beach|trail|cycle|detail|dest)\.[a-z][A-Za-z.]+\b/)?.[0]);
    if (!spec.gpx) check(`${kind}: no route file where there is no route`, !/gpx|\bkml\b/i.test(p.text));
    if (spec.mind) check(`${kind}: the page says whether you may swim`, (await page.locator(spec.mind).first().textContent().catch(() => '')).trim().length > 12);
    check(`${kind}: the page does not scroll sideways`, p.over <= 0, `${p.over} px`);
    let map = await page.locator('.xp-page canvas').count();
    for (const key of p.tabs) {
      if (map) break;
      await page.locator(`.xp-page .xp-tabs [data-tab="${key}"]`).click();
      await page.locator('.xp-page [class*="map"]:visible').first().scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
      map = await page.locator('.xp-page canvas').first().waitFor({ state: 'attached', timeout: 2500 }).then(() => 1, () => 0);
    }
    check(`${kind}: the page draws it on a map`, map > 0);
    await page.goBack();
    await page.locator('.xp-page').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(700);
    const top = await page.evaluate(() => [...document.querySelectorAll('.xf-tab')].find((e) => e.getClientRects().length)?.scrollTop);
    check(`${kind}: Back lands where the list was`, Math.abs(top - 900) <= 2, String(top));
  } catch (e) {
    check(`${kind}: the phone pass ran`, false, e.message.split('\n').slice(0, 3).join(' '));
  }
  check(`${kind}: no page errors on a phone`, !errors.length, [...new Set(errors)].slice(0, 3).join(' | '));
  await ctx.close();
}

async function desktop(kind) {
  const { ctx, page, errors } = await fresh({ viewport: { width: 1440, height: 900 } });
  try {
    await openList(page, kind);
    check(`${kind}, desktop: cards in the grid`, await page.locator(CARD).count() >= 12);
    check(`${kind}, desktop: nothing scrolls sideways`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator(CARD).nth(1).locator('.xf-hit').click();
    const p = await readPage(page);
    check(`${kind}, desktop: the page opens with its tabs`, !!p.h1 && p.tabs.length >= 2 && !p.empty.length, `${p.h1}: ${p.tabs.join('|')}`);
    await page.locator('.xp-back').click();
    await page.locator('.xp-page').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
    check(`${kind}, desktop: the way back is the list`, await page.locator(CARD).first().isVisible());
  } catch (e) {
    check(`${kind}: the desktop pass ran`, false, e.message.split('\n').slice(0, 3).join(' '));
  }
  check(`${kind}: no page errors on a desktop`, !errors.length, [...new Set(errors)].slice(0, 3).join(' | '));
  await ctx.close();
}

/** One record served changed, opened by its own link at 360 px. */
async function edge(kind, label, mutate, assert, optional = false) {
  const { hash, land, edge: [id, cc] } = SPEC[kind];
  const { ctx, page } = await fresh({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  await page.route(`**/${kind}/*.json`, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    const list = Array.isArray(body) ? body : (Object.values(body).find(Array.isArray) || []);
    for (const row of list) if (row && row.id === id) mutate(row);
    await route.fulfill({ response: res, json: body });
  });
  try {
    await page.goto(at(`#${hash}=${id}&${land}=${cc}`), { waitUntil: 'domcontentloaded', timeout: 60000 });
    const opened = await page.locator('.xp-page .xp-head h1').waitFor({ timeout: optional ? 15000 : 60000 }).then(() => true, () => false);
    if (!opened && optional) check(`${kind}: ${label}`, true, 'the loader drops it, so no page opens');
    else { await page.waitForTimeout(1200); await assert(page, `${kind}: ${label}`); }
  } catch (e) {
    check(`${kind}: ${label}`, false, e.message.split('\n')[0]);
  }
  await ctx.close();
}

for (const kind of (process.env.KINDS || Object.keys(SPEC).join()).split(',')) {
  await phone(kind);
  await desktop(kind);
  if (!SPEC[kind].edge) continue;
  await edge(kind, 'a record with no point never opens with an empty map box', (r) => { r.lat = null; r.lon = null; },
    async (p, label) => check(label, await p.locator('.xp-page .ox-route-map').count() === 0), true);
  await edge(kind, 'a 100 character name wraps inside the column', (r) => { r.name = 'Donaudampfschifffahrtsgesellschaftskapitaensmuetze und Grossglocknerhochalpenstrasse Nationalpark'; },
    async (p, label) => {
      const [l, r, words, over] = await p.evaluate(() => {
        const e = document.querySelector('.xp-page .xp-head h1');
        const b = e.getBoundingClientRect();
        return [b.left, b.right, e.textContent, document.documentElement.scrollWidth - document.documentElement.clientWidth];
      });
      // The title must really be the long one, or the check is vacuous.
      check(label, /Donaudampf/.test(words) && over <= 0 && l >= 0 && r <= 360, `overflow ${over} px, title ${Math.round(l)} to ${Math.round(r)}`);
    });
}
await browser.close();
console.log(fails ? `\n${fails} failed` : '\nAll checks passed.');
process.exit(fails ? 1 : 0);
