/**
 * My trips atlas proof (G12). For each savedmock variant and width it opens
 * My trips once, walks the three sub-tabs (Trips, Saved, Your Europe) and
 * checks on every tab: no horizontal overflow, no page errors, axe serious
 * and critical 0 inside the panel. Across the three tab switches the layout
 * shift (CLS, inputs excluded) stays under 0.05. At 390 it also checks that
 * opening an example never changes the tab counts, and with reduced motion
 * that no animation still runs 100 ms after a tab shows.
 *
 * Needs a build with VITE_E2E_SEAMS=1 served with the data (run recipe in
 * the run folder's progress.md):
 *   node scripts/verify_mytrips.mjs --port 5841 [--widths 360,390] [--variants one,lots]
 *     [--lang en-GB] [--out <dir>] [--shots]
 * --shots saves verify-<variant>-<tab>-<w>.png for each failure, plus one per
 * tab at 390 and 1440 for the first variant. Exit code 1 on any failure.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { followChecks } from './verify_mytrips_follow.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const PORT = arg('port', '5841');
const WIDTHS = arg('widths', '360,390,820,1180,1440,1920').split(',').map(Number);
const VARIANTS = arg('variants', 'guest,empty,one,statement,next,1,drafts,nopast,firstpast,lots,years,loading,error,spend').split(',');
const LANG = arg('lang', 'en-GB');
const OUT = path.resolve(arg('out', 'verify-mytrips'));
const SHOTS = process.argv.includes('--shots');
const TABS = ['trips', 'saved', 'europe'];
const CONC = 3;
fs.mkdirSync(OUT, { recursive: true });

const url = (v) => `http://127.0.0.1:${PORT}/?tab=trips&savedmock=${encodeURIComponent(v)}`;

async function open(browser, v, w, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, locale: LANG, ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('continent.homeSeen.v1', '1');
    localStorage.setItem('carta.savedTripsTab', 'trips');
    // Layout shifts not caused by input, summed (CLS without session windows: stricter).
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; })
      .observe({ type: 'layout-shift', buffered: true });
    // Owner 2026-12-09 ("the flag of Oostenrijk gets cut off"): the words on a card's photo, the name and the
    // flags with the country or month, must lie wholly inside the photo; returns the cards where they do not.
    window.__mteClipped = (ins) => ins.filter((e) => {
      const ph = e.querySelector('.mte-lc-ph')?.getBoundingClientRect();
      const place = e.querySelector('.mte-lc-place');
      if (!ph || !place) return false;
      return [...place.querySelectorAll('.mte-lc-name, .mte-lc-sub, .mte-lc-flag')].some((c) => {
        const b = c.getBoundingClientRect();
        return c.scrollWidth > c.clientWidth + 1 || b.left < ph.left - 0.5 || b.right > ph.right + 0.5 || b.bottom > ph.bottom + 0.5;
      });
    }).map((e) => e.querySelector('.mte-lc-name')?.textContent.trim());
    // Round 8 (owner 2026-12-09): no card's column runs below its photo. The column has the photo's own height
    // (owner 2026-12-22), so what it holds is measured too.
    window.__mteTall = (ins) => ins.filter((e) => {
      const tx = e.querySelector('.mte-lc-tx');
      return e.getBoundingClientRect().height > e.querySelector('.mte-lc-ph').getBoundingClientRect().height + 1 || tx.scrollHeight > tx.clientHeight + 1;
    }).map((e) => e.querySelector('.mte-lc-name')?.textContent.trim());
    // Owner 2026-12-09 (round 13, the Lisbon card): the unit's words under the figure ("per dag, per persoon")
    // run under the notes chip and the menu when long; they must never touch them. Returns the cards where they do.
    window.__mteUnitHits = (ins) => ins.filter((e) => {
      const unit = e.querySelector('.mte-lc-top > .mte-lc-unit');
      if (!unit) return false;
      const rg = document.createRange();
      rg.selectNodeContents(unit);
      const w = rg.getBoundingClientRect();
      return [...e.querySelectorAll('.mte-lc-nchip, .mte-lc-hd .mt-menu svg')].some((c) => {
        const b = c.getBoundingClientRect();
        return w.left < b.right && b.left < w.right && w.top < b.bottom && b.top < w.bottom;
      });
    }).map((e) => e.querySelector('.mte-lc-name')?.textContent.trim());
  });
  await page.goto(url(v), { waitUntil: 'domcontentloaded' });
  await page.locator('.saved-trips-panel').waitFor({ timeout: 25000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}

const tabs = (page) => page.locator('.saved-trips-panel [role="tab"]');
const tabTexts = (page) => tabs(page).allInnerTexts();

async function showTab(page, i) {
  const n = await tabs(page).count();
  if (n > i) { await tabs(page).nth(i).click(); return true; }
  return i === 0;
}

const overflow = (page) => page.evaluate(() => {
  const d = document.documentElement;
  const p = document.querySelector('.saved-trips-panel');
  return Math.max(d.scrollWidth - d.clientWidth, p ? p.scrollWidth - p.clientWidth : 0);
});

async function axe(page) {
  const r = await new AxeBuilder({ page }).include('.saved-trips-panel')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')
    .map((x) => `${x.id}(${x.nodes.length}): ${x.nodes[0]?.target?.join(' ')}`);
}

async function runOne(browser, v, w) {
  const rows = [];
  const { ctx, page, errors } = await open(browser, v, w);
  const cls0 = await page.evaluate(() => window.__cls);
  for (let i = 0; i < TABS.length; i++) {
    const shown = await showTab(page, i);
    await page.waitForTimeout(1200);
    if (!shown) { rows.push({ v, w, tab: TABS[i], skip: 'no tabs' }); continue; }
    const ov = await overflow(page);
    const ax = await axe(page);
    // Audit 2026-12-10 ("Portu-gal"): a card name never breaks inside a word,
    // so it takes no more lines than it has words.
    const split = await page.evaluate(() => [...document.querySelectorAll('.saved-trips-panel .mte-card-name :is(button, span)')].filter((b) => {
      const words = b.textContent.trim().split(/\s+/).filter(Boolean);
      if (!words.length || b.getBoundingClientRect().width === 0) return false;
      const r = document.createRange();
      r.selectNodeContents(b);
      const tops = new Set([...r.getClientRects()].map((x) => Math.round(x.top)));
      return tops.size > words.length;
    }).map((b) => b.textContent.trim()));
    const row = { v, w, tab: TABS[i], overflow: ov, axe: ax, errors: [...errors], split };
    row.ok = ov <= 1 && !ax.length && !errors.length && !split.length;
    // K1 (reel tabs v2, checkpoint E): the head on every tab. Add a booking
    // is a plate with its word, no tab carries a count, the page has one h1,
    // and below 1024 px the way to Account (your face, or Sign in) ends the row.
    const head = await page.evaluate(() => {
      const p = document.querySelector('.saved-trips-panel');
      const plate = p.querySelector('[data-mte="book"]');
      const pr = plate?.getBoundingClientRect();
      const face = p.querySelector('.mte-top .mte-me');
      const fr = face?.getBoundingClientRect();
      const top = p.querySelector('.mte-top');
      const h1 = top?.querySelector('h1');
      const rights = [...(top?.children || [])].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().right);
      return {
        // K1 round 5 (note 67p, comp v13 L): Add a booking is a round icon
        // button of at least 44 px whose name says the action; the row is the
        // title, the booking and the face; the tab strip right under it, edge to edge.
        plate: !!plate && pr.height >= 44 && pr.width >= 44 && Math.abs(pr.width - pr.height) < 1 && (plate.getAttribute('aria-label') || '').length > 3,
        row: (() => { const st = p.querySelector('.mte-strip')?.getBoundingClientRect(); return !!st && st.top >= pr.bottom - 1 && Math.abs(st.right - Math.max(...rights)) < 2; })(),
        counts: [...p.querySelectorAll('[role="tab"]')].filter((t) => /\d/.test(t.innerText)).length,
        h1: p.querySelectorAll('h1').length,
        // The calm title shows (note 67p), and no greeting ("Hi Bas") is left.
        title: !!h1 && h1.getClientRects().length > 0 && h1.innerText.trim().length > 2 && !/^(Hi|Hoi)\b/m.test(top.innerText),
        face: innerWidth >= 1024 || (!!face && fr.width >= 44 && !!face.querySelector('a, button')),
      };
    });
    if (!head.plate || !head.row || head.counts || head.h1 !== 1 || !head.title || !head.face) { row.head = head; row.ok = false; }
    // K1 commit 11 (`mytrips-desktop.png`): from 1024 px two panes, the next
    // trip (or today) and Your Europe's map on the right beside the head, the
    // next trip not repeated on the left; below 1024 one column under the head.
    const panes = await page.evaluate(() => {
      const p = document.querySelector('.saved-trips-panel');
      const bx = (s) => { const e = p.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      const head = bx('.mte-strip');
      const right = bx('.mt-panel.is-trips :is(.mte-next, .mt-next)') || bx('.mt-panel.is-europe .mte-europe:not(.is-empty) > .mte-eu');
      if (!head || !right) return null;
      const name = p.querySelector('.mt-panel.is-trips [data-mte="ticket"] :is(h2, h3)')?.innerText.trim() || '';
      const left = [...p.querySelectorAll('.mt-panel.is-trips .atlas-rest :is(h2, h3, h4)')].map((h) => h.innerText.trim());
      return { wide: innerWidth >= 1024, beside: right.l >= head.r - 1 && right.t < head.b, under: right.t >= head.b - 1, name, repeated: !!name && left.includes(name) };
    });
    if (panes && ((panes.wide ? !panes.beside : !panes.under) || panes.repeated)) { row.panes = panes; row.ok = false; }
    // Stamps (G12 judge round 3): a milestone's name never runs past its stamp, in any language.
    const stampSpill = await page.evaluate(() => [...document.querySelectorAll('.atlas-badge-l')].filter((l) => {
      const b = l.closest('.atlas-badge').getBoundingClientRect(), r = l.getBoundingClientRect();
      return l.scrollWidth > l.clientWidth + 1 || r.left < b.left - 1 || r.right > b.right + 1;
    }).map((l) => l.textContent));
    if (stampSpill.length) { row.stampSpill = stampSpill; row.ok = false; }
    // statement (G12 round 4): the DSA statement starts as one closed line
    // and its chevron opens every row of the ledger in place.
    if (v === 'statement' && i === 0) {
      const head = page.locator('.modnote-head').first();
      const closed = (await head.count()) === 1 && (await page.locator('.modnote-body').count()) === 0;
      if (closed) await head.click();
      const facts = closed ? await page.locator('.modnote-facts > div').count() : 0;
      const ax2 = facts ? await axe(page) : [];
      row.statement = { closed, facts, axe: ax2 };
      row.ok = row.ok && closed && facts >= 7 && !ax2.length;
      if (facts) await head.click();
    }
    const want = SHOTS && (!row.ok || (v === VARIANTS[0] && (w === 390 || w === 1440)));
    if (want) await page.screenshot({ path: path.join(OUT, `verify-${v}-${TABS[i]}-${w}.png`) });
    rows.push(row);
  }
  const cls = (await page.evaluate(() => window.__cls)) - cls0;
  rows.forEach((r) => { r.cls = cls; if (cls >= 0.05) r.ok = false; });
  await ctx.close();
  return rows;
}

// Examples are never counted: the tab labels (with their counts) stay the same.
async function exampleCounts(browser, v) {
  const { ctx, page } = await open(browser, v, 390);
  const before = await tabTexts(page);
  const res = [];
  for (let i = 0; i < TABS.length; i++) {
    if (!(await showTab(page, i))) break;
    await page.waitForTimeout(800);
    const btn = page.locator('.saved-trips-panel').getByRole('button', { name: /See an example|Bekijk een voorbeeld/ });
    let clicked = false;
    for (let k = 0; k < await btn.count() && !clicked; k++) {
      if (await btn.nth(k).isVisible()) { await btn.nth(k).click(); clicked = true; }
    }
    if (!clicked) continue;
    await page.waitForTimeout(1200);
    const after = await tabTexts(page);
    res.push({ tab: TABS[i], same: JSON.stringify(before) === JSON.stringify(after), before, after });
  }
  await ctx.close();
  return res;
}

async function reducedMotion(browser, v) {
  const { ctx, page } = await open(browser, v, 390, { reducedMotion: 'reduce' });
  const res = [];
  for (let i = 0; i < TABS.length; i++) {
    if (!(await showTab(page, i))) break;
    await page.waitForTimeout(100);
    const running = await page.evaluate(() => document.getAnimations()
      .filter((a) => a.playState === 'running' && Number(a.effect?.getComputedTiming?.().duration) > 1)
      // The global rule shortens every transition to 0.01 ms; one that starts as the map mounts is not motion.
      .map((a) => `${a.animationName || a.constructor.name}@${a.effect?.target?.className || ''}`.slice(0, 80)));
    res.push({ tab: TABS[i], running });
  }
  await ctx.close();
  return res;
}

// G12 flow (owner review 2026-11-22): from 1100 px each tab's hero stands
// beside the map, top-aligned, and the rest runs the full width under both;
// Your Europe's past trips (the one list, also the trip log) open the rest on
// the left and never sit inside the map slot, and the trip log is gone.
async function flowPlacement(browser, v, tab, height) {
  const { ctx, page } = await open(browser, v, 1440, { viewport: { width: 1440, height } });
  await showTab(page, tab);
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const box = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
    const hero = box('.atlas-hero') || box('.atlas-lead');
    // K1 (reel tabs v2, checkpoint E): Trips has no map stage; its hero is the
    // photo. The function the slot had there (decoration) has no new home.
    if (document.querySelector('.mt-panel.is-trips')) return { hero: !!hero, beside: !document.querySelector('.atlas-slot'), under: true, pastInSlot: false, log: !!document.getElementById('mt-log-h') };
    // K1 commit 9: Your Europe's map stands beside the past trips, top-aligned; no stage.
    // Commit 10: two panes, the past trips and rows left, the map right.
    // Commit 11: the head shares the left pane and the map stands from the
    // top beside it, so the charts follow the past trips on the left.
    // Owner 2026-12-10: the charts became the Statistics row, last in the left pane.
    if (document.querySelector('.mt-panel.is-europe')) {
      const main = box('.mte-eu-main');
      const stage = box('.mte-eu');
      const rest = box('[data-mte="stats"]');
      return {
        hero: !!main,
        beside: !!(main && stage && stage.l >= main.r - 1 && stage.t <= main.t + 1),
        under: !!(rest && stage && main && rest.t >= main.t && rest.b <= main.b + 1 && rest.r <= stage.l + 1),
        pastInSlot: !!document.querySelector('.atlas-slot'),
        log: !!document.getElementById('mt-log-h'),
      };
    }
    // K1 commit 8: Saved draws its plate in the tab; from 1024 px it stands
    // beside the cards, top-aligned, and the old stage is gone.
    if (document.querySelector('.mt-panel.is-saved')) {
      const list = box('.mt-split-list');
      const map = box('.mt-split-map [data-mte="saved-map"]');
      // The Fable judge of My trips, fix 10: the map is the right pane from the
      // top (beside the head, not under it), so the first screen's right half is never empty.
      const seg = box('.mte-strip');
      return { hero: !!list, beside: !!(list && map && seg && map.l >= list.r - 1 && map.l >= seg.r - 1 && map.t < seg.b), under: true, pastInSlot: !!document.querySelector('.atlas-slot'), log: false };
    }
    const slot = box('.atlas-slot');
    const rest = box('.atlas-rest') || box('.atlas-main');
    return {
      hero: !!hero,
      beside: !!(hero && slot && (document.querySelector('.atlas-lead') ? slot.t >= hero.b - 1 && rest.r <= slot.l + 1 : hero.r <= slot.l + 1 && Math.abs(hero.t - slot.t) < 2)),
      under: !!(rest && slot && (document.querySelector('.atlas-lead') ? Math.abs(rest.t - slot.t) < 2 : rest.t >= Math.max(hero.b, slot.b) - 1)),
      pastInSlot: !!document.querySelector('.atlas-slot #mt-past-h'),
      log: !!document.getElementById('mt-log-h'),
    };
  });
  await ctx.close();
  return { v, tab, height, ...r };
}

// K1 (reel tabs v2, checkpoint E, commit 2): the next trip as its ticket.
// The stub's price opens Show prices; each of the four steps opens what its
// tile opened (it leaves My trips for the trip or its days); Share holds the
// route image, invite or share and (with ?receipt=1) the receipt image; More
// holds Edit, Plan the days and Remove; the pinned pill covers nothing and
// stands clear of the dock; Trips mounts no map stage.
async function ticketChecks(browser, w) {
  const out = { w, fails: [] };
  const bad = (m) => out.fails.push(m);
  const fresh = async (extra = '') => {
    const o = await open(browser, 'next', w);
    if (extra) { await o.page.goto(`${url('next')}${extra}`, { waitUntil: 'domcontentloaded' }); await o.page.locator('.saved-trips-panel').waitFor({ timeout: 25000 }); await o.page.waitForTimeout(1500); }
    return o;
  };
  let { ctx, page } = await fresh('&receipt=1');
  if (await page.locator('.mt-panel .atlas-slot').count()) bad('Trips still mounts the map stage');
  if ((await page.locator('[data-mte="ticket"]').count()) !== 1) bad('no ticket');
  const geo = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
    const nav = [...document.querySelectorAll('.bottom-nav')].map((e) => e.getBoundingClientRect()).filter((b) => b.height > 0)[0];
    return { pin: r('[data-mte="pin"] .btn'), steps: r('[data-mte="steps"]'), hero: r('[data-mte="ticket"]'), stub: r('.mte-stub'), dockTop: nav ? nav.top : null, vh: innerHeight };
  });
  if (!geo.pin || !geo.steps) bad('no pinned pill or no steps');
  else {
    // Commit 11: from 1024 px the pill stands beside the steps (the picture), so "covers" is any overlap of the two.
    const over = geo.pin.l < geo.steps.r - 1 && geo.pin.r > geo.steps.l + 1 && geo.pin.t < geo.steps.b - 1 && geo.pin.b > geo.steps.t + 1;
    if (over) bad(`the pill covers the steps (${JSON.stringify(geo.pin)} over ${JSON.stringify(geo.steps)})`);
    if (w >= 1024 && !(geo.pin.l >= geo.steps.r - 1)) bad('from 1024 px the pill does not stand beside the steps');
    if (geo.stub && geo.steps.t < geo.stub.b - 1) bad('the steps stand under the stub');
    if (w < 1024 && geo.dockTop != null && geo.pin.b > geo.dockTop + 1) bad('the pill stands under the dock');
    if (geo.pin.b > geo.vh + 1) bad('the pill is out of view');
  }
  // The stub's price is the Show prices button.
  await page.locator('[data-mte="stub-price"]').click();
  if (!(await page.locator('.mt-unit-sheet').count())) bad('the stub price does not open Show prices');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  // Share: one sheet with the three ways.
  await page.locator('[data-mte="share"]').click();
  await page.waitForTimeout(400);
  const share = await page.locator('.mte-menu [data-share]').evaluateAll((els) => els.map((e) => e.dataset.share));
  if (['route', 'invite', 'receipt'].some((k) => !share.includes(k))) bad(`Share holds ${JSON.stringify(share)}`);
  const ax = await new AxeBuilder({ page }).include('.mte-menu-sheet').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = ax.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id);
  if (serious.length) bad(`axe on the Share sheet: ${serious.join(', ')}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  // More: Edit, Plan the days, Remove; nothing else, nothing lost.
  await page.locator('[data-mte="ticket"] .mt-menu > button').click();
  await page.waitForTimeout(400);
  const more = await page.locator('[role="menu"] [role="menuitem"]').allInnerTexts();
  if (more.length !== 3 || !/Edit/i.test(more[0]) || !/Plan/i.test(more[1]) || !/Remove/i.test(more[2])) bad(`More holds ${JSON.stringify(more)}`);
  await page.keyboard.press('Escape');
  await ctx.close();
  // Each step is a door: a tap leaves My trips for the trip or its days.
  for (const key of ['dates', 'travel', 'beds', 'days']) {
    ({ ctx, page } = await fresh());
    const before = await page.evaluate(() => location.search + location.hash);
    await page.locator(`[data-step="${key}"]`).click();
    await page.waitForTimeout(1800);
    const after = await page.evaluate(() => ({ at: location.search + location.hash, panel: !!document.querySelector('.saved-trips-panel') }));
    if (after.at === before && after.panel) bad(`the ${key} step opened nothing`);
    await ctx.close();
  }
  return out;
}

// K1 (reel tabs v2, checkpoint E, commit 3): Trips below the ticket. Every
// trip, draft and day plan is a photo card with nothing printed under the
// photo; a trip without a price says "Not yet"; Remove holds the card behind
// Undo and Undo brings it back; a tap on the grade's scale saves and offers
// Undo; the map teaser opens Your Europe; the fan row is the door to Friends.
// K1 (reel tabs v2, checkpoint E commit 4): while you travel (variant
// spend, a trip on day 4 of 6 with Sam, Jo and Lien and their costs). The
// money block prints the Costs tab's own figures: its paid cents and where
// you stand equal the tab's, before and after a cost is added there. The
// block opens Costs; Add a cost, Say it and Scan open Costs on that way; the
// pinned bar stands over the dock, in view; More starts with Open trip; the
// photo opens the whole trip (round 5, note 67q) and Tomorrow its day, Add photos asks for a file, People
// opens the share panel. A row's tick survives a reload (variant 1, which
// has rows).
// K1, trip overview (decision 2026-12-10): every tap on the live trip card
// stays in Reizen. The trip page and the day open as a layer of My trips:
// the dock (and the header from 1024 px) marks Reizen, never Plan; the trip
// page's tabs are Reisplan, Kosten, Notities, Foto's with no counts; nothing
// on the trip page or the day scrolls sideways; Back returns to the list.
const costsOpen = async (page) => { await page.locator('[data-testid="cst"]').waitFor({ timeout: 60000 }); await page.waitForTimeout(800); };
const layerFacts = (page) => page.evaluate(() => {
  const on = (k) => !!document.querySelector(`.bottom-nav .bottom-nav-row:not(.bottom-nav-sel) [data-nav="${k}"].active`)
    || !!document.querySelector(`.app-header [data-nav="${k}"][aria-current="page"]`);
  const d = document.documentElement;
  const side = [...document.querySelectorAll('.pf.is-trip-page, .day-ws, .day-ws .map-drawer-body, .day-ws .dayws-scroll')]
    .filter((e) => e.getClientRects().length && !e.closest('.tab-keep-hidden'))
    .filter((e) => e.scrollWidth > e.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowX))
    .map((e) => e.className.split(' ').slice(0, 2).join('.'));
  return {
    list: !!document.querySelector('.saved-trips-panel'), trips: on('trips'), plan: on('plan'),
    overflow: d.scrollWidth - d.clientWidth, side,
    tabs: [...document.querySelectorAll('.tpg-strip [role="tab"]')].filter((b) => !b.closest('.tab-keep-hidden')).map((b) => b.textContent.trim()),
  };
});
// A screen of the layer: not the list, Reizen marked, Plan never, no sideways scroll.
const inLayer = async (page, name, bad) => {
  const f = await layerFacts(page);
  if (f.list) bad(`${name}: still on the list, the trip did not open`);
  if (!f.trips) bad(`${name}: the dock does not mark Reizen`);
  if (f.plan) bad(`${name}: Plan is marked active`);
  if (f.overflow > 0 || f.side.length) bad(`${name}: scrolls sideways (${f.overflow} px, ${f.side.join(' ')})`);
  return f;
};
// Back from the layer: the list again, Reizen marked.
const backToList = async (page, sel, name, bad) => {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.locator(sel).first().click();
  await page.waitForTimeout(1500);
  const f = await layerFacts(page);
  if (!f.list || !f.trips) bad(`${name}: Back does not return to the My trips list`);
};
let travelStep = '';
async function travelChecks(browser, w) {
  const out = { w, fails: [] };
  travelStep = 'open';
  const bad = (m) => out.fails.push(m);
  const fresh = async (v = 'spend') => {
    const o = await open(browser, v, w);
    await o.page.locator('[data-mte="today"]').waitFor({ timeout: 25000 });
    await o.page.waitForTimeout(1200);
    return o;
  };
  // The block's paid cents are the Costs tab's. Where you stand left the card
  // for Kosten (K1 trip overview phase 5c, owner note 47): no owe pill here.
  const block = async (page) => page.locator('[data-mte="money"]').evaluate((e) => ({
    paid: Number(e.dataset.paidCents), owe: !!e.querySelector('[data-mte="owe"]'),
  }));
  let { ctx, page } = await fresh();
  if (await page.locator('.mt-panel .atlas-slot').count()) bad('Trips still mounts the map stage while travelling');
  if ((await page.locator('[data-mte="today"] [data-mte="ticket"]').count()) !== 1) bad('no today ticket');
  const geom = () => page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right }; };
    const nav = [...document.querySelectorAll('.bottom-nav')].map((e) => e.getBoundingClientRect()).filter((b) => b.height > 0)[0];
    // The glass dock has no raised + since 2026-12-10: its top is the bar's.
    const plus = document.querySelector('.bottom-nav')?.getBoundingClientRect();
    return {
      bar: r('[data-mte="costbar"]'), slot: r('.mte-costbar-slot'), qk: r('.mte-qk'), money: r('[data-mte="money"]'),
      pinned: !!document.querySelector('[data-mte="costbar"].is-pinned'),
      dockTop: nav ? nav.top : null, plusTop: plus && plus.height > 0 ? plus.top : null, vh: innerHeight,
    };
  });
  const over = (a, b) => a && b && a.t < b.b - 1 && a.b > b.t + 1;
  const geo = await geom();
  if (!geo.bar) bad('no Add a cost bar');
  else {
    // First paint (judgement mytrips 1, fix 3): the bar stands in the column
    // after the discs, so it covers neither the discs nor the money block.
    if (geo.pinned) bad('the cost bar is pinned on first paint');
    if (over(geo.bar, geo.qk)) bad('the cost bar covers the three discs on first paint');
    if (over(geo.bar, geo.money)) bad('the cost bar covers the money block on first paint');
    if (geo.qk && geo.bar.t < geo.qk.b - 1) bad('the cost bar stands above the discs');
    if (w < 1024) {
      // Scrolled past its place, the bar pins over the dock, in view, clear of the +.
      await page.evaluate((by) => { (document.scrollingElement || document.documentElement).scrollBy(0, by); document.querySelector('.saved-trips-panel')?.scrollBy?.(0, by); }, Math.ceil(geo.slot.b) + 40);
      await page.waitForTimeout(400);
      const g2 = await geom();
      if (g2.slot && g2.slot.b <= 0) {
        if (!g2.pinned) bad('scrolled past its place, the cost bar does not pin');
        else {
          if (g2.bar.b > g2.vh + 1 || g2.bar.t < 0) bad('the pinned cost bar is out of view');
          if (g2.dockTop != null && g2.bar.b > g2.dockTop + 1) bad('the pinned cost bar stands under the dock');
          if (g2.plusTop != null && g2.bar.b > g2.plusTop + 1) bad("the pinned cost bar covers the dock's +");
        }
      } else if (g2.bar && (g2.bar.t < 0 || (g2.plusTop != null && g2.bar.b > g2.plusTop + 1))) {
        // A short page ends before the bar's place leaves: at its end the bar stands whole above the +.
        bad(`at the page's end the cost bar is not whole above the dock (${Math.round(g2.bar.t)} to ${Math.round(g2.bar.b)})`);
      }
      await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.saved-trips-panel')?.scrollTo?.(0, 0); });
      await page.waitForTimeout(300);
    }
  }
  travelStep = 'More';
  await page.locator('[data-mte="today"] .mt-menu > button').click();
  await page.waitForTimeout(400);
  const more = await page.locator('[role="menu"] [role="menuitem"]').allInnerTexts();
  if (!/Open trip/i.test(more[0] || '') || !more.some((x) => /Remove/i.test(x))) bad(`More holds ${JSON.stringify(more)}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  // The block and the Costs tab: one set of figures.
  travelStep = 'block to Costs';
  const before = await block(page);
  await page.locator('[data-mte="money"]').click();
  await costsOpen(page);
  const tab = async () => page.evaluate(() => ({
    paid: Number(document.querySelector('.cst-paid')?.dataset.paidCents),
  }));
  await inLayer(page, 'the money block', bad);
  const costs1 = await tab();
  if (costs1.paid !== before.paid) bad(`the block says ${before.paid} cents paid, Costs ${costs1.paid}`);
  if (before.owe) bad('the card still shows where you stand (it lives on Kosten)');
  if (await page.locator('.cst-layer').count()) bad('the block opened a sheet, not the plain tab');
  // A cost added on Costs shows in the block.
  travelStep = 'add a cost';
  await page.locator('[data-testid="cst-pin"] .qa-add').click();
  await page.waitForTimeout(500);
  await page.locator('.sp-sheet .sp-amt-in').fill('12.5');
  await page.locator('.sp-sheet .sp-go').click();
  await page.waitForTimeout(900);
  const costs2 = await tab();
  if (costs2.paid !== costs1.paid + 1250) bad(`Costs went from ${costs1.paid} to ${costs2.paid} after adding 12.50`);
  travelStep = 'back to My trips';
  // The trip page hides the dock: My trips opens again in the same browser, whose stored costs the mock keeps.
  await page.goto(url('spend'), { waitUntil: 'domcontentloaded' });
  await page.locator('[data-mte="money"]').waitFor({ timeout: 25000 });
  await page.waitForTimeout(1200);
  const after = await block(page);
  if (after.paid !== costs2.paid) bad(`after the add the block says ${after.paid} cents, Costs ${costs2.paid}`);
  if (after.owe) bad('after the add the card shows where you stand');
  await ctx.close();
  // The add row (K1 trip overview phase 3): Add a cost opens Costs with its
  // sheet; the camera asks for a photo at once and the mic answers a quick tap
  // with "hold to talk", both still on My trips (hold to talk and the scan
  // sheet: verify_addrow.mjs).
  ({ ctx, page } = await fresh());
  travelStep = 'add row';
  {
    const row = await page.locator('[data-mte="costbar"]').evaluate((e) => ({
      lines: [...e.querySelectorAll('.qa-add .btn-label')].map((l) => Math.round(l.getBoundingClientRect().height / parseFloat(getComputedStyle(l).lineHeight || '20'))),
      words: [...e.querySelectorAll('.qa-disc')].map((d) => d.textContent.trim()).filter(Boolean),
      round: [...e.querySelectorAll('.qa-disc')].every((d) => { const r = d.getBoundingClientRect(); return Math.abs(r.width - r.height) < 1 && parseFloat(getComputedStyle(d).borderTopLeftRadius) >= r.width / 2 - 1; }),
      labels: [...e.querySelectorAll('.qa-disc')].map((d) => d.getAttribute('aria-label')),
    })).catch(() => null);
    if (!row) bad('no add row');
    else {
      if (row.lines.some((n) => n > 1)) bad(`Add a cost wraps to ${row.lines} lines`);
      if (row.words.length) bad(`the mic or camera carries words: ${row.words.join(', ')}`);
      if (!row.round) bad('the mic or camera is not a round disc');
      if (row.labels.some((l) => !l)) bad('the mic or camera has no label');
    }
    const chooser = page.waitForEvent('filechooser', { timeout: 5000 }).then(() => true).catch(() => false);
    await page.locator('[data-mte="costbar"] [data-cost="scan"]').click();
    if (!(await chooser)) bad('the camera asks for no photo');
    if (!(await page.locator('[data-mte="today"]').isVisible())) bad('the camera left My trips');
    if (await page.locator('[data-mte="costbar"] [data-cost="mic"]').count()) {
      await page.locator('[data-mte="costbar"] [data-cost="mic"]').click();
      await page.waitForTimeout(300);
      // A new device reads the speech notice first, then the hint.
      if (!(await page.locator('[data-mte="costbar"] .qa-note:is([data-note="hint"], [data-note="privacy"])').count())) bad('a quick tap on the mic says nothing');
      if (!(await page.locator('[data-mte="today"]').isVisible())) bad('the mic left My trips');
    }
  }
  await ctx.close();
  for (const [sel, want, name] of [['[data-mte="costbar"] .qa-add', '.sp-amt-in', 'Add a cost']]) {
    ({ ctx, page } = await fresh());
    travelStep = name;
    if (await page.locator(sel).count()) {
      await page.locator(sel).click();
      await costsOpen(page);
      if (!(await page.locator(want).count())) bad(`${name} opened Costs without its sheet`);
      // K1 (trip overview, phase 2 point 3): every tap opens the sheet, also the
      // second one while the trip page is still kept on the same trip.
      if (name === 'Add a cost') {
        travelStep = 'Add a cost, again';
        await backToList(page, '.ts-back', 'Add a cost', bad);
        await page.locator(sel).click();
        await costsOpen(page);
        if (!(await page.locator(want).count())) bad('a second Add a cost opened Costs without its sheet');
      }
    } else if (name !== 'Say it') bad(`no ${name}`);
    await ctx.close();
  }
  // K1 trip overview phase 5c (comp v4 section 1, the owner's pick B): four
  // tiles with Kosten second, the money a ring of the paid share beside
  // "paid" and "of ~€ X estimated" (no bar, no arrow), an empty day one
  // designed row. Kosten opens the trip on Kosten in Reizen. Foto's opens the
  // trip's Foto's tab on today in Reizen; a photo added there says so, and a
  // full phone says that instead.
  ({ ctx, page } = await fresh());
  travelStep = 'card';
  {
    const c = await page.evaluate(() => {
      const m = document.querySelector('[data-mte="money"]');
      return {
        tiles: [...document.querySelectorAll('.mte-qk [data-qk]')].map((e) => e.dataset.qk),
        old: !!document.querySelector('.mte-money-ring, .mte-money-go, .mte-money-bar, .mte-tl-empty'),
        ring: !!m?.querySelector('[data-mte="ring"]'), est: m?.dataset.estimateCents || '', pct: m?.dataset.pct || '',
        line: m?.querySelector('.mte-money-est')?.textContent || '',
        empty: !document.querySelector('.mte-ti') && !document.querySelector('[data-mte="dayrow"]'),
      };
    });
    if (c.tiles.length !== 4 || c.tiles[1] !== 'costs') bad(`the card's tiles read ${JSON.stringify(c.tiles)}, not four with Kosten second`);
    if (c.old) bad('the card still draws the bar, the arrow or the loose empty-day text');
    if (c.est && (!c.ring || /~/.test(c.line) || !/estimated/i.test(c.line))) bad(`the money has no ring or no estimate line: ${JSON.stringify(c)}`);
    if (c.empty) bad('an empty day shows no Vandaag row');
  }
  travelStep = 'Kosten tile';
  await page.locator('[data-qk="costs"]').click();
  await costsOpen(page);
  {
    const k = await inLayer(page, 'the Kosten tile', bad);
    const sel = await page.locator('.tpg-strip [role="tab"][aria-selected="true"]').textContent().catch(() => '');
    if (!/Costs/.test(sel || '')) bad(`the Kosten tile opened ${sel || 'no tab'}`);
    if (k.tabs.length !== 4) bad('the Kosten tile left the trip page');
  }
  await ctx.close();
  ({ ctx, page } = await fresh());
  travelStep = "Foto's";
  await page.locator('[data-qk="photos"]').click();
  await page.locator('.tph').waitFor({ timeout: 60000 });
  await page.waitForTimeout(1200);
  {
    const f2 = await inLayer(page, "Foto's", bad);
    const sel = await page.locator('.tpg-strip [role="tab"][aria-selected="true"]').textContent().catch(() => '');
    if (!/Photos/.test(sel || '')) bad(`the Foto's tile opened ${sel || 'no tab'}`);
    if (f2.tabs.length !== 4) bad("the Foto's tile left the trip page");
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const before = await page.locator('.tph-tile').count();
    await page.locator('[data-tph="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
    await page.waitForTimeout(1200);
    const note = await page.locator('.tph-note').textContent().catch(() => '');
    if ((await page.locator('.tph-tile').count()) !== before + 1 || !/added/i.test(note || '')) bad(`a photo added on Foto's: ${before} to ${await page.locator('.tph-tile').count()} tiles, notice "${note}"`);
    // A full phone: the write is refused, the notice says so, no tile is added.
    await page.evaluate(() => { const set = Storage.prototype.setItem; window.__setItem = set; Storage.prototype.setItem = function (k, v) { if (String(k).includes('extras')) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } return set.call(this, k, v); }; });
    await page.locator('[data-tph="file"]').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: png });
    await page.waitForTimeout(1200);
    const full = await page.locator('.tph-note').textContent().catch(() => '');
    await page.evaluate(() => { Storage.prototype.setItem = window.__setItem; });
    if (/added/i.test(full || '') || !/room/i.test(full || '')) bad(`a photo on a full phone says "${full}"`);
    if ((await page.locator('.tph-tile').count()) !== before + 1) bad('a photo on a full phone still shows a tile');
  }
  await ctx.close();
  // The photo opens the trip (round 5); Tomorrow leaves for its day; People opens the share panel.
  ({ ctx, page } = await fresh());
  travelStep = 'discs';
  // People opens Delen, its own full-screen page since K1 round 3 (W3);
  // Escape (or its back) brings My trips back with today on it.
  if (await page.locator('[data-qk="people"]').count()) {
    await page.locator('[data-qk="people"]').click();
    await page.waitForTimeout(600);
    if (await page.locator('.tshr').isVisible().catch(() => false)) { await page.keyboard.press('Escape'); await page.waitForTimeout(600); }
    if (!(await page.locator('[data-mte="today"]').isVisible())) bad('People left My trips');
  } else bad('no People disc on a trip with a crew');
  // K1 round 5 (owner note 67q, comp v13 L): the card's photo and "Open trip"
  // open the WHOLE trip, not today. A day opens from there; Back from the day
  // is the trip, Back from the trip is Reizen: with the app's own backs and
  // with the browser's (a phone's swipe back is the same history step).
  await ctx.close();
  for (const [door, backs] of [['.r5-now-go', 'app'], ['[data-r5="photo"]', 'browser']]) {
    ({ ctx, page } = await fresh());
    travelStep = `${door} in Reizen, ${backs} backs`;
    const card = await page.evaluate(() => {
      const c = document.querySelector('[data-mte="today"] [data-mte="ticket"]');
      return { words: c?.innerText || '', go: !!c?.querySelector('[data-mte="open-trip"]') };
    });
    if (/Tap to open today|Only you/i.test(card.words)) bad(`the card still says "Tap to open today" or "Only you": ${card.words.replace(/\s+/g, ' ')}`);
    if (!card.go) bad('the card has no Open trip pill');
    await page.locator(`[data-mte="today"] ${door}`).click();
    await page.locator('.tpg-strip').waitFor({ timeout: 60000 }).catch(() => bad(`${door} opened no trip page`));
    await page.waitForTimeout(1500);
    const f1 = await inLayer(page, `${door} (the trip)`, bad);
    if (f1.tabs.length !== 4) bad(`${door} did not open the whole trip`);
    if (await page.locator('.day-ws').evaluateAll((els) => els.some((e) => e.getClientRects().length && !e.closest('.tab-keep-hidden')))) bad(`${door} opened a day, not the trip`);
    // A day from the trip page's day strip.
    await page.locator('.tpg-itin button').nth(1).click();
    await page.locator('.day-ws').first().waitFor({ timeout: 60000 });
    await page.waitForTimeout(1500);
    await inLayer(page, `a day from the trip (${backs})`, bad);
    if (backs === 'app') { await page.keyboard.press('Escape'); await page.waitForTimeout(400); await page.locator('.dayh-back, .dayws-pagebar .page-bar-back').first().click(); } else await page.goBack();
    await page.waitForTimeout(1500);
    const f2 = await layerFacts(page);
    if (f2.list || f2.tabs.length !== 4) bad(`Back from the day (${backs}) did not return to the trip`);
    if (backs === 'app') await page.locator('.ts-back').first().click(); else await page.goBack();
    await page.waitForTimeout(1500);
    const f3 = await layerFacts(page);
    if (!f3.list || !f3.trips) bad(`Back from the trip (${backs}) did not return to Reizen`);
    await ctx.close();
  }
  // More's Open today: one day, and its Back is Reizen.
  ({ ctx, page } = await fresh());
  travelStep = 'Open today in More';
  await page.locator('[data-mte="today"] .mt-menu > button').click();
  await page.waitForTimeout(400);
  await page.locator('[role="menu"] [role="menuitem"]', { hasText: /Open today/i }).first().click();
  await page.locator('.day-ws').first().waitFor({ timeout: 60000 }).catch(() => bad('Open today opened no day'));
  await page.waitForTimeout(1500);
  await inLayer(page, 'Open today', bad);
  await backToList(page, '.dayh-back, .dayws-pagebar .page-bar-back', 'Open today', bad);
  await ctx.close();
  ({ ctx, page } = await fresh());
  travelStep = 'Tomorrow in Reizen';
  if (await page.locator('[data-qk="tomorrow"]').count()) {
    await page.locator('[data-qk="tomorrow"]').click();
    await page.locator('.day-ws').waitFor({ timeout: 60000 });
    await page.waitForTimeout(1500);
    await inLayer(page, 'Tomorrow', bad);
    await backToList(page, '.dayh-back, .dayws-pagebar .page-bar-back', 'Tomorrow', bad);
  } else bad('no Tomorrow disc');
  // More's Open trip: the trip page in Reizen, its four tabs without counts, each tab in the layer.
  travelStep = 'Open trip in Reizen';
  await page.locator('[data-mte="today"] .mt-menu > button').click();
  await page.waitForTimeout(400);
  await page.locator('[role="menu"] [role="menuitem"]').first().click();
  await page.locator('.tpg-strip').waitFor({ timeout: 60000 });
  await page.waitForTimeout(1200);
  const f = await inLayer(page, 'Open trip', bad);
  if (JSON.stringify(f.tabs) !== JSON.stringify(['Itinerary', 'Costs', 'Notes', 'Photos'])) bad(`the trip page's tabs read ${JSON.stringify(f.tabs)}`);
  for (let i = 1; i < 4; i++) {
    await page.locator('.tpg-strip [role="tab"]').nth(i).click();
    await page.waitForTimeout(900);
    await inLayer(page, `the trip page's ${f.tabs[i] || i} tab`, bad);
  }
  await backToList(page, '.ts-back', 'the trip page', bad);
  await ctx.close();
  // A tick survives a reload.
  travelStep = 'tick';
  ({ ctx, page } = await fresh('1'));
  const ticks = page.locator('.mte-ck[aria-pressed="false"]');
  if (!(await ticks.count())) bad('variant 1 shows no open row');
  else {
    const name = await ticks.first().getAttribute('aria-label');
    await ticks.first().click();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('[data-mte="today"]').waitFor({ timeout: 25000 });
    await page.waitForTimeout(1200);
    const done = await page.locator('.mte-ck[aria-pressed="true"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    const was = name.replace(/^Mark (.*) done$/, '$1');
    if (!done.some((x) => x.includes(was))) bad(`the tick on ${was} did not survive a reload`);
  }
  await ctx.close();
  return out;
}

async function scrolledChecks(browser, w) {
  const out = { w, fails: [] };
  const bad = (m) => out.fails.push(m);
  const { ctx, page } = await open(browser, 'next', w);
  const cards = page.locator('[data-mte="card"]');
  const n0 = await cards.count();
  if (!n0) bad('no photo card');
  const facts = await page.evaluate(() => [...document.querySelectorAll('.mte-card-wrap')].map((wrap) => {
    const card = wrap.querySelector('.mte-card');
    const fig = card.querySelector('[data-mte="fig"]');
    return {
      under: wrap.innerText.trim() !== card.innerText.trim(),
      trip: !card.matches('.is-draft, .is-draft-full') && !!wrap.closest('#mt-coming, [aria-labelledby="mt-coming"]'),
      fig: fig ? fig.innerText.trim() : '',
      unit: !!fig?.querySelector('small') || !!fig?.matches('.is-none, .is-node'),
    };
  }));
  if (facts.some((f) => f.under)) bad('text stands under a photo');
  if (facts.some((f) => f.trip && !f.fig)) bad('a trip to come shows no figure and no "Not yet"');
  if (facts.some((f) => f.fig && !f.unit)) bad('a price stands without its unit');
  if (await page.locator('.mt-row, .mt-ttile, .atlas-fig').count()) bad('an old row, tile or figure box is still drawn');
  // Remove, then Undo.
  const menu = page.locator('[data-mte="card"] .mt-menu > button').first();
  if (await menu.count()) {
    await menu.scrollIntoViewIfNeeded();
    await menu.click();
    await page.locator('[role="menu"] [role="menuitem"]').last().click();
    await page.waitForTimeout(500);
    const n1 = await cards.count();
    const line = page.locator('[data-mte="dline"]');
    if (n1 !== n0 - 1) bad(`Remove left ${n1} of ${n0} cards`);
    if (!(await line.count())) bad('no dark line with Undo after Remove');
    else {
      await line.getByRole('button', { name: /Undo/i }).click();
      await page.waitForTimeout(500);
      if ((await cards.count()) !== n0) bad('Undo did not bring the card back');
    }
  } else bad('no card has a More menu');
  // The grade: one tap saves and offers Undo.
  const scale = page.locator('[data-mte="rate"] .mt-rate-scale button');
  if ((await scale.count()) === 10) {
    await scale.nth(7).scrollIntoViewIfNeeded();
    await scale.nth(7).click();
    await page.waitForTimeout(900);
    const line = page.locator('[data-mte="dline"]');
    if (!(await line.count()) || !/8/.test(await line.innerText())) bad('a grade tap shows no dark line with the grade');
    else { await line.getByRole('button', { name: /Undo/i }).click(); await page.waitForTimeout(500); }
    if ((await page.locator('[data-mte="rate"]').count()) !== 1) bad('Undo did not bring the grade card back');
  } else bad(`the grade scale has ${await scale.count()} steps`);
  if (!(await page.locator('[data-mte="fan"]').count())) bad('no friends row');
  // The teaser is the door to Your Europe.
  const teaser = page.locator('[data-mte="teaser"]');
  if (await teaser.count()) {
    const words = await teaser.innerText();
    if (!/\d+/.test(words)) bad('the teaser shows no count');
    await teaser.scrollIntoViewIfNeeded();
    await teaser.click();
    await page.waitForTimeout(900);
    const on = await page.locator('.saved-trips-panel [role="tab"][aria-selected="true"]').innerText();
    if (!/Europe/i.test(on)) bad(`the teaser opened "${on}"`);
  } else bad('no Your Europe teaser');
  await ctx.close();
  return out;
}

const browser = await chromium.launch();
const jobs = [];
// K1 commit 5 (checkpoint E, mytrips-empty-signedout): empty, signed out and
// failed Trips are one state screen: one picture, one line, one go pill, and
// the quiet way where there is one (See an example; failed has none); loading
// is the grey shapes, never a spinner. No sentence under the picture.
async function stateChecks(browser, v, w) {
  const { ctx, page } = await open(browser, v, w);
  const fails = [];
  const bad = (m) => fails.push(m);
  try {
    if (v === 'loading') {
      const sk = await page.locator('.saved-trips-panel .mt-skel[aria-busy="true"]').count();
      const spin = await page.locator('.saved-trips-panel .spinner, .saved-trips-panel [role="progressbar"]').count();
      if (sk !== 1 || spin) bad(`loading: grey shapes ${sk}, spinners ${spin}`);
    } else {
      const s = await page.evaluate(() => {
        const el = document.querySelector('.saved-trips-panel .mte-state');
        if (!el) return null;
        const vis = (q) => [...el.querySelectorAll(q)].filter((e) => e.getBoundingClientRect().height > 0).length;
        const go = el.querySelector('.state-screen-foot [data-foot="main"]');
        const gb = go?.getBoundingClientRect();
        const db = document.querySelector('.bottom-nav')?.getBoundingClientRect();
        const dock = db && db.height > 0 ? db : null; // no dock from 1024
        return { pics: vis('.state-pic'), lines: vis('.state-screen-line'), subs: vis('.state-screen-sub'), go: vis('.state-screen-foot [data-foot="main"]'),
          quiet: vis('.state-screen-quiet, .ex-pill'), goText: go?.innerText.trim() || '', role: el.querySelector('.state-screen-body')?.getAttribute('role'),
          goClear: !dock || !gb || gb.bottom <= dock.top + 1,
          inView: [...el.querySelectorAll('.state-screen-foot .btn')].every((b) => b.getBoundingClientRect().bottom <= innerHeight) };
      });
      if (!s) bad('no state screen');
      else {
        const wantQuiet = v === 'error' ? 0 : 1;
        if (s.pics !== 1 || s.lines !== 1 || s.subs !== 0 || s.go !== 1 || s.quiet !== wantQuiet) bad(`${v}: ${JSON.stringify(s)}`);
        if (v === 'error' && (s.role !== 'alert' || !/Try again|Opnieuw/i.test(s.goText))) bad(`error: role ${s.role}, pill "${s.goText}"`);
        if (v !== 'error' && !/Plan a trip|Plan een reis/i.test(s.goText)) bad(`${v}: pill "${s.goText}"`);
        if (!s.goClear) bad(`${v}: the pill runs under the dock's +`);
        if (!s.inView) bad(`${v}: the pill or the quiet way is below the screen at first paint`);
      }
      if (v === 'error') {
        await page.locator('.mte-state [data-foot="main"]').click();
        await page.waitForTimeout(800);
      }
    }
  } finally { await ctx.close(); }
  return { w: `${w} state ${v}`, fails };
}

// K1 commit 5 (mytrips-add-booking, decision 7): the sheet's first view is
// the three ways; no "AI" tag anywhere in it; after a read the real trips are
// the chips, and the disclosure stays as words.
async function bookingChecks(browser, w) {
  const { ctx, page } = await open(browser, 'next', w);
  const fails = [];
  const bad = (m) => fails.push(m);
  try {
    await page.locator('[data-mte="book"]').first().click();
    const sheet = page.locator('.fsheet.mt-book');
    await sheet.waitFor({ timeout: 8000 });
    await page.waitForTimeout(500);
    const first = await sheet.evaluate((el) => ({
      ways: [...el.querySelectorAll('.mte-way')].map((b) => b.innerText.trim()),
      small: [...el.querySelectorAll('.mte-way')].filter((b) => b.getBoundingClientRect().height < 44).length,
      chips: el.querySelectorAll('[role="radio"], .chip').length,
      tags: el.querySelectorAll('.ai-tag').length,
    }));
    if (first.ways.length !== 3 || first.small) bad(`first view ways ${JSON.stringify(first.ways)}, under 44 px ${first.small}`);
    if (first.chips) bad(`first view has ${first.chips} trip chips (they belong to the review)`);
    if (first.tags) bad('an AI tag in the first view');
    const ax = await new AxeBuilder({ page }).include('.fsheet.mt-book').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const serious = ax.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id);
    if (serious.length) bad(`axe on the booking sheet: ${serious.join(', ')}`);
    await sheet.locator('input[type="file"][multiple]').setInputFiles({ name: 'booking.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 mock') });
    await sheet.locator('.mt-read').waitFor({ timeout: 10000 });
    const review = await sheet.evaluate((el) => ({
      chips: [...el.querySelectorAll('.mt-read-trip [aria-checked], .mt-read-trip [aria-pressed], .mt-read-trip .chip')].map((c) => c.innerText.trim()),
      tags: el.querySelectorAll('.ai-tag').length,
      words: el.querySelector('.ai-mark-line')?.innerText || '',
    }));
    if (!review.chips.length) bad('review: no trip chips');
    if (review.tags) bad('an AI tag in the review');
    if (!/Written by AI|Geschreven door AI/i.test(review.words)) bad(`review: no disclosure words ("${review.words}")`);
    // Type it in is no text box: it closes the sheet and opens the chosen
    // trip, where every booking row is filled by hand (T927), the same door
    // as the ticket's name (session 7: the judge's probe looked for a field).
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    await page.locator('[data-mte="book"]').first().click();
    await sheet.waitFor({ timeout: 8000 });
    await page.waitForTimeout(400);
    await sheet.locator('[data-way="type"]').click();
    await page.waitForTimeout(2000);
    const typed = { sheet: await page.locator('.fsheet.mt-book').count(), url: page.url() };
    if (typed.sheet || !/tab=plan/.test(typed.url) || !/mode=trip/.test(typed.url)) bad(`Type it in: ${JSON.stringify(typed)}`);
  } finally { await ctx.close(); }
  return { w: `${w} booking`, fails };
}

// K1 commit 6 (mytrips-saved, mytrips-saved-states): one Select; More holds
// the other kinds, Country, Price fell and How prices show; a country from
// More filters and shows as a chip; a card's "..." holds its items with
// Remove last; the heart removes with Undo; Select ticks a card and raises
// the dark line with Plan with these, Done lets the picks go.
async function savedChecks(browser, w) {
  const { ctx, page } = await open(browser, 'lots', w);
  const fails = [];
  const bad = (m) => fails.push(m);
  const P = '.saved-trips-panel';
  const cards = () => page.locator(`${P} .mte-saved-cards [data-mte="lcard"]`).count();
  const sheetRows = () => page.locator('.fsheet.mte-menu-sheet .mte-mrow').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  const closeSheet = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(400); };
  try {
    await showTab(page, 1);
    await page.waitForTimeout(1500);
    const selects = await page.locator(`${P} button`).evaluateAll((els) => els.filter((b) => /^(Select|Done)$/.test(b.innerText.trim())).length);
    if (selects !== 1) bad(`${selects} Select buttons`);
    const n0 = await cards();
    if (n0 < 3) bad(`only ${n0} cards`);
    // Round 7 A and 8 (owner 2026-12-09): one photo width on every card, and no column below its photo.
    const shape = await page.evaluate((p) => {
      const ins = [...document.querySelectorAll(`${p} .mte-saved-cards .mte-lc-in`)];
      return {
        widths: [...new Set(ins.map((e) => Math.round(e.querySelector('.mte-lc-ph').getBoundingClientRect().width)))],
        tall: window.__mteTall(ins),
        // Owner 2026-12-22 (note 86 (15)): bed and food as two rows, their amounts on one right edge.
        rows: ins.filter((e) => {
          const b = [...e.querySelectorAll('.mte-lc-parts > .mte-lc-p > b')].map((x) => x.getBoundingClientRect());
          return b.length > 1 && (new Set(b.map((x) => Math.round(x.right))).size !== 1 || b[1].top < b[0].bottom);
        }).map((e) => e.querySelector('.mte-lc-name')?.textContent.trim()),
        moves: ins.map((e) => e.querySelector('.mte-lc-move')).filter(Boolean).map((m) => ({ up: m.classList.contains('is-up'), t: m.querySelector('b').textContent, one: m.querySelector('p > span').getBoundingClientRect().height < 20 })),
        pills: [...document.querySelectorAll(`${p} .rz-pv-b`)].map((b) => ({ h: b.getBoundingClientRect().height, spill: b.scrollWidth > b.clientWidth + 1 })),
        clipped: window.__mteClipped(ins),
        unitHits: window.__mteUnitHits(ins),
      };
    }, P);
    if (shape.unitHits.length) bad(`the unit under the figure touches the notes or the menu: ${shape.unitHits.join(', ')}`);
    if (shape.widths.length !== 1) bad(`photos of ${shape.widths.join(', ')} px wide`);
    if (shape.tall.length) bad(`column below its photo: ${shape.tall.join(', ')}`);
    if (shape.rows.length) bad(`bed and food not lined up: ${shape.rows.join(', ')}`);
    if (!shape.moves.length || shape.moves.some((m) => !m.one || !(m.up ? /dearer/ : /cheaper/).test(m.t)
)) bad(`price moves: ${JSON.stringify(shape.moves)}`);
    if (shape.pills.length !== 2 || shape.pills.some((b) => b.h < 44 || b.spill)) bad(`price view pills: ${JSON.stringify(shape.pills)}`);
    // Both pills open the one sheet, and focus comes back to the pill.
    for (const k of ['span', 'people']) {
      await page.locator(`${P} [data-mte="unit-${k}"]`).click();
      if (!(await page.locator('.mt-unit-sheet').count())) bad(`the ${k} pill does not open Show prices`);
      await page.keyboard.press('Escape');
      await page.locator('.mt-unit-sheet').waitFor({ state: 'detached', timeout: 10000 });
      const back = await page.waitForFunction((want) => document.activeElement?.dataset?.mte === want, `unit-${k}`, { timeout: 5000 }).catch(() => null);
      if (!back) bad(`focus does not return to the ${k} pill`);
    }
    if (shape.clipped.length) bad(`words cut off on the photo: ${shape.clipped.join(', ')}`);
    // More.
    await page.locator(`${P} [data-mte="more"]`).click();
    await page.locator('.fsheet.mte-menu-sheet').waitFor({ timeout: 5000 });
    const more = await sheetRows();
    if (!more.some((r) => /^Country/.test(r))) bad(`More has no Country: ${JSON.stringify(more)}`);
    if (!more.some((r) => /^How prices show/.test(r))) bad('More has no How prices show');
    const ax = await new AxeBuilder({ page }).include('.fsheet.mte-menu-sheet').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const serious = ax.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id);
    if (serious.length) bad(`axe on More: ${serious.join(', ')}`);
    // Country: pick the first country; the cards narrow and the chip names it.
    await page.locator('.fsheet.mte-menu-sheet .mte-mrow', { hasText: /^Country/ }).click();
    await page.waitForTimeout(300);
    const first = page.locator('.fsheet.mte-menu-sheet .mte-mrow').nth(1);
    const cname = (await first.innerText()).split('\n')[0].trim();
    await first.click();
    await page.waitForTimeout(600);
    // In List the head's chip names the country; with the map on (always from
    // 1024 px) the chips under the map do, and the head shows no second one.
    const chip = await ccShown(page);
    const n1 = await cards();
    if (!chip.includes(cname)) bad(`no chip for ${cname} ("${chip}")`);
    const filled = await page.evaluate(() => {
      const on = (s) => [...document.querySelectorAll(s)].filter((e) => e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-checked') === 'true' || e.classList.contains('is-selected')).map((e) => e.innerText.trim());
      return { head: on('.saved-trips-panel [data-mte="filters"] .ui-chip'), map: on('.saved-trips-panel .mte-smap-cc .ui-chip') };
    });
    if (filled.head.some((x) => /^All$/.test(x))) bad(`All stays on with a country picked: ${JSON.stringify(filled)}`);
    if (filled.head.length + filled.map.length !== 1) bad(`${filled.head.length + filled.map.length} filled chips with a country picked: ${JSON.stringify(filled)}`);
    if (!(n1 > 0 && n1 < n0)) bad(`country ${cname}: ${n1} of ${n0} cards`);
    const caps = await page.locator(`${P} .mte-saved-cards .mte-lc-sub`).allInnerTexts();
    if (caps.some((c) => !c.includes(cname))) bad(`a card outside ${cname}: ${JSON.stringify(caps)}`);
    if (await page.locator(`${P} [data-mte="cc-chip"]`).count()) await page.locator(`${P} [data-mte="cc-chip"]`).click();
    else await page.locator(`${P} .mte-smap-cc button[aria-pressed="true"]`).click();
    await page.waitForTimeout(500);
    if ((await cards()) !== n0) bad('the chip does not clear the country');
    // A card's "...".
    await page.locator(`${P} .mte-saved-cards .mte-lc .mt-menu button`).first().click();
    // A sheet below 1024 px, the popover menu above it (CardMenu).
    await page.locator('.fsheet.mte-menu-sheet, .mt-menu-pop').first().waitFor({ timeout: 5000 });
    const menu = (await page.locator('.fsheet.mte-menu-sheet').count()) ? await sheetRows()
      : await page.locator('.mt-menu-pop [role="menuitem"], .mt-menu-pop button').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
    if (!/^Remove/.test(menu[menu.length - 1] || '') || !menu.some((r) => /note/i.test(r))) bad(`card menu ${JSON.stringify(menu)}`);
    if (menu.some((r) => !/^(Add to a list|Cheapest in|Add a note|Edit note|Remove)/.test(r))) bad(`card menu has more: ${JSON.stringify(menu)}`);
    await closeSheet();
    // The heart removes with Undo.
    await page.locator(`${P} .mte-saved-cards .mte-lc-pbtn.is-heart`).first().click();
    await page.waitForTimeout(500);
    if ((await cards()) !== n0 - 1) bad('the heart does not remove');
    const undo = page.locator('.bottom-slot .dark-line-undo');
    if (!(await undo.count())) bad('no Undo after the heart');
    else { await undo.first().click(); await page.waitForTimeout(600); if ((await cards()) !== n0) bad('Undo does not restore'); }
    // Select.
    await page.locator(`${P} [data-mte="select"]`).click();
    await page.waitForTimeout(300);
    await page.locator(`${P} .mte-lc-pbtn.is-tick`).first().click();
    await page.waitForTimeout(400);
    const line = await page.locator('.bottom-slot .mte-selline').innerText().catch(() => '');
    if (!/Plan a trip with these/.test(line)) bad(`no selection line ("${line}")`);
    if (await page.locator(`${P} .mte-saved-cards .mte-lc-pbtn.is-heart`).count()) bad('hearts show in Select');
    await page.locator(`${P} [data-mte="select"]`).click();
    await page.waitForTimeout(400);
    if (await page.locator('.bottom-slot .mte-selline').count()) bad('Done keeps the selection line');
  } finally { await ctx.close(); }
  return { w: `${w} saved`, fails };
}

// The country Saved is narrowed to, as the screen shows it: the head's chip in
// List, the filled chip under the map with the map on (never both).
async function ccShown(page) {
  const P = '.saved-trips-panel';
  const head = await page.locator(`${P} [data-mte="cc-chip"]`).allInnerTexts();
  const map = await page.locator(`${P} .mte-smap-cc button[aria-pressed="true"]`).allInnerTexts();
  return [...head, ...map].join(' | ');
}

// K1 commit 8 (decision 6b, `mytrips-saved-map.png`): Saved's map in the
// tab. List and Map below 1024 px (the map above the cards), always on from
// 1024; the old stage never mounts; the plate draws the countries; zoom in
// and out change and restore the frame; a country on the plate, a chip under
// it and Show all drive the one filter the head's chip shows; a pin rings its
// card, says "Chosen on the map" and brings it into view; axe on the map view.
async function savedMapChecks(browser, w) {
  const { ctx, page } = await open(browser, 'lots', w);
  const fails = [];
  const bad = (m) => fails.push(m);
  const P = '.saved-trips-panel';
  const M = `${P} [data-mte="saved-map"]`;
  const cards = () => page.locator(`${P} .mte-saved-cards [data-mte="lcard"]`).count();
  const ccChip = () => ccShown(page);
  try {
    await showTab(page, 1);
    await page.waitForTimeout(1500);
    if (await page.locator(`${P} .atlas-slot`).count()) bad('Saved still mounts the map stage');
    // Scoped to the panel: other screens of the app keep their own List and Map.
    const mapRadio = page.locator(P).getByRole('radio', { name: /^Map$/ });
    if (w < 1024) {
      if (!(await mapRadio.count()) || !(await page.locator(P).getByRole('radio', { name: /^List$/ }).count())) bad('no List and Map');
      if (await page.locator(M).count()) bad('the map shows in List');
      await mapRadio.first().click();
      await page.waitForTimeout(1200);
    } else if (await mapRadio.count()) bad('List and Map show from 1024 px');
    if (!(await page.locator(M).count())) { bad('no map'); return { w: `${w} saved map`, fails }; }
    const n0 = await cards();
    if (n0 < 3) bad(`only ${n0} cards under the map`);
    const lands = await page.locator(`${M} .atlas-plate path.mt-eumap-land`).count();
    if (lands < 40) bad(`${lands} countries on the plate`);
    const ax = await axe(page);
    if (ax.length) bad(`axe on the map view: ${ax.join('; ')}`);
    // Zoom.
    const vb = () => page.locator(`${M} .atlas-plate svg.mt-eumap`).getAttribute('viewBox');
    const vb0 = await vb();
    await page.locator(`${M} button[aria-label="Zoom in"]`).click();
    await page.waitForTimeout(400);
    const vb1 = await vb();
    const wOf = (s) => Number(String(s).split(' ')[2]);
    if (!(wOf(vb1) < wOf(vb0) * 0.8)) bad(`zoom in: ${vb0} to ${vb1}`);
    await page.locator(`${M} button[aria-label="Zoom out"]`).click();
    await page.waitForTimeout(400);
    if (Math.abs(wOf(await vb()) - wOf(vb0)) > 1) bad('zoom out does not restore the frame');
    // The Fable judge of My trips, fix 1 (`mytrips-saved-map.png`): the plate
    // opens on photo stamps with their names, one a country, none over
    // another and all inside the plate; no count pills, no hatch, warm sand.
    const stampsOf = () => page.evaluate((m) => {
      const box = document.querySelector(`${m} .mte-smap`).getBoundingClientRect();
      const st = [...document.querySelectorAll(`${m} .atlas-pin-photo`)].map((e) => {
        // The untilted box: offset sizes round the centre the layout gave.
        const r = e.getBoundingClientRect();
        const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
        return { name: e.innerText.trim(), l: cx - e.offsetWidth / 2, r: cx + e.offsetWidth / 2, t: cy - e.offsetHeight / 2, b: cy + e.offsetHeight / 2 };
      });
      let over = 0;
      st.forEach((a, i) => st.slice(i + 1).forEach((b) => { if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) over += 1; }));
      return {
        n: st.length, named: st.filter((s) => s.name).length, over,
        out: st.filter((s) => s.l < box.left - 1 || s.r > box.right + 1 || s.t < box.top - 1 || s.b > box.bottom + 1).length,
        pills: document.querySelectorAll(`${m} .atlas-pill`).length,
        hatched: [...document.querySelectorAll(`${m} path.mt-eumap-land, ${m} path.mt-eumap-wishover`)].filter((e) => /url\(/.test(e.style.fill || '') || /url\(/.test(getComputedStyle(e).fill)).length,
        dots: document.querySelectorAll(`${m} .atlas-pin-dot`).length,
        // The owner's note 6 on checkpoint F: no stray dots, no dark plate, a real map.
        saves: [...document.querySelectorAll(`${m} .atlas-pin-photo, ${m} .atlas-pin-dot:not(.is-hot)`)].reduce((s, e) => s + Number(e.dataset.n || 1), 0),
        dotBoxes: [...document.querySelectorAll(`${m} .atlas-pin-dot`)].map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }),
        plates: document.querySelectorAll(`${m} .atlas-pinplate`).length,
        land: getComputedStyle(document.querySelector(`${m} path.mt-eumap-land:not(.is-wish)`)).fill,
        edge: getComputedStyle(document.querySelector(`${m} path.mt-eumap-land`)).stroke,
        sea: getComputedStyle(document.querySelector(`${m} svg.mt-eumap`)).backgroundColor,
        cx: st.length ? st.reduce((s, x) => s + (x.l + x.r) / 2, 0) / st.length - box.left : 0, w: box.width,
      };
    }, M);
    const open0 = await stampsOf();
    if (open0.n < 4 || open0.named !== open0.n) bad(`the plate opens on ${open0.n} stamps (${open0.named} named), ${open0.dots} dots`);
    if (open0.over || open0.out) bad(`stamps: ${open0.over} overlap, ${open0.out} outside the plate`);
    if (open0.pills) bad(`${open0.pills} count pills on the plate`);
    if (open0.hatched) bad(`${open0.hatched} hatched countries`);
    if (open0.sea !== 'rgb(223, 228, 221)') bad(`the plate's sea is ${open0.sea}, not the quiet stone`);
    if (open0.land === open0.sea || open0.edge === open0.sea || open0.edge === open0.land) bad(`the map does not read as land, sea and borders: land ${open0.land}, sea ${open0.sea}, borders ${open0.edge}`);
    if (open0.plates) bad(`${open0.plates} dark name plates on the map`);
    const total = await page.locator(`${P} .mte-saved-cards .mte-lc`).count();
    if (open0.saves !== total && open0.saves > total) bad(`the stamps and pins stand for ${open0.saves} saves, the list has ${total}`);
    const close = open0.dotBoxes.flatMap((a, i) => open0.dotBoxes.slice(i + 1).filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < 16));
    if (close.length) bad(`${close.length} pins stand on one another (stray dots)`);
    if (open0.dotBoxes.some((d) => d.w < 10)) bad('a pin is smaller than 10 px');
    // A country on the plate, a chip under it, Show all: one filter.
    await page.locator(`${M} path.mt-eumap-land.is-wish`).first().dispatchEvent('click');
    await page.waitForTimeout(700);
    const pressed = await page.locator(`${M} .mte-smap-cc button[aria-pressed="true"]`).allInnerTexts();
    // The chip's count is read to a screen reader only (", 5 saves"): the name is its first line.
    const pname = ((pressed[0] || '').split('\n')[0].replace(/\s*\d+\s*$/, '')).trim();
    if (pressed.length !== 1 || !pname) bad(`a country tap on the plate: chips under the map ${JSON.stringify(pressed)}`);
    else {
      const caps = await page.locator(`${P} .mte-saved-cards .mte-lc-sub`).allInnerTexts();
      if (!caps.length || caps.some((c) => !c.includes(pname))) bad(`plate ${pname}: cards ${JSON.stringify(caps)}`);
      const firstChip = (await page.locator(`${M} .mte-smap-cc button`).first().innerText()).trim();
      if (!firstChip.includes(pname)) bad(`the chosen chip ${pname} is not first ("${firstChip}")`);
      if (await page.locator(`${P} [data-mte="cc-chip"]`).count()) bad('a second country chip in the head with the map on');
      const allOn = await page.locator(`${P} [data-mte="filters"] .ui-chip`, { hasText: /^All$/ }).first().evaluate((e) => e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-checked') === 'true' || e.classList.contains('is-selected')).catch(() => false);
      if (allOn) bad('All stays filled with a country picked');
      // The picked country's stamps: all its cards with a photo, apart, inside, round the middle.
      const st = await stampsOf();
      if (!st.n || st.over || st.out) bad(`${pname}: ${st.n} stamps, ${st.over} overlap, ${st.out} outside`);
      if (st.n && (st.cx < st.w * 0.2 || st.cx > st.w * 0.8)) bad(`${pname}: the stamps stand at ${Math.round(st.cx)} of ${Math.round(st.w)} px, at an edge`);
    }
    // The chips wrap: none runs past the map's right edge and they take more than one row when they do not fit one.
    const wrap = await page.evaluate((m) => {
      const row = document.querySelector(`${m} .mte-smap-cc`);
      const bs = [...row.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
      return { scroll: row.scrollWidth - row.clientWidth, right: Math.max(...bs.map((b) => b.right)) - row.getBoundingClientRect().right };
    }, M);
    if (wrap.scroll > 1 || wrap.right > 1) bad(`the country chips do not wrap: ${JSON.stringify(wrap)}`);
    const other = page.locator(`${M} .mte-smap-cc button[aria-pressed="false"]`).first();
    const oname = ((await other.innerText()).replace(/\s*\d+\s*$/, '')).trim();
    await other.click();
    await page.waitForTimeout(600);
    if (!(await ccChip()).includes(oname)) bad(`chip ${oname}: head chip "${await ccChip()}"`);
    if ((await page.locator(`${M} .mte-smap-cc button[aria-pressed="true"]`).count()) !== 1) bad('not one country chosen under the map');
    await page.locator(`${P} [data-mte="show-all"]`).click();
    await page.waitForTimeout(600);
    if (await ccChip()) bad('Show all keeps the country');
    if ((await cards()) !== n0) bad(`Show all: ${await cards()} of ${n0} cards`);
    // A pin rings its card.
    await page.locator(`${M} .atlas-pin-dot, ${M} .atlas-pin-photo`).first().click({ force: true });
    await page.waitForTimeout(900);
    const ring = await page.evaluate(() => {
      const on = [...document.querySelectorAll('.saved-trips-panel .mte-saved-cards .mte-lc.is-on')];
      const r = on[0]?.getBoundingClientRect();
      const first = document.querySelector('.saved-trips-panel .mte-saved-cards .mte-lc');
      return { n: on.length, cap: on[0]?.querySelector('.mte-lc-sub')?.innerText || '', inView: !!r && r.top < innerHeight && r.bottom > 0, first: !!on[0] && on[0] === first };
    });
    if (ring.n !== 1 || !/Chosen on the map/.test(ring.cap) || !ring.inView) bad(`pin: ${JSON.stringify(ring)}`);
    if (!ring.first) bad('the ringed card is not the first card');
    // Owner 2026-12-08 (replaces item 5's map-first order): with Map chosen the
    // lists, the head and the filters stay where List has them; the map comes
    // under them, then the cards. Owner 2026-12-09: Filter sits in the head, so
    // the chip row comes after it and is left out when it has nothing to show.
    if (w < 1024) {
      const ord = await page.evaluate(() => {
        const seq = ['.mt-saved-lists', '.mte-lhead', '[data-mte="filters"]', '[data-mte="saved-map"]', '.mte-saved-cards']
          .map((q) => document.querySelector(`.saved-trips-panel ${q}`))
          .filter((e, i) => e || i !== 2);
        return { found: seq.map(Boolean), inOrder: seq.every((e, i) => e && (!i || Boolean(seq[i - 1].compareDocumentPosition(e) & 4))) };
      });
      if (!ord.inOrder) bad(`Map chosen: the lists, filters and head moved (${JSON.stringify(ord)})`);
    }
    // As drawn: the chosen pin is rung, with no dark name plate over it; the
    // country stands over the cards with Show all as underlined text.
    const pinNow = await page.evaluate((m) => ({
      on: document.querySelectorAll(`${m} .atlas-pin-photo.is-on, ${m} .atlas-pin-dot.is-on`).length,
      plate: document.querySelectorAll(`${m} .atlas-pinplate`).length,
      head: document.querySelector('.saved-trips-panel [data-mte="cc-head"]')?.innerText || '',
      deco: getComputedStyle(document.querySelector('.saved-trips-panel [data-mte="show-all"]') || document.body).textDecorationLine,
    }), M);
    if (pinNow.on !== 1 || pinNow.plate) bad(`chosen pin: ${JSON.stringify(pinNow)}`);
    if (!/\d/.test(pinNow.head) || pinNow.deco !== 'underline') bad(`country head: ${JSON.stringify(pinNow)}`);
    const chipBg = await page.locator(`${M} .mte-smap-cc button[aria-pressed="true"]`).evaluate((el) => getComputedStyle(el).backgroundColor).catch(() => '');
    const goBg = await page.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--action)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
    if (chipBg !== goBg) bad(`the chosen chip under the map is not filled: ${chipBg} vs ${goBg}`);
  } finally { await ctx.close(); }
  return { w: `${w} saved map`, fails };
}

// K1 commit 9 (decision 6a, `mytrips-europe.png`, `mytrips-country.png`):
// Your Europe's own map. No stage; the ring has one part a catalogue
// country and its filled parts equal the figure; a tap on a country with a
// record opens its sheet (flag, shape, three figures, the pill, the quiet
// line, axe 0); with a record, a country without one opens the sheet with
// Mark, which marks it, and again with the mark removed; with an empty
// record (variant empty) a tap marks at once, the hint goes, and a second
// tap opens the sheet that unmarks; Countries as a list by keyboard opens a
// trip country's sheet and marks and unmarks another; a year filters the
// map and the ring follows; "Show my n saved places" lands in Saved, filtered.
/** The passport below 1024 px (owner 2026-12-22): the cover's count, flags and size; one tap opens the stamps
 *  with the same count and no map between; a region one short names its country; a trip's stamp opens its
 *  country, a free one toggles and the cover follows; every way out puts focus back on the cover. */
async function stampChecks({ page, cover, sheet, f0, closeSheet, bad }) {
  const row = await cover.evaluate((e) => ({
    h: e.getBoundingClientRect().height, flags: e.querySelectorAll('.rz-pass-flags > span:not(.is-more)').length,
    more: Number((e.querySelector('.rz-pass-flags .is-more')?.textContent || '').replace('+', '')) || 0, name: e.innerText,
    hits: e.querySelector('.rz-pass-flags').getBoundingClientRect().right > e.querySelector('.rz-pass-go').getBoundingClientRect().left,
  }));
  if (Math.abs(row.h - 132) > 1 || row.flags + row.more !== f0 || row.flags > 5 || row.hits || !/of \d+ countries/.test(row.name.replace(/\s+/g, ' '))) bad(`passport cover: ${JSON.stringify(row)} for ${f0}`);
  const list = '.fsheet.mte-countries';
  const openList = async () => { await cover.focus(); await page.keyboard.press('Enter'); await page.locator(list).waitFor({ timeout: 5000 }); await page.waitForTimeout(500); };
  const onCover = () => page.evaluate(() => document.activeElement?.dataset?.mte === 'europe-open');
  const count = async () => Number(await page.locator(`${list} .mte-pp-n b`).textContent());
  await openList();
  if (await page.locator('.fsheet svg.mt-eumap').count()) bad('a map still opens on a phone');
  if ((await count()) !== f0) bad(`the cover says ${f0}, the sheet ${await count()}`);
  const pages = await page.locator(`${list} .mte-pp-page`).evaluateAll((els) => els.map((e) => {
    const st = [...e.querySelectorAll('.mte-pp-st')];
    const left = st.filter((b) => b.classList.contains('is-off'));
    return { n: st.length, left: left.length, word: e.querySelector('.mte-pp-rc').innerText.trim(), miss: left[0]?.querySelector('.mte-pp-nm').innerText.trim() || '', spill: st.some((b) => b.scrollWidth > b.clientWidth + 1) };
  }));
  for (const g of pages) {
    if (g.left === 1 && g.n > 1 ? g.word !== `1 to go: ${g.miss}` : g.word !== `${g.n - g.left} of ${g.n}`) bad(`region heading: ${JSON.stringify(g)}`);
    if (g.spill) bad(`a country's name spills: ${JSON.stringify(g)}`);
  }
  const ax = await new AxeBuilder({ page }).include(list).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = ax.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id);
  if (serious.length) bad(`axe on the stamps: ${serious.join(', ')}`);
  const viaTrip = page.locator(`${list} .mte-pp-st[aria-haspopup="dialog"]`).first();
  if (!(await viaTrip.count())) bad('no stamp of a trip');
  else {
    await viaTrip.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);
    const sh = await page.evaluate((s) => { const el = document.querySelector(s); return el ? { figs: el.querySelectorAll('.mte-cty-f b').length, pill: el.querySelector('.mte-cty-plan')?.innerText || '' } : null; }, sheet);
    if (!sh || sh.figs !== 3 || !/^Plan a trip to /.test(sh.pill)) bad(`a trip's stamp opens: ${JSON.stringify(sh)}`);
    await closeSheet();
    if (!(await onCover())) bad('focus does not return to the cover from the country');
    await openList();
  }
  const free = page.locator(`${list} .mte-pp-st[aria-pressed="false"]`).first();
  const name = (await free.innerText()).trim();
  await free.focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  const stamp = page.locator(`${list} .mte-pp-st`, { hasText: name }).first();
  if ((await stamp.getAttribute('aria-pressed')) !== 'true' || (await count()) !== f0 + 1) bad(`${name} is not stamped (${await count()} after ${f0})`);
  if (Number(await cover.locator('.rz-pass-top b').textContent()) !== f0 + 1) bad('the cover does not follow a new stamp');
  await stamp.focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  if ((await stamp.getAttribute('aria-pressed')) !== 'false' || (await count()) !== f0) bad(`${name} does not come off`);
  await closeSheet();
  if (await page.locator(list).count()) bad('Escape does not close the stamps');
  if (!(await onCover())) bad('focus does not return to the cover');
}

async function europeChecks(browser, v, w) {
  const { ctx, page } = await open(browser, v, w);
  const fails = [];
  const bad = (m) => fails.push(m);
  const P = '.saved-trips-panel';
  const S = `${P} [data-mte="europe-stage"]`;

  // Owner 2026-12-09: the count stands in the counter above the map (none on an empty record).
  const fig = async () => ((await page.locator(`${S} .mte-cnt-big b`).count()) ? Number(await page.locator(`${S} .mte-cnt-big b`).textContent()) : 0);
  const onParts = () => page.locator(`${S} .mte-cnt-strip i[class*="is-"]:not(.is-off)`).count();
  const sheet = '.fsheet.mte-cty';
  const closeSheet = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(500); };
  const tapCc = async (cc) => { await page.locator(`${S} [data-cc="${cc}"]`).first().click({ force: true }); await page.waitForTimeout(700); };
  // A country of the given state, big enough to tap.
  const pickCc = (state) => page.evaluate(([sel, st]) => [...document.querySelectorAll(`${sel} path.mt-eumap-land.is-${st}`)]
    .map((e) => ({ cc: e.dataset.cc, a: e.getBoundingClientRect().width * e.getBoundingClientRect().height }))
    .sort((a, b) => b.a - a.a)[0]?.cc || '', [S, state]);
  try {
    await showTab(page, 2);
    await page.waitForTimeout(1500);
    if (await page.locator(`${P} .atlas-slot`).count()) bad('the old map stage still mounts');
    // Owner 2026-12-22 (notes 86 and 87, comp phone 04): below 1024 px a record is the
    // passport's cover, which opens the countries as stamps; the map stays on the desktop.
    const cover = page.locator(`${P} [data-mte="europe-open"]`);
    const compact = (await cover.count()) > 0;
    if (compact && w >= 1024) bad('the passport cover shows from 1024 px');
    if (!compact && w < 1024 && v !== 'empty') bad('no passport cover below 1024 px');
    if (!(await page.locator(S).count())) { bad('no map'); return { w: `${w} europe ${v}`, fails }; }
    if (!compact) {
      const parts = v === 'empty' ? 43 : await page.locator(`${S} .mte-cnt-strip i`).count();
      if (parts < 40) bad(`${parts} parts on the counter's strip`);
      // The owner's note 8 on checkpoint F ("the map feels cut off"): every
      // country whole inside the frame, none under the ring, and the land
      // around Europe faded by an SVG mask before the plate's edges.
      const whole = await page.evaluate((s) => {
        const svg = document.querySelector(`${s} svg.mt-eumap`);
        const [vx, vy, vw, vh] = svg.getAttribute('viewBox').split(' ').map(Number);
        const lands = [...svg.querySelectorAll('path.mt-eumap-land')].map((p) => ({ cc: p.dataset.cc, b: p.getBBox() }));
        const ctx = svg.querySelector('.mt-eumap-context');
        const id = (ctx.getAttribute('mask') || '').match(/#([^)]+)/)?.[1];
        const mask = id ? svg.querySelector(`#${CSS.escape(id)}`) : null;
        return {
          cut: lands.filter(({ b }) => b.x < vx || b.y < vy || b.x + b.width > vx + vw || b.y + b.height > vy + vh).map((l) => l.cc),
          mask: !!mask && mask.tagName.toLowerCase() === 'mask',
        };
      }, S);
      if (whole.cut.length) bad(`countries cut by the map's frame: ${whole.cut.join(', ')}`);
      if (!whole.mask) bad(`the land around Europe has no fade (${JSON.stringify(whole)})`);
    }
    const f0 = compact ? Number(await cover.locator('.rz-pass-top b').textContent()) : await fig();
    if (!compact && (await onParts()) !== f0) bad(`strip ${await onParts()} parts lit, figure ${f0}`);
    if (v === 'empty') {
      if (f0 !== 0 || !(await page.locator(`${S} .mte-eu-hint`).count())) bad(`empty: figure ${f0}, hint ${await page.locator(`${S} .mte-eu-hint`).count()}`);
      const cc = await pickCc('none');
      await tapCc(cc);
      if ((await fig()) !== 1 || (await page.locator(sheet).count())) bad(`empty: a tap on ${cc} does not mark it (figure ${await fig()})`);
      if (await page.locator(`${S} .mte-eu-hint`).count()) bad('the hint stays after a mark');
      await tapCc(cc);
      const mark = page.locator(`${sheet} .mte-cty-act[aria-pressed]`);
      if (!/On your map/.test(await mark.innerText().catch(() => ''))) bad(`again on ${cc}: no On your map`);
      else { await mark.click(); await page.waitForTimeout(700); if ((await fig()) !== 0) bad(`unmark ${cc}: figure ${await fig()}`); }
      // Commit 10: empty, one line, one pill (Add a past trip), one quiet way.
      const em = await page.evaluate(() => {
        const e = document.querySelector('[data-mte="europe-empty"]');
        const pill = e?.querySelector('.btn-primary');
        return e ? { lines: e.querySelectorAll('.mte-eu-empty-l').length, pills: e.querySelectorAll('.btn-primary').length, quiet: e.querySelectorAll('.btn-quiet').length, pill: `${pill?.textContent || ''} | ${pill?.getAttribute('aria-label') || ''}`, pin: !!document.querySelector('[data-mte="add-past-pin"]') } : null;
      });
      // The line (the question) went with 38a0a20203 (owner 2026-12-08). Since 6f9ff6af2f the page's own
      // pill is the one add, so the pinned one does not stand beside it.

      if (!em || em.lines > 1 || em.pills !== 1 || em.quiet > 1 || !/Past trip.*Add a past trip/.test(em.pill) || em.pin) bad(`empty state: ${JSON.stringify(em)}`);
      return { w: `${w} europe ${v}`, fails };
    }
    // K1 commit 10 (`mytrips-europe.png`, lower half): past trips by year as
    // one open photo and thin slivers, the Badges row opens every badge in a
    // sheet, the year card row's Adjust opens the studio and Share stands
    // beside it, the charts stand on the ground, in that order on a phone.
    const lower = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const open = [...document.querySelectorAll('.mt-pyear .mte-pc')];
      const thin = [];
      const bg = [...document.querySelectorAll('.mte-europe .mt-chart')].map((e) => getComputedStyle(e).backgroundColor);
      const top = (s) => q(s)?.getBoundingClientRect().top ?? -1;
      return {
        years: document.querySelectorAll('.mt-pyear').length,
        // K1 note 10 on checkpoint F: each year heading is the year alone, no trips and nights count.
        yearOnly: [...document.querySelectorAll('.mt-pyear .mte-pyear-h')].every((h) => /^\d{4}$/.test(h.innerText.trim())),
        lift: (() => {
          // K1 note 9: from the words of "Countries as a list" to "Past trips" no wider than the tab's section gap.
          const a = q('[data-mte="countries-list"]'); const h = q('#mt-past-h');
          if (!a || !h || a.getBoundingClientRect().left > h.getBoundingClientRect().right) return 0;
          const r = document.createRange(); r.selectNodeContents(a);
          const gap = parseFloat(getComputedStyle(q('.mte-europe')).rowGap) || 0;
          return Math.round(h.getBoundingClientRect().top - r.getBoundingClientRect().bottom - gap);
        })(),
        open: open.length,
        openText: open.every((e) => e.querySelector('.mte-lc-name')?.innerText.trim() && /\d+ nights?/.test(e.querySelector('.mte-pc-figs')?.innerText || '')),
        thinWords: thin.filter((e) => e.innerText.trim()).length,
        thinNamed: thin.every((e) => (e.getAttribute('aria-label') || '').trim().length > 2),
        // Below 1024 px the add is pinned over the dock (owner 2026-12-10); from 1024 px it heads Past trips.
        add: innerWidth < 1024 ? !!q('[data-mte="add-past-pin"]') && q('[data-mte="add-past-pin"]').getBoundingClientRect().height >= 44 : /Add/.test(q('[data-mte="add-past"]')?.innerText || ''),
        // Round 8 (owner 2026-12-09): no card's column may run below its photo.
        tall: window.__mteTall([...document.querySelectorAll('.mte-europe .mte-lc-in')]),
        clipped: window.__mteClipped([...document.querySelectorAll('.mte-europe .mte-lc-in')]),
        badge: q('[data-mte="badges"]')?.innerText || '',
        yc: [...document.querySelectorAll('[data-mte="year-card"] button')].map((b) => b.innerText.trim()),
        white: bg.filter((c) => c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent').length,
        order: [top('#mt-past-h'), top('[data-mte="badges"]'), top('[data-mte="stats"]')],
      };
    });
    if (!lower.yearOnly) bad('a past trips year heading carries more than the year');
    // Owner 2026-12-08: "Countries as a list" is out of sight until focused, so its gap to
    // "Past trips" is no longer measured at rest (lower.lift stays for the log).
    // Owner 2026-12-08: each year swipes through full cards (no thin slivers left), at least one a year.
    if (!lower.years || lower.open < lower.years || !lower.openText || lower.thinWords || !lower.add) bad(`past trips: ${JSON.stringify(lower)}`);
    if (!/^Badges/.test(lower.badge) || !/\d+ of \d+/.test(lower.badge) || !/See them/.test(lower.badge)) bad(`badges row: "${lower.badge}"`);
    // Owner 2026-12-09: the year card row went ("not convinced yet").
    if (lower.yc.length) bad(`year card row still shows: ${lower.yc.join('|')}`);
    if (lower.tall.length) bad(`past card column below its photo: ${lower.tall.join(', ')}`);
    if (lower.clipped.length) bad(`words cut off on a past trip's photo: ${lower.clipped.join(', ')}`);
    if (lower.white) bad(`${lower.white} charts on a card, not the ground`);
    if (w < 1024 && !(lower.order[0] < lower.order[1] && lower.order[1] < lower.order[2])) bad(`order on a phone: ${lower.order.join(', ')}`);
    const total = Number((lower.badge.match(/\d+ of (\d+)/) || [])[1]);
    await page.locator('[data-mte="badges"]').click();
    await page.waitForTimeout(700);
    // Owner 2026-12-09: one fixed set of ten, as rings; a tap says what one is.
    const rowsN = await page.locator('.fsheet.mte-badges .vr-stamp').count();
    if (rowsN !== total || total !== 10) bad(`badges sheet: ${rowsN} rings for ${total} (want 10)`);
    const spill = await page.evaluate(() => [...document.querySelectorAll('.fsheet.mte-badges .vr-stamp-n')]
      .filter((b) => b.getBoundingClientRect().right > b.closest('.mte-stamp-li').getBoundingClientRect().right + 1).map((b) => b.textContent));
    if (spill.length) bad(`badge names spill: ${spill.join(', ')}`);
    await page.locator('.fsheet.mte-badges .vr-stamp').first().click();
    if (!(await page.locator('.fsheet.mte-badges .mte-bd-name').count())) bad('a tapped badge says nothing');
    const axB = await new AxeBuilder({ page }).include('.fsheet.mte-badges').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const seriousB = axB.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id);
    if (seriousB.length) bad(`axe on the badges sheet: ${seriousB.join(', ')}`);
    await closeSheet();
    if (await page.locator('.fsheet.mte-badges').count()) bad('Escape does not close the badges sheet');
    if (!(await page.evaluate(() => document.activeElement?.dataset?.mte === 'badges'))) bad('focus does not return to the Badges row');
    // Owner 2026-12-10 (comp v2 B): Statistics opens as a sheet. A stamp a year,
    // one inked; every year pill keeps the page's shape, nothing runs off the
    // sheet; the row opens with a mouse from 769 px too (the trips' rails once
    // anchored the scroll and the panel jumped away under the pointer).
    const srow = page.locator('[data-mte="stats"]');
    await srow.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(400);
    const sbx = await srow.boundingBox();
    await page.mouse.click(sbx.x + sbx.width / 2, sbx.y + sbx.height / 2);
    await page.waitForTimeout(900);
    if (!(await page.locator('.fsheet.mte-stats').count())) bad('the Statistics row does not open its sheet');
    else {
      const pillsN = await page.locator('.fsheet.mte-stats .mte-st-pill').count();
      for (let i = 0; i < pillsN; i++) {
        await page.locator('.fsheet.mte-stats .mte-st-pill').nth(i).click();
        await page.waitForTimeout(350);
        const st = await page.evaluate(() => {
          const b = document.querySelector('.fsheet.mte-stats .fsheet-body');
          const box = b.getBoundingClientRect();
          const pad = parseFloat(getComputedStyle(b).paddingLeft);
          return {
            pill: b.querySelector('.mte-st-pill[aria-pressed="true"]')?.innerText || '',
            stamps: b.querySelectorAll('.mte-st-stamps .mte-st-stb').length,
            on: b.querySelectorAll('.mte-st-stamps .mte-st-stb.is-on').length,
            bigs: b.querySelectorAll('.mte-st-big').length,
            spill: [...b.querySelectorAll('*')].filter((e) => !e.closest('.mte-st-rail, .mte-st-pills, .mte-st-stamps, svg'))
              .filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > box.right - pad + 0.5 || r.left < box.left + pad - 0.5); })
              .map((e) => String(e.className)).slice(0, 3),
            stampOut: [...b.querySelectorAll('.mte-st-stamps .mte-st-stb')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < box.left || r.right > box.right; }).length,
          };
        });
        if (st.stamps !== pillsN - 1 || st.on !== 1 || st.bigs < 1 || st.spill.length || st.stampOut) bad(`statistics ${st.pill}: ${JSON.stringify(st)}`);
      }
      const axS = await new AxeBuilder({ page }).include('.fsheet.mte-stats').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const seriousS = axS.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id);
      if (seriousS.length) bad(`axe on the statistics sheet: ${seriousS.join(', ')}`);
      await page.locator('.fsheet.mte-stats .mte-st-pill').first().click();
      await closeSheet();
      if (await page.locator('.fsheet.mte-stats').count()) bad('Escape does not close the statistics sheet');
      if (!(await page.evaluate(() => document.activeElement?.dataset?.mte === 'stats'))) bad('focus does not return to the Statistics row');
    }
    if (compact) { await stampChecks({ page, cover, sheet, f0, closeSheet, bad }); return { w: `${w} europe ${v}`, fails }; }
    // A country with a record opens its sheet.
    const been = await pickCc('been');
    await tapCc(been);
    const sh = await page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      return {
        flag: !!el.querySelector('.mte-cty-flag'), shape: !!el.querySelector('.mte-cty-shape path'),
        figs: el.querySelectorAll('.mte-cty-f b').length, last: el.querySelector('.mte-cty-last')?.textContent || '',
        pill: el.querySelector('.mte-cty-plan')?.innerText || '',
        quiet: [...el.querySelectorAll('.mte-cty-act')].map((b) => b.innerText.trim()).join('|'),
        loose: el.querySelectorAll('.mte-quiet').length,
      };
    }, sheet);
    // Owner 2026-12-09: two real buttons, the map mark first; no loose text lines.
    if (!sh || !sh.flag || !sh.shape || sh.figs !== 3 || !/^Plan a trip to /.test(sh.pill) || !/On your map/.test(sh.quiet) || sh.loose) bad(`sheet of ${been}: ${JSON.stringify(sh)}`);
    const ax = await new AxeBuilder({ page }).include(sheet).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const serious = ax.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => x.id);
    if (serious.length) bad(`axe on the country sheet: ${serious.join(', ')}`);
    // Show my saved places lands in Saved, filtered by that country.
    const quiet = page.locator(`${sheet} .mte-cty-act`, { hasText: 'Saved here' });
    if (/Saved here/.test(sh?.quiet || '')) {
      const name = (await page.locator(`${sheet} .mte-cty-name`).innerText()).trim();
      await quiet.click();
      await page.waitForTimeout(1200);
      const onSaved = await page.locator(`${P} [role="tab"][aria-selected="true"]`).innerText().catch(() => '');
      const chip = await ccShown(page);
      if (!/Saved/.test(onSaved) || !chip.includes(name)) bad(`Show saved for ${name}: tab "${onSaved}", chip "${chip}"`);
      await showTab(page, 2);
      await page.waitForTimeout(1200);
    } else await closeSheet();
    // With a record, a country without one: Mark in its sheet, then Remove the mark.
    const none = await pickCc('none');
    await tapCc(none);
    let mark = page.locator(`${sheet} .mte-cty-act[aria-pressed]`);
    if (!/I've been here/.test(await mark.innerText().catch(() => ''))) bad(`${none}: no I've been here`);
    else {
      await mark.click();
      await page.waitForTimeout(700);
      if ((await fig()) !== f0 + 1) bad(`mark ${none}: figure ${await fig()} not ${f0 + 1}`);
      await tapCc(none);
      mark = page.locator(`${sheet} .mte-cty-act[aria-pressed]`);
      if (!/On your map/.test(await mark.innerText().catch(() => ''))) bad(`again on ${none}: no On your map`);
      else { await mark.click(); await page.waitForTimeout(700); if ((await fig()) !== f0) bad(`unmark ${none}: figure ${await fig()}`); }
    }
    // The list by keyboard.
    await page.locator(`${S} [data-mte="countries-list"]`).focus();
    await page.keyboard.press('Enter');
    await page.locator('.fsheet.mte-countries').waitFor({ timeout: 5000 });
    const viaTrip = page.locator('.fsheet.mte-countries .mte-pp-st[aria-haspopup="dialog"]').first();
    if (!(await viaTrip.count())) bad('the list has no trip country that opens its sheet');
    else {
      await viaTrip.focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(800);
      if (!(await page.locator(sheet).count())) bad('Enter on a trip country does not open its sheet');
      await closeSheet();
      await page.locator(`${S} [data-mte="countries-list"]`).focus();
      await page.keyboard.press('Enter');
      await page.locator('.fsheet.mte-countries').waitFor({ timeout: 5000 });
    }
    const free = page.locator('.fsheet.mte-countries .mte-pp-st[aria-pressed="false"]').first();
    const fname = (await free.innerText()).trim();
    await free.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    const chip = page.locator('.fsheet.mte-countries .mte-pp-st', { hasText: fname }).first();
    if ((await chip.getAttribute('aria-pressed')) !== 'true') bad(`list: Enter does not mark ${fname}`);
    await chip.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    if ((await chip.getAttribute('aria-pressed')) !== 'false') bad(`list: Enter again does not unmark ${fname}`);
    await closeSheet();
    // The year line filters and the ring follows.
    const years = page.locator(`${S} .mte-yline-y:not(.is-all)`);
    if ((await years.count()) < 2) bad(`${await years.count()} years on the line`);
    else {
      const y = years.nth(0);
      const yr = Number((await y.innerText()).trim());
      await y.click();
      await page.waitForTimeout(700);
      const off = await page.locator(`${S} path.mt-eumap-land.is-off`).count();
      const f1 = await fig();
      if ((await y.getAttribute('aria-pressed')) !== 'true' || !off || !(f1 > 0 && f1 < f0) || (await onParts()) !== f1) bad(`year ${yr}: figure ${f1} of ${f0}, ${off} dimmed, ${await onParts()} parts`);
      // Owner's answer 6 (2026-12-04): a year keeps the countries you were
      // LAST in that year, so every country still lit wears that year's one tone.
      const tones = await page.locator(`${S} path.mt-eumap-land[class*="is-r"]:not(.is-off)`).evaluateAll((ps) => [...new Set(ps.map((p) => (p.getAttribute('class').match(/is-r\d/) || [''])[0]))]);
      if (tones.length !== 1) bad(`year ${yr}: the lit countries wear ${tones.length} tones (${tones.join(' ')}), not the year's one`);
      await page.locator(`${S} .mte-yline-y.is-all`).click();
      await page.waitForTimeout(700);
      if ((await fig()) !== f0) bad(`All years: figure ${await fig()}`);
    }
  } finally { await ctx.close(); }
  return { w: `${w} europe ${v}`, fails };
}

for (const v of VARIANTS) for (const w of WIDTHS) jobs.push(() => runOne(browser, v, w));
const results = [];
let next = 0;
await Promise.all(Array.from({ length: CONC }, async () => {
  while (next < jobs.length) {
    const j = jobs[next++];
    try { results.push(...await j()); } catch (e) { results.push({ v: '?', w: 0, tab: '?', ok: false, errors: [e.message] }); }
  }
}));
const extras = [];
if (WIDTHS.includes(390)) {
  for (const v of VARIANTS) {
    try { extras.push({ v, examples: await exampleCounts(browser, v), motion: await reducedMotion(browser, v) }); } catch (e) { extras.push({ v, error: e.message }); }
  }
}
const placement = [];
if (WIDTHS.includes(1440)) {
  const cases = [['years', 2], ['spend', 0], ['lots', 1]].filter(([v]) => VARIANTS.includes(v));
  for (const [v, tab] of cases) {
    for (const hgt of [900, 700]) {
      try { placement.push(await flowPlacement(browser, v, tab, hgt)); } catch (e) { placement.push({ v, tab, height: hgt, error: e.message }); }
    }
  }
}
const tickets = [];
if (VARIANTS.includes('next')) {
  for (const w of WIDTHS) {
    try { tickets.push(await ticketChecks(browser, w)); } catch (e) { tickets.push({ w, fails: [e.message.split('\n')[0]] }); }
  }
}
if (VARIANTS.includes('next')) {
  for (const w of WIDTHS) {
    try { const r = await scrolledChecks(browser, w); tickets.push({ ...r, w: `${w} scrolled` }); } catch (e) { tickets.push({ w: `${w} scrolled`, fails: [e.message.split('\n')[0]] }); }
  }
}
if (VARIANTS.includes('spend')) {
  for (const w of WIDTHS) {
    try { const r = await travelChecks(browser, w); tickets.push({ ...r, w: `${w} travelling` }); } catch (e) { tickets.push({ w: `${w} travelling`, fails: [`${travelStep}: ${e.message.split('\n')[0]}`] }); }
  }
}
for (const v of ['guest', 'empty', 'error', 'loading'].filter((x) => VARIANTS.includes(x))) {
  for (const w of WIDTHS) {
    try { tickets.push(await stateChecks(browser, v, w)); } catch (e) { tickets.push({ w: `${w} state ${v}`, fails: [e.message.split('\n')[0]] }); }
  }
}
if (VARIANTS.includes('next')) {
  for (const w of WIDTHS) {
    try { tickets.push(await bookingChecks(browser, w)); } catch (e) { tickets.push({ w: `${w} booking`, fails: [e.message.split('\n')[0]] }); }
  }
}
if (VARIANTS.includes('lots')) {
  for (const w of WIDTHS) {
    try { tickets.push(await savedChecks(browser, w)); } catch (e) { tickets.push({ w: `${w} saved`, fails: [e.message.split('\n')[0]] }); }
    try { tickets.push(await savedMapChecks(browser, w)); } catch (e) { tickets.push({ w: `${w} saved map`, fails: [e.message.split('\n')[0]] }); }
    tickets.push(await followChecks(browser, w, { open, showTab, AxeBuilder }));
  }
}
for (const v of ['years', 'empty'].filter((x) => VARIANTS.includes(x))) {
  for (const w of WIDTHS) {
    // A timeout names its locator, so a failure says which step it was.
    try { tickets.push(await europeChecks(browser, v, w)); } catch (e) { tickets.push({ w: `${w} europe ${v}`, fails: [e.message.split('\n').filter((l, i) => i === 0 || /locator\(/.test(l)).slice(0, 2).join(' / ')] }); }
  }
}
await browser.close();
const ticketBad = tickets.filter((x) => x.fails.length);
console.log(`ticket checks ${tickets.length} widths, ${ticketBad.length} fail`);
for (const x of ticketBad) console.log(`FAIL ticket ${x.w}: ${JSON.stringify(x.fails)}`);
const placeBad = placement.filter((p) => p.error || !p.hero || !p.beside || !p.under || p.pastInSlot || p.log);
console.log(`flow placement checks ${placement.length}, ${placeBad.length} fail`);
for (const p of placeBad) console.log(`FAIL placement ${JSON.stringify(p)}`);

const bad = results.filter((r) => !r.skip && !r.ok);
const exBad = extras.filter((x) => x.error || x.examples?.some((e) => !e.same) || x.motion?.some((m) => m.running.length));
fs.writeFileSync(path.join(OUT, `verify-mytrips-${WIDTHS.join('_')}.json`), JSON.stringify({ results, extras }, null, 2));
const maxCls = Math.max(0, ...results.map((r) => r.cls || 0));
console.log(`checked ${results.length} variant-tab-width cells, ${bad.length} fail; max CLS ${maxCls.toFixed(4)}; example and motion checks ${extras.length}, ${exBad.length} fail`);
for (const r of bad) console.log(`FAIL ${r.v} ${r.tab} ${r.w}: overflow ${r.overflow}, cls ${r.cls?.toFixed(4)}, head ${JSON.stringify(r.head || 'ok')}, panes ${JSON.stringify(r.panes || 'ok')}, checks ${JSON.stringify(r.checks || 'ok')}, axe ${JSON.stringify(r.axe)}, errors ${JSON.stringify(r.errors)}, split ${JSON.stringify(r.split || [])}`);
for (const x of exBad) console.log(`FAIL ${x.v}: ${JSON.stringify(x)}`);
process.exit(bad.length || exBad.length || placeBad.length || ticketBad.length ? 1 : 0);
