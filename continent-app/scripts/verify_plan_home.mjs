// K1 (Plan round 1, comp v5): Plan home, checked in the DOM.
//
//   1  the question stands above the ticket and never meets it (every language)
//   2  no text cut in the ticket, the tiles, Your trips and the deck, and no
//      sideways scroll (every language)
//   3  Snel starten: the four tiles when their data is there (a past trip
//      brings Zoals {trip}), three without; every row runs edge to edge, so
//      a missing tile leaves no hole, and the small tiles are equal
//   4  the deck: one card in focus and one tab stop; the arrow keys move it
//      and focus follows; a tap on a side card centres it; a swipe moves it
//      and opens nothing; a tap on the card in focus opens that kind;
//      "Alles" opens every kind
//   5  the ticket: Van opens the departure sheet (Escape closes it); Naar
//      lands on Tell with its ticket on top and "Verder", where "Lis"
//      recommends Lisbon and a pick fills Naar; the stub starts the
//      questions; Stijl opens the style stack (with styles; a pick makes
//      that style the one in use, + Nieuwe stijl opens the Studio full
//      screen) or the Studio (with none), and Escape closes it
//   6  location: Van is there at once with no busy state; no ask of the
//      device unless location is already granted; a located town changes
//      Van without moving the question
//   7  the arrival runs once per session and never with reduced motion
//      (its first run only on a build: dev's StrictMode spends it twice)
//   8  every control is at least 44 by 44 px below 769 px
//   10 from 1024 px the photo stands right of the question, and the deck
//      shares a row with Your trips
//   11 Your trips: three segments without counts that switch the panel;
//      with no trips each segment's empty state has its one button
// (9, axe, belongs to scripts/verify_axe.mjs.) Sections 3 (without trips),
// 4, 5 and 11 run in Dutch and English; 1, 2, 3, 8 and 10 in all six.
//
// Build (fast build) and serve it with the data, then
//   node scripts/serve_static.mjs ../.fastbuild public 5871
//   node scripts/verify_plan_home.mjs <shotdir> [width] [base]
// Prints one JSON line and exits 1 on a failed check. Screenshots go to the
// shot folder (the run folder), never into the repo.
import fs from 'node:fs';
import { chromium } from 'playwright';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const OUT = args[0] || 'scripts/shots/plan-home';
const W = Number(args[1] || 390);
const BASE = args[2] || 'http://localhost:5871';
const PHONE = W < 769;
const DESK = W >= 1024;
const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
// The interactions run in the owner's language and in English.
const ACT_LANGS = ['nl', 'en'];
const LOCALE = { en: 'en-GB', nl: 'nl-BE', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT' };
// Tell's main button (pf.tell.go), per language. The recommendation names a
// place as the catalogue does, in English (lib/search/localNames.js: a place
// never picked keeps its English name), the words as they were typed.
const TELL_GO = { nl: 'Verder', en: 'Continue' };
const LISBON = { nl: /Lisbon|Lissabon/, en: /Lisbon/ };
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`[${W}] ${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `  (${extra})` : ''}`); };
const errors = [];
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});

// Three styles, as the Studio writes them: the style stack shows them.
const STYLES = {
  active: 'c1',
  list: [
    { id: 'c1', name: 'Samen', tone: 'umber', who: { kind: 'couple', adults: 2 } },
    { id: 's1', name: 'Solo', tone: 'sun', who: { kind: 'solo', adults: 1 } },
    { id: 'f1', name: 'Vrienden', tone: 'lagoon', who: { kind: 'friends', adults: 4 } },
  ],
};
/** One trip in each segment (upcoming, planning, past), dated from today, as tripsStore keeps them. */
function tripsRecord() {
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const meta = (m) => ({ name: '', cover: '', start: '', end: '', months: [], nights: null, stops: [], status: 'planning', planId: null, deviceKey: null, created: Date.now(), ...m });
  const now = Date.now();
  return {
    v: 1,
    activeId: 'tr-verify-open',
    trips: [
      { id: 'tr-verify-next', keys: {}, updatedAt: now - 1000, meta: meta({ name: 'Lissabon en Porto', start: day(60), end: day(67), nights: 7, status: 'planned' }) },
      { id: 'tr-verify-draft', keys: {}, updatedAt: now - 2000, meta: meta({ name: 'Weekend aan zee', nights: 3 }) },
      { id: 'tr-verify-past', keys: {}, updatedAt: now - 3000, meta: meta({ name: 'Rome', start: day(-120), end: day(-115), nights: 5, status: 'planned' }) },
    ],
  };
}

/**
 * A fresh traveller: `geo` is 'prompt' | 'never' (granted, no answer) | 'late'
 * (granted, Ghent after 1.5 s); `trips` seeds one trip per segment and
 * `styles` three travel styles, once per tab (a reload keeps what the page did).
 */
async function openPage({ lang = 'en', geo = 'prompt', reduced = false, trips = false, styles = false } = {}) {
  const c = await browser.newContext({
    viewport: { width: W, height: PHONE ? 844 : 900 }, serviceWorkers: 'block', hasTouch: PHONE, isMobile: PHONE,
    reducedMotion: reduced ? 'reduce' : 'no-preference', locale: LOCALE[lang] || 'en-GB',
  });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`${lang}: ${e.message}`));
  await p.addInitScript(([lg, mode, rec, st]) => {
    try {
      if (!sessionStorage.getItem('verifySeeded')) {
        sessionStorage.setItem('verifySeeded', '1');
        localStorage.setItem('continent.lang.v1', lg);
        localStorage.setItem('continent.homeSeen.v1', '1');
        localStorage.setItem('continent.mapGuideDismissed.v1', '1');
        localStorage.setItem('carta.fareNoticeSeen', '1');
        if (rec) localStorage.setItem('carta.trips.v1', JSON.stringify(rec));
        if (st) localStorage.setItem('carta.travelStyles.v1', JSON.stringify(st));
      }
    } catch { /* none */ }
    window.__geoCalls = 0;
    const state = mode === 'prompt' ? 'prompt' : 'granted';
    try {
      const real = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = (d) => (d && d.name === 'geolocation' ? Promise.resolve({ state, onchange: null }) : real(d));
    } catch { /* no Permissions API: Van stays on the start */ }
    const get = (ok) => {
      window.__geoCalls += 1;
      if (mode === 'late') setTimeout(() => ok({ coords: { latitude: 51.054, longitude: 3.722, accuracy: 20 }, timestamp: Date.now() }), 1500);
    };
    try { Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { value: get, configurable: true }); } catch {
      try { Object.defineProperty(Geolocation.prototype, 'getCurrentPosition', { value: get, configurable: true }); } catch { /* left as is */ }
    }
  }, [lang, geo, trips ? tripsRecord() : null, styles ? STYLES : null]);
  return p;
}
const toPlan = async (p) => {
  await p.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.pfx .ptk-go', { timeout: 90000 });
};
const shot = (p, name, full = true) => p.screenshot({ path: `${OUT}/${W}-${name}.png`, fullPage: full }).catch(() => {});
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Geometry, cut text and small targets, read in the page. */
const measure = (p) => p.evaluate(() => {
  const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
  const one = (sel) => { const el = document.querySelector(sel); return el ? rect(el) : null; };
  const vw = document.documentElement.clientWidth;
  const clips = (v) => v !== 'visible';
  const scrolls = (v) => v === 'auto' || v === 'scroll';
  const cut = [];
  // Every element that holds words of its own, in the four parts of the page.
  // The deck's side cards are cut by the page's edge on purpose (lane K), so
  // only the card in focus is read there; a rail's tile past its scroll edge
  // is not cut either.
  for (const root of document.querySelectorAll('.pfx .ptk, .pfx .pq, .pfx .ptr, .pfx .kd')) {
    for (const el of root.querySelectorAll('*')) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own || el.closest('.sr-only, .kd-card:not(.is-on), svg')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const name = `${el.className || el.tagName} "${(el.textContent || '').trim().slice(0, 24)}"`;
      const range = document.createRange();
      range.selectNodeContents(el);
      const tr = range.getBoundingClientRect();
      if (cs.display !== 'inline' && cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) { cut.push(`${name} ellipsis`); continue; }
      if (cs.display !== 'inline' && clips(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) { cut.push(`${name} clipped across`); continue; }
      if (cs.display !== 'inline' && clips(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) { cut.push(`${name} clipped down`); continue; }
      let inScroller = false;
      let bad = '';
      for (let a = el.parentElement; a && a !== document.body && !bad; a = a.parentElement) {
        const as = getComputedStyle(a);
        const ar = a.getBoundingClientRect();
        if (scrolls(as.overflowX)) inScroller = true;
        const x = clips(as.overflowX) && !scrolls(as.overflowX) && (tr.left < ar.left - 1 || tr.right > ar.right + 1);
        const y = clips(as.overflowY) && !scrolls(as.overflowY) && (tr.top < ar.top - 1 || tr.bottom > ar.bottom + 1);
        if (x || y) bad = `cut by ${String(a.className || a.tagName).split(' ')[0]}`;
        if (a === root) break;
      }
      if (bad) { cut.push(`${name} ${bad}`); continue; }
      if (!inScroller && (tr.left < -1 || tr.right > vw + 1)) { cut.push(`${name} off screen`); continue; }
      const box = el.closest('button, a');
      if (box && !inScroller) { const b = box.getBoundingClientRect(); if (tr.left < b.left - 1 || tr.right > b.right + 1 || tr.top < b.top - 1 || tr.bottom > b.bottom + 1) cut.push(`${name} out of its control`); }
    }
  }
  const small = [];
  for (const el of document.querySelectorAll('.pfx button, .pfx a[href], .pfx [role=radio]')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || el.closest('[aria-hidden=true], .sr-only')) continue;
    if (r.width < 44 || r.height < 44) small.push(`${(el.getAttribute('aria-label') || el.textContent || el.className).toString().trim().replace(/\s+/g, ' ').slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  // Snel starten in rows: every row runs from the grid's left edge to its right.
  const grid = document.querySelector('.pq-grid');
  const g = grid ? grid.getBoundingClientRect() : null;
  const items = [...document.querySelectorAll('.pq-grid > .pq-item')].map((li) => ({ wide: li.classList.contains('is-wide'), ...rect(li) }));
  const rows = [];
  for (const it of items) {
    const row = rows.find((x) => Math.abs(x.top - it.top) <= 1);
    if (row) row.items.push(it); else rows.push({ top: it.top, items: [it] });
  }
  const holes = g ? rows.map((row) => {
    const l = Math.min(...row.items.map((i) => i.left));
    const r = Math.max(...row.items.map((i) => i.right));
    return Math.round(Math.max(l - g.left, g.right - r));
  }) : [];
  const smallW = items.filter((i) => !i.wide).map((i) => i.width);
  return {
    q: one('.pfx-q'), ticket: one('.pfx .ptk'), photo: one('.pfx-photo'), kf: one('.pfx .kf'), mine: one('.pfx .pfh-mine'),
    cut, small, holes, smallW, rows: rows.length,
    quick: [...document.querySelectorAll('.pq [data-quick]')].map((el) => el.dataset.quick),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    busy: document.querySelectorAll('.pfx [aria-busy="true"], .pfx .set-spin, .pfx .hs-skeleton').length,
    van: (document.querySelector('.pfx .ptk-from .ptk-big')?.textContent || '').trim(),
    vanOpen: document.querySelector('.pfx .ptk-from .ptk-big')?.classList.contains('is-open') || false,
  };
});
const meets = (a, b) => Boolean(a && b) && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
/** The tiles leave no hole: every row edge to edge, the small ones equal. */
const tilesWhole = (m) => m.holes.length > 0 && m.holes.every((h) => h <= 1) && (m.smallW.length < 2 || Math.max(...m.smallW) - Math.min(...m.smallW) <= 1);

// ---- 1, 2, 3, 8, 10: every language, with a trip in each segment and three styles ----
for (const lang of LANGS) {
  const p = await openPage({ lang, trips: true, styles: true });
  await toPlan(p);
  await p.waitForSelector('.kd-card[aria-current="true"]', { timeout: 30000 }).catch(() => {});
  // The ticket's words fit after the fonts settle (fitText), and the deck names after theirs.
  await p.evaluate(() => document.fonts?.ready);
  await p.waitForTimeout(800);
  const m = await measure(p);
  if (lang === 'en' || lang === 'nl' || lang === 'de') await shot(p, `home-${lang}`);
  check(`${lang} 1: the question stands above the ticket, apart`, Boolean(m.q && m.ticket) && !meets(m.q, m.ticket) && m.q.bottom <= m.ticket.top + 0.5,
    m.q && m.ticket ? `q bottom ${Math.round(m.q.bottom)}, ticket top ${Math.round(m.ticket.top)}` : 'missing');
  check(`${lang} 2: no text cut (ticket, tiles, trips, deck)`, m.cut.length === 0, m.cut.slice(0, 5).join('; '));
  check(`${lang} 2: no sideways scroll`, m.overflow <= 1, `${m.overflow}px`);
  check(`${lang} 3: four tiles with a past trip`, m.quick.join(',') === 'surprise,friends,saved,like', m.quick.join(','));
  check(`${lang} 3: the tiles leave no hole, the small ones equal`, tilesWhole(m), `rows ${m.rows}, gaps ${m.holes.join('/')}, small ${m.smallW.map((x) => Math.round(x)).join('/')}`);
  if (PHONE) check(`${lang} 8: controls at least 44 by 44`, m.small.length === 0, m.small.slice(0, 5).join('; '));
  if (DESK) {
    check(`${lang} 10: the photo stands right of the question`, Boolean(m.photo && m.q) && m.photo.left >= m.q.right - 0.5, m.photo && m.q ? `${Math.round(m.photo.left)} vs ${Math.round(m.q.right)}` : '');
    check(`${lang} 10: the deck and Your trips share a row`, Boolean(m.kf && m.mine) && m.kf.top < m.mine.bottom && m.mine.top < m.kf.bottom);
  }
  await p.context().close();
}

for (const lang of ACT_LANGS) {
  // ---- 3, 11: no trips: three tiles, no hole; each empty state its one button ----
  {
    const p = await openPage({ lang });
    await toPlan(p);
    await p.waitForTimeout(600);
    const m = await measure(p);
    check(`${lang} 3: three tiles with no past trip`, m.quick.join(',') === 'surprise,friends,saved', m.quick.join(','));
    check(`${lang} 3: three tiles leave no hole`, tilesWhole(m), `rows ${m.rows}, gaps ${m.holes.join('/')}, small ${m.smallW.map((x) => Math.round(x)).join('/')}`);
    check(`${lang} 2: no trips: no text cut`, m.cut.length === 0, m.cut.slice(0, 5).join('; '));
    check(`${lang} 2: no trips: no sideways scroll`, m.overflow <= 1, `${m.overflow}px`);
    const seg = p.locator('.ptr [role=radiogroup] [role=radio]');
    const labels = (await seg.allInnerTexts()).map((s) => s.trim());
    check(`${lang} 11: three segments, no counts`, labels.length === 3 && labels.every((s) => s && !/\d/.test(s)) && (await p.locator('.ptr .seg-sub').count()) === 0, labels.join(' | '));
    for (let i = 0; i < 3; i++) {
      await seg.nth(i).click();
      await p.waitForTimeout(350);
      const said = `${await p.locator('.ptr-empty').count()} empty, ${await p.locator('.ptr-panel button').count()} button`;
      const ok = (await p.locator('.ptr-empty').count()) === 1 && (await p.locator('.ptr-panel button').count()) === 1 && (await p.locator('.ptr-empty .ptr-e-go').count()) === 1;
      if (i === 0) await shot(p, `empty-${lang}`, false);
      check(`${lang} 11: "${labels[i]}" empty: one drawing, one line, one button`, ok, said);
    }
    // The upcoming empty state's button starts a new trip.
    await seg.nth(0).click();
    await p.waitForTimeout(350);
    await p.locator('.ptr-empty .ptr-e-go').click();
    let left = false;
    for (let i = 0; i < 40 && !left; i++) { await p.waitForTimeout(250); left = (await p.locator('.pfx').count()) === 0 && (await p.locator('.pf-step').count()) > 0; }
    check(`${lang} 11: the empty state's button starts a trip`, left);
    await p.context().close();
  }

  // ---- 11: with trips: the segments switch the panel ----
  {
    const p = await openPage({ lang, trips: true });
    await toPlan(p);
    await p.waitForTimeout(600);
    const seg = p.locator('.ptr [role=radiogroup] [role=radio]');
    const on = async () => (await seg.evaluateAll((els) => els.findIndex((e) => e.getAttribute('aria-checked') === 'true')));
    const panel = async () => ({
      label: await p.locator('.ptr-panel').getAttribute('aria-label').catch(() => ''),
      next: await p.locator('.ptr-panel .ptr-next').count(),
      drafts: await p.locator('.ptr-panel .ptr-drafts > *').count(),
      rail: await p.locator('.ptr-panel .ptr-rail > li').count(),
    });
    const first = { at: await on(), ...(await panel()) };
    check(`${lang} 11: opens on Upcoming with the next trip`, first.at === 0 && first.next === 1, JSON.stringify(first));
    await seg.nth(1).click();
    await p.waitForTimeout(450);
    const second = { at: await on(), ...(await panel()) };
    check(`${lang} 11: Planning switches the panel to the draft`, second.at === 1 && second.drafts === 1 && second.label !== first.label, JSON.stringify(second));
    await shot(p, `trips-planning-${lang}`, false);
    await seg.nth(2).click();
    await p.waitForTimeout(450);
    const third = { at: await on(), ...(await panel()) };
    check(`${lang} 11: Past switches the panel to the past trip`, third.at === 2 && third.rail === 1 && third.label !== second.label, JSON.stringify(third));
    await seg.nth(2).press('ArrowLeft');
    await p.waitForTimeout(450);
    check(`${lang} 11: the arrow key moves the segment`, (await on()) === 1);
    await p.context().close();
  }

  // ---- 5: the ticket ----
  {
    // Van: the departure sheet, the one editor of the start.
    let p = await openPage({ lang });
    await toPlan(p);
    await p.locator('.pfx .ptk-from').click();
    await p.locator('.set-start').first().waitFor({ timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(500);
    if (lang === 'nl') await shot(p, 'van-sheet', false);
    check(`${lang} 5: Van opens the departure sheet`, (await p.locator('.set-start').count()) === 1);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(800);
    check(`${lang} 5: Escape closes the departure sheet`, (await p.locator('.set-start').count()) === 0 && (await p.locator('.pfx').count()) === 1);
    await p.context().close();

    // Naar: Tell, its ticket on top, "Verder"; "Lis" recommends Lisbon, a pick fills Naar.
    p = await openPage({ lang });
    await toPlan(p);
    await p.locator('.pfx .ptk-to').click();
    await p.locator('.pf-step[data-step="tell"]').waitFor({ timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(600);
    const tell = await p.evaluate(() => {
      const tk = document.querySelector('.pf-step[data-step="tell"] .pf-tell-ticket')?.getBoundingClientRect();
      const field = document.querySelector('#pf-tell')?.getBoundingClientRect();
      return { tk: tk ? tk.top : null, field: field ? field.top : null, stub: document.querySelectorAll('.pf-tell-ticket .ptk-go').length };
    });
    const goText = ((await p.locator('.pf-step[data-step="tell"] [data-foot="main"]').first().innerText().catch(() => '')) || '').trim();
    if (lang === 'nl') await shot(p, 'naar-tell', false);
    check(`${lang} 5: Naar lands on Tell`, (await p.locator('.pf-step[data-step="tell"]').count()) === 1 && (await p.locator('.pfx').count()) === 0);
    check(`${lang} 5: Tell's ticket stands on top, without a stub`, tell.tk != null && tell.field != null && tell.tk < tell.field && tell.stub === 0, JSON.stringify(tell));
    check(`${lang} 5: Tell's button says "${TELL_GO[lang]}"`, goText === TELL_GO[lang], goText);
    check(`${lang} 5: Tell: no sideways scroll`, (await overflow(p)) <= 1, `${await overflow(p)}px`);
    await p.locator('#pf-tell').fill('Lis');
    const rec = p.locator('.pf-rec').filter({ hasText: LISBON[lang] });
    await rec.first().waitFor({ timeout: 20000 }).catch(() => {});
    check(`${lang} 5: typing "Lis" recommends Lisbon`, (await rec.count()) >= 1, `${await p.locator('.pf-rec').count()} rows`);
    await rec.first().click().catch(() => {});
    await p.waitForTimeout(600);
    const naar = ((await p.locator('.pf-tell-ticket .ptk-to .ptk-big').first().textContent().catch(() => '')) || '').trim();
    check(`${lang} 5: the pick fills Naar on the ticket`, LISBON[lang].test(naar), naar);
    await p.locator('.pf-step[data-step="tell"] [data-foot="main"]').first().click();
    let moved = false;
    for (let i = 0; i < 40 && !moved; i++) { await p.waitForTimeout(250); moved = (await p.locator('.pf-step[data-step="tell"]').count()) === 0; }
    check(`${lang} 5: "${TELL_GO[lang]}" goes on to the next question`, moved);
    await p.context().close();

    // The stub: the questions.
    p = await openPage({ lang });
    await toPlan(p);
    await p.locator('.pfx .ptk-go').click();
    let left = false;
    for (let i = 0; i < 40 && !left; i++) { await p.waitForTimeout(250); left = (await p.locator('.pfx').count()) === 0 && (await p.locator('.pf-step').count()) > 0; }
    check(`${lang} 5: the stub starts the questions`, left);
    await p.context().close();

    // Stijl with three styles: the style stack (K1 round 1b, comp v6-6).
    // Escape closes it and gives focus back; a pick switches the style;
    // + Nieuwe stijl opens the Studio full screen once the sheet has gone.
    p = await openPage({ lang, styles: true });
    await toPlan(p);
    const row = p.locator('.pfx .ptk-style');
    await row.click();
    await p.locator('.psw-panel[role="dialog"]').waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(900);
    const stack = { dialog: await p.locator('.psw-panel[role="dialog"]').count(), cards: await p.locator('.psw-card').count(), on: await p.locator('.psw-card.is-on').count(), subs: await p.locator('.psw-card .psw-sub').count(), add: await p.locator('.psw-new').count(), expanded: await row.getAttribute('aria-expanded') };
    if (lang === 'nl') await shot(p, 'stijl-stack', false);
    check(`${lang} 5: Stijl opens the stack: three styles, each with what sets it apart, the one in use marked`, stack.dialog === 1 && stack.cards === 3 && stack.subs === 3 && stack.on === 1 && stack.add === 1 && stack.expanded === 'true', JSON.stringify(stack));
    check(`${lang} 5: the stack: no sideways scroll`, (await overflow(p)) <= 1, `${await overflow(p)}px`);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(900);
    const back = await p.evaluate(() => document.activeElement?.classList.contains('ptk-style') || false);
    check(`${lang} 5: Escape closes the stack, focus back on Stijl`, (await p.locator('.psw').count()) === 0 && back && (await row.getAttribute('aria-expanded')) === 'false');
    await row.click();
    await p.locator('.psw-card').nth(1).waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(700);
    await p.locator('.psw-card').nth(1).click();
    await p.waitForTimeout(900);
    const picked = await p.evaluate(() => document.querySelector('.pfx .ptk-style .ptk-v')?.textContent || '');
    check(`${lang} 5: a pick in the stack makes that style the one in use`, (await p.locator('.psw').count()) === 0 && picked === 'Solo', picked);
    await row.click();
    await p.locator('.psw-new').waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(700);
    await p.locator('.psw-new').click();
    await p.locator('.sst-page').waitFor({ timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(900);
    const studio = await p.evaluate(() => { const r = document.querySelector('.sst-page')?.getBoundingClientRect(); return r ? { top: Math.round(r.top), h: Math.round(r.height), vh: innerHeight } : null; });
    check(`${lang} 5: + Nieuwe stijl opens the Studio full screen, the stack gone`, Boolean(studio) && studio.top === 0 && studio.h >= studio.vh - 1 && (await p.locator('.psw').count()) === 0, JSON.stringify(studio));
    await p.context().close();

    // Stijl with no style: the Studio.
    p = await openPage({ lang });
    await toPlan(p);
    await p.locator('.pfx .ptk-style').click();
    await p.locator('.stp-ov').first().waitFor({ timeout: 10000 }).catch(() => {});
    check(`${lang} 5: with no style Stijl opens the Studio`, (await p.locator('.stp-ov').count()) >= 1 && (await p.locator('.psw').count()) === 0);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(800);
    check(`${lang} 5: Escape closes the Studio`, (await p.locator('.stp-ov').count()) === 0 && (await p.locator('.pfx').count()) === 1);
    await p.context().close();
  }

  // ---- 4: the deck ----
  {
    const p = await openPage({ lang });
    await toPlan(p);
    await p.waitForSelector('.kd-card[aria-current="true"]', { timeout: 30000 }).catch(() => {});
    await p.locator('.pfx .kd').scrollIntoViewIfNeeded();
    await p.waitForTimeout(700);
    const cur = () => p.locator('.kd-card[aria-current="true"]');
    const kind = async () => (await cur().first().getAttribute('data-kind').catch(() => '')) || '';
    check(`${lang} 4: exactly one card in focus, one tab stop`, (await cur().count()) === 1 && (await p.locator('.kd-card[tabindex="0"]').count()) === 1, `${await p.locator('.kd-card').count()} drawn`);
    const k0 = await kind();
    await cur().first().focus();
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(900);
    const k1 = await kind();
    const focusOn = await p.evaluate(() => document.activeElement?.getAttribute('aria-current') === 'true');
    check(`${lang} 4: ArrowRight moves the focus, focus follows`, Boolean(k1) && k1 !== k0 && focusOn && (await cur().count()) === 1, `${k0} to ${k1}`);
    await p.keyboard.press('ArrowLeft');
    await p.waitForTimeout(900);
    check(`${lang} 4: ArrowLeft moves it back`, (await kind()) === k0, `${await kind()}`);
    // A tap on the side card right of the one in focus, on a point only it covers.
    const at = Number(await cur().first().getAttribute('data-i'));
    const spot = await p.evaluate((i) => {
      // Round 1b: the row has ends (no ring), so at the last card tap the one before.
      const n = document.querySelectorAll('.kd-card').length;
      const el = document.querySelector(`.kd-card[data-i="${i + 1 < n ? i + 1 : i - 1}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const y = r.top + r.height / 2;
      for (let x = Math.min(r.right, innerWidth) - 6; x > r.left; x -= 6) {
        const hit = document.elementFromPoint(x, y)?.closest('.kd-card');
        if (hit === el) return { x, y, kind: el.dataset.kind };
      }
      return null;
    }, at);
    if (spot) { await p.mouse.click(spot.x, spot.y); await p.waitForTimeout(1000); }
    const k2 = await kind();
    check(`${lang} 4: a tap on a side card centres it`, Boolean(spot) && k2 === spot.kind && (await p.locator('.pfx').count()) === 1, spot ? `${k0} to ${k2}, wanted ${spot.kind}` : 'no side card to tap');
    const box = await cur().first().boundingBox();
    if (box) {
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x - 40, y, { steps: 4 });
      await p.mouse.move(x - 80, y, { steps: 4 });
      await p.mouse.up();
    }
    await p.waitForTimeout(1000);
    const k3 = await kind();
    check(`${lang} 4: a swipe moves the focus and opens nothing`, Boolean(k3) && k3 !== k2 && (await p.locator('.pfx').count()) === 1, `${k2} to ${k3}`);
    check(`${lang} 4: the deck: no sideways scroll`, (await overflow(p)) <= 1, `${await overflow(p)}px`);
    if (lang === 'nl') await shot(p, 'deck', false);
    await cur().first().click();
    await p.waitForSelector('.pf.is-carta, .pf-carta', { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(600);
    check(`${lang} 4: a tap on the card in focus opens that kind`, (await p.locator('.pf.is-carta, .pf-carta').count()) > 0 && (await p.locator('.pfx').count()) === 0, k3);
    await toPlan(p);
    await p.waitForSelector('.kd-all', { timeout: 30000 }).catch(() => {});
    await p.locator('.kd-all').click();
    await p.waitForSelector('.pf.is-carta, .pf-carta', { timeout: 20000 }).catch(() => {});
    check(`${lang} 4: "${lang === 'nl' ? 'Alles' : 'All'}" opens every kind`, (await p.locator('.pf.is-carta, .pf-carta').count()) > 0);
    await p.context().close();
  }
}

// ---- 6: location ----
{
  let p = await openPage({ geo: 'never' });
  await p.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.pfx .ptk', { timeout: 90000 });
  let m = await measure(p);
  check('6: Van is there with the page, no busy state', m.van.length > 0 && m.busy === 0, `"${m.van}"`);
  await p.waitForTimeout(1500);
  m = await measure(p);
  check('6: granted but silent: still no busy state', m.busy === 0 && m.van.length > 0 && (await p.evaluate(() => window.__geoCalls)) === 1, `${await p.evaluate(() => window.__geoCalls)} ask`);
  check('6: with no start Van asks for one', !m.vanOpen || m.van === 'Pick', `"${m.van}"${m.vanOpen ? ' (open)' : ''}`);
  await p.context().close();

  p = await openPage({ geo: 'prompt' });
  await toPlan(p);
  await p.waitForTimeout(1500);
  check('6: location not granted: the device is never asked', (await p.evaluate(() => window.__geoCalls)) === 0);
  await p.context().close();

  p = await openPage({ geo: 'late' });
  await toPlan(p);
  const before = await measure(p);
  let after = before;
  for (let i = 0; i < 40 && !/Ghent|Gent/.test(after.van); i++) { await p.waitForTimeout(250); after = await measure(p); }
  await shot(p, 'located', false);
  check('6: a located town names Van', /Ghent|Gent/.test(after.van) && after.van !== before.van, `"${before.van}" to "${after.van}"`);
  check('6: the question does not move when the name changes', Boolean(before.q && after.q) && Math.abs(before.q.top - after.q.top) <= 0.5, `${before.q?.top} to ${after.q?.top}`);
  await p.context().close();
}

// ---- 7: the arrival ----
{
  // The dock's + below 1024 px, the header's Plan link from there; never the footer's link.
  const WAYS = ['a.bottom-nav-plus', 'header a[href*="tab=plan"]', 'a[href*="tab=plan"]:not(.site-footer-link)'];
  const findPlan = async (p) => {
    for (const sel of WAYS) {
      const link = p.locator(sel).filter({ visible: true }).first();
      if (await link.count()) return link;
    }
    return null;
  };
  const openPlan = async (p) => {
    let link = await findPlan(p);
    if (!link) {
      // Home may show no way to Plan at this width: come in from Explore, past the first paint.
      await p.goto(`${BASE}/?tab=places`, { waitUntil: 'domcontentloaded' });
      await p.waitForTimeout(3500);
      link = await findPlan(p);
    }
    if (!link) return false;
    await link.click();
    await p.waitForSelector('.pfx', { timeout: 30000 }).catch(() => {});
    return (await p.locator('.pfx').count()) === 1;
  };
  let p = await openPage();
  await p.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3200);
  // On Vite's dev server React's StrictMode runs useArrival's state twice:
  // the first run takes the session's one arrival, the second sees it taken.
  // The arrival is a build's to prove (the fast build), so dev skips it.
  const dev = await p.evaluate(() => Boolean(document.querySelector('script[src*="/@vite/client"]')));
  const opened = await openPlan(p);
  const first = opened && (await p.locator('.pfx.is-arriving').count()) === 1;
  if (dev) console.log(`[${W}] skip 7: the arrival runs when Plan is opened  (dev server, StrictMode; run on the fast build)`);
  else check('7: the arrival runs when Plan is opened', first, opened ? '' : 'no link to Plan found');
  await p.goBack().catch(() => {});
  await p.waitForTimeout(800);
  const again = await openPlan(p);
  check('7: once per session: not on a second visit', again && (await p.locator('.pfx.is-arriving').count()) === 0);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.pfx', { timeout: 60000 }).catch(() => {});
  check('7: not on a reload', (await p.locator('.pfx').count()) === 1 && (await p.locator('.pfx.is-arriving').count()) === 0);
  await p.context().close();

  p = await openPage({ reduced: true });
  await p.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(3200);
  const still = await openPlan(p);
  const moving = await p.evaluate(() => [...document.querySelectorAll('.pfx .pfa')].filter((el) => {
    const cs = getComputedStyle(el);
    return cs.opacity !== '1' || cs.animationName !== 'none';
  }).length);
  check('7: reduced motion: every part stands at once', still && moving === 0, `${moving} moving`);
  await p.context().close();
}

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ width: W, checks: results.length, failed: failed.length, errors: errors.length, firstErrors: errors.slice(0, 3) }));
process.exit(failed.length || errors.length ? 1 : 0);
