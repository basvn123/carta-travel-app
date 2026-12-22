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
// The R2 data (the flight index) answers a local server without CORS; pass it
// through so a flight is priced and the trip page's pass shows (judgement trips 2).
await ctx.route('https://data.carta-europetravel.com/**', async (route) => {
  try { const r = await route.fetch(); await route.fulfill({ response: r, headers: { ...r.headers(), 'access-control-allow-origin': '*' } }); } catch { route.abort(); }
});
// The element that scrolls a page: the nearest scrolling ancestor, else the document.
const scrollerOf = (sel) => page.evaluate((s) => {
  let el = document.querySelector(s);
  while (el && !(el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
  const sc = el || document.scrollingElement;
  document.querySelectorAll('[data-vpt-scroller]').forEach((x) => x.removeAttribute('data-vpt-scroller'));
  sc.setAttribute('data-vpt-scroller', '');
  return { h: sc.scrollHeight, view: sc.clientHeight };
}, sel);
const scrollStep = (y) => page.evaluate((top) => { const sc = document.querySelector('[data-vpt-scroller]') || document.scrollingElement; sc.scrollTop = top; window.scrollTo(0, top); }, y);
const shot = (n, full = false) => page.screenshot({ path: `${OUT}/${W}-${LANG}-${n}.png`, fullPage: full }).catch(() => {});
const results = [];
let tabDays = NaN;
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`[${W} ${LANG}] ${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `  (${extra})` : ''}`); };
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

// readmock: the booking read answers from the seam (owner's answer 2's check).
// K1 Plan round 2: Verras me opens the surprise card now, so the trips are
// reached the way a traveller reaches them: Plan with Viantra, the basics
// (Nothing yet, a couple, Cheapest, the start as it is), then Show my trips.
const WALK = {
  en: { go: /^Plan with Viantra/i, nothing: /^Nothing yet$/, couple: /^As a couple$/, cheapest: 'Cheapest' },
  nl: { go: /^Plan met Viantra/i, nothing: /^Nog niets$/, couple: /^Met z.n twee.n$/, cheapest: 'Goedkoopst' },
}[LANG] || null;
async function toTrips(p) {
  if (!WALK) throw new Error(`no walk for ${LANG}`);
  const main = async () => { await p.locator('[data-foot="main"]:visible').first().click({ timeout: 15000 }); await p.waitForTimeout(900); };
  await p.getByRole('button', { name: WALK.go }).first().click({ timeout: 60000 });
  await p.waitForTimeout(900);
  await p.getByText(WALK.nothing).first().click({ timeout: 15000 });
  await main();
  await p.getByText(WALK.couple).first().click({ timeout: 15000 });
  await main();
  await p.locator(`[aria-label^="${WALK.cheapest}"]`).first().click({ timeout: 15000 });
  await main();
  await main();
}
await page.goto(`${BASE}/?tab=plan&readmock`, { waitUntil: 'domcontentloaded' });
await toTrips(page);
// The wait.
// Judgement plan A (the wait against its picture): no dock under it, the
// three lines from the first frame, no trip or photo on two cards at once.
let sawWait = false;
const waitSeen = { dock: 0, lines: [], twice: [], names: 0, frames: 0 };
for (let i = 0; i < 120; i++) {
  await page.waitForTimeout(120);
  const w = await page.evaluate(() => {
    const el = document.querySelector('.tff-wait');
    if (!el) return null;
    const nav = document.querySelector('.bottom-nav');
    const cards = [...el.querySelectorAll('.tff-wait-card:not(.is-wait)')];
    const ids = cards.map((c) => c.getAttribute('data-trip') || c.querySelector('.tff-wait-photo.is-top')?.getAttribute('data-trip')).filter(Boolean);
    const srcs = cards.map((c) => (c.querySelector('.tff-wait-photo.is-top img') || c.querySelector('img') || {}).currentSrc || '').filter(Boolean);
    return {
      dock: Boolean(nav && nav.getBoundingClientRect().height > 0 && getComputedStyle(nav).display !== 'none' && getComputedStyle(nav).visibility !== 'hidden'),
      lines: el.querySelectorAll('.tff-wait-line').length,
      full: el.querySelectorAll('.tff-wait-cards').length > 0,
      twice: ids.length !== new Set(ids).size || srcs.length !== new Set(srcs).size,
      names: el.querySelectorAll('.tff-wait-card:not(.is-wait) .tff-wait-name').length,
      shown: cards.length,
    };
  });
  if (w) {
    sawWait = true;
    waitSeen.frames += 1;
    if (w.dock) waitSeen.dock += 1;
    if (w.full) waitSeen.lines.push(w.lines);
    if (w.twice) waitSeen.twice.push(i);
    if (w.shown && w.names < w.shown) waitSeen.names += 1;
    if (i % 6 === 0) await shot(`wait-${i}`);
  }
  if (await page.locator('.tff-trips').count()) break;
}
check('the wait showed', sawWait);
if (W < 1024) check('wait: no dock under it', waitSeen.dock === 0, `${waitSeen.dock} of ${waitSeen.frames} frames`);
check('wait: the lines stand from the first frame of the search', waitSeen.lines.length > 0 && waitSeen.lines.every((n) => n >= 2), waitSeen.lines.join(','));
check('wait: no trip or photo on two cards at once', waitSeen.twice.length === 0, waitSeen.twice.join(','));
check('wait: a card with a photo carries its name', waitSeen.names === 0, `${waitSeen.names} frames without`);
await page.waitForSelector('.tff-trips', { timeout: 120000 }).catch(() => {});
await page.waitForFunction(() => !document.querySelector('.tff-trips .tff-pricing'), null, { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(800);
// K1 Plan round 2 (lane L, comp v4 final-06 and final-07): the head (back,
// the title, Swipen / Lijst / Kaart), the one-line ticket, Help me kiezen and
// Sorteren en filters, then the swipe deck or the list cards, each with the
// flight's own slot. Swipen opens on a phone; the checks below read the list.
await shot('swipe');
const views = page.locator('.r2l-views [role="radio"]');
check('head: the view switch (Swipen, Lijst' + (W < 1024 ? ', Kaart)' : ')'), (await views.count()) === (W < 1024 ? 3 : 2), String(await views.count()));
check('head: back and the title, no gear', (await page.locator('.r2l-head .pf-head-back').count()) === 1 && (await page.locator('.r2l-head .r2l-title').count()) === 1
  && (await page.locator('.r2l-head .pf-round:not(.pf-head-back)').count()) === 0);
check('list: the one-line ticket', (await page.locator('.r2l-tk-wrap .r2-tk--line').count()) === 1);
check('list: no old fact cells, no Style tab', (await page.locator('.tff-facts, .tff-trips > .style-tab').count()) === 0);
check('list: Help me kiezen and Sorteren en filters', (await page.locator('.r2l-tools .r2l-pill').count()) === 2);
// The swipe deck: one card a trip, a stamp a trip, the arrows move it.
if (W < 1024) {
  const deck = await page.evaluate(() => ({ cards: document.querySelectorAll('.r2l-deck .r2s-card').length, stamps: document.querySelectorAll('.r2l-stamp').length }));
  check('swipe: a stamp for every card', deck.cards > 0 && deck.cards === deck.stamps, JSON.stringify(deck));
  await page.locator('.r2l-deck').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(900);
  const on = await page.evaluate(() => [...document.querySelectorAll('.r2l-stamp')].findIndex((s) => s.classList.contains('is-on')));
  check('swipe: an arrow key moves to the next trip and its stamp', on === 1, String(on));
  const fsDeck = await page.evaluate(() => [...document.querySelectorAll('.r2s-card')].every((c) => c.querySelector('.r2l-fs.is-open, .r2l-fs.is-none, .r2l-fs.is-priced')));
  check('swipe: every card has its flight slot', fsDeck);
}
// The list.
await views.nth(1).click();
await page.waitForTimeout(800);
await shot('list');
for (let i = 1; i <= 3; i++) { await page.mouse.wheel(0, 700); await page.waitForTimeout(400); await shot(`list-s${i}`); }
await page.mouse.wheel(0, -5000); await page.waitForTimeout(400);
check('list: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
const cards = await page.locator('.tff-list > li .r2l-card').count();
check('list: cards', cards > 0, String(cards));
const best = await page.evaluate(() => [...document.querySelectorAll('.r2l-card .r2l-tag')].length);
check('list: one best fit or planned tag at most', best <= 2, String(best));
check('list: no "AI" text', !(await page.evaluate(() => [...document.querySelectorAll('.tff-trips *')].some((e) => e.childElementCount === 0 && e.textContent.trim() === 'AI'))));
// The flight's own slot on every card, in one of its three states.
const fsList = await page.evaluate(() => [...document.querySelectorAll('.r2l-card')].map((c) => (c.querySelector('.r2l-fs')?.className.match(/is-(open|none|priced)/) || [])[1] || 'missing'));
check('list: every card has its flight slot (open, none or priced)', fsList.length > 0 && !fsList.includes('missing'), fsList.join(','));
// The column beside a photo never runs taller than the photo.
const tall = await page.evaluate(() => [...document.querySelectorAll('.r2l-card')].filter((c) => {
  const ph = c.querySelector('.r2l-ph').getBoundingClientRect();
  return Math.max(...[...c.querySelectorAll('.r2l-col *')].map((x) => x.getBoundingClientRect().bottom)) > ph.bottom + 3;
}).length);
check('list: no column taller than its photo', tall === 0, String(tall));
// Targets under 769: a control drawn smaller reaches 44 px through its ::after.
if (W < 769) {
  const small = await page.evaluate(() => [...document.querySelectorAll('.tff-trips button, .tff-trips a, .tff-trips [role="radio"]')]
    .filter((e) => !e.matches('.tff-card-open, .r2l-open') && !e.closest('.pf-refine'))
    .filter((e) => {
      const r = e.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0) || getComputedStyle(e).visibility === 'hidden') return false;
      const a = getComputedStyle(e, '::after');
      const grow = a.content !== 'none' && a.position === 'absolute'
        ? { x: -(parseFloat(a.left) || 0) - (parseFloat(a.right) || 0), y: -(parseFloat(a.top) || 0) - (parseFloat(a.bottom) || 0) } : { x: 0, y: 0 };
      return r.width + Math.max(0, grow.x) < 43.5 || r.height + Math.max(0, grow.y) < 43.5;
    })
    .map((e) => `${e.className || e.tagName}:${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
  check('list: every control 44 by 44', small.length === 0, small.slice(0, 6).join(' | '));
}
// Every printed total equals formatMoney of a number (no NaN, no bare symbol).
const figs = await page.locator('.r2l-fig b').allTextContents();
check('list: figures are money or Not yet', figs.every((f) => /\d/.test(f) || /Not yet|Nog niet|Noch nicht|Pas encore|Todavía no|Non ancora/i.test(f)), figs.slice(0, 4).join(', '));
// The card menu: two items.
const dots = page.locator('.r2l-card .tff-card-dots').first();
if (await dots.count()) {
  const v0 = await page.evaluate(() => window.__vib);
  await dots.tap();
  await page.waitForTimeout(500);
  await shot('menu');
  const items = await page.locator('.tff-card-sheet .tff-card-item').count();
  check('card menu: exactly two items', items === 2, String(items));
  const names = () => page.locator('.r2l-card .r2l-name').allTextContents();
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
const ticks = page.locator('.r2l-card .r2l-cmp');
if ((await ticks.count()) >= 2) {
  await ticks.nth(0).click();
  await ticks.nth(1).click();
  await page.waitForTimeout(400);
  check('two ticks: the dark line with Compare', (await page.locator('.tff-dline .tff-cmp-open').count()) === 1);
  await shot('ticked');
  // Commit 7: Compare in sentences under two postcards, no table.
  await page.locator('.tff-dline .tff-cmp-open').first().click();
  await page.waitForSelector('.tff-cmp-sheet', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(600);
  await shot('compare');
  const cmp = await page.evaluate(() => {
    const sh = document.querySelector('.tff-cmp-sheet');
    if (!sh) return null;
    return {
      cards: sh.querySelectorAll('.tff-cmp-pc').length,
      says: [...sh.querySelectorAll('.tff-cmp-says > li')].map((l) => l.textContent.trim()).filter(Boolean),
      same: sh.querySelector('.tff-cmp-same')?.textContent.trim() || '',
      tables: sh.querySelectorAll('table').length,
      main: [...sh.querySelectorAll('[data-foot="main"]')].map((b) => b.textContent.trim()),
      names: [...sh.querySelectorAll('.tff-cmp-name')].map((b) => b.textContent.trim()),
      dash: /[–—·]/.test(sh.textContent),
      nan: /NaN|undefined|\{[a-z]+\}/.test(sh.textContent),
      overflow: sh.scrollWidth - sh.clientWidth,
    };
  });
  check('compare: the sheet opens', cmp != null);
  if (cmp) {
    check('compare: two postcards', cmp.cards === 2, String(cmp.cards));
    check('compare: sentences present', cmp.says.length > 0 || cmp.same.length > 0, cmp.says.slice(0, 2).join(' | '));
    check('compare: no table', cmp.tables === 0, String(cmp.tables));
    check('compare: one main button, named after the trip leaned to', cmp.main.length === 1 && cmp.names.some((n) => cmp.main[0].includes(n)), `${cmp.main.join(',')} / ${cmp.names.join(',')}`);
    check('compare: no dash, middot, NaN or bare key', !cmp.dash && !cmp.nan);
    check('compare: no sideways scroll', cmp.overflow <= 1, `${cmp.overflow}px`);
    // Judgement trips 5: honest totals, the trips' lengths, no empty band, words for small numbers.
    const j5 = await page.evaluate(() => {
      const sh = document.querySelector('.tff-cmp-sheet');
      const pcs = [...sh.querySelectorAll('.tff-cmp-pc')];
      return {
        units: pcs.map((pc) => pc.querySelector('.tff-cmp-total small')?.textContent.trim() || ''),
        priceSay: sh.querySelector('.tff-cmp-says [data-say="price"]')?.textContent.trim() || '',
        nightsSay: sh.querySelector('.tff-cmp-says [data-say="nights"]')?.textContent.trim() || '',
        title: sh.querySelector('.fsheet-title')?.textContent.trim() || '',
        same: sh.querySelector('.tff-cmp-same')?.textContent.trim() || '',
        note: sh.querySelector('.tff-cmp-note')?.textContent.trim() || '',
        noteMark: Boolean(sh.querySelector('.tff-cmp-note > i')),
        whenCols: [...sh.querySelectorAll('.tff-cmp-whens li')].map((li) => [...li.children].map((c) => Math.round(c.getBoundingClientRect().left))),
        whenOver: [...sh.querySelectorAll('.tff-cmp-whens li > *')].some((c) => c.scrollWidth > c.clientWidth + 1),
        allRow: (() => { const r = sh.querySelector('.tff-cmp-row.is-all')?.getBoundingClientRect(); const c = sh.querySelector('.tff-cmp-row.is-all .tff-cmp-chev')?.getBoundingClientRect(); const o = sh.querySelector('.tff-cmp-says .tff-cmp-chev')?.getBoundingClientRect(); return r && c ? { h: Math.round(r.height), chev: Math.round(c.right), other: o ? Math.round(o.right) : null, w: Math.round(r.width), list: Math.round(sh.querySelector('.tff-cmp-says').getBoundingClientRect().width) } : null; })(),
        band: pcs.map((pc) => Math.round(pc.querySelector('.tff-cmp-cap').getBoundingClientRect().top - pc.querySelector('.tff-cmp-photo').getBoundingClientRect().bottom)),
        line: Boolean(sh.querySelector('.tff-cmp-line')),
        whens: pcs.map((pc) => pc.querySelector('.tff-cmp-when')?.textContent.trim() || ''),
        text: sh.textContent,
      };
    });
    const soFar = j5.units.some(Boolean);
    check('compare: a postcard total that is not whole says so (so far / without the flight)', !soFar || j5.units.filter(Boolean).every((u) => u.length > 1), JSON.stringify(j5.units));
    check('compare: no price sentence and no cheaper in the title while a total is not whole', !soFar || (!j5.priceSay && (LANG !== 'en' || !/cheaper/i.test(j5.title))), `${j5.priceSay} / ${j5.title}`);
    // Owner, checkpoint F note 1: what is not priced yet is its own quiet line with its mark;
    // the dates stand a line a trip in aligned columns; All the figures is a row of the list.
    check('compare: a total held back is said in words', !soFar || j5.note.length > 0, j5.note);
    check('compare: the held back line carries its mark', !j5.note || j5.noteMark);
    check('compare: dates a line a trip, in aligned columns, nothing cut', j5.whenCols.length === 0
      || (j5.whenCols.every((c) => c.length === 3 && c[1] === j5.whenCols[0][1] && c[2] >= c[1]) && !j5.whenOver), JSON.stringify(j5.whenCols));
    check('compare: All the figures is a full row with its chevron at the row\'s end', Boolean(j5.allRow) && j5.allRow.h >= 44 && j5.allRow.w === j5.allRow.list
      && (j5.allRow.other == null || Math.abs(j5.allRow.chev - j5.allRow.other) <= 1), JSON.stringify(j5.allRow));
    check('compare: no empty band between photo and name', j5.band.every((b) => b <= 12), JSON.stringify(j5.band));
    // Build to match: two short postcards, the name and the total on one row (the picture's 84 px photo).
    const pcs = await page.evaluate(() => [...document.querySelectorAll('.tff-cmp-cards.is-2 .tff-cmp-pc')].map((pc) => {
      const ph = pc.querySelector('.tff-cmp-photo').getBoundingClientRect();
      const nm = pc.querySelector('.tff-cmp-name').getBoundingClientRect();
      const tot = pc.querySelector('.tff-cmp-total').getBoundingClientRect();
      return { photo: Math.round(ph.height), oneRow: tot.top < nm.bottom && nm.top < tot.bottom, when: Boolean(pc.querySelector('.tff-cmp-when')) };
    }));
    check('compare: short postcards, name and total on one row, no dates line on them', pcs.every((p) => p.photo <= 96 && p.oneRow && !p.when), JSON.stringify(pcs));
    // Owner, checkpoint F note 1 (after): "Rom e". Each word of a name is measured on its
    // own: a word broken over two lines has two line boxes. The postcards are tilted, so
    // boxes are counted, not compared by height, and the lines come from the untilted layout.
    const words = await page.evaluate(() => [...document.querySelectorAll('.tff-cmp-cards .tff-cmp-name > span')].map((s) => {
      const node = s.firstChild;
      if (!node || node.nodeType !== 3) return { split: [], one: true };
      const split = [];
      for (const m of node.data.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
        if ([...r.getClientRects()].filter((b) => b.width > 0).length > 1) split.push(m[0]);
      }
      const lh = parseFloat(getComputedStyle(s).lineHeight);
      const lines = lh > 0 ? Math.round(s.offsetHeight / lh) : 0;
      return { split, words: node.data.trim().split(/\s+/).length, lines };
    }));
    check('compare: a postcard name never breaks inside a word', words.every((w) => w.split.length === 0), JSON.stringify(words));
    check('compare: a one-word postcard name takes one line', words.every((w) => w.words > 1 || w.lines === 1), JSON.stringify(words));
    check('compare: the dates and nights shown, once for both or on each postcard', j5.line || j5.whens.every(Boolean), JSON.stringify(j5.whens));
    check('compare: the nights in one sentence, not one a trip', !j5.nightsSay || LANG !== 'en' || (j5.nightsSay.match(/night/g) || []).length === 1, j5.nightsSay);
    check('compare: a small party in words, never "the 2 of you"', LANG !== 'en' || !/the \d of you|\bfor \d\b/i.test(j5.text), j5.text.match(/the \d of you|\bfor \d\b/i)?.[0] || '');
    const vb = await page.evaluate(() => window.__vib);
    await page.locator('.tff-cmp-photo').nth(1).tap();
    await page.waitForTimeout(300);
    const leaned = await page.evaluate(() => ({
      pressed: [...document.querySelectorAll('.tff-cmp-photo')].map((b) => b.getAttribute('aria-pressed')),
      main: document.querySelector('.tff-cmp-sheet [data-foot="main"]')?.textContent.trim() || '',
      name: document.querySelectorAll('.tff-cmp-name')[1]?.textContent.trim() || '',
    }));
    check('compare: a tap on a photo leans to it and the pill takes its name', leaned.pressed[1] === 'true' && leaned.pressed[0] === 'false' && leaned.main.includes(leaned.name), JSON.stringify(leaned));
    check('compare: one vibrate for the lean', (await page.evaluate(() => window.__vib)) - vb === 1);
    const fold = page.locator('.tff-cmp-says button.tff-cmp-row').first();
    if (await fold.count()) {
      await fold.click();
      await page.waitForTimeout(300);
      check('compare: a sentence opens its figures', (await page.locator('.tff-cmp-says .tff-cmp-figs .tff-cmp-fig').count()) > 1);
      // Build to match (2026-12-03): a row no trip has a figure for is left out of
      // a sentence's fold (it read "Not available yet" twice), and a priced
      // flight's airline carries its own mark.
      const folded = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('.tff-cmp-says .tff-cmp-figs .tff-cmp-fig:not(.is-head)')];
        const empty = rows.filter((r) => { const cells = [...r.children].slice(1); return cells.length > 0 && cells.every((c) => c.querySelector('.not-yet')); }).length;
        const air = [...document.querySelectorAll('.tff-cmp-says .tff-cmp-air')];
        return { empty, air: air.length, marks: air.filter((a) => a.querySelector('img, svg')).length, named: air.filter((a) => a.textContent.trim()).length };
      });
      check('compare: an opened sentence shows no row without a figure', folded.empty === 0, String(folded.empty));
      check('compare: an airline in the fold carries its mark and its name', folded.air === 0 || (folded.named === folded.air && folded.marks > 0), JSON.stringify(folded));
      await shot('compare-open');
    }
    await page.locator('.tff-cmp-all .tff-cmp-row').click();
    await page.waitForTimeout(300);
    const allRows = await page.locator('.tff-cmp-all .tff-cmp-fig:not(.is-head)').count();
    check('compare: All the figures holds every figure row', allRows >= 7, String(allRows));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }
  await ticks.nth(0).click();
  await ticks.nth(1).click();
}
// The sort and the filters, one sheet (K1 Plan round 2).
await page.locator('.r2l-tools .r2l-pill:not(.is-main)').click();
await page.waitForTimeout(500);
check('sort and filters: five sorts in the sheet', (await page.locator('.tff-filters-sheet [role="radio"]').count()) === 5);
check('sort and filters: one main button', (await page.locator('.tff-filters-sheet [data-foot="main"]').count()) === 1);
await shot('filters');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
// Help me kiezen: a sheet over the list, a bar of fixed length, back to the list on close.
await page.locator('.r2l-tools .r2l-pill.is-main').click();
await page.waitForTimeout(700);
const bar = await page.locator('.r2h .r2h-bar i').count();
check('Help me kiezen: the sheet with its bar', bar > 1, String(bar));
await shot('help');
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
check('Help me kiezen: closing returns to the list', (await page.locator('.r2h').count()) === 0 && (await page.locator('.r2l-card').count()) > 0);
// The ticket's tap opens the trip settings (the basics).
await page.locator('.r2l-tk-wrap .r2-tk--line').click();
await page.waitForTimeout(700);
check('the ticket opens the trip settings', (await page.locator('.fsheet, [role="dialog"]').count()) > 0);
await shot('ticket-settings');
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
// Map view below 1024.
if (W < 1024) {
  await views.nth(2).click();
  await page.waitForTimeout(2500);
  await shot('map');
  check('map view shows', await page.locator('.tff-map, .tff-mapview').first().isVisible().catch(() => false));
  await views.nth(1).click();
  await page.waitForTimeout(500);
}
if (W < 1024) check('dock: the bottom nav shows on the list', await page.locator('.bottom-nav').first().isVisible().catch(() => false));
// A found trip (plan section 4, checks 3, 5, 8, 9): one main button, no
// flight source line or Rounding line, the lines add up, no dock below 1024,
// back left-most.
const SOURCE = /Google Flights|checked \d|may have changed|Rounding|Live check/i;
await page.locator('.r2l-card .r2l-ph').first().click({ position: { x: 30, y: 60 } });
await page.waitForSelector('.tff-tp', { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1200);
await shot('found');
let foundNotYet = [];
if (await page.locator('.tff-tp').count()) {
  const ft = await page.locator('.tff-tp').innerText();
  check('found trip: no source, checked time or Rounding line', !SOURCE.test(ft), (ft.match(SOURCE) || [''])[0]);
  check('found trip: one main button', (await page.locator('.tff-tp [data-foot="main"]:visible').count()) === 1);
  check('found trip: no button in the price block', (await page.locator('.ft2-price .btn-primary, .tff-tp-acts').count()) === 0);
  if (W < 1024) check('found trip: no dock', !(await page.locator('.bottom-nav').first().isVisible().catch(() => false)));
  check('found trip: back is the left-most control', await page.evaluate(() => document.querySelector('.tff-tp-bar button')?.classList.contains('tff-tp-back')));
  // K1 Plan round 2 (lane D, comp v4): one figure with two words to flip,
  // the split as circles whose printed figures add up to it, the flight in
  // its own slot (open, none or priced), one terracotta pill.
  const reading = () => page.evaluate(() => {
    const num = (x) => Number(String(x).replace(/[^\d]/g, ''));
    const p = document.querySelector('.ft2-price');
    return {
      total: num(p?.querySelector('.ft2-fig-n .hs-fig')?.textContent || ''),
      lines: [...(p?.querySelectorAll('.ft2-split .money') || [])].map((e) => num(e.textContent)),
      flips: [...(p?.querySelectorAll('.ft2-flip') || [])].map((e) => e.textContent),
      text: p?.innerText || '',
    };
  });
  const r0 = await reading();
  check('found trip: the printed parts add up to the figure', r0.lines.length > 0 && r0.lines.reduce((a, b) => a + b, 0) === r0.total, `${r0.lines.join('+')}=${r0.total}`);
  const pillTotal = await page.evaluate(() => {
    const txt = String(document.querySelector('.ft2-go-wrap.is-dock .ft2-go small, .ft2-go-wrap.is-side .ft2-go small')?.textContent || '');
    return Number((txt.match(/\d[\d.,\u00a0\u202f ]*\d|\d/) || [''])[0].replace(/[^\d]/g, ''));
  });
  check('found trip: the pill carries the whole trip figure', pillTotal === r0.total, `${pillTotal} / ${r0.total}`);
  const flipsBox = await page.evaluate(() => [...document.querySelectorAll('.ft2-flip')].map((e) => Math.round(e.getBoundingClientRect().height)));
  check('price: the two words to flip, each 44 px', flipsBox.length >= 1 && flipsBox.every((h) => h >= 44), flipsBox.join(','));
  const ground = await page.evaluate(() => getComputedStyle(document.querySelector('.ft2-price')).backgroundColor);
  check('price: no card ground', /rgba\(0, 0, 0, 0\)|transparent/.test(ground), ground);
  const fly = await page.evaluate(() => [...document.querySelectorAll('.ft2-bub[data-part="flight"]')].map((e) => e.dataset.state));
  check('price: the flight has its own slot in one of three states', fly.length === 1 && ['open', 'none', 'priced'].includes(fly[0]), fly.join(','));
  const flightPriced = fly[0] === 'priced';
  const circles = await page.evaluate(() => [...document.querySelectorAll('.ft2-split .ft2-bub')].map((b) => ({
    icon: Boolean(b.querySelector('svg')),
    sub: b.querySelector('small')?.textContent || '',
  })));
  check('price: every circle has its icon and a short word', circles.length > 0 && circles.every((c) => c.icon && c.sub && c.sub.length <= 28), JSON.stringify(circles));
  const pillLine = await page.evaluate(() => {
    const e = document.querySelector('.ft2-go-wrap.is-dock .ft2-go small');
    if (!e || !e.offsetParent) return null;
    return Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight || '17'));
  });
  if (pillLine != null) check('found trip: the pill\'s words on one line', pillLine <= 1, String(pillLine));
  if (W < 769) {
    await scrollStep(0);
    const first = await page.evaluate(() => {
      const r = (q) => document.querySelector(q)?.getBoundingClientRect() || null;
      const slide = r('.ft2-hero .tff-gal-slide');
      const fig = r('.ft2-fig-n');
      const go = r('.ft2-go-wrap.is-dock .ft2-go');
      return {
        photo: slide ? Math.round(slide.height) : null,
        figBottom: fig ? Math.round(fig.bottom) : null,
        goTop: go ? Math.round(go.top) : null,
        name: parseFloat(getComputedStyle(document.querySelector('.ft2-title')).fontSize),
        facts: [...document.querySelectorAll('.ft2-fact')].every((f) => f.querySelector('.ft2-fact-ic svg')),
      };
    });
    check('found trip: the photo carries the screen (the comp\'s 440 px)', first.photo != null && Math.abs(first.photo - 440) <= 2, `${first.photo}px`);
    check('found trip: the figure is on the first screen', first.figBottom != null && first.goTop != null && first.figBottom <= first.goTop, `${first.figBottom} / ${first.goTop}`);
    check('found trip: the name large on the photo', first.name >= 36, `${first.name}px`);
    check('found trip: each fact led by its icon', first.facts);
  }
  // The flight sheet (the picture's "Getting there"): the pass with the airline's own mark, "Book", one plain row that
  // opens the same choices; no live check line and no grey button as furniture; the cross returns to the circle.
  const flightRow = page.locator('.ft2-bub[data-part="flight"][data-state="priced"]').first();
  if (flightPriced && await flightRow.count()) {
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.querySelectorAll('.pf, .pf-stage').forEach((e) => { e.scrollTop = 0; });
      document.querySelector('.ft2-bub[data-part="flight"]')?.scrollIntoView({ block: 'center' });
      window.__vib = 0;
    });
    await page.waitForTimeout(400);
    await flightRow.tap();
    await page.waitForSelector('.tff-pick-sheet', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await shot('flight-sheet');
    const fs1 = await page.evaluate(() => {
      const sh = document.querySelector('.tff-pick-sheet');
      const vis = (e) => e && e.getBoundingClientRect().height > 0;
      return {
        open: Boolean(sh),
        title: sh?.querySelector('.fsheet-title')?.textContent || '',
        pass: sh?.querySelectorAll('.tff-pass').length || 0,
        mark: sh?.querySelectorAll('.tff-pass .flt-mark').length || 0,
        book: [...(sh?.querySelectorAll('.tff-pass-book') || [])].map((a) => a.getAttribute('href') || '').filter(Boolean).length,
        live: [...(sh?.querySelectorAll('.tff-tp-flightday, .tff-flights-note') || [])].filter(vis).length,
        text: sh?.innerText || '',
        foot: sh?.querySelectorAll('.tff-pick-foot').length || 0,
        disabled: sh?.querySelectorAll('button:disabled').length || 0,
        row: sh?.querySelector('.tff-fl-row')?.getAttribute('aria-expanded') || '',
        radios: sh?.querySelectorAll('[role="radio"]').length || 0,
        vib: window.__vib,
        under: Boolean(document.querySelector('.tff-tp .ft2-price')),
      };
    });
    check('flight sheet: opens over the trip, one vibrate', fs1.open && fs1.under && fs1.vib === 1, JSON.stringify({ open: fs1.open, under: fs1.under, vib: fs1.vib }));
    if (LANG === 'en') check('flight sheet: named "Getting there"', fs1.title === 'Getting there', fs1.title);
    check('flight sheet: one pass with the airline\'s mark', fs1.pass === 1 && fs1.mark >= 1, `${fs1.pass} / ${fs1.mark}`);
    check('flight sheet: Book is a link out', fs1.book === 1, String(fs1.book));
    check('flight sheet: no live check or "could not load" line as furniture', fs1.live === 0 && !/Live check|Could not load/i.test(fs1.text), String(fs1.live));
    check('flight sheet: no grey button, no picker until asked', fs1.foot === 0 && fs1.disabled === 0 && fs1.radios === 0 && fs1.row === 'false', JSON.stringify({ foot: fs1.foot, disabled: fs1.disabled, radios: fs1.radios, row: fs1.row }));
    await page.evaluate(() => { window.__vib = 0; });
    await page.locator('.tff-pick-sheet .tff-fl-row').tap();
    await page.waitForTimeout(500);
    await shot('flight-sheet-open');
    const fs2 = await page.evaluate(() => {
      const sh = document.querySelector('.tff-pick-sheet');
      return {
        row: sh?.querySelector('.tff-fl-row')?.getAttribute('aria-expanded') || '',
        radios: sh?.querySelectorAll('[role="radio"]').length || 0,
        boxed: [...(sh?.querySelectorAll('.tff-opt') || [])].filter((e) => parseFloat(getComputedStyle(e).borderTopWidth) > 0).length,
        vib: window.__vib,
      };
    });
    check('flight sheet: "Other flights" opens the same choices, as plain rows', fs2.row === 'true' && fs2.radios >= 1 && fs2.boxed === 0 && fs2.vib === 1, JSON.stringify(fs2));
    await page.locator('.tff-pick-sheet .fsheet-close').click();
    await page.waitForTimeout(500);
    check('flight sheet: the cross closes it, the trip stays', (await page.locator('.tff-pick-sheet').count()) === 0 && (await page.locator('.tff-tp .ft2-price').count()) === 1);
  }
  await page.locator('.ft2-split').first().scrollIntoViewIfNeeded().catch(() => {});
  await shot('found-price');
  // The four readings: flip the people, then the span, then the people, then the span (back to the start).
  const seen = [r0.total];
  const flips = page.locator('.ft2-price .ft2-flip');
  const nFlips = await flips.count();
  for (const i of nFlips === 2 ? [0, 1, 0, 1] : nFlips === 1 ? [0, 0] : []) {
    await flips.nth(i).click();
    await page.waitForTimeout(300);
    const v = await reading();
    seen.push(v.total);
    const name = v.flips.join(' / ');
    check(`price view ${name}: the parts add up to the figure`, v.lines.reduce((a, b) => a + b, 0) === v.total, `${v.lines.join('+')}=${v.total}`);
    check(`price view ${name}: no Rounding or source line`, !SOURCE.test(v.text));
    if (seen.length === 3) await shot('found-day');
  }
  if (nFlips) check('price: a flip changes the figure', new Set(seen).size > 1, seen.join(','));
  // Judgement trips 2, fix 2: the flight's minutes are never "door to door".
  const way = await page.evaluate(() => ({ door: document.querySelectorAll('.ft2-fact[data-fact="door"]').length }));
  check('found trip: no "door to door" fact', way.door === 0 && !/door to door/i.test(ft), JSON.stringify(way));
  // Fix 3: a Not yet line means the total is "so far", never "all in".
  const GROUP = { local: 'is-around', stay: 'is-stay', food: 'is-food', extras: 'is-extras', flight: 'is-travel' };
  foundNotYet = await page.evaluate((g) => [...document.querySelectorAll('.ft2-note.is-apart')].map((l) => g[l.dataset.part] || l.dataset.part), GROUP);
  const allIn = await page.evaluate(() => [document.querySelector('.ft2-unit'), document.querySelector('.ft2-go small')].filter(Boolean).map((e) => e.textContent).join(' | '));
  check('found trip: "all in" is not printed over a Not yet line', LANG !== 'en' || !foundNotYet.length || !/all in/.test(allIn), `${foundNotYet.join(',')}: ${allIn}`);
  check('found trip: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
  const lay = await page.evaluate(() => {
    const r = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const facts = [...document.querySelectorAll('.tff-tp .ft2-fact')].map((e) => Math.round(e.getBoundingClientRect().top));
    const price = r('.ft2-price');
    const intro = r('.ft2-intro > *');
    const hero = r('.ft2-hero');
    const band = r('.ft2-facts');
    return {
      facts,
      priceTop: price ? Math.round(price.top) : null,
      introTop: intro ? Math.round(intro.top) : null,
      gap: hero && band ? Math.round(band.top - hero.bottom) : null,
      liveLine: document.querySelectorAll('.tff-tp .tff-tp-flightday').length,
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
  // The page's end (comp v4): the pinned pill floats 24 px over the scroller's bottom.
  const strip = await page.evaluate(async () => {
    const dock = document.querySelector('.ft2-go-wrap.is-dock .ft2-go');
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
  if (strip != null) check('found trip: the pill floats 24 px over the foot', Math.abs(strip - 24) <= 2, `${strip}px`);
}
// The trip page (plan section 4, checks 3, 5, 9, 11, 13 and the More sheet):
// Plan this trip lands on it.
const planBtn = page.locator('.tff-tp [data-foot="main"]:visible').first();
if (await planBtn.count()) {
  await planBtn.click();
  await page.waitForSelector('.tpg-reel', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('trip');
  const on = await page.locator('.tpg-reel').count();
  check('trip page: shows', on > 0);
  if (on) {
    const tt = await page.locator('.tpg-reel').innerText();
    check('trip page: no source, checked time or Rounding line', !SOURCE.test(tt), (tt.match(SOURCE) || [''])[0]);
    check('trip page: three tabs, each with a count or a word under it', await page.evaluate(() => {
      const r = [...document.querySelectorAll('.tpg-seg [role="radio"]')];
      return r.length >= 2 && r.length <= 3 && r.slice(0, 2).every((b) => b.querySelector('.seg-sub')?.textContent.trim());
    }));
    // Judgement trips 4: the Itinerary tab's day count, held against "Day 1 of n" on the day.
    tabDays = Number((await page.locator('.tpg-seg [role="radio"]').first().locator('.seg-sub').innerText().catch(() => '')).match(/\d+/)?.[0] || NaN);
    check('trip page: back is the left-most control', await page.evaluate(() => document.querySelector('.tpg-top button')?.classList.contains('ts-back')));
    if (W < 1024) {
      check('trip page: one main button', (await page.locator('.tpg-reel [data-foot="main"]:visible').count()) === 1);
      check('trip page: no dock', !(await page.locator('.bottom-nav').first().isVisible().catch(() => false)));
    }
    check('trip page: no export block in the Itinerary', (await page.locator('.tpg-main .itin-export').count()) === 0);
    const br = await page.evaluate(() => {
      const days = [...document.querySelectorAll('.daystrip-day')].map((e) => e.getBoundingClientRect());
      const out = { n: days.length, bad: 0, nights: 0 };
      document.querySelectorAll('.daystrip-bracket[data-from]').forEach((b) => {
        const r = b.getBoundingClientRect();
        const a = days[Number(b.dataset.from) - 1];
        const z = days[Number(b.dataset.to) - 1];
        if (!a || !z || Math.abs(r.left - a.left) > 2 || Math.abs(r.right - z.right) > 2) out.bad += 1;
        out.nights += Number(b.dataset.nights);
      });
      return out;
    });
    check('trip page: each town bracket spans its own days, nights add up', br.n > 1 && br.bad === 0 && br.nights === br.n - 1, JSON.stringify(br));
    const pass = await page.evaluate(() => [...document.querySelectorAll('.itin-pass-foot')].map((f) => ({
      total: f.querySelector('.itin-pass-fig .money')?.textContent || '', makeup: f.querySelector('.itin-pass-makeup')?.textContent || '',
    })));
    // English figures only ("€1,234.50"); other languages skip the sum.
    const cents = (x) => Math.round(Number(String(x).replace(/[^\d.]/g, '')) * 100);
    const passOk = LANG !== 'en' || pass.every((p) => {
      const m = p.makeup.match(/(\d+) × (\S+)/);
      if (!m) return !p.makeup;
      const bags = (p.makeup.match(/plus (\S+)/) || [])[1];
      return Number(m[1]) * cents(m[2]) + (bags ? cents(bags) : 0) === cents(p.total);
    });
    check('trip page: a pass figure is its seats times the fare plus the bags', passOk, pass.length ? JSON.stringify(pass[0]) : 'no pass (no flight priced)');
    check('trip page: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
    // K1 all-tabs polish (notes 86, 87): no airport transfer in any row, nothing but discs on the line,
    // and below 1024 px one pill at the foot with the total inside, no dock edge over it.
    const calm = await page.evaluate(() => {
      const steps = document.querySelector('.tpg-reel .itin-steps');
      const x = steps.getBoundingClientRect().left + 28.5;
      const onLine = [...steps.querySelectorAll('b, small, span, time')].filter((e) => {
        if (e.closest('.itin-flight, .sr-only') || !e.textContent.trim() || e.children.length) return false;
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.left < x && r.right > x;
      }).map((e) => e.textContent.trim().slice(0, 30));
      const go = document.querySelector('.tpg-dock .tpg-dock-go');
      const edge = document.querySelector('.bottom-nav-edge');
      return {
        transfer: document.querySelectorAll('.transfer-picker, .itin-transfer, .itin-airport-hop, .itin-air').length, onLine,
        pill: go ? { n: document.querySelectorAll('.tpg-dock button').length, fig: go.querySelector('.money')?.textContent || '', edge: edge ? getComputedStyle(edge).display : 'none' } : null,
      };
    });
    check('trip page: no airport transfer, nothing crosses the line', calm.transfer === 0 && calm.onLine.length === 0, JSON.stringify(calm.onLine));
    if (W < 1024) check('trip page: the foot is one pill with the total inside, no dock edge over it', Boolean(calm.pill) && calm.pill.n === 1 && /\d/.test(calm.pill.fig) && calm.pill.edge === 'none', JSON.stringify(calm.pill));
    // Commit 5b (P51): a town has one menu, no row of icon buttons.
    check('trip page: one menu a town, no tool row', (await page.locator('.itin-stop-acts').count()) === 0
      && (await page.locator('.itin-stop-more').count()) === (await page.locator('.itin-stopcard.is-editable').count()));
    // K1 trip overview 5b (comp v4 section 2): a town with no stops yet is
    // one row on the line, a dashed plus and "Add a stop" (its accessible
    // name names the town), inside the screen; Add a city left the line for
    // the trip's More.
    const emptyTown = await page.evaluate(() => ({
      towns: document.querySelectorAll('.tpg-reel .itin-stopcard.is-editable').length,
      rows: [...document.querySelectorAll('.tpg-reel .itin-empty-town')].map((li) => {
        const b = li.querySelector('.itin-empty-town-add');
        const r = b.getBoundingClientRect();
        return { text: b.innerText.replace(/\s+/g, ' ').trim(), name: b.getAttribute('aria-label') || '', btnH: Math.round(r.height), inside: r.left >= 0 && r.right <= window.innerWidth + 0.5 };
      }),
      boxes: document.querySelectorAll('.tpg-reel .itin-empty-town-box').length,
      addTown: document.querySelectorAll('.tpg-reel .itin-add .itin-add-btn').length,
    }));
    check('trip page: each town with no stops is one Add a stop row on the line, in the screen; no Add a city row',
      emptyTown.towns > 0 && emptyTown.rows.length === emptyTown.towns && emptyTown.boxes === 0 && emptyTown.addTown === 0
      && emptyTown.rows.every((b) => b.btnH >= 44 && b.inside)
      && (LANG !== 'en' || emptyTown.rows.every((b) => b.text === 'Add a stop' && /^Add a stop in .+/.test(b.name))),
    JSON.stringify(emptyTown).slice(0, 300));
    await page.locator('.tpg-reel .trip-more-btn').first().click().catch(() => {});
    await page.waitForTimeout(500);
    check('trip page: More holds Add a city', (await page.locator('.trip-more-sheet .trip-add-city-item').count()) === 1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    // Judgement trips 2, fix 1: on a phone the strip fits every day and both
    // bracket ends inside the screen; no day under 36 px.
    if (W < 769) {
      const fit = await page.evaluate(() => {
        const days = [...document.querySelectorAll('.tpg-reel .daystrip-day')].map((e) => e.getBoundingClientRect());
        const br = [...document.querySelectorAll('.tpg-reel .daystrip-bracket')].map((e) => e.getBoundingClientRect());
        return { n: days.length, lastRight: Math.round(days[days.length - 1]?.right || 0), narrow: days.filter((r) => r.width < 35.5).length,
          brOut: br.filter((r) => r.left < 0 || r.right > window.innerWidth).length, long: Boolean(document.querySelector('.tpg-reel .daystrip.is-long')) };
      });
      check('trip page: the strip fits all days and the brackets at this width', fit.long || (fit.n > 1 && fit.lastRight <= W - 16 && fit.brOut === 0 && fit.narrow === 0), JSON.stringify(fit));
    }
    // Fix 5: the flights show once: no Still to book list before the route;
    // the strip's next part is not a booking card; the count is on Bookings.
    const once = await page.evaluate(() => ({
      tbp: document.querySelectorAll('.tpg-reel .tbp-track, .tpg-reel .tbp-pass').length,
      bookings: document.querySelector('.tpg-reel .itin-tool[data-tool="bookings"] .itin-tool-state')?.textContent || '',
    }));
    check('trip page: no Still to book cards repeating the route', once.tbp === 0, String(once.tbp));
    check('trip page: the booked count is on the Bookings row', LANG !== 'en' || /^\d+ of \d+ booked$/.test(once.bookings.trim()), once.bookings);
    // Judgement trips 4: the row counts the rows of the sheet it opens, and a
    // tick in that sheet moves the count.
    const bkRow = page.locator('.tpg-reel .itin-tool[data-tool="bookings"]').first();
    const bkNums = (s) => (s.match(/\d+/g) || []).map(Number);
    if (await bkRow.count()) {
      const before = bkNums(once.bookings);
      await bkRow.scrollIntoViewIfNeeded().catch(() => {});
      await bkRow.click();
      await page.waitForSelector('.itin-tool-sheet .extras-row', { timeout: 10000 }).catch(() => {});
      const sheetRows = await page.locator('.itin-tool-sheet .extras-row').count();
      check('trip page: the Bookings row counts the rows of its sheet', before.length === 2 && before[1] === sheetRows, `${once.bookings} / ${sheetRows} rows`);
      const box = page.locator('.itin-tool-sheet .extras-row-head input[type="checkbox"]').first();
      const was = await box.isChecked().catch(() => false);
      await box.click().catch(() => {});
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      const after = bkNums(await bkRow.locator('.itin-tool-state').innerText().catch(() => ''));
      check('trip page: a tick in the Bookings sheet moves the row\'s count', after.length === 2 && after[0] === before[0] + (was ? -1 : 1), `${before} to ${after}`);
      await bkRow.click();
      await page.waitForSelector('.itin-tool-sheet .extras-row', { timeout: 10000 }).catch(() => {});
      await page.locator('.itin-tool-sheet .extras-row-head input[type="checkbox"]').first().click().catch(() => {});
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      // Owner's answer 2 (2026-12-04): a confirmation the app read ticks the
      // row it matched (the ?readmock seam reads the first stay's hotel); a
      // typed price does not tick; the traveller can still untick it.
      const zero = bkNums(await bkRow.locator('.itin-tool-state').innerText().catch(() => ''));
      await bkRow.click();
      await page.waitForSelector('.itin-tool-sheet .extras-row', { timeout: 10000 }).catch(() => {});
      const rowsNow = page.locator('.itin-tool-sheet .extras-section > .extras-row');
      const nRows = await rowsNow.count();
      const stayIdx = nRows - 1;
      // A typed price on the first row first: it stays unticked.
      const priceIn = rowsNow.first().locator('input[inputmode="decimal"], input[type="number"]').first();
      if (await priceIn.count()) { await priceIn.fill('120').catch(() => {}); await priceIn.blur().catch(() => {}); }
      await page.locator('.itin-tool-sheet .extras-drop-url input[type="url"]').fill('https://example.com/confirmation');
      await page.locator('.itin-tool-sheet .extras-drop-url button[type="submit"]').click();
      await page.waitForTimeout(800);
      const ticks = await rowsNow.evaluateAll((rs) => rs.map((r) => r.querySelector('.extras-row-head input[type="checkbox"]')?.checked));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      const read = bkNums(await bkRow.locator('.itin-tool-state').innerText().catch(() => ''));
      check('trip page: a read confirmation ticks the row it matched, a typed price does not ("1 of n booked")',
        zero[0] === 0 && read[0] === 1 && read[1] === zero[1] && ticks[stayIdx] === true && ticks.filter(Boolean).length === 1
        && (LANG !== 'en' || /^1 of \d+ booked$/.test((await bkRow.locator('.itin-tool-state').innerText().catch(() => '')).trim())),
      `${zero} to ${read}, ticks ${JSON.stringify(ticks)}`);
      await bkRow.click();
      await page.waitForSelector('.itin-tool-sheet .extras-row', { timeout: 10000 }).catch(() => {});
      await rowsNow.nth(stayIdx).locator('.extras-row-head input[type="checkbox"]').click().catch(() => {});
      if (await priceIn.count()) { await priceIn.fill('').catch(() => {}); await priceIn.blur().catch(() => {}); }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      const unticked = bkNums(await bkRow.locator('.itin-tool-state').innerText().catch(() => ''));
      check('trip page: the traveller can untick a row a read ticked', unticked[0] === 0, `${read} to ${unticked}`);
    }
    // Fix 4: one cream pass a flight, "Change" as words, one terracotta Book;
    // a whole figure prints no cents; Own fare is not one of the pass's buttons.
    const passes = await page.evaluate(() => [...document.querySelectorAll('.tpg-reel .itin-flight.is-pass')].map((p) => {
      const li = p.closest('li');
      const acts = p.querySelector('.itin-pass-acts');
      const bg = (el) => getComputedStyle(el).backgroundColor;
      return {
        li: li ? bg(li) : '', inner: bg(p),
        books: acts ? acts.querySelectorAll('.jr-book.btn-primary').length : 0,
        change: acts?.querySelector('.itin-change-flight')?.textContent.trim() || '',
        ownInActs: acts ? acts.querySelectorAll('.plan-paid-add, .plan-paid').length : 0,
        fig: p.querySelector('.itin-pass-fig .money')?.textContent || '',
        makeup: p.querySelector('.itin-pass-makeup')?.textContent || '',
        mark: p.querySelectorAll('.ftk-head .flt-mark').length,
        airline: p.querySelector('.ftk-head b')?.textContent.trim() || '',
        codes: [...p.querySelectorAll('.ftk-end b')].map((b) => b.textContent.trim()),
        times: [...p.querySelectorAll('.ftk-end > span')].map((b) => b.textContent.trim()),
        forH: Math.round(p.querySelector('.itin-pass-for')?.getBoundingClientRect().height || 0),
        footH: Math.round(p.querySelector('.itin-pass-foot')?.getBoundingClientRect().height || 0),
        figTop: Math.round(p.querySelector('.itin-pass-fig')?.getBoundingClientRect().top || 0),
        actsTop: Math.round(acts?.getBoundingClientRect().top || 0),
        ownInside: p.querySelectorAll('.plan-paid-add, .plan-paid').length,
      };
    }));
    const cream = await page.evaluate(() => { const d = document.createElement('i'); d.style.background = 'var(--plan-cream)'; document.body.append(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; });
    const tile = await page.evaluate(() => { const d = document.createElement('i'); d.style.background = 'var(--r2-tile)'; document.body.append(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; });
    // K1 all-tabs polish (note 87): a booked way is the ticket on the tile tone, straight on the ground (no card around it).
    check('trip page: each pass is one ticket on the tile tone (no white card, no box around it)', passes.every((p) => p.inner === tile && /rgba\(0, 0, 0, 0\)|transparent/.test(p.li)), passes.length ? `${passes[0].li} / ${passes[0].inner}` : 'no pass');
    check('trip page: a pass shows the airline with its mark, both codes and both times', passes.every((p) => p.mark === 1 && p.airline && p.codes.length === 2 && p.codes.every((c) => /^[A-Z]{3}$/.test(c)) && p.times.length === 2),
      passes.length ? JSON.stringify({ a: passes[0].airline, c: passes[0].codes, t: passes[0].times }) : 'no pass');
    check('trip page: the fare is one line beside Change and Book, Own fare outside the pass', passes.every((p) => p.forH > 0 && p.forH <= 16 && p.footH <= 66 && Math.abs(p.figTop - p.actsTop) <= 24 && p.ownInside === 0),
      passes.length ? JSON.stringify({ forH: passes[0].forH, footH: passes[0].footH }) : 'no pass');
    // Judgement plan B2: no Own fare row on the route beside a pass; the pass's
    // Change sheet holds "Add your own fare", which opens the field on the route.
    check('trip page: no Own fare row beside a pass until it is asked for', (await page.locator('.tpg-reel .itin-pass-own:visible').count()) === 0);
    // Judgement plan A2: the flight's length stands over the pass's line when both times are known.
    const lens = await page.evaluate(() => [...document.querySelectorAll('.tpg-reel .itin-flight.is-pass')].map((p) => ({
      times: p.querySelectorAll('.ftk-end > span').length, len: p.querySelector('.tpass-len')?.textContent.trim() || '',
      above: (p.querySelector('.tpass-len')?.getBoundingClientRect().bottom || 0) <= (p.querySelector('.ftk-arc')?.getBoundingClientRect().top || 0) + 1,
    })));
    check('trip page: a pass with both times prints the flight\'s length over its line', lens.every((l) => l.times < 2 || (/\d/.test(l.len) && l.above)), JSON.stringify(lens));
    // Before you go is one kit row; its sheet holds every tip on cream, never white.
    const tipsDoor = page.locator('.tpg-reel [data-testid="bgo-door"]');
    if (await tipsDoor.count()) {
      check('trip page: no Before you go carousel on the page', (await page.locator('.tpg-reel .bgo-track, .tpg-reel .bgo-card').count()) === 0);
      await tipsDoor.click();
      await page.waitForSelector('.bgo-sheet .bgo-card', { timeout: 5000 }).catch(() => {});
      const tips = await page.evaluate(() => ({ n: document.querySelectorAll('.bgo-sheet .bgo-card').length, bg: [...document.querySelectorAll('.bgo-sheet .bgo-card')].map((c) => getComputedStyle(c).backgroundColor) }));
      const said = Number((await tipsDoor.locator('.itin-tool-state').innerText().catch(() => '')).replace(/\D/g, ''));
      check('trip page: Before you go opens its sheet with every tip, on cream', tips.n > 0 && tips.n === said && tips.bg.every((c) => c === cream), JSON.stringify({ n: tips.n, said, bg: tips.bg[0] }));
      await shot('trip-tips');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
    const changeBtn = page.locator('.tpg-reel .itin-flight.is-pass .itin-change-flight').first();
    if (await changeBtn.count()) {
      await changeBtn.click();
      await page.waitForSelector('.tfs-own', { timeout: 5000 }).catch(() => {});
      await page.locator('.tfs-own').click().catch(() => {});
      await page.waitForTimeout(700);
      const own = await page.evaluate(() => ({ rows: [...document.querySelectorAll('.tpg-reel .itin-pass-own')].filter((e) => e.offsetParent).length, focused: document.activeElement?.id || '', sheet: document.querySelectorAll('.fsheet.tfs').length }));
      check('trip page: Change, then "Add your own fare" opens the fare field on the route', own.rows === 1 && own.focused === 'paid-out' && own.sheet === 0, JSON.stringify(own));
      if (own.sheet) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
      await page.evaluate(() => document.activeElement?.blur?.());
      await page.waitForTimeout(300);
    }
    // A stay is one row on the line; the nights, the bed and where to book it sit behind its dots.
    const stays = await page.evaluate(() => [...document.querySelectorAll('.tpg-reel .itin-stopcard')].map((li) => ({
      h: Math.round(li.getBoundingClientRect().height),
      inPage: li.querySelectorAll('.itin-nights, .itin-lodging, .itin-find').length,
      fig: li.querySelector('.itin-lodging-fig')?.textContent.trim() || '',
    })));
    check('trip page: each stay is one row with its figure', stays.length > 0 && stays.every((x) => x.h <= 76 && x.inPage === 0 && x.fig), JSON.stringify(stays[0] || {}));
    check('trip page: the photo carries no guesses pill, no "Your route" title shows', (await page.locator('.tpg-hero .tpg-check, .tpg-hero .pf-abar-check').count()) === 0
      && (await page.locator('.tpg-reel #itin-route-h:not(.sr-only)').count()) === 0);
    if (await page.locator('.tpg-reel .itin-stop-more').count()) {
      await page.locator('.tpg-reel .itin-stop-more').first().click();
      await page.waitForTimeout(600);
      await shot('trip-stay');
      // K1 round 3 (D4): the first stay can only move down, so it shows one move (none on a one-place trip), never a dimmed one.
      const stayCount = await page.locator('.tpg-reel .itin-stopcard').count();
      check('stay menu: holds the nights, the bed and its booking links, then the moves it can make', (await page.locator('.trip-more-sheet .itin-nights .fstepper-btn').count()) === 2
        && (await page.locator('.trip-more-sheet .itin-lodging').count()) === 1
        && (await page.locator('.trip-more-sheet .itin-move').count()) === (stayCount > 1 ? 1 : 0)
        && (await page.locator('.trip-more-sheet .itin-move:disabled').count()) === 0,
        `${await page.locator('.trip-more-sheet .itin-find').count()} links`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
    check('trip page: each pass has "Change" as words and one terracotta Book, Own fare outside', passes.every((p) => p.books === 1 && p.ownInActs === 0 && (LANG !== 'en' || p.change === 'Change')), passes.length ? JSON.stringify(passes[0]) : 'no pass');
    check('trip page: a whole figure prints no cents', passes.every((p) => !/[.,]00\b/.test(`${p.fig} ${p.makeup}`)), passes.map((p) => p.fig).join(','));
    // The whole page, top to end: the trip page scrolls in its own scroller.
    const sc = await scrollerOf('.tpg-reel .tpg-itin');
    const stepH = Math.round(sc.view * 0.8);
    for (let y = stepH, k = 1; y < sc.h + stepH && k <= 8; y += stepH, k += 1) {
      await scrollStep(y);
      await page.waitForTimeout(350);
      await shot(k === 1 ? 'trip-scrolled' : `trip-scrolled-${k}`);
    }
    const moved = await page.evaluate(() => (document.querySelector('[data-vpt-scroller]') || document.scrollingElement).scrollTop);
    check('trip page: the scroll walk moves past the strip', moved > 200, `${moved}px of ${sc.h}`);
    // Commit 6: from 1024 px the price column stays beside the route, Plan your days in view at the page's end.
    if (W >= 1024) {
      // Judgement plan B2: the column is the picture's price column, not the old cost card.
      const col = await page.evaluate(() => {
        const c = document.querySelector('.tpg-reel .tpg-side .tpc');
        if (!c) return null;
        const txt = (el) => el?.textContent.trim() || '';
        return {
          card: document.querySelectorAll('.tpg-side .ccard, .tpg-side .tpbud, .tpg-side .tpg-mapcard, .tpg-side .ccard-paid').length,
          segs: c.querySelectorAll('.tpc-seg').length,
          ops: [...c.querySelectorAll('.tpc-lines.is-sum .tpc-op')].map(txt).join(''),
          sum: [...c.querySelectorAll('.tpc-lines.is-sum .money')].map((m) => Number(m.getAttribute('data-eur'))),
          total: Number((txt(c.querySelector('.tpc-n')).match(/[\d.,]+/) || [''])[0].replace(/[.,]/g, '')),
          doors: c.querySelectorAll('.tpc-line .tpc-row.btn').length, lines: c.querySelectorAll('.tpc-line').length,
          ground: getComputedStyle(c).backgroundColor,
        };
      });
      check('trip page: the price column is the picture\'s (two switches, the parts on one bracket, no cost card, budget or map card)',
        Boolean(col && col.card === 0 && col.segs >= 1 && /^=\+*$/.test(col.ops) && /rgba\(0, 0, 0, 0\)|transparent/.test(col.ground)), JSON.stringify(col));
      check('trip page: the column\'s parts add up to its figure and every row is a door', Boolean(col && col.sum.length > 0 && col.sum.reduce((a, b) => a + b, 0) === col.total && col.doors === col.lines), JSON.stringify(col));
      const who = page.locator('.tpg-side .tpc-seg.is-who [role="radio"]');
      if (await who.count()) {
        await who.first().click();
        await page.waitForTimeout(400);
        const one = await page.evaluate(() => ({ n: Number((document.querySelector('.tpc-n')?.textContent.match(/[\d.,]+/) || [''])[0].replace(/[.,]/g, '')), sum: [...document.querySelectorAll('.tpc-lines.is-sum .money')].reduce((a, m) => a + Number(m.getAttribute('data-eur')), 0) }));
        check('trip page: "A person" changes the column\'s figure and its parts still add up', one.n > 0 && one.n < col.total && one.sum === one.n, JSON.stringify(one));
        await who.nth(1).click();
        await page.waitForTimeout(300);
      }
      const span = page.locator('.tpg-side .tpc-seg.is-span [role="radio"]');
      if (await span.count()) {
        await span.first().click();
        await page.waitForTimeout(400);
        const day = await page.evaluate(() => ({ n: Number((document.querySelector('.tpc-n')?.textContent.match(/[\d.,]+/) || [''])[0].replace(/[.,]/g, '')), sum: [...document.querySelectorAll('.tpc-lines.is-sum .money')].reduce((a, m) => a + Number(m.getAttribute('data-eur')), 0), once: document.querySelectorAll('.tpc-lines.is-once .tpc-line').length }));
        check('trip page: "A day" shows the day figure made of the bed and food, the way there under Once', day.n > 0 && day.n < col.total && day.sum === day.n, JSON.stringify(day));
        await span.nth(1).click();
        await page.waitForTimeout(300);
      }
      const pin = await page.evaluate(() => {
        const b = document.querySelector('.tpg-reel .tpg-side .tpg-plan')?.getBoundingClientRect();
        return b ? { top: Math.round(b.top), bottom: Math.round(b.bottom), h: window.innerHeight } : null;
      });
      check('trip page: two panes, Plan your days in view after scrolling', Boolean(pin && pin.top >= 0 && pin.bottom <= pin.h), JSON.stringify(pin));
    }
    await scrollStep(0);
    // Fix 3: getting around says the same as on the found trip; "Not needed"
    // never stands where the found trip said Not yet; no "all in" over Not yet.
    if (W < 1024) {
      await page.locator('.tpg-seg [role="radio"]').nth(1).click();
      await page.waitForTimeout(800);
      await shot('trip-costs');
    }
    const costs = await page.locator('.tpg-reel').innerText();
    const aroundNotYet = foundNotYet.includes('is-around');
    check('trip page: getting around says Not yet as on the found trip', LANG !== 'en' || !aroundNotYet || !/Getting around\s*Not needed/i.test(costs), aroundNotYet ? 'found trip: Not yet' : 'found trip priced it');
    check('trip page: no "all in" while a line is Not yet', LANG !== 'en' || !/Not yet/.test(costs) || !/all in/i.test(costs));
    if (W < 1024) {
      await page.locator('.tpg-seg [role="radio"]').nth(0).click();
      await page.waitForTimeout(600);
    }
    // More: a sheet of rows; Start over asks in a sheet of ours, Keep closes it.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('.tpg-top .trip-more-btn').click();
    await page.waitForTimeout(500);
    await shot('trip-more');
    check('trip page: More holds Undo, Trip settings and Start over', (await page.locator('.trip-more-sheet .trip-undo-item, .trip-more-sheet .trip-settings-item, .trip-more-sheet .trip-startover-btn').count()) === 3);
    // Judgement plan B: the picture's order (Undo, Redo, Trip settings, Replan the route), Start over last; Rename stays in the list.
    const moreOrder = await page.evaluate(() => [...document.querySelectorAll('.trip-more-sheet .trip-more-item')].map((b) => (b.className.match(/trip-(undo|redo|settings)-item|trip-plan-again-btn|trip-startover-btn|trip-rename-item|trip-credits-item|trip-add-city-item|tpg-check/) || [''])[0]));
    // Judgement plan B3: the picture's six (Start over closes them), then every other row under one hairline.
    const later = await page.evaluate(() => {
      const lis = [...document.querySelectorAll('.trip-more-sheet .trip-more-menu > li')];
      const k = lis.findIndex((li) => li.classList.contains('trip-more-later'));
      return { k, n: lis.length, overAt: lis.findIndex((li) => li.querySelector('.trip-startover-btn')), dividers: lis.filter((li) => li.classList.contains('trip-more-later')).length };
    });
    check('trip page: More reads Undo, Redo, Trip settings, Replan the route, with Start over closing the picture\'s rows', moreOrder.slice(0, 4).join() === 'trip-undo-item,trip-redo-item,trip-settings-item,trip-plan-again-btn'
      && moreOrder.includes('trip-startover-btn') && moreOrder.includes('trip-rename-item')
      && (later.k === -1 ? later.overAt === later.n - 1 : later.overAt === later.k - 1 && later.dividers === 1), `${moreOrder.join()} ${JSON.stringify(later)}`);
    await page.locator('.trip-more-sheet .trip-startover-btn').click();
    await page.waitForTimeout(500);
    check('trip page: Start over asks in a sheet', (await page.locator('.tpg-over').count()) === 1);
    await shot('trip-over');
    await page.locator('.tpg-over .tpg-over-keep').click();
    await page.waitForTimeout(500);
    check('trip page: Keep my trip keeps it', (await page.locator('.tpg-over').count()) === 0 && (await page.locator('.tpg-reel').count()) === 1);
    // Share: one control; the sheet holds the link, the PDF, calendar, My Maps.
    check('trip page: one Share control', (await page.locator('[data-testid="tpg-share"]').count()) === 1);
    await page.locator('[data-testid="tpg-share"]').click();
    await page.waitForTimeout(800);
    await shot('trip-share');
    // Judgement plan B2: the picture's Share list ends with Google Maps, for a trip with one town too.
    check('trip page: Share holds "Open in Google Maps"', (await page.locator('.tpsh-sheet a.itin-export-gmaps[href*="google.com/maps"]').count()) >= 1);
    check('trip page: Share holds link, PDF, calendar and My Maps', (await page.locator('.tpsh-sheet .tpsh-copy, .tpsh-sheet .itin-export-pdf, .tpsh-sheet .itin-export-ics, .tpsh-sheet .itin-export-kml').count()) === 4);
    // Judgement plan B: who can see it as one track of three, then the rows in the picture's order with no gap between them.
    const shareRows = await page.evaluate(() => [...document.querySelectorAll('.tpsh-sheet .tpsh-row')].map((b) => ({ c: (b.className.match(/tpsh-copy|itin-export-[a-z]+/) || [''])[0], top: Math.round(b.getBoundingClientRect().top), h: Math.round(b.getBoundingClientRect().height) })));
    const shareGap = shareRows.slice(1).map((r, i) => r.top - shareRows[i].top - shareRows[i].h);
    check('trip page: Share lists Copy link, PDF, Calendar file, My Maps file as one list', shareRows.slice(0, 4).map((r) => r.c).join() === 'tpsh-copy,itin-export-pdf,itin-export-ics,itin-export-kml'
      && shareGap.every((g) => g <= 4) && (await page.locator('.tpsh-sheet .tpsh-vis [aria-pressed], .tpsh-sheet .tpsh-vis .ui-chip').count()) >= 3, `${shareRows.map((r) => r.c).join()} gaps ${shareGap.join()}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
}
// The days (plan section 4, checks 3, 6, 7, 9, 11): Plan your days, then a day.
const daysBtn = page.locator('.tpg-reel [data-foot="main"]:visible, .tpg-reel .tpg-plan:visible').first();
if (await daysBtn.count()) {
  await daysBtn.click();
  await page.waitForSelector('.pdh', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(700);
  await shot('days-sheet');
  if (await page.locator('.pdh').count()) {
    const st = await page.locator('.pdh').innerText();
    check('days sheet: three ways, each with its Next line', (await page.locator('.pdh-way').count()) === 3 && (await page.locator('.pdh-way-next').count()) === 3);
    check('days sheet: one main button', (await page.locator('.pdh [data-foot="main"]:visible').count()) === 1);
    check('days sheet: the name is Ask Viantra, no "AI" and no bot', /Ask Viantra/.test(st) && !/\bAI\b/.test(st) && !/Viantra[ -]bot/i.test(st));
    // I plan them myself: the days overview, then day 1.
    await page.locator('.pdh-way').nth(2).click();
    await page.locator('.pdh [data-foot="main"]').click();
    await page.waitForSelector('.tdo-day', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1200);
    await shot('days-all');
    // Commit 5c: All days as rows, "Fill all empty days" pinned at the foot.
    check('all days: Fill all empty days pinned at the foot, none in the head', (await page.locator('.tdo-head .tdo-fill-all').count()) === 0
      && (await page.locator('.tdo-foot [data-foot="main"]').count()) === 1);
    check('all days: the days are rows, not white cards', await page.evaluate(() => {
      const b = document.querySelector('.tdo-day');
      return Boolean(b) && getComputedStyle(b).boxShadow === 'none' && getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)';
    }));
    // Judgement trips 3: no dark plate over All days; filling wears the calendar mark.
    check('all days: no dark map plate above the days', (await page.locator('.day-ws .day-strip-plate, .day-ws .hs-plate').count()) === 0);
    check('all days: Fill all empty days wears the calendar mark, not the speech mark', await page.evaluate(() => {
      const fills = [...document.querySelectorAll('.tdo-fill-all')];
      return fills.length > 0 && fills.every((b) => b.querySelector('.hs-icon-fillDays') && !b.querySelector('.hs-icon-ask'));
    }));
    // Judgement plan B: All days in the day's family: the trip's strip leads,
    // one row a day on one line, no link under a row, no Map pill, no handle.
    const allDays = await page.evaluate(() => {
      const r = (q) => document.querySelector(q)?.getBoundingClientRect();
      const strip = r('.tdo .daystrip'); const title = r('.tdo .tdo-title'); const first = r('.tdo .tdo-day');
      const rows = [...document.querySelectorAll('.tdo .tdo-dayrow')];
      const lefts = new Set(rows.map((li) => Math.round(li.querySelector('.tdo-dn').getBoundingClientRect().left)));
      const handle = r('.day-ws .map-drawer-strip');
      return {
        order: Boolean(strip && title && first) && strip.bottom <= title.top + 1 && title.bottom <= first.top + 1,
        stripDays: document.querySelectorAll('.tdo .daystrip-day').length, rows: rows.length,
        links: document.querySelectorAll('.tdo .tdo-fill').length, oneLine: lefts.size === 1,
        kids: rows.every((li) => li.children.length === 1),
        mapPill: [...document.querySelectorAll('.day-ws .map-drawer-map')].filter((e) => e.getBoundingClientRect().height > 0).length,
        handle: handle ? Math.round(handle.height) : 0,
        white: [...document.querySelectorAll('.tdo .tdo-day, .tdo .tdo-dn')].filter((e) => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)').length,
      };
    });
    check('all days: the strip, the name, then one row a day on one line, nothing under a row', allDays.order && allDays.stripDays === allDays.rows && allDays.rows > 1 && allDays.links === 0 && allDays.oneLine && allDays.kids && allDays.white === 0, JSON.stringify(allDays));
    if (W < 1024) check('all days (under 1024): no Map pill and no handle; the map is a row of More', allDays.mapPill === 0 && allDays.handle === 0, JSON.stringify(allDays));
    // Judgement plan B2 days 8: the dates as every other screen writes them, and no lighter band behind the pinned pill.
    {
      const sub = (await page.locator('.tdo .tdo-sub').innerText().catch(() => '')).trim();
      // The sr-only trip name leads the line; the range follows it.
      if (LANG === 'en') check('all days: the range reads "12 to 19 Jan", no year', /(^|[,\s])\d{1,2}( [A-Z][a-z]{2})? to \d{1,2} [A-Z][a-z]{2},/.test(sub) && !/\b20\d\d\b/.test(sub), sub);
      // A fade with a clear top let the ideas' cards show through as a band;
      // the foot is the page's stone ground from its top edge.
      const band = await page.evaluate(() => {
        const f = document.querySelector('.tdo-foot');
        if (!f) return null;
        const probe = document.createElement('i');
        probe.style.background = 'var(--surface-page)';
        document.body.appendChild(probe);
        const stone = getComputedStyle(probe).backgroundColor;
        probe.remove();
        const cs = getComputedStyle(f);
        return { img: cs.backgroundImage, color: cs.backgroundColor, stone };
      });
      check('all days: the pinned pill\'s foot is the stone ground from its top, nothing shows through', !band || (band.img === 'none' && band.color === band.stone), JSON.stringify(band));
    }
    {
      const stripDay = page.locator('.tdo .daystrip-day').nth(1);
      await stripDay.click();
      await page.waitForSelector('.day-ask-go', { timeout: 15000 }).catch(() => {});
      const of2 = (await page.locator('.dayh .dayh-of').innerText().catch(() => '')).match(/(\d+)/);
      check('all days: a day of the strip opens that day', Boolean(of2) && Number(of2[1]) === 2, of2?.[0] || '');
      await page.locator('.dayh .dayh-of').click();
      await page.waitForSelector('.tdo-day', { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(600);
    }
    await page.locator('.tdo-day').first().click().catch(() => {});
    await page.waitForSelector('.day-ask-go', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await shot('day');
    const dt = await page.locator('.day-ws').innerText().catch(() => '');
    check('day: the head reads "Day x of n, all days"', (await page.locator('.dayh .dayh-of').count()) === 1);
    {
      const of = (await page.locator('.dayh .dayh-of').innerText().catch(() => '')).match(/(\d+)\D+(\d+)/);
      check('day: the Itinerary tab and "Day x of n" say one day count', Boolean(of) && Number(of[2]) === tabDays, `tab ${tabDays}, head ${of?.[0]}`);
    }
    check('day: back is the left-most control of the head', await page.evaluate(() => document.querySelector('.dayh button')?.classList.contains('dayh-back')));
    check('day: one door to Ask Viantra, named in words', (await page.locator('.day-ask-go').count()) === 1 && /Ask Viantra/.test(await page.locator('.day-ask-go').innerText()));
    check('day: no "AI" text, no bot name', !/\bAI\b/.test(dt) && !/Viantra[ -]bot/i.test(dt));
    check('day: the strip shows the trip\'s days', (await page.locator('.day-ws .daystrip-day').count()) > 1);
    if (W < 1024) check('day: no dock', !(await page.locator('.bottom-nav').first().isVisible().catch(() => false)));
    const times = await page.evaluate(() => [...document.querySelectorAll('.dayt-stop')].map((r) => Boolean(r.querySelector('.dayt-time, time')?.textContent.trim())));
    check('day: every stop has its time', times.every(Boolean), `${times.filter(Boolean).length} of ${times.length}`);
    check('day: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
    // Judgement trips 3, fix 5: the speech mark is Ask Viantra's alone; the fill doors wear the calendar.
    check('day: the speech mark only on Ask Viantra, the fill doors wear the calendar', await page.evaluate(() => {
      const asks = [...document.querySelectorAll('.day-ws .hs-icon-ask')];
      // Judgement plan B: no second planning button on the day; Fill this day is a row of More.
      const fills = document.querySelectorAll('.day-ws .dst-acts .btn, .day-ws .dayp-carta').length;
      return asks.length === 1 && Boolean(asks[0].closest('.day-ask-go')) && fills === 0;
    }));
    // Judgement plan B, part 2: the day matches its approved picture.
    if (LANG === 'en') check('day: the head says the trip\'s name, not "Your trip"', await page.evaluate(() => {
      const n = document.querySelector('.dayh .dayh-trip')?.textContent.trim() || '';
      return Boolean(n) && n !== 'Your trip';
    }));
    // K1 trip overview 5b (comp v4 section 5): a trip's empty day opens no
    // sheet; a small line drawing, "Nothing planned yet", one terracotta Add
    // a stop, then up to three ideas on one tint panel, each with its plus.
    const emptyDay = await page.evaluate(() => {
      const r = (q) => document.querySelector(q)?.getBoundingClientRect();
      const draw = r('.day-ws .dst-draw'); const h = r('.day-ws .dst-h'); const add = r('.day-ws .dayp .dayt-add-big'); const door = r('.day-ask');
      return {
        draw: Boolean(draw && draw.width), line: document.querySelector('.day-ws .dst-h')?.textContent.trim() || '',
        ghosts: document.querySelectorAll('.day-ws .dayt-ghost').length,
        adds: document.querySelectorAll('.day-ws .dayp .dayt-add-big').length,
        sheet: document.querySelectorAll('.daya-sheet').length,
        ideas: document.querySelectorAll('.day-ws .dayi-row').length,
        pluses: document.querySelectorAll('.day-ws .dayi-row .dayi-add').length,
        order: Boolean(draw && h && add && door) && draw.bottom <= h.top + 1 && h.bottom <= add.top + 1 && add.bottom <= door.top + 1,
        inView: Boolean(add) && add.bottom <= window.innerHeight,
      };
    });
    check('empty day: the drawing, one line, one Add a stop, up to three ideas, no sheet, Ask Viantra pinned',
      emptyDay.draw && emptyDay.ghosts === 0 && emptyDay.adds === 1 && emptyDay.sheet === 0 && emptyDay.ideas <= 3 && emptyDay.pluses === emptyDay.ideas && emptyDay.order && emptyDay.inView, JSON.stringify(emptyDay));
    if (LANG === 'en') check('empty day: the line says nothing is planned yet', emptyDay.line === 'Nothing planned yet', emptyDay.line);
    await page.locator('.dayh .trip-more-btn').click();
    await page.waitForTimeout(500);
    check('empty day More: Fill this day is a row with the calendar mark', await page.evaluate(() => {
      const f = document.querySelector('.trip-more-sheet .dayh-fill');
      return Boolean(f) && Boolean(f.querySelector('.hs-icon-fillDays')) && !f.querySelector('.hs-icon-ask');
    }));
    if (W < 1024) check('day More (under 1024): Open the map is a row', (await page.locator('.trip-more-sheet .dayh-map').count()) === 1);
    // Judgement plan B2: an empty day ends at Add a stop; its note, costs and kit are rows of More.
    const emptyFoot = await page.evaluate(() => ({
      under: document.querySelectorAll('.day-ws .tpd-note-add, .day-ws .dayws-aside, .day-ws .dayws-costs-row').length,
      rows: ['.dayh-note', '.dayh-kit'].map((q) => document.querySelectorAll('.trip-more-sheet ' + q).length).join(''),
    }));
    check('empty day: nothing under Add a stop; Add a note and the day kit are rows of More', emptyFoot.under === 0 && emptyFoot.rows === '11', JSON.stringify(emptyFoot));
    await page.locator('.trip-more-sheet .dayh-fill').click();
    await page.waitForSelector('.dbot', { timeout: 10000 }).catch(() => {});
    check('empty day More: Fill this day opens Ask Viantra, as its button did', (await page.locator('.dbot').count()) === 1);
    await page.locator('.dbot-head .icon-btn').first().click().catch(() => {});
    await page.waitForTimeout(400);
    // Judgement plan B3: More's "Your day kit" brings the kit alone into view, every row clear of the pinned pill.
    await page.locator('.dayh .trip-more-btn').click();
    await page.waitForTimeout(500);
    await page.locator('.trip-more-sheet .dayh-kit').click().catch(() => {});
    await page.waitForTimeout(1500);
    const kitSeen = await page.evaluate(() => {
      const pill = document.querySelector('.day-ask-go')?.getBoundingClientRect();
      const rows = [...document.querySelectorAll('.day-ws .dayws-aside .itin-tool')].map((b) => b.getBoundingClientRect());
      return {
        n: rows.length,
        clear: Boolean(pill) && rows.length > 0 && rows.every((r) => r.top >= 0 && r.bottom <= pill.top),
        oldFoot: document.querySelectorAll('.day-ws .tpd-note-add, .day-ws .dayws-costs-row').length,
      };
    });
    check('empty day More: Your day kit shows its rows in full, clear of the pinned pill, without the old foot', kitSeen.clear && kitSeen.oldFoot === 0, JSON.stringify(kitSeen));
    // Commit 5b: a day with stops. Add three through "Add a stop", then the grid.
    await page.locator('.day-ws :is(.dayt-add, .dayt-add-big)').first().click().catch(() => {});
    await page.waitForSelector('.daya .daya-add', { timeout: 20000 }).catch(() => {});
    const adds = page.locator('.daya .daya-add:not(.on)');
    for (let k = 0; k < 3 && (await adds.count()); k++) { await adds.first().click().catch(() => {}); await page.waitForTimeout(500); }
    // The Fable judgement of the days (fix 3): the picture's dark "<name> added, Undo" line after an add.
    const addedLine = await page.evaluate(() => { const e = document.querySelector('.day-undo'); return e ? { text: e.textContent.trim(), bg: getComputedStyle(e).backgroundColor, undo: e.querySelectorAll('button').length } : null; });
    check('Add a stop: the dark line says what was added, with Undo', Boolean(addedLine) && addedLine.undo === 1 && addedLine.bg !== 'rgb(255, 255, 255)' && (LANG !== 'en' || /^.+ added/.test(addedLine.text)), JSON.stringify(addedLine));
    // The last open faults, item 3: in the sheet the line stands at the sheet's
    // foot and no row or its + lies under it; the last row still scrolls clear.
    if (W < 1024 && addedLine) {
      const under = await page.evaluate(() => {
        const lr = document.querySelector('.day-undo').getBoundingClientRect();
        // What the list's own scroller cuts off is not on screen: a row counts by its seen part.
        const port = document.querySelector('.daya-sheet .fsheet-body').getBoundingClientRect();
        const hit = (e) => { const b = e.getBoundingClientRect(); return Math.min(b.bottom, port.bottom) > lr.top + 0.5 && Math.max(b.top, port.top) < lr.bottom - 0.5; };
        const cards = [...document.querySelectorAll('.daya-sheet .daya-card, .daya-sheet .daya-sugg-row, .daya-sheet .daya-add')];
        const n = cards.filter(hit).length;
        const last = cards[cards.length - 1];
        last?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        return { n, lastUnder: last ? hit(last) : false, gap: Math.round(innerHeight - lr.bottom) };
      });
      check('Add a stop: the added line at the sheet\'s foot, no row under it', under.n === 0 && !under.lastUnder && under.gap <= 40, JSON.stringify(under));
      await page.evaluate(() => { const b = document.querySelector('.daya-sheet .fsheet-body'); if (b) b.scrollTop = 0; });
    }
    // Judgement plan B2: below 1024 px Add a stop is a sheet, a photo or the kind's mark leading every row.
    const addRows = await page.evaluate(() => [...document.querySelectorAll('.daya .daya-sugg-row, .daya .daya-card')].map((r) => Boolean(r.querySelector('.daya-shot img, .daya-shot svg'))));
    check('Add a stop: a sheet under 1024 px, every row led by its photo or mark', (W >= 1024 || (await page.locator('.daya-sheet .daya').count()) === 1) && addRows.length > 0 && addRows.every(Boolean), JSON.stringify(addRows.slice(0, 8)));
    // Judgement plan B3: one row a place, no logo for a photo, no info mark on a row, added places keep a filled tick.
    const addList = await page.evaluate(() => {
      const names = [...document.querySelectorAll('.daya .daya-sugg-text b, .daya .daya-name')].map((e) => e.firstChild?.textContent?.trim());
      return {
        dupes: names.filter((n, i) => names.indexOf(n) !== i),
        logos: [...document.querySelectorAll('.daya img.day-thumb')].map((i) => i.getAttribute('src')).filter((s) => /\.svg|logo|coat[_-]of[_-]arms/i.test(s)).length,
        info: document.querySelectorAll('.daya .daya-more').length,
        ticks: document.querySelectorAll('.daya .daya-add.on, .daya .daya-sugg-add[data-on]').length,
      };
    });
    check('Add a stop: no place twice, no logo as a photo, no info mark on a row, added places keep their tick', addList.dupes.length === 0 && addList.logos === 0 && addList.info === 0 && addList.ticks >= 1, JSON.stringify(addList));
    // Owner's answer 10 (2026-12-04): the picture's title and three filters,
    // Saved, Nearby and Ideas, with every older pick behind More.
    const chipTexts = () => page.locator('.daya .daya-picks .ui-chip').allInnerTexts().then((a) => a.map((s) => s.trim()));
    const pickChip = (name) => page.locator('.daya .daya-picks .ui-chip', { hasText: new RegExp(`^${name}$`) }).first();
    const addTitleText = (await page.locator('#dayws-add-h, .dayws-add h2, .daya-sheet h2').first().innerText().catch(() => '')).trim();
    const chips0 = await chipTexts();
    if (LANG === 'en') {
      check('Add a stop: the title names the day, "Add a stop on <weekday>"', /^Add a stop on (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/.test(addTitleText), addTitleText);
      check('Add a stop: Saved, Nearby, Ideas and More, Ideas on as it opens', chips0.join('|') === 'Saved|Nearby|Ideas|More'
        && (await pickChip('Ideas').getAttribute('aria-pressed')) === 'true', chips0.join('|'));
      await pickChip('Nearby').click();
      await page.waitForTimeout(500);
      // The Fable judgement of the days (fix 5): one line a row, the kind, the price where the data has one, then the
      // walk from the day's last stop or the km (a place already on the day says no distance); the order is the km's.
      const near = await page.evaluate(() => [...document.querySelectorAll('.daya [data-filter="nearby"] .daya-card')].map((c) => ({ line: c.querySelector('.daya-kind')?.textContent.trim() || '', km: Number(c.dataset.km), on: c.classList.contains('added'), notes: c.querySelectorAll('.daya-note').length })));
      check('Add a stop, Nearby: places closest first, each with its walk or km on the kind\'s line', near.length > 0 && near.every((r) => r.notes === 0 && (r.on || /, ([\d.,]+ km away|\d+ min walk)$/.test(r.line))) && near.every((r, i) => Number.isFinite(r.km) && (i === 0 || r.km >= near[i - 1].km)), near.slice(0, 5).map((r) => r.line).join(' / '));
      await pickChip('Saved').click();
      await page.waitForTimeout(500);
      const saved = await page.evaluate(() => ({ rows: document.querySelectorAll('.daya [data-filter="saved"] .daya-card').length, empty: document.querySelector('.daya [data-filter="saved"] .daya-empty')?.textContent || '', deck: document.querySelectorAll('.daya > .daya-card').length }));
      check('Add a stop, Saved: only your saved places in the town, or says there are none', saved.deck === 0 && (saved.rows > 0 || /^No saved places in .+ yet\./.test(saved.empty.trim())), JSON.stringify(saved));
      // Fixes 6 and 7: the empty Saved names the town (no airport in brackets), its way on is a pill that is not white, and no tip speaks of a card that is not there.
      const savedLook = await page.evaluate(() => { const b = document.querySelector('.daya [data-filter="saved"] .daya-empty .ui-chip, .daya [data-filter="saved"] .daya-empty .btn'); return { btn: b ? [getComputedStyle(b).backgroundColor, parseFloat(getComputedStyle(b).borderTopLeftRadius)] : null, tips: document.querySelectorAll('.daya .daya-tip').length, field: document.querySelector('.daya-search input')?.placeholder || '' }; });
      check('Add a stop, Saved empty: a cream pill, no tip about a card, the town without its airport', saved.rows > 0 || (Boolean(savedLook.btn) && savedLook.btn[0] !== 'rgb(255, 255, 255)' && savedLook.btn[1] >= 20 && savedLook.tips === 0 && !/\(/.test(saved.empty) && !/\(/.test(savedLook.field)), JSON.stringify(savedLook));
      await pickChip('More').click();
      await page.waitForTimeout(300);
      const chips1 = await chipTexts();
      check('Add a stop: More shows every older pick (Sights, Nature, Active, Top rated)', ['Sights', 'Nature', 'Active', 'Top rated'].every((c) => chips1.includes(c)), chips1.join('|'));
      await pickChip('Top rated').click();
      await page.waitForTimeout(400);
      const topOn = (await pickChip('Top rated').getAttribute('aria-pressed')) === 'true';
      await pickChip('Ideas').click();
      await page.waitForTimeout(400);
      const ideas = await page.locator('.daya .daya-card, .daya .daya-sugg-row').count();
      check('Add a stop: Top rated still picks, Ideas shows the town\'s picks again', topOn && ideas > 0, `${topOn} ${ideas}`);
    }
    await page.locator('.dayws-add-done, .daya-sheet .fsheet-close').first().click().catch(() => {});
    await page.waitForSelector('.dayt.is-grid .dayt-stop', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await page.locator('.dayt.is-grid').first().scrollIntoViewIfNeeded().catch(() => {});
    await shot('day-stops');
    const grid = await page.evaluate(() => {
      const stops = [...document.querySelectorAll('.dayt.is-grid > li.dayt-stop')];
      const r = (e) => e && e.getBoundingClientRect();
      const lefts = stops.map((s) => Math.round(r(s.querySelector('.dayt-time')).left));
      const rights = stops.map((s) => Math.round(r(s.querySelector('.dayt-cost')).right));
      const names = stops.map((s) => Math.round(r(s.querySelector('.dayt-name')).left));
      const marks = stops.map((s) => Math.round(r(s.querySelector('.dayt-mark')).width));
      const parts = [...document.querySelectorAll('.dayt.is-grid > li.dayt-stop, .dayt.is-grid .dayt-leg-btn, .dayp .dayt-add')].map(r).filter((b) => b.width && b.height);
      let hits = 0;
      for (let a = 0; a < parts.length; a++) for (let b = a + 1; b < parts.length; b++) {
        const p = parts[a]; const q = parts[b];
        if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) hits += 1;
      }
      // The shown words: a price hides its read-out twin ("Ticket €12"); "Free" and a plain "Not yet" are read as they are.
      const costs = stops.map((s) => (s.querySelector('.dayt-cost [aria-hidden="true"]') || s.querySelector('.dayt-cost'))?.textContent.trim() || '');
      return {
        n: stops.length,
        oneLeft: new Set(lefts).size <= 1,
        oneRight: new Set(rights).size <= 1,
        oneName: new Set(names).size <= 1,
        names: names.join(',') + ' marks ' + marks.join(','),
        hits,
        menus: stops.every((s) => s.querySelectorAll('button').length === 2 && s.querySelectorAll('.dayt-more').length === 1),
        costs,
        oldTools: document.querySelectorAll('.dayt-menu-pop, .dayt-ticket, .dayt-links').length,
      };
    });
    check('day grid: stops added through Add a stop', grid.n >= 2, String(grid.n));
    check('day grid: every time, name and cost in its own column', grid.oneLeft && grid.oneRight && grid.oneName, grid.names);
    check('day grid: stops, walks and Add a stop do not overlap', grid.hits === 0, String(grid.hits));
    check('day grid: one menu a stop, nothing else but the stop itself', grid.menus && grid.oldTools === 0, String(grid.oldTools));
    // The Fable judgement of the days (fix 11): no stop's cost is empty; it is money, "Free" or "Not yet".
    check('day grid: every cost is money, "Free" or "Not yet"', LANG !== 'en' ? grid.costs.every(Boolean) : grid.costs.every((c) => /€|^Not yet$|^Free$/.test(c)), grid.costs.join('|'));
    // Judgement plan B2: one facts row; the day's other facts (steps, the usual high) behind a tap on it; no star on a stop's line.
    const restBtn = page.locator('.day-ws .dst-bar-more').first();
    if (await restBtn.count()) {
      const before = await page.locator('.day-ws .dst-chips.is-rest').first().isVisible().catch(() => false);
      await restBtn.click();
      await page.waitForTimeout(300);
      const after = await page.locator('.day-ws .dst-chips.is-rest').first().isVisible().catch(() => false);
      check('day: one facts row, the other facts one tap away on it', !before && after, JSON.stringify({ before, after }));
      await restBtn.click();
    }
    check('day grid: no star after a stop name on the line', await page.evaluate(() => [...document.querySelectorAll('.dayt.is-grid .dayt-stop:not(.is-on) .dayt-must')].every((m) => m.getBoundingClientRect().width <= 1)));
    // Judgement plan B3: no star on a picked stop either; the note's offer is More's row, not a line under the stops.
    check('day grid: no star drawn on any stop, picked or not; no "Plan it in a few words" under the stops', await page.evaluate(() => [...document.querySelectorAll('.dayt.is-grid .dayt-must')].every((m) => m.getBoundingClientRect().width <= 1) && !document.querySelector('.day-ws .tpd-note-add')));
    // Judgement plan B: one mark a stop on the line, no photo and no white card; the star never wraps alone.
    const marks = await page.evaluate(() => {
      const stops = [...document.querySelectorAll('.dayt.is-grid > li.dayt-stop')];
      const white = stops.filter((s) => getComputedStyle(s).backgroundColor === 'rgb(255, 255, 255)' || getComputedStyle(s).boxShadow !== 'none').length;
      const alone = [...document.querySelectorAll('.dayt.is-grid .dayt-must')].filter((m) => {
        const name = m.closest('.dayt-name').getBoundingClientRect();
        return m.getBoundingClientRect().left <= name.left + 1;
      }).length;
      return {
        discs: stops.every((s) => s.querySelectorAll('.dayt-disc svg').length === 1),
        photos: document.querySelectorAll('.dayt.is-grid .day-thumb, .dayt.is-grid img').length, white, alone,
        costCol: stops.every((s) => Math.round(s.querySelector('.dayt-cost').getBoundingClientRect().width) >= 60),
      };
    });
    check('day grid: one mark a stop, no photo, no white card, a cost column', marks.discs && marks.photos === 0 && marks.white === 0 && marks.costCol, JSON.stringify(marks));
    check('day grid: no star wraps onto a line of its own', marks.alone === 0, String(marks.alone));
    // Judgement trips 3, fixes 1 and 2: the door is the pane's foot, the list
    // ends above it, and no empty block lies under the sheet.
    await page.locator('.dayp .dayt-add').first().evaluate((e) => e.scrollIntoView({ block: 'end' })).catch(() => {});
    await page.waitForTimeout(500);
    await shot('day-stops-end');
    const foot = await page.evaluate(() => {
      const door = document.querySelector('.day-ask');
      const add = document.querySelector('.dayp .dayt-add');
      if (!door || !add) return null;
      const d = door.getBoundingClientRect();
      const a = add.getBoundingClientRect();
      let sc = add.parentElement;
      while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
      const scBottom = sc ? sc.getBoundingClientRect().bottom : window.innerHeight;
      const hits = [...document.querySelectorAll('.dayp button, .dayp a')].filter((b) => {
        const r = b.getBoundingClientRect();
        // Only what shows: a control scrolled out of its column is clipped.
        const top = Math.max(r.top, sc ? sc.getBoundingClientRect().top : 0);
        const bottom = Math.min(r.bottom, scBottom);
        return r.width && bottom > top && bottom > d.top + 1 && top < d.bottom - 1;
      }).length;
      const ws = document.querySelector('.day-ws');
      return {
        doorBottom: Math.round(d.bottom), vh: window.innerHeight, under: Math.round(window.innerHeight - d.bottom),
        addBottom: Math.round(a.bottom), doorTop: Math.round(d.top), scBottom: Math.round(scBottom), hits,
        lifted: ws ? ws.scrollTop : 0,
        stageTop: Math.round(document.querySelector('.dayws-stage')?.getBoundingClientRect().top ?? 0),
      };
    });
    check('day: the Ask Viantra door is the foot of the pane', foot && foot.under <= 1 && foot.under >= -1, JSON.stringify(foot));
    check('day: the door covers no control; Add a stop ends above it', foot && foot.hits === 0 && foot.addBottom <= foot.doorTop + 1 && foot.scBottom <= foot.doorTop + 1, foot && `${foot.addBottom}/${foot.doorTop}, hits ${foot.hits}`);
    check('day: no empty block taller than 40 px under the sheet', foot && foot.lifted === 0 && foot.stageTop >= 0 && foot.under <= 40, foot && `lifted ${foot.lifted}, stage ${foot.stageTop}`);
    // Fix 4: the start is the comp's pill row under the name, no white card.
    const start = await page.evaluate(() => {
      // Judgement trips 4: below 1024 px the handle says the name; the sheet opens at its top.
      const body = document.querySelector('.day-ws.is-drawer .map-drawer-scroll');
      if (body) body.scrollTop = 0;
      const chips = document.querySelector('.day-ws .dst-chips');
      const title = document.querySelector('.day-ws .dayws-title');
      const first = document.querySelector('.dayt.is-grid > li.dayt-stop');
      const white = [...document.querySelectorAll('.day-ws .dst-chips, .day-ws .dst-chip, .day-ws .dst')]
        .filter((e) => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)').length;
      return {
        chips: chips ? chips.querySelectorAll('.dst-chip').length : 0,
        order: Boolean(chips && title && first) && title.getBoundingClientRect().bottom <= chips.getBoundingClientRect().top + 1 && chips.getBoundingClientRect().bottom <= first.getBoundingClientRect().top + 1,
        white, card: document.querySelectorAll('.day-ws .dayws-glance, .day-ws .days-card, .day-ws .dst-facts').length,
        leaveRow: document.querySelectorAll('.dayt.is-grid > li.dayt-start').length,
        est: [...document.querySelectorAll('.dayt.is-grid .dayt-stop .dayt-time')].some((e) => e.querySelector('.dayt-est')),
      };
    });
    check('day: the start is a row of pills under the name, before the stops', start.chips >= 1 && start.order, JSON.stringify(start));
    check('day: no white card on the start, no Leave row, no "est." under a time', start.white === 0 && start.card === 0 && start.leaveRow === 0 && !start.est, JSON.stringify(start));
    // Judgement trips 4: the handle is the day's name, not a line repeating the pills;
    // the pills lead the sheet and sit inside the half sheet's view.
    // Judgement plan B: under 1024 px the day is a page (no map over it):
    // the head, the strip, the name, the facts and the first stop in the
    // first screen, in that order; the map opens from More and the day comes back.
    if (W < 1024) {
      const head = await page.evaluate(() => {
        const r = (q) => document.querySelector(q)?.getBoundingClientRect();
        const t = document.querySelector('.day-ws .dayws-title')?.textContent.trim() || '';
        const bar = r('.dayh'); const strip = r('.day-ws .daystrip'); const title = r('.day-ws .dayws-title'); const chips = r('.day-ws .dst-chips'); const first = r('.dayt.is-grid > li.dayt-stop');
        const handle = r('.day-ws .map-drawer-strip');
        const map = r('.day-ws .dayws-map');
        const drawer = r('.day-ws .map-drawer');
        return {
          t, sub: document.querySelectorAll('.day-ws .day-strip-sub').length,
          order: Boolean(bar && strip && title && chips && first) && bar.bottom <= strip.top + 1 && strip.bottom <= title.top + 1 && title.bottom <= chips.top + 1 && chips.bottom <= first.top + 1,
          firstTop: first ? Math.round(first.top) : -1, vh: window.innerHeight,
          handle: handle ? Math.round(handle.height) : 0,
          mapShows: Boolean(map && drawer) && drawer.top > map.top + 1,
        };
      });
      if (LANG === 'en') check('day (under 1024): the day\'s name heads the page', /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) in /.test(head.t) && head.sub === 0, JSON.stringify(head));
      check('day (under 1024): head, strip, name, facts, first stop in that order, the first stop in the top half', head.order && head.firstTop > 0 && head.firstTop < head.vh * 0.5, JSON.stringify(head));
      check('day (under 1024): no map above the day, no drawer handle', !head.mapShows && head.handle === 0, JSON.stringify(head));
      await page.locator('.dayh .trip-more-btn').click();
      await page.waitForTimeout(400);
      await page.locator('.trip-more-sheet .dayh-map').click();
      await page.waitForTimeout(1200);
      const mapOpen = await page.evaluate(() => {
        const map = document.querySelector('.day-ws .dayws-map')?.getBoundingClientRect();
        const drawer = document.querySelector('.day-ws .map-drawer')?.getBoundingClientRect();
        const style = document.querySelector('.day-ws .map-drawer')?.style.transform || '';
        return { canvas: document.querySelectorAll('.day-ws .dayws-map canvas').length, shows: Boolean(map && drawer) && drawer.top > map.top + 200, style };
      });
      await shot('day-map');
      check('day (under 1024): Open the map shows the working map with the day\'s handle under it', mapOpen.canvas >= 1 && mapOpen.shows, JSON.stringify(mapOpen));
      for (let k = 0; k < 2 && !(await page.locator('.day-ws .map-drawer.is-full').count()); k++) {
        await page.locator('.day-ws .map-drawer-handle').click();
        await page.waitForTimeout(500);
      }
      check('day (under 1024): the handle brings the day back over the map', (await page.locator('.day-ws .map-drawer.is-full').count()) === 1);
    }
    // Fix 8: the km pill is the sum of the walk rows as they print.
    const km = await page.evaluate(() => {
      const num = (x) => Number(String(x).replace(',', '.'));
      const pill = document.querySelector('.day-ws .dst-chips [data-k="walk"]')?.textContent || '';
      const rows = [...document.querySelectorAll('.dayt.is-grid .dayt-leg-btn')].map((b) => (b.textContent.match(/([\d.,]+) km/) || [])[1]).filter(Boolean);
      return { pill: num((pill.match(/([\d.,]+) km/) || [])[1]), rows: rows.map(num) };
    });
    const kmSum = Math.round(km.rows.reduce((a, b) => a + b, 0) * 10) / 10;
    check('day: the km on foot is the sum of the walk rows', !km.rows.length || Math.abs(km.pill - kmSum) < 0.05, `${km.pill} vs ${km.rows.join(' + ')}`);
    // Fix 6: the side column (the kit, About the town) on the sand, not white tiles, and whole in view.
    const side = await page.evaluate(() => {
      const els = [...document.querySelectorAll('.day-ws .dayws-aside .itin-tool, .day-ws .dayws-aside .dtg-fold')];
      const white = els.filter((e) => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)').length;
      const aside = document.querySelector('.day-ws.is-drawer .dayws-aside');
      const body = document.querySelector('.day-ws.is-drawer .map-drawer-scroll');
      if (body) body.scrollTop = 400;
      const cut = aside && body && getComputedStyle(aside).gridColumnStart === '2'
        ? Math.round(aside.getBoundingClientRect().top - body.getBoundingClientRect().top) : 0;
      if (body) body.scrollTop = 0;
      return { n: els.length, white, cut };
    });
    check('day: the kit and the town guide sit on the sand, no white tiles', side.white === 0, JSON.stringify(side));
    if (W >= 769 && W < 1024) check('day (tablet): the side column stays whole in view as the day scrolls', side.cut >= -1, JSON.stringify(side));
    // Judgement trips 4: what the old card and summary said is back on the pills.
    const back = await page.evaluate(() => {
      const k = (n) => document.querySelector(`.day-ws .dst-chips [data-k="${n}"]`);
      const txt = (n) => k(n)?.textContent.trim() || '';
      const walk = k('walk');
      return {
        walk: Boolean(walk), steps: txt('steps'), high: txt('high'), leave: txt('leave'),
        dated: Boolean(document.querySelector('.day-ws .dayws-title')?.textContent.match(/day in /)),
        checked: Boolean(walk && /checked/i.test(walk.textContent)),
        note: document.querySelector('.day-ws .dst-note')?.className || '',
        flag: Boolean(k('flag')),
      };
    });
    check('day: "about n steps" sits beside the km on foot', !back.walk || /^about [\d,.]+ steps$/.test(back.steps) || LANG !== 'en', JSON.stringify(back));
    check('day: the town\'s usual high is a pill on a dated day', !back.dated || /^Usual high ?-?\d+°$/.test(back.high) || LANG !== 'en', back.high);
    check('day: the hours pill says when the day starts and ends', LANG !== 'en' || /^\d{1,2}:\d{2} to \d{1,2}:\d{2}$/.test(back.leave), back.leave);
    check('day: the walk check says its state (checked tick, flagged pill, or a checking or offline line)', !back.walk || back.checked || back.flag || /is-(checking|offline)/.test(back.note), JSON.stringify(back));
    if (LANG === 'en') check('day: the title names the weekday and the town', /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) in /.test(await page.locator('.day-ws .dayws-title').innerText()));
    // Fix 3: Detail, Best order and pace are in the head's More, and each works.
    await page.locator('.dayh .trip-more-btn').click();
    await page.waitForTimeout(500);
    await shot('day-more');
    check('day More: Detail and pace each carry a visible caption', (await page.locator('.trip-more-sheet .dayh-choice .dayh-cap:visible').count()) === 2);
    check('day More: holds Detail, pace and Best order', (await page.locator('.trip-more-sheet .dayh-detail').count()) === 1
      && (await page.locator('.trip-more-sheet .dayh-pace').count()) === 1 && (await page.locator('.trip-more-sheet .dayh-best').count()) === 1);
    check('day: no Detail, Fill or Best order left under the stops', (await page.locator('.dayp .dayp-head, .dayp .dayp-detail, .dayp .dayp-links').count()) === 0
      && (await page.locator('.day-ws .dayws-own .seg, .day-ws .dayws-quiet [role="radiogroup"]').count()) === 0);
    await page.locator('.trip-more-sheet .dayh-detail [role="radio"]').nth(1).click();
    await page.waitForTimeout(600);
    check('day More: Detail "parts" groups the day into its parts', (await page.locator('.dayt.is-bands').count()) === 1);
    await page.locator('.trip-more-sheet .dayh-detail [role="radio"]').nth(0).click();
    await page.waitForTimeout(400);
    await page.locator('.trip-more-sheet .dayh-pace [role="radio"]').nth(2).click();
    await page.waitForTimeout(400);
    check('day More: the pace takes the choice', (await page.locator('.trip-more-sheet .dayh-pace [role="radio"]').nth(2).getAttribute('aria-checked')) === 'true');
    await page.locator('.trip-more-sheet .dayh-pace [role="radio"]').nth(1).click();
    await page.waitForTimeout(300);
    await page.locator('.trip-more-sheet .dayh-best').click();
    await page.waitForTimeout(500);
    await shot('day-best');
    check('day More: Best order asks first in a short sheet', (await page.locator('.dayp-ask-sheet .dayp-ask-acts .btn').count()) === 2);
    await page.locator('.dayp-ask-sheet .dayp-ask-acts .btn').first().click();
    await page.waitForTimeout(400);
    check('day More: Keep closes the ask and changes nothing', (await page.locator('.dayp-ask-sheet').count()) === 0);
    if (grid.n >= 2) {
      await page.locator('.dayt.is-grid .dayt-stop .dayt-more').first().click();
      await page.waitForTimeout(500);
      await shot('day-stop-menu');
      check('stop menu: Move earlier, Move later and Remove in one sheet', (await page.locator('.trip-more-sheet .dayt-menu-up, .trip-more-sheet .dayt-menu-down, .trip-more-sheet .dayt-menu-remove').count()) === 3);
      const before = await page.locator('.dayt.is-grid .dayt-stop .dayt-pick .dayt-name').first().innerText();
      await page.locator('.trip-more-sheet .dayt-menu-down').click();
      await page.waitForTimeout(900);
      check('stop menu: Move later moves the stop', (await page.locator('.dayt.is-grid .dayt-stop .dayt-pick .dayt-name').nth(1).innerText()) === before);
      await page.locator('.dayt.is-grid .dayt-stop .dayt-pick').nth(1).click();
      await page.waitForTimeout(500);
      check('day grid: the tapped stop sits on its plate', (await page.locator('.dayt.is-grid .dayt-stop.is-on').count()) === 1);
      await shot('day-plate');
      const leg = page.locator('.dayt.is-grid .dayt-leg-btn');
      if (await leg.count()) {
        await leg.first().click();
        await page.waitForTimeout(500);
        await shot('day-walk');
        check('walk: a tap opens its sheet with its rows', (await page.locator('.dayt-walk-sheet .trip-more-item').count()) >= 1);
        // Judgement plan B: the row reads as the picture ("Add a stop here") and says where the stop lands.
        if (LANG === 'en') check('walk: "Add a stop here", with the part of the day it lands in', /^Add a stop here\s*It goes at the end of the (morning|afternoon|evening)$/.test((await page.locator('.dayt-walk-sheet .dayt-walk-add').innerText().catch(() => '')).trim()), await page.locator('.dayt-walk-sheet .dayt-walk-add').innerText().catch(() => ''));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
      }
    }
    // Commit 5c: the day's Share sheet holds the exports; none under the day.
    await page.locator('.dayh .dayh-share').click();
    await page.waitForTimeout(600);
    await shot('day-share');
    check('day share: link, list, PDF, calendar, My Maps in one sheet', (await page.locator('.dayh-share-sheet .dayh-share-link, .dayh-share-sheet .dayh-share-text, .dayh-share-sheet .dayh-share-pdf, .dayh-share-sheet .dayh-share-ics, .dayh-share-sheet .dayh-share-kml').count()) === 5);
    check('day share: Google Maps as an outside row', (await page.locator('.dayh-share-sheet .dayh-share-gmaps').count()) >= 1);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin }).catch(() => {});
    await page.evaluate(() => { try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch { /* none */ } });
    await page.locator('.dayh-share-sheet .dayh-share-link').click();
    await page.waitForTimeout(500);
    check('day share: Copy link answers on its own row', (await page.locator('.dayh-share-sheet .dayh-share-link small').count()) === 1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    check('day: no export block and no Google Maps buttons under the day', (await page.locator('.day-ws .dayx, .day-ws .dayws-acts').count()) === 0);
    // Ask Viantra: the sheet, its name, no "AI" tag.
    await page.locator('.day-ask-go').click();
    await page.waitForSelector('.dbot', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(600);
    await shot('day-ask');
    const bt = await page.locator('.dbot').innerText().catch(() => '');
    check('Ask Viantra: the sheet opens with its name, no AI tag', /Ask Viantra/.test(bt) && (await page.locator('.dbot .ai-tag').count()) === 0
      && !(await page.evaluate(() => [...document.querySelectorAll('.dbot *')].some((e) => e.childElementCount === 0 && e.textContent.trim() === 'AI'))));
    // Judgement plan B: signed out the sheet is the picture's, not an empty one:
    // one line, the day's example asks as "Or try" chips, the field with its
    // round send, and the account line with its two ways on at the field.
    const ask = await page.evaluate(() => {
      const r = (q) => document.querySelector(q)?.getBoundingClientRect();
      const head = r('.dbot .dbot-head'); const intro = r('.dbot .dbot-hello'); const tryH = r('.dbot .dbot-try-h'); const form = r('.dbot .dbot-form'); const out = r('.dbot .dbot-out'); const send = r('.dbot .dbot-send');
      const white = [...document.querySelectorAll('.dbot, .dbot > *, .dbot .btn, .dbot .dbot-input')].filter((e) => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)').length;
      return {
        intro: Boolean(intro && intro.height), chips: document.querySelectorAll('.dbot .dbot-asks .dbot-ask').length,
        field: document.querySelectorAll('.dbot textarea.dbot-input').length, send: send ? Math.round(send.width) : 0,
        outBtns: document.querySelectorAll('.dbot .dbot-out .btn').length,
        order: Boolean(head && intro && form && out) && head.bottom <= intro.top + 1 && intro.bottom <= form.top + 1 && form.bottom <= out.top + 1,
        headTop: head ? Math.round(head.top) : -1, white,
        gap: tryH && intro ? Math.round(tryH.top - intro.bottom) : -1, cover: Math.round(document.querySelector('.dbot')?.getBoundingClientRect().height || 0),
      };
    });
    check('Ask Viantra (signed out): the empty state, the asks, the field and its round send, the account line, in that order', ask.intro && ask.chips === 3 && ask.field === 1 && ask.send >= 44 && ask.outBtns === 2 && ask.order, JSON.stringify(ask));
    // Beside the day (from 1024 px) the chat is a column with its field at the foot; as a sheet it hugs its content.
    check('Ask Viantra: no white surface', ask.white === 0, JSON.stringify(ask));
    if (W < 769) check('Ask Viantra (phone): the chat covers the screen (K1 round 3, V4)', ask.headTop <= 60 && ask.cover >= 844 - 2, JSON.stringify({ headTop: ask.headTop, cover: ask.cover }));
    // Judgement plan B2 days 6: focused, the field shows one terracotta edge, no second ring outside it.
    {
      const ring = await page.evaluate(() => {
        const f = document.querySelector('.dbot textarea.dbot-input');
        if (!f) return null;
        f.focus();
        const cs = getComputedStyle(f);
        return { focused: document.activeElement === f, outline: cs.outlineStyle === 'none' || cs.outlineColor === 'rgba(0, 0, 0, 0)' || cs.outlineWidth === '0px', border: cs.borderTopWidth, edge: cs.borderTopColor };
      });
      check('Ask Viantra: the focused field has one edge, no ring outside it', Boolean(ring && ring.focused && ring.outline && parseFloat(ring.border) >= 2), JSON.stringify(ring));
    }
    await page.locator('.dbot .dbot-ask').first().click();
    await page.waitForTimeout(400);
    check('Ask Viantra (signed out): a chip keeps its words in the field, sends nothing and points at the account line', await page.evaluate(() => {
      const v = document.querySelector('.dbot textarea.dbot-input')?.value || '';
      return v.length > 3 && document.querySelectorAll('.dbot .dbot-user').length === 0 && Boolean(document.querySelector('.dbot .dbot-out.is-asked'));
    }));
    await page.locator('.dbot-head .icon-btn').first().click().catch(() => {});
    await page.waitForTimeout(400);
    // Judgement trips 4: with the walk router unreachable, one more stop
    // leaves the walks unchecked, and the day says so instead of looking checked.
    await ctx.route('https://routing.openstreetmap.de/**', (route) => route.abort());
    await page.locator('.day-ws :is(.dayt-add, .dayt-add-big)').first().click().catch(() => {});
    await page.waitForSelector('.daya .daya-add', { timeout: 20000 }).catch(() => {});
    await page.locator('.daya .daya-add:not(.on)').first().click().catch(() => {});
    await page.waitForTimeout(500);
    await page.locator('.dayws-add-done, .daya-sheet .fsheet-close').first().click().catch(() => {});
    await page.waitForSelector('.day-ws .dst-note.is-offline', { timeout: 30000 }).catch(() => {});
    const off = await page.evaluate(() => ({
      note: document.querySelector('.day-ws .dst-note.is-offline')?.textContent.trim() || '',
      tick: /checked/i.test(document.querySelector('.day-ws .dst-chips [data-k="walk"]')?.textContent || ''),
    }));
    check('day offline: the walks say they were not checked, and no tick', Boolean(off.note) && !off.tick, JSON.stringify(off));
    await ctx.unroute('https://routing.openstreetmap.de/**');
  }
}
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
// 15: under reduced motion the wait's cards stand still and the lines still come.
const ctxR = await browser.newContext({ viewport: { width: W, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
const pr = await ctxR.newPage();
await pr.addInitScript((lang) => { try { localStorage.setItem('continent.lang.v1', lang); localStorage.setItem('continent.homeSeen.v1', '1'); } catch { /* none */ } }, LANG);
await pr.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
await toTrips(pr);
await pr.waitForSelector('.tff-wait-line', { timeout: 60000 }).catch(() => {});
const anim = await pr.evaluate(() => [...document.querySelectorAll('.tff-wait-photo, .tff-wait-line')].map((e) => getComputedStyle(e).animationName));
check('reduced motion: nothing on the wait animates', anim.length > 0 && anim.every((a) => a === 'none'), anim.join(','));
// The walk through every guess (G12 L7), lost with the list's pencil in
// 48603fd8a7, is Trip settings' row "Check n guesses": it opens the first
// guessed question and each Save opens the next. On this second page, so the
// answers it saves cannot move the checks above.
await pr.waitForSelector('.tff-trips', { timeout: 120000 }).catch(() => {});
await pr.waitForFunction(() => !document.querySelector('.tff-trips .tff-pricing'), null, { timeout: 120000 }).catch(() => {});
// K1 Plan round 2: the guesses are no longer cells on the list; the trip
// settings open from the one-line ticket, and the row counts what it finds.
await pr.locator('.r2l-tk-wrap .r2-tk--line').click();
await pr.waitForSelector('.pf-settings', { timeout: 5000 }).catch(() => {});
const guessed = Number(((await pr.locator('.pf-settings.is-short .pf-set-check').innerText().catch(() => '')).match(/\d+/) || ['0'])[0]);
await pr.waitForSelector('.pf-settings.is-short', { timeout: 5000 }).catch(() => {});
const checkRow = pr.locator('.pf-settings.is-short .pf-set-check');
const rowText = (await checkRow.innerText().catch(() => '')).trim();
check('guess walk: Trip settings has "Check n guesses" when a cell is guessed', guessed === 0 ? (await checkRow.count()) === 0 : /\d/.test(rowText) && rowText.includes(String(guessed)), `${guessed} guessed, row "${rowText}"`);
if (guessed > 0) {
  const titleNow = () => pr.locator('.pf-settings .fsheet-title').first().innerText().catch(() => '');
  await pr.screenshot({ path: `${OUT}/${W}-${LANG}-guess-row.png` }).catch(() => {});
  await checkRow.click();
  await pr.waitForSelector('.pf-settings .pf-set-edit', { timeout: 5000 }).catch(() => {});
  const first = (await titleNow()).trim();
  check('guess walk: the row opens the first guessed question', (await pr.locator('.pf-settings .pf-set-edit').count()) === 1 && first !== '', first);
  await pr.screenshot({ path: `${OUT}/${W}-${LANG}-guess-walk.png` }).catch(() => {});
  const saveBtn = pr.locator('.pf-settings .pf-set-edit [data-foot="main"]').last();
  if (guessed > 1 && await saveBtn.isEnabled().catch(() => false)) {
    await saveBtn.click();
    await pr.waitForTimeout(700);
    const second = (await titleNow()).trim();
    check('guess walk: Save opens the next guessed question', (await pr.locator('.pf-settings .pf-set-edit').count()) === 1 && second !== '' && second !== first, `${first} then ${second}`);
  }
}
await ctxR.close();
console.log(JSON.stringify({ width: W, failed: results.filter((r) => !r.ok).map((r) => r.name) }));
await browser.close();
process.exit(results.some((r) => !r.ok) ? 1 : 0);
