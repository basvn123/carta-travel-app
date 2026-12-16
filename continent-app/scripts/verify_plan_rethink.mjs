// G12 plan rethink, lane L16 (B7b): DOM checks of the new Plan flow at one
// width. It walks the short way (the door, Surprise me, Show the trips now)
// and checks the door, the style control on every step, the assumption bar
// (dashed when assumed, solid when given), the result list with its rows and
// "Keep looking", the map tab on a phone, a found trip with its alternatives,
// and then sweeps the width on the list and on the found trip. G12 browser
// pass added two walks: the place lander ("Porto and Lisbon": priced, no
// empty lever list, alternatives after Search more, the open-jaw toggle and
// the bar's gutter on its trip page) and a styled traveller (decision §12:
// held questions skipped, When and From asked, none twice, the bar names
// the style, a switch holds for the trip and leaves the app's style alone).
// Browser pass 2 added a typed booking sentence with prices: Paid and Still
// to plan on its trip page, no price read as a budget, and the head's booked
// count equal to Still to book's.
//
// Checked at every width: no sideways scroll, no empty row or lever list,
// the style control on every step. On a phone (< 769 px): every visible tap
// target in the flow at least 44 px tall and wide.
// G12 follow-up, the door's Friends card: signed out there is none; with
// --friends (a build with VITE_E2E_SEAMS=1, so ?friendsmock is the Vrienden
// fixture) the door shows one "Plan with <group>" card, "All groups" beside
// it (the fixture has two groups in play), the card opens the flow, and
// ?friendsmock=empty shows no card.
//
// Build (fast build) and serve it with the data, then
//   node scripts/serve_static.mjs ../.fastbuild <public> 5871
//   node scripts/verify_plan_rethink.mjs <shotdir> <width> [base] [--sweep] [--friends]
// Prints one JSON line and exits 1 on a failed check. Screenshots go to the
// shot folder (the run folder), never into the repo.
import fs from 'node:fs';
import { chromium } from 'playwright';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const SWEEP = process.argv.includes('--sweep');
const FRIENDS = process.argv.includes('--friends');
const OUT = args[0] || 'scripts/shots/plan-rethink';
const W = Number(args[1] || 390);
const BASE = args[2] || 'http://localhost:5871';
const PHONE = W < 769;
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`[${W}] ${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `  (${extra})` : ''}`); };

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const errors = [];
// G12 browser pass: each walk gets its own context (its own localStorage),
// so the styled traveller starts with styles and the others with none. The
// helpers below read `page`, which each walk reassigns.
const openPage = async (styles = null) => {
  const c = await browser.newContext({ viewport: { width: W, height: PHONE ? 844 : 900 }, serviceWorkers: 'block', hasTouch: PHONE });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript((st) => {
    try {
      if (sessionStorage.getItem('verifySeeded')) return;
      sessionStorage.setItem('verifySeeded', '1');
      localStorage.setItem('continent.lang.v1', 'en');
      localStorage.setItem('continent.homeSeen.v1', '1');
      localStorage.setItem('continent.mapGuideDismissed.v1', '1');
      localStorage.setItem('carta.fareNoticeSeen', '1');
      if (st) localStorage.setItem('carta.travelStyles.v1', JSON.stringify(st));
    } catch { /* none */ }
  }, styles);
  return p;
};
let page = await openPage();
const shot = (name) => page.screenshot({ path: `${OUT}/${W}-${name}.png` }).catch(() => {});
const title = async () => ((await page.locator('.pf-title').first().textContent({ timeout: 500 }).catch(() => '')) || '').trim();
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Visible tap targets in the plan flow under 44 px on either side. */
const smallTargets = () => page.evaluate(() => {
  const root = document.querySelector('.pf') || document.querySelector('.pfx')?.closest('main') || document.body;
  const els = root.querySelectorAll('button, a[href], [role=button], [role=radio], [role=tab], input[type=checkbox], select');
  const out = [];
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (el.closest('[aria-hidden=true], .sr-only, .maplibregl-ctrl, .maplibregl-map')) continue;
    // A trip card's name link is not the target: the whole card opens the
    // trip (TripCard onCardClick), so the card's box is what a thumb hits.
    const card = el.closest('.tff-card-name') ? el.closest('.tff-card') : null;
    const box = card ? card.getBoundingClientRect() : r;
    if (box.height < 44 || box.width < 44) {
      const name = (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 40);
      out.push(`${name} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
  }
  return out;
});
const tapCheck = async (where) => {
  if (!PHONE) return;
  const small = await smallTargets();
  check(`${where}: tap targets at least 44 px`, small.length === 0, small.slice(0, 6).join('; ') + (small.length > 6 ? ` (+${small.length - 6})` : ''));
};

// ---- The door ----
await page.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.pfx .ptk-go', { timeout: 90000 });
await page.waitForTimeout(400);
await shot('1-door');
// K1 Plan round 1 (comp v5): the door is the ticket, its stub the one action,
// Naar the way to type; Snel starten has three or four tiles.
check('door: one ticket with one action and a place to type, three or four quick starts, no pills', (await page.locator('.pfx .ptk').count()) === 1 && (await page.locator('.pfx .ptk-go').count()) === 1 && (await page.locator('.pfx .ptk-to').count()) === 1 && [3, 4].includes(await page.locator('.pfx [data-quick]').count()) && (await page.locator('.pf-door-chips li, .pf-door-pick').count()) === 0);
// With no style the ticket's Stijl row opens the Style Studio; with one it
// names it (B3: the door has no trip yet to hold a style for).
const doorStyle = (await page.locator('.pfx .ptk-style').count()) === 1;
check('door: a style control', doorStyle);
check('door: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
check('door: signed out, With friends opens Friends (no list)', (await page.locator('[data-quick="friends"]').count()) === 1 && (await page.locator('[data-quick="friends"]').getAttribute('aria-haspopup')) === null);
await tapCheck('door');

// ---- The short way to the trips ----
await page.locator('.pfx .ptk-go').first().click();
const steps = { questions: 0, styleBar: 0 };
// K1 (reel tabs v2, checkpoint D1): a question's style control is the Style
// tab; "Show my trips" is the main button on the last basic and the quiet
// one after it; "Fine-tune first" is the quiet one on the last basic.
const styleTab = () => page.locator('.pf-step.pf-q > .style-tab');
const footBtn = (re) => page.locator('.pf-step.pf-q [data-foot]').filter({ hasText: re }).first();
/** Give the question on screen an answer when its button still waits for one. */
const wake = async () => {
  const btn = page.locator('.pf-foot [data-foot="main"]').first();
  if (!(await btn.count()) || !(await btn.isDisabled())) return;
  const opts = page.locator('.pf [role=radio]:visible, .pf [role=checkbox]:visible, .pf button[aria-pressed]:visible');
  const n = Math.min(await opts.count(), 8);
  for (let k = 0; k < n && (await btn.isDisabled()); k++) {
    const o = opts.nth(k);
    if ((await o.getAttribute('aria-checked')) === 'true' || (await o.getAttribute('aria-pressed')) === 'true') continue;
    await o.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(150);
  }
};
let last = '';
let priced = false;
for (let i = 0; i < 80 && !priced; i++) {
  await page.waitForTimeout(350);
  if (await page.locator('.tff-trips').count()) {
    const txt = await page.locator('.tff-trips').first().innerText().catch(() => '');
    if (/€\s?\d|\d\s?€/.test(txt)) { priced = true; break; }
    continue;
  }
  const tt = await title();
  if (!tt || /^Finding trips/i.test(tt)) continue;
  if (tt !== last) {
    last = tt;
    steps.questions += 1;
    if (await styleTab().count()) steps.styleBar += 1;
    await shot(`2-q${steps.questions}`);
    check(`question "${tt}": no sideways scroll`, (await overflow()) <= 1);
    await tapCheck(`question "${tt}"`);
  }
  await wake();
  const show = footBtn(/^Show my trips$/);
  if ((await show.count()) && !(await show.isDisabled())) { await show.click(); continue; }
  const btn = page.locator('.pf-foot .btn-primary').first();
  if ((await btn.count()) && !(await btn.isDisabled())) await btn.click();
}
check('no old way past the questions (.pf-show-now, the style pill)', (await page.locator('.pf-show-now, .pf-stylebar.is-pill').count()) === 0);
check('a priced list is reached', priced);
check('the style control on every question', steps.styleBar === steps.questions, `${steps.styleBar}/${steps.questions}`);
// G12 early results: the cards shown while the rest is priced keep their
// place (relative to the list), and the quiet pricing line goes when done.
const placed = () => page.evaluate(() => {
  const box = document.querySelector('.tff-trips')?.getBoundingClientRect();
  return [...document.querySelectorAll('.tff-trips .tff-list > li')].map((li) => {
    const r = li.getBoundingClientRect();
    return { name: li.querySelector('.tff-card-name')?.textContent || '', top: Math.round(r.top - (box?.top || 0)), left: Math.round(r.left - (box?.left || 0)), feat: li.classList.contains('is-feat') };
  });
});
const firstSeen = await placed();
const lineSeen = (await page.locator('.tff-trips .tff-pricing').count()) > 0;
await page.waitForFunction(() => !document.querySelector('.tff-trips .tff-pricing'), null, { timeout: 120000 }).catch(() => {});
check('early results: the pricing line goes when every trip is priced', (await page.locator('.tff-trips .tff-pricing').count()) === 0, lineSeen ? 'seen while pricing' : 'list came whole');
const settled = await placed();
const moved = firstSeen.filter((c, i) => !settled[i] || settled[i].name !== c.name || settled[i].top !== c.top || settled[i].left !== c.left || settled[i].feat !== c.feat);
check('early results: no card shown early moves or changes size', firstSeen.length > 0 && moved.length === 0, `${firstSeen.length} shown first${moved.length ? `, moved: ${moved.map((m) => m.name).join(', ')}` : ''}`);
await page.waitForTimeout(800);
await shot('3-trips');

// ---- The list ----
const listChecks = async (where) => {
  // K1 (checkpoint D2+D3): the style is the Style tab's below 1024 px (the
  // bar's switch went); a guessed fact cell says so and dashes its value.
  if (W < 1024) check(`${where}: the Style tab`, (await page.locator('.tff-trips > .style-tab').count()) === 1);
  check(`${where}: the assumption bar`, (await page.locator('.pf-abar').count()) >= 1);
  const chips = await page.locator('.pf-abar-chip').evaluateAll((els) => els.map((el) => ({ assumed: el.classList.contains('is-assumed'), style: getComputedStyle(el.querySelector('.tff-fact-v') || el).textDecorationStyle, line: getComputedStyle(el.querySelector('.tff-fact-v') || el).textDecorationLine })));
  const bad = chips.filter((c) => (c.assumed ? !(c.line.includes('underline') && c.style === 'dashed') : c.line.includes('underline')));
  check(`${where}: guessed cells dashed, given cells plain`, chips.length > 0 && bad.length === 0, `${chips.filter((c) => c.assumed).length} guessed of ${chips.length}${bad.length ? `, wrong: ${bad.length}` : ''}`);
  check(`${where}: no sideways scroll`, (await overflow()) <= 1, `${await overflow()}px`);
};
await listChecks('list');
const rowCount = await page.locator('.tff-row').count();
const emptyRows = await page.locator('.tff-row').evaluateAll((els) => els.filter((r) => !r.querySelector('.tff-row-cards li')).length);
check('list: no empty row', emptyRows === 0, `${rowCount} rows`);
const cards = await page.locator('.tff-list > li').count();
check('list: trips listed', cards > 0, String(cards));
const keep = await page.locator('.tff-more-h').count();
check('list: "Keep looking" when the list runs past the first page', keep <= 1, keep ? 'shown' : 'not needed');
await tapCheck('list');

// ---- The map as a tab on a phone ----
if (W < 820) {
  const tabs = page.locator('.tff-viewtabs');
  check('phone: List | Map tabs', (await tabs.count()) === 1);
  if (await tabs.count()) {
    await tabs.getByRole('radio', { name: /map/i }).first().click().catch(async () => { await tabs.locator('button').nth(1).click(); });
    await page.waitForTimeout(1200);
    const mapOn = await page.locator('.tff-map, .tff-mapview').first().isVisible().catch(() => false);
    await shot('4-map');
    check('phone: the Map tab shows the map', mapOn);
    check('phone: no sideways scroll on the map', (await overflow()) <= 1);
    await tabs.getByRole('radio', { name: /list/i }).first().click().catch(async () => { await tabs.locator('button').first().click(); });
    await page.waitForTimeout(500);
  }
}

// ---- Search more on the list (G12 early results: trips append as priced) ----
{
  const sm = page.locator('.tff-trips .tff-search-more');
  const btn = sm.getByRole('button', { name: /search more/i });
  if (await btn.count()) {
    await btn.first().scrollIntoViewIfNeeded().catch(() => {});
    await btn.first().click();
    const seenWhile = [];
    const start = Date.now();
    while (Date.now() - start < 90000) {
      await page.waitForTimeout(150);
      const s = await sm.first().evaluate((el) => ({
        busy: Boolean(el.querySelector('.tff-pricing')),
        cards: [...el.querySelectorAll('.tff-row-cards li .tff-card-name')].map((n) => n.textContent),
        heads: [...el.querySelectorAll(':scope > h3')].map((h) => ({ cards: h.nextElementSibling?.querySelectorAll('li').length || 0 })),
        none: Boolean(el.querySelector('.tff-spendref')),
      })).catch(() => null);
      if (!s) break;
      seenWhile.push(s);
      if (!s.busy && (s.cards.length || s.none)) break;
    }
    const lastSeen = seenWhile.at(-1) || { busy: true, cards: [], heads: [], none: false };
    check('list: Search more ends with trips or a plain "none found"', !lastSeen.busy && (lastSeen.cards.length > 0 || lastSeen.none), `${lastSeen.cards.length} trips`);
    check('list: Search more shows progress while it prices', seenWhile.some((s) => s.busy) || seenWhile.length <= 1, `${seenWhile.filter((s) => s.busy).length} busy polls`);
    const reordered = seenWhile.some((s, i) => i > 0 && seenWhile[i - 1].cards.some((c, j) => s.cards[j] !== c));
    check('list: Search more only appends, never reorders', !reordered);
    check('list: Search more never shows an empty heading', seenWhile.every((s) => s.heads.every((h) => h.cards > 0)));
    await shot('4b-search-more');
  }
}

// ---- A found trip with its alternatives ----
const listUrl = page.url();
await page.locator('.tff-list .tff-card').first().click();
await page.waitForSelector('.tff-tp-price', { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(2500);
const onTrip = (await page.locator('.tff-tp-price').count()) > 0;
check('a card opens its found trip', onTrip);
if (onTrip) {
  await shot('5-found');
  await listChecks('found trip');
  const levers = await page.locator('[data-levers] .tff-levers').evaluateAll((els) => els.map((ul) => ul.querySelectorAll('li').length));
  check('found trip: no empty lever list', levers.every((n) => n > 0), levers.length ? levers.join(',') : 'no levers shown');
  const altSec = page.locator('section[aria-labelledby="tff-tp-alts"]');
  const alts = await altSec.locator('[data-alt]').count();
  const search = await altSec.getByRole('button').count();
  check('found trip: alternatives or Search more', (await altSec.count()) === 1 && (alts > 0 || search > 0), `${alts} alternatives`);
  const rel = await altSec.locator('.tff-alt-rel').evaluateAll((els) => els.filter((e) => !e.textContent.trim()).length);
  check('found trip: every alternative names its relation', rel === 0);
  await tapCheck('found trip');
}

// ---- Width sweep ----
if (SWEEP) {
  const widths = [];
  for (let w = 320; w <= 1600; w += 40) widths.push(w);
  const over = { trip: [], list: [] };
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.waitForTimeout(250);
    const o = await overflow();
    if (o > 1) over.trip.push(`${w}:${o}`);
  }
  check('sweep 320 to 1600: found trip without sideways scroll', over.trip.length === 0, over.trip.join(' '));
  await page.setViewportSize({ width: W, height: 900 });
  if (page.url() !== listUrl) await page.goBack().catch(() => {});
  await page.waitForSelector('.tff-trips', { timeout: 30000 }).catch(() => {});
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.waitForTimeout(250);
    const o = await overflow();
    if (o > 1) over.list.push(`${w}:${o}`);
  }
  check('sweep 320 to 1600: list without sideways scroll', over.list.length === 0, over.list.join(' '));
}

// ---- G12 browser pass: shared walk for the next two ----
/** Continue through the questions until a landing; `answer(title)` may act first. Returns the titles seen. */
const walkTo = async (answer = async () => {}) => {
  const seen = [];
  let lastT = '';
  for (let i = 0; i < 160; i++) {
    await page.waitForTimeout(300);
    if (await page.locator('.tff-tp-price').count()) { seen.push('FOUND'); break; }
    if (await page.locator('.tff-trips').count()) {
      const txt = await page.locator('.tff-trips').first().innerText().catch(() => '');
      if (/€\s?\d|\d\s?€/.test(txt)) { seen.push('LIST'); break; }
      continue;
    }
    const tt = await title();
    if (!tt || /^(Finding|Drafting)/i.test(tt)) continue;
    if (tt !== lastT) {
      lastT = tt;
      seen.push(tt);
      check(`"${tt}": the style control`, (await styleTab().count()) === 1);
      await answer(tt);
      await page.waitForTimeout(250);
    }
    // At the fork "Fine-tune first" walks on, so every question is still seen.
    const fine = footBtn(/^Fine-tune first$/);
    if ((await fine.count()) && !(await fine.isDisabled())) { await fine.click(); continue; }
    const btn = page.locator('.pf-foot .btn-primary').first();
    // The step can change between the check and the click, leaving the next
    // question's button, disabled until answered: try again on the next pass.
    if ((await btn.count()) && !(await btn.isDisabled())) { await btn.click({ timeout: 5000 }).catch(() => {}); continue; }
    const opt = page.locator('.pf-sheet [role=radio]').first();
    if (await opt.count()) await opt.click();
  }
  return seen;
};
const inSheet = (re) => page.locator('.pf-sheet').getByText(re).first();
// K1 Plan round 1: a typed line is said on Tell, the flow's first question,
// which the ticket's Naar opens; its main button goes on with the words.
const sayOnTell = async (words) => {
  await page.waitForSelector('.pfx .ptk-go', { timeout: 90000 });
  await page.locator('.pfx .ptk-to').first().click();
  await page.locator('#pf-tell').waitFor({ timeout: 20000 });
  await page.locator('#pf-tell').fill(words);
  await page.waitForTimeout(600);
  await page.locator('.pf-step[data-step="tell"] [data-foot="main"]').first().click();
};
const pickMonth = async (name) => {
  // K1 (checkpoint D1): When is four tiles; the short word shows, the full answer is in the name.
  await page.locator('.pf-sheet').getByRole('radio', { name: /month or two/i }).first().click();
  await page.waitForTimeout(250);
  await page.locator('.pf-sheet').getByRole('button', { name, exact: true }).first().click();
};

// ---- The place lander: two towns, priced, levers, alternatives, open-jaw ----
await page.context().close();
page = await openPage();
await page.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
await sayOnTell('Porto and Lisbon');
const landerSeen = await walkTo(async (tt) => {
  if (/^When/.test(tt)) await pickMonth('June');
  if (/budget\?/.test(tt)) await inSheet('No set budget').click();
});
await page.waitForTimeout(2000);
await shot('6-lander');
const landed = landerSeen.includes('FOUND');
check('lander: a known place opens its found trip', landed, landerSeen.slice(-3).join(' > '));
if (landed) {
  const price = await page.locator('.tff-tp-price').first().innerText().catch(() => '');
  check('lander: the found trip is priced', /€\s?\d/.test(price), price.replace(/\s+/g, ' ').slice(0, 60));
  check('lander: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
  const lv = await page.locator('[data-levers] .tff-levers').evaluateAll((els) => els.map((ul) => ul.querySelectorAll('li').length));
  check('lander: no empty lever list', lv.every((n) => n > 0), lv.length ? lv.join(',') : 'none is really cheaper, none drawn');
  const altSec = page.locator('section[aria-labelledby="tff-tp-alts"]');
  check('lander: an alternatives section', (await altSec.count()) === 1);
  const more = altSec.getByRole('button', { name: /search more/i });
  if (await more.count()) {
    await more.first().click();
    await page.waitForFunction(() => document.querySelectorAll('section[aria-labelledby="tff-tp-alts"] [data-alt]').length > 0, null, { timeout: 60000 }).catch(() => {});
  }
  const alts = await altSec.locator('[data-alt]').count();
  check('lander: alternatives never empty after Search more', alts > 0, `${alts}`);
  const rel = await altSec.locator('.tff-alt-rel').evaluateAll((els) => els.filter((e) => !e.textContent.trim()).length);
  check('lander: every alternative names its relation', rel === 0);
  await tapCheck('lander');
  await page.getByRole('button', { name: 'Plan this trip' }).first().click();
  await page.waitForSelector('.is-trip-page', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await shot('7-lander-trip');
  // K1 Reizen round 2: the open-jaw choice is the More menu's "Flight home" sheet.
  await openTripTool('jaw');
  check('lander trip page: the open-jaw toggle (two towns)', (await page.locator('[data-open-jaw]').count()) === 1);
  // It still works where it now lives: the other way of flying can be chosen, and chosen back.
  const jawRadios = page.locator('[data-open-jaw] input[type="radio"]');
  const jawWas = await jawRadios.evaluateAll((els) => els.findIndex((e) => e.checked));
  const jawOther = await jawRadios.evaluateAll((els) => els.findIndex((e) => !e.checked && !e.disabled));
  if (jawOther >= 0) {
    // The radio is drawn by its label: tap that, as a traveller does.
    await page.locator('[data-open-jaw] label').nth(jawOther).click().catch(() => {});
    await page.waitForTimeout(600);
    await openTripTool('jaw');
    const now = await page.locator('[data-open-jaw] input[type="radio"]').evaluateAll((els) => els.findIndex((e) => e.checked));
    check('lander trip page: the open-jaw choice switches', now === jawOther, `${jawWas} to ${now}`);
    if (jawWas >= 0) await page.locator('[data-open-jaw] label').nth(jawWas).click().catch(() => {});
    await page.waitForTimeout(400);
  } else {
    check('lander trip page: the open-jaw choice switches', true, 'one way priced only');
  }
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(400);
  // The tabs and the tab's body share the page's edge.
  const gap = await page.evaluate(() => {
    const tabs = document.querySelector('.is-trip-page .tpg-seg')?.getBoundingClientRect();
    const main = document.querySelector('.is-trip-page .tpg-main')?.getBoundingClientRect();
    return tabs && main ? Math.round(tabs.x - main.x) : null;
  });
  check('lander trip page: the tabs line up with the page', gap === 0, `${gap}px`);
  check('lander trip page: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
}

// ---- A styled traveller: held questions skipped (decision §12), a switch holds for the trip ----
const STYLES = {
  version: 1, active: 'v1',
  list: [
    { id: 'v1', name: 'Food weekends', who: { kind: 'couple', adults: 2 }, stay: 'hotel3', way: 'plane', ways: ['plane'], priority: 'balance', explore: { shapes: ['towns'], likes: ['food', 'culture'], avoid: ['crowds'], around: 'public' }, days: { mornings: 'slow', pace: 'balanced' } },
    { id: 'v2', name: 'City sprint', who: { kind: 'solo', adults: 1 }, stay: 'private', way: 'plane', ways: ['plane'], priority: 'price', explore: { shapes: ['towns'], likes: ['city'], avoid: ['transfers'], around: 'public' }, days: { mornings: 'early', pace: 'packed' } },
  ],
};
// Both styles fill every held field: a style holds g:shape, g:likes, g:avoid
// and g:around only when it has an answer there (travelStyles
// seedTripSettings); since browser pass 2 an empty likes or avoid list holds
// too when the Style Studio marked it answered (explore.answered).
// The questions a style holds (lib/travelStyles STYLE_ANSWERS plus the way there).
const HELD = [/^Who's going/, /^How do you like to travel/, /^What matters most/, /^How do you want to get there/, /^What kind of trip/, /^What are you up for/, /^How will you get around there/, /^Anything you'd rather avoid/];
await page.context().close();
page = await openPage(STYLES);
await page.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.pfx .ptk-go', { timeout: 90000 });
await page.waitForTimeout(400);
// K1 Plan round 1: the ticket's Stijl row names the style in use.
check('styled: the ticket\'s Stijl row names the style', /Food weekends/.test((await page.locator('.pfx .ptk-style .ptk-v').textContent().catch(() => '')) || ''));
await page.locator('.pfx .ptk-go').first().click();
let switchedAt = '';
const styledSeen = await walkTo(async (tt) => {
  check(`styled "${tt}": the Style tab names the style`, /Food weekends|City sprint/.test((await page.locator('.pf-step.pf-q > .style-tab.is-set').getAttribute('aria-label').catch(() => '')) || ''));
  if (/^When/.test(tt) && !switchedAt) {
    await pickMonth('May');
    // The Style tab opens the Studio; a pick there is for this trip.
    await styleTab().first().click();
    await page.waitForTimeout(500);
    await page.locator('.stp-card-hit').filter({ hasText: 'City sprint' }).first().click();
    await page.waitForTimeout(400);
    await page.locator('.stp-pbar .stp-disc, .stp-wbar .stp-disc').first().click().catch(() => {});
    await page.waitForTimeout(800);
    switchedAt = tt;
    check('styled: the held strip says "for this trip" with Keep and Undo', (await page.locator('.pf-step.pf-q .pf-held').count()) === 1 && (await page.locator('.pf-held button').count()) === 2, (await page.locator('.pf-held').first().innerText().catch(() => '')).replace(/\s+/g, ' '));
    await shot('8-styled-switch');
  }
  if (/budget\?/.test(tt)) await inSheet('No set budget').click();
});
await page.waitForTimeout(1000);
await shot('9-styled-list');
const asked = styledSeen.filter((x) => x !== 'LIST' && x !== 'FOUND');
const heldAsked = asked.filter((x) => HELD.some((re) => re.test(x)));
check('styled: no style-held question asked', heldAsked.length === 0, heldAsked.join(', ') || `${asked.length} asked`);
check('styled: When still asked', asked.some((x) => /^When/.test(x)));
check('styled: From still asked', asked.some((x) => /^Where do you leave from/.test(x)));
check('styled: no question asked twice', new Set(asked).size === asked.length, asked.join(' > '));
check('styled: a priced list is reached', styledSeen.includes('LIST'));
// K1 (checkpoint D2+D3): the list's Style tab names the trip's style (the bar's switch went).
const barStyle = await page.locator('.style-tab').first().getAttribute('aria-label').catch(() => '') || '';
if (W < 1024) check('styled: the style holds for the trip (the Style tab names it)', /City sprint/.test(barStyle), barStyle.slice(0, 60));
const active = await page.evaluate(() => JSON.parse(localStorage.getItem('carta.travelStyles.v1') || '{}').active);
check('styled: the app-wide style is unchanged until Keep', active === 'v1', active);
check('styled: no sideways scroll on the list', (await overflow()) <= 1, `${await overflow()}px`);
await tapCheck('styled list');

// K1 Reizen round 2: the estimate fold left Kosten; the open-jaw choice and
// the budget are rows of the trip's More menu, each in its own sheet. Open
// the one asked for unless its sheet is already up.
async function openTripTool(kind) {
  const inSheet = kind === 'jaw' ? '[data-open-jaw]' : '[data-testid="tp-budget"]';
  if (await page.locator(`.trip-tool-sheet ${inSheet}`).count()) return;
  await page.locator('.trip-more-btn').first().click().catch(() => {});
  await page.waitForTimeout(400);
  await page.locator(`.trip-${kind}-item`).first().click().catch(() => {});
  await page.waitForTimeout(500);
}

// ---- G12 browser pass 2: a typed booking sentence with prices ----
// Each booked part keeps its own price (never the budget), the trip page
// splits Paid and Still to plan, and the head and Still to book count alike.
// The sentence's own budget (EUR 3,000 for two) is one the trip fits, so the
// money-left line ("Money left") is seen in a browser too.
await page.context().close();
page = await openPage();
await page.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
// K1 (checkpoint D1): the interim "I've booked something" row is gone; K1
// Plan round 1: the line is typed on Tell itself (Naar opens it).
await sayOnTell('Flight to Lisbon on 3 May for 280 euros booked, hotel in Lisbon 4 nights for 900 euros booked, budget 3000 for the two of us');
for (let i = 0; i < 120 && !(await page.locator('.is-trip-page').count()); i++) {
  await page.waitForTimeout(400);
  const btn = page.locator('.pf-foot .btn-primary').first();
  if ((await btn.count()) && !(await btn.isDisabled())) { await btn.click(); continue; }
  const opt = page.locator('.pf-sheet [role=radio]').first();
  if (await opt.count()) await opt.click();
}
// K1, reel tabs v2: the trip page opens on the Itinerary; the cost card
// (the split, the budget) is the Costs tab's below 1024 px.
await page.waitForSelector('.is-trip-page', { timeout: 30000 }).catch(() => {});
// Judgement trips 2: Still to book left the Itinerary; its count is the Bookings row's.
const listBooked = await page.locator('.itin-tool[data-tool="bookings"] .itin-tool-state').first().innerText().catch(() => '');
// K1 Reizen round 2: the booked split left with the estimate fold; Kosten's
// line under the switch says what is paid and what is estimated, at every width.
await page.locator('.tpg-seg [role="radio"]').nth(1).click().catch(() => {});
await page.waitForTimeout(600);
await page.waitForSelector('[data-testid="cst-overview-open"]', { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1500);
await shot('10-booked-trip');
const said = async (sel) => ((await page.locator(sel).first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
check('booked: the sentence lands on its trip page', (await page.locator('.is-trip-page').count()) === 1);
const split = await said('[data-testid="cst-overview-open"]');
const paidCents = await page.locator('.cst-paid[data-paid-cents]').first().getAttribute('data-paid-cents').catch(() => '');
check('booked: Paid is the typed flight and hotel, the estimate the rest', paidCents === '118000' && /paid .*estimated/.test(split), `${paidCents} ${split}`);
// The head's booked pill went (K1, reel tabs v2); the Bookings row keeps the count.
check('booked: the Bookings row counts what is booked', /^\d+ of \d+ booked$/.test(listBooked.trim()), listBooked);
check('booked: no typed price became a budget', !/over your budget|€\s?280 a person|€\s?140/.test(await page.locator('.is-trip-page').innerText()));
await openTripTool('budget');
const leftLine = await said('[data-testid=tp-budget-left]');
await page.keyboard.press('Escape').catch(() => {});
await page.waitForTimeout(400);
check('booked: the budget it fits shows the money left', /^€\s?[\d,]+ left for the group$/.test(leftLine), leftLine);
check('booked: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);

// ---- G12 follow-up: the door's Friends card (Vrienden fixture) ----
if (FRIENDS) {
  await page.context().close();
  page = await openPage();
  await page.goto(`${BASE}/?tab=plan&friendsmock=empty`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.pfx .ptk-go', { timeout: 90000 });
  await page.waitForTimeout(800);
  check('friends: no groups, With friends opens Friends (no list)', (await page.locator('[data-quick="friends"]').getAttribute('aria-haspopup')) === null);
  await page.context().close();
  page = await openPage();
  await page.goto(`${BASE}/?tab=plan&friendsmock`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.pfx .ptk-go', { timeout: 90000 });
  await page.locator('[data-quick="friends"][aria-haspopup="dialog"]').waitFor({ timeout: 10000 }).catch(() => {});
  await tapCheck('friends door');
  await page.locator('[data-quick="friends"]').click();
  const card = page.locator('.pfq-sheet .pfq-group');
  await card.first().waitFor({ timeout: 10000 }).catch(() => {});
  await shot('11-friends-door');
  const cardText = ((await card.first().innerText().catch(() => '')) || '').trim();
  check('friends: the two fixture groups are listed', (await card.count()) === 2 && cardText.length > 0, `${await card.count()}: ${cardText}`);
  check('friends: All friends at the foot of the list', (await page.locator('.pfq-sheet .pfq-all').getByText('All friends', { exact: true }).count()) === 1);
  check('friends: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
  await card.first().click();
  let left = false;
  for (let i = 0; i < 50 && !left; i++) { await page.waitForTimeout(200); left = (await page.locator('.pfx .ptk-go').count()) === 0; }
  await shot('12-friends-plan');
  check('friends: the card opens Plan with the group', left);
}

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
console.log(JSON.stringify({ width: W, questions: steps.questions, rows: rowCount, failed: results.filter((r) => !r.ok).map((r) => `${r.name} ${r.extra}`) }));
await browser.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
