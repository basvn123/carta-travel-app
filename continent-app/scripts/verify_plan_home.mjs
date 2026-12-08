// K1 (reel tabs v2, checkpoint C): Plan home, checked in the DOM.
//
//   1  the question and the Style tab never meet; below 1024 px the question
//      starts under the tab (every language)
//   2  no text cut and no sideways scroll (every language)
//   3  quick starts: even columns, the discs on one line
//   4  the cover-flow: one sliver in focus; a tap and a swipe move it; a tap
//      on the open one opens that kind; the arrow opens all
//   5  the typed sheet: "Lis" recommends Lisbon; a pick, a month and a budget
//      become removable chips; the button names the place
//   6  location: the plate is there at once with no busy state; no ask of
//      the device unless location is already granted; a located town changes
//      the name without moving the question
//   7  the arrival runs once per session and never with reduced motion
//   8  every control is at least 44 by 44 px below 769 px
//   10 from 1024 px the photo stands right of the question, and the
//      cover-flow shares a row with the next trip (when there is one)
// (9, axe, belongs to scripts/verify_axe.mjs.)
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
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`[${W}] ${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `  (${extra})` : ''}`); };
const errors = [];
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});

/** A fresh traveller: `geo` is 'prompt' | 'never' (granted, no answer) | 'late' (granted, Ghent after 1.5 s). */
async function openPage({ lang = 'en', geo = 'prompt', reduced = false } = {}) {
  const c = await browser.newContext({
    viewport: { width: W, height: PHONE ? 844 : 900 }, serviceWorkers: 'block', hasTouch: PHONE, isMobile: PHONE,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(([lg, mode]) => {
    try {
      localStorage.setItem('continent.lang.v1', lg);
      localStorage.setItem('continent.homeSeen.v1', '1');
      localStorage.setItem('continent.mapGuideDismissed.v1', '1');
      localStorage.setItem('carta.fareNoticeSeen', '1');
    } catch { /* none */ }
    window.__geoCalls = 0;
    const state = mode === 'prompt' ? 'prompt' : 'granted';
    try {
      const real = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = (d) => (d && d.name === 'geolocation' ? Promise.resolve({ state, onchange: null }) : real(d));
    } catch { /* no Permissions API: the plate stays on the start */ }
    const get = (ok) => {
      window.__geoCalls += 1;
      if (mode === 'late') setTimeout(() => ok({ coords: { latitude: 51.054, longitude: 3.722, accuracy: 20 }, timestamp: Date.now() }), 1500);
    };
    try { Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { value: get, configurable: true }); } catch {
      try { Object.defineProperty(Geolocation.prototype, 'getCurrentPosition', { value: get, configurable: true }); } catch { /* left as is */ }
    }
  }, [lang, geo]);
  return p;
}
const toPlan = async (p) => {
  await p.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.pfx-go', { timeout: 90000 });
};
const shot = (p, name) => p.screenshot({ path: `${OUT}/${W}-${name}.png`, fullPage: true }).catch(() => {});

/** Geometry and cut text, read in the page. */
const measure = (p) => p.evaluate(() => {
  const rect = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
  const one = (sel) => { const el = document.querySelector(sel); return el ? rect(el) : null; };
  const cut = [];
  const TEXT = ['.pfx-loc-lab', '.pfx-loc-name', '.pfx-q', '.pfx-go .btn-label', '.pfx-line-txt', '.pfq-word', '.seg-word', '.seg-sub',
    '.pfx-next-name', '.pfx-next-facts', '.pfx-next-cd', '.pfh-row-name', '.pfh-row-meta', '.style-tab-word', '.kf-sub', '.kf .pfx-h'];
  const vw = document.documentElement.clientWidth;
  for (const sel of TEXT) {
    for (const el of document.querySelectorAll(`.pfx ${sel}`)) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const cs = getComputedStyle(el);
      const name = `${sel} "${(el.textContent || '').trim().slice(0, 24)}"`;
      if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) cut.push(`${name} ellipsis`);
      else if (el.clientWidth > 0 && cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) cut.push(`${name} clipped`);
      else if (r.left < -1 || r.right > vw + 1) cut.push(`${name} off screen`);
      const box = el.closest('button, a');
      if (box) { const b = box.getBoundingClientRect(); if (r.left < b.left - 1 || r.right > b.right + 1) cut.push(`${name} out of its control`); }
    }
  }
  // A sliver's name is written along it: it must fit the sliver both ways.
  for (const el of document.querySelectorAll('.kf-sl .kf-name')) {
    const r = el.getBoundingClientRect();
    const b = el.closest('.kf-sl').getBoundingClientRect();
    if (r.top < b.top - 1 || r.bottom > b.bottom + 1 || r.left < b.left - 1 || r.right > b.right + 1) cut.push(`.kf-name "${el.textContent}" out of its sliver`);
  }
  const small = [];
  for (const el of document.querySelectorAll('.pfx button, .pfx a[href], .pfx [role=radio]')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || el.closest('[aria-hidden=true], .sr-only')) continue;
    if (r.width < 44 || r.height < 44) small.push(`${(el.getAttribute('aria-label') || el.textContent || el.className).toString().trim().replace(/\s+/g, ' ').slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const cols = [...document.querySelectorAll('.pfq-item')].map((el) => el.getBoundingClientRect().width);
  const discs = [...document.querySelectorAll('.pfq-disc')].map((el) => el.getBoundingClientRect().top);
  return {
    q: one('.pfx-q'), tab: one('.style-tab'), photo: one('.pfx-photo'), kf: one('.kf'), next: one('.pfx-next'), face: one('.pfx-head .page-face'),
    cut, small, cols, discs,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    busy: document.querySelectorAll('.pfx [aria-busy="true"], .pfx .set-spin, .pfx .hs-skeleton').length,
    where: document.querySelector('.pfx-loc')?.getAttribute('data-where') || '',
    plate: (document.querySelector('.pfx-loc-name')?.textContent || '').trim(),
    tabSet: document.querySelector('.style-tab')?.classList.contains('is-set') || false,
    tabBg: document.querySelector('.style-tab') ? getComputedStyle(document.querySelector('.style-tab')).backgroundColor : '',
    // The owner's note 15 on checkpoint F: one floating capsule, whole, clear of the screen's edge.
    tabCap: (() => { const b = document.querySelector('.style-tab'); if (!b) return null; const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); const w = b.querySelector('.style-tab-word').getBoundingClientRect(); return { w: r.width, h: r.height, round: parseFloat(cs.borderTopLeftRadius) >= r.width / 2 && parseFloat(cs.borderBottomRightRadius) >= r.width / 2, shadow: cs.boxShadow !== 'none', fromEdge: document.documentElement.clientWidth - r.right, wordIn: w.left >= r.left && w.right <= r.right && w.top >= r.top && w.bottom <= r.bottom }; })(),
  };
});
const meets = (a, b) => Boolean(a && b) && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);

// ---- 1, 2, 3, 8, 10: every language ----
for (const lang of LANGS) {
  const p = await openPage({ lang });
  await toPlan(p);
  await p.waitForSelector('.kf-sl', { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(500);
  const m = await measure(p);
  if (lang === 'en' || lang === 'de') await shot(p, `home-${lang}`);
  check(`${lang} 1: the question and the Style tab do not meet`, Boolean(m.q && m.tab) && !meets(m.q, m.tab),
    m.q && m.tab ? `q top ${Math.round(m.q.top)}, tab ${Math.round(m.tab.top)} to ${Math.round(m.tab.bottom)}` : 'missing');
  if (!DESK) check(`${lang} 1: the question starts under the tab`, Boolean(m.q && m.tab) && m.q.top >= m.tab.bottom - 0.5, m.q && m.tab ? `${Math.round(m.q.top)} vs ${Math.round(m.tab.bottom)}` : '');
  if (!DESK && m.face) check(`${lang} 1: the tab does not touch the face`, !meets(m.tab, m.face), `face bottom ${Math.round(m.face.bottom)}, tab top ${Math.round(m.tab.top)}`);
  check(`${lang} 1: the Style button is one whole capsule with a shadow, 8 px or more from the screen's edge, its word inside, a 44 px target`,
    Boolean(m.tabCap) && m.tabCap.w >= 44 && m.tabCap.h >= 44 && m.tabCap.round && m.tabCap.shadow && m.tabCap.fromEdge >= 8 - 0.5 && m.tabCap.wordIn, JSON.stringify(m.tabCap));
  check(`${lang} 1: the tab is never white`, !/^rgba?\(255, 255, 255(, 1)?\)$/.test(m.tabBg) && m.tabBg !== '', m.tabBg);
  check(`${lang} 2: no text cut`, m.cut.length === 0, m.cut.slice(0, 5).join('; '));
  check(`${lang} 2: no sideways scroll`, m.overflow <= 1, `${m.overflow}px`);
  const even = m.cols.length >= 3 && Math.max(...m.cols) - Math.min(...m.cols) <= 1;
  const level = m.discs.length >= 3 && Math.max(...m.discs) - Math.min(...m.discs) <= 1;
  check(`${lang} 3: quick starts in even columns, discs on one line`, even && level, `${m.cols.map((x) => Math.round(x)).join('/')}`);
  if (PHONE) check(`${lang} 8: controls at least 44 by 44`, m.small.length === 0, m.small.slice(0, 5).join('; '));
  if (DESK) {
    check(`${lang} 10: the photo stands right of the question`, Boolean(m.photo && m.q) && m.photo.left >= m.q.right - 0.5, m.photo && m.q ? `${Math.round(m.photo.left)} vs ${Math.round(m.q.right)}` : '');
    if (m.next && m.kf) check(`${lang} 10: the cover-flow and the next trip share a row`, m.kf.top < m.next.bottom && m.next.top < m.kf.bottom);
  }
  await p.context().close();
}

// ---- 4: the cover-flow ----
{
  const p = await openPage();
  await toPlan(p);
  await p.waitForSelector('.kf-sl[aria-current="true"]', { timeout: 30000 }).catch(() => {});
  const cur = () => p.locator('.kf-sl[aria-current="true"]');
  const kind = async () => (await cur().first().getAttribute('data-kind').catch(() => '')) || '';
  // K1 note 14: from 1024 px eleven slivers span the row's full width; below it five.
  const drawn = W >= 1024 ? 11 : 5;
  check(`4: exactly one sliver in focus, ${drawn} drawn`, (await cur().count()) === 1 && (await p.locator('.kf-sl').count()) === drawn, `${await p.locator('.kf-sl').count()} drawn`);
  if (W >= 1024) {
    const span = await p.evaluate(() => {
      const row = document.querySelector('.kf-row').getBoundingClientRect();
      const s = [...document.querySelectorAll('.kf-sl')].map((e) => e.getBoundingClientRect());
      const open = document.querySelector('.kf-sl[aria-current="true"]').getBoundingClientRect();
      return { fill: (s[s.length - 1].right - s[0].left) / row.width, thin: Math.min(...s.map((r) => r.width)), openW: open.width, openH: open.height };
    });
    check('4: the row fills its width, the open sliver large, no sliver under 44 px', span.fill > 0.97 && span.thin >= 44 && span.openW >= 200 && span.openH >= 280, JSON.stringify(span));
  }
  const first = await kind();
  await p.locator('.kf-sl:not([aria-current])').last().click();
  await p.waitForTimeout(700);
  const second = await kind();
  check('4: a tap on another sliver brings it into focus', Boolean(second) && second !== first && (await cur().count()) === 1, `${first} to ${second}`);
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
  await p.waitForTimeout(700);
  const third = await kind();
  check('4: a swipe moves the focus and opens nothing', Boolean(third) && third !== second && (await p.locator('.pfx').count()) === 1, `${second} to ${third}`);
  await p.locator('.kf-sl[aria-current="true"]').focus();
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(500);
  const fourth = await kind();
  check('4: the arrow key moves the focus, one tab stop', fourth !== third && (await p.locator('.kf-sl[tabindex="0"]').count()) === 1);
  await cur().first().click();
  await p.waitForSelector('.pf.is-carta, .pf-carta', { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(600);
  await shot(p, 'kind-open');
  check('4: a tap on the open sliver opens that kind', (await p.locator('.pf.is-carta, .pf-carta').count()) > 0 && (await p.locator('.pfx').count()) === 0, fourth);
  await toPlan(p);
  await p.waitForSelector('.kf-all', { timeout: 30000 }).catch(() => {});
  await p.locator('.kf-all').click();
  await p.waitForSelector('.pf.is-carta, .pf-carta', { timeout: 20000 }).catch(() => {});
  check('4: the arrow opens every ready-made trip', (await p.locator('.pf.is-carta, .pf-carta').count()) > 0);
  await p.context().close();
}

// ---- 5: the typed sheet ----
{
  const p = await openPage();
  await toPlan(p);
  await p.locator('.pfx-line').click();
  await p.waitForSelector('#pf-type-field', { timeout: 15000 }).catch(() => {});
  await p.locator('#pf-type-field').fill('Lis');
  const rec = p.locator('.tsh-rec').filter({ hasText: 'Lisbon' });
  await rec.first().waitFor({ timeout: 20000 }).catch(() => {});
  await shot(p, 'sheet-typing');
  check('5: typing "Lis" recommends Lisbon', (await rec.count()) >= 1, `${await p.locator('.tsh-rec').count()} rows`);
  await rec.first().click().catch(() => {});
  check('5: the pick is a removable chip', (await p.locator('.tsh-tok[data-tok="place"]').count()) === 1);
  await p.locator('section[aria-labelledby="tsh-when"] .ui-chip').first().click();
  await p.locator('section[aria-labelledby="tsh-budget"] .ui-chip').nth(1).click();
  check('5: a month and a budget add chips', (await p.locator('.tsh-tok[data-tok="month"]').count()) === 1 && (await p.locator('.tsh-tok[data-tok="budget"]').count()) === 1);
  const label = ((await p.locator('.tsh-go').innerText().catch(() => '')) || '').trim();
  check('5: the button says what happens next', /Lisbon/.test(label), label);
  const sheetWhite = await p.evaluate(() => getComputedStyle(document.querySelector('.fsheet.tsh')).backgroundColor);
  check('5: the sheet is not plain white', !/^rgba?\(255, 255, 255(, 1)?\)$/.test(sheetWhite), sheetWhite);
  await shot(p, 'sheet-understood');
  await p.locator('.tsh-tok[data-tok="budget"]').click();
  check('5: removing a chip removes it', (await p.locator('.tsh-tok[data-tok="budget"]').count()) === 0 && (await p.locator('.tsh-tok').count()) === 2);
  await p.locator('#pf-type-field').fill('in May');
  await p.waitForTimeout(900);
  check('5: typed words are shown as chips too', (await p.locator('.tsh-tok.is-typed').count()) >= 1, `${await p.locator('.tsh-tok.is-typed').count()}`);
  await p.locator('.tsh-go').click();
  let left = false;
  for (let i = 0; i < 40 && !left; i++) { await p.waitForTimeout(250); left = (await p.locator('.pfx-go').count()) === 0; }
  check('5: the button starts the trip', left);
  await p.context().close();
}

// ---- 6: location ----
{
  let p = await openPage({ geo: 'never' });
  await p.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.pfx', { timeout: 90000 });
  let m = await measure(p);
  check('6: the plate is there with the page, no busy state', m.plate.length > 0 && m.busy === 0, `"${m.plate}" (${m.where})`);
  await p.waitForTimeout(1500);
  m = await measure(p);
  check('6: granted but silent: still no busy state', m.busy === 0 && m.plate.length > 0 && (await p.evaluate(() => window.__geoCalls)) === 1, `${await p.evaluate(() => window.__geoCalls)} ask`);
  check('6: with no start the plate asks for one', m.where !== 'none' || m.plate === 'Set your start', `${m.where}: "${m.plate}"`);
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
  for (let i = 0; i < 40 && after.where !== 'here'; i++) { await p.waitForTimeout(250); after = await measure(p); }
  await shot(p, 'located');
  check('6: a located town names the plate', after.where === 'here' && after.plate.length > 0 && after.plate !== before.plate, `"${before.plate}" to "${after.plate}"`);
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
  const opened = await openPlan(p);
  const first = opened && (await p.locator('.pfx.is-arriving').count()) === 1;
  check('7: the arrival runs when Plan is opened', first, opened ? '' : 'no link to Plan found');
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

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ width: W, checks: results.length, failed: failed.length, errors: errors.length, firstErrors: errors.slice(0, 3) }));
process.exit(failed.length || errors.length ? 1 : 0);
