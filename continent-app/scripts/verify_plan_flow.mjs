// K1 (reel tabs v2, checkpoint D1): the Plan question flow, checked in the DOM.
// A family with nothing booked walks from Plan home through the basics, takes
// "Fine-tune first" at the fork and walks on until the trips.
//
// On every question:
//   1  the title and the Style tab never meet
//   2  the content starts at most 24 px under the title block
//   3  the back disc is the left-most control of the head, the cross the right-most
//   4  below 769 px every control is at least 44 by 44 px
//   5  exactly one main button, at most one quiet one
//   7  none of the old parts (.pf-show-now, .pf-bar, the style pill, .pf-marks,
//      .pf-fold) and, below 1024 px, no dock
//   13 no sideways scroll, the button's words are not cut
// Once:
//   6  the fork: the last basic says "Show my trips" with "Fine-tune first"
//      under it; a fine-tune question says "Next: ..." with "Show my trips";
//      the count reads "Basics" then "Fine-tune" and restarts at 1
//   8  the cross lands on Plan home with the toast; "Continue" returns to the
//      same question; below 1024 px so does the + after a reload
//   3b the chosen row has one edge (no shadow ring under its outline), the
//      foot no hairline above it
//   10 the booking sheet's loud pill: rest, busy circle, ink "Try again"
//   11 reduced motion: nothing on a question animates
//   12 one haptic for one tap on an answer and on the step button (phone)
// With --ontrip, instead of the walk above:
//   15 a trip under way ("Add my trip as it is") reaches the Create step as a
//      question (head, count, no Style tab, no dock, one pill), with every
//      control of the older page in the picture's order, "Change" to When and
//      back, and the pill's busy circle and tick (verify after K1 session 3)
// Elsewhere: 9 the held style (verify_plan_rethink.mjs), 14 axe
// (verify_axe.mjs --only plan-home,plan-q-booked,...).
//
// Build (fast build) and serve it with the data, then
//   node scripts/serve_static.mjs ../.fastbuild public 5872
//   node scripts/verify_plan_flow.mjs <shotdir> [width] [base] [lang]
// Prints one JSON line and exits 1 on a failed check. Screenshots go to the
// shot folder (the run folder), never into the repo.
import fs from 'node:fs';
import { chromium } from 'playwright';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const OUT = args[0] || 'scripts/shots/plan-flow';
const W = Number(args[1] || 390);
const BASE = args[2] || 'http://localhost:5872';
const LANG = args[3] || 'en';
const PHONE = W < 769;
const DOCK = W < 1024;
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`[${W} ${LANG}] ${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `  (${extra})` : ''}`); };
const errors = [];
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const ctx = await browser.newContext({ viewport: { width: W, height: PHONE ? 844 : 900 }, serviceWorkers: 'block', hasTouch: PHONE, isMobile: PHONE });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript((lg) => {
  // 12: count what reaches the vibration motor (lib/haptics.js on a touch).
  window.__vib = 0;
  try { navigator.vibrate = () => { window.__vib += 1; return true; }; } catch { /* none */ }
  try {
    if (!sessionStorage.getItem('vpf.seeded')) {
      localStorage.setItem('continent.lang.v1', lg);
      localStorage.setItem('continent.homeSeen.v1', '1');
      localStorage.setItem('continent.mapGuideDismissed.v1', '1');
      localStorage.setItem('carta.fareNoticeSeen', '1');
      sessionStorage.setItem('vpf.seeded', '1');
    }
  } catch { /* none */ }
}, LANG);

const Q = '.pf-step.pf-q';
const titleOf = () => page.locator(`${Q} > .pf-title`).first().innerText().catch(() => '');

/** Everything measured on the question on screen. */
const measure = (pg = page) => pg.evaluate(({ phone, dock }) => {
  const q = document.querySelector('.pf-step.pf-q');
  if (!q) return null;
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const seen = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const title = q.querySelector(':scope > .pf-title');
  const tab = q.querySelector(':scope > .style-tab');
  const tb = box(title);
  const meets = tab ? (() => { const a = tb; const b = box(tab); return !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t); })() : false;
  // The first content under the title block (the held strip belongs to the block).
  let first = title.nextElementSibling;
  let blockBottom = tb.b;
  while (first && (first.classList.contains('pf-held') || !seen(first))) { if (seen(first)) blockBottom = box(first).b; first = first.nextElementSibling; }
  const gap = first && !first.classList.contains('pf-foot') ? box(first).t - blockBottom : 0;
  const head = [...q.querySelectorAll(':scope > .pf-head button')].filter(seen);
  const back = q.querySelector('.pf-head-back');
  const close = q.querySelector('.pf-head-close');
  const pill = q.querySelector('.pf-settings-pill');
  const lefts = head.map((b) => box(b).l);
  const rights = [...head, ...(pill ? [pill] : [])].map((b) => box(b).r);
  const controls = [...q.querySelectorAll('button, a[href], select, input:not([type="hidden"]):not([hidden]), textarea, [role="switch"]')].filter(seen);
  const small = !phone ? [] : controls.filter((el) => {
    // A native control inside a label or a stepper takes its holder's box.
    const r = el.getBoundingClientRect();
    return r.width < 43.5 || r.height < 43.5;
  }).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
  const main = [...q.querySelectorAll('[data-foot="main"]')].filter(seen);
  const quiet = [...q.querySelectorAll('[data-foot="quiet"]')].filter(seen);
  const old = ['.pf-show-now', '.pf-bar', '.pf-stylebar.is-pill', '.pf-marks', '.pf-fold'].filter((s) => document.querySelector(s));
  const nav = document.querySelector('.bottom-nav');
  const label = main[0]?.querySelector('.btn-label');
  // 3b: a chosen row has one edge (its outline), no ring of shadow under it;
  // the foot stands on the ground with no hairline above it.
  const on = q.querySelector('.ui-crows:not(.pf-who-discs):not(.pf-when-tiles) > .ui-crow.is-on');
  const foot = q.querySelector(':scope > .pf-foot');
  // Judgement plan A2: the typed budget is one big figure, at the euro sign's size (a touch phone too).
  const bIn = q.querySelector('.pf-budget-input'); const bCur = q.querySelector('.pf-budget-cur');
  const budget = bIn && bCur ? [getComputedStyle(bIn).fontSize, getComputedStyle(bCur).fontSize] : null;
  return {
    budget,
    step: q.getAttribute('data-step'),
    group: q.getAttribute('data-group'),
    count: q.querySelector('.pf-count')?.textContent || '',
    meets,
    hasTab: Boolean(tab),
    gap: Math.round(gap),
    backLeft: back ? box(back).l <= Math.min(...lefts) + 0.5 : false,
    closeRight: close ? box(close).r >= Math.max(...rights) - 0.5 : false,
    small,
    mains: main.length,
    quiets: quiet.length,
    mainText: main[0]?.textContent.trim() || '',
    mainOff: main[0]?.disabled || false,
    quietText: quiet[0]?.textContent.trim() || '',
    old,
    dockShown: dock && nav ? seen(nav) : false,
    sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    cut: label ? label.scrollWidth > label.clientWidth + 1 : false,
    onShadow: on ? getComputedStyle(on).boxShadow : 'none',
    footEdge: foot ? parseFloat(getComputedStyle(foot).borderTopWidth) || 0 : 0,
  };
}, { phone: PHONE, dock: DOCK });

/** Give the question an answer so its button wakes. */
async function answer(m) {
  if (m.step === 'who') await page.locator(`${Q} .pf-who-discs .ui-crow`).nth(3).click().catch(() => {});
  const off = async () => page.locator(`${Q} [data-foot="main"]`).first().isDisabled().catch(() => false);
  if (!(await off())) return true;
  for (const sel of await page.locator(`${Q} select`).all()) await sel.selectOption({ index: 3 }).catch(() => {});
  if (!(await off())) return true;
  const rows = page.locator(`${Q} .ui-crow:not([aria-checked="true"]):not(:disabled)`);
  if (await rows.count()) await rows.first().click().catch(() => {});
  if (!(await off())) return true;
  for (const sel of ['.ui-tile', '.pf-like', '.ui-chip', '.seg button']) {
    const el = page.locator(`${Q} ${sel}`).first();
    if (await el.count()) await el.click().catch(() => {});
    if (!(await off())) return true;
  }
  return !(await off());
}

/** Close the browser, print the one JSON line and exit (1 on a failed check). */
async function finish() {
  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({ width: W, lang: LANG, checks: results.length, failed: failed.map((r) => r.name) }));
  process.exit(failed.length ? 1 : 0);
}

// 15 (--ontrip): "On a trip: create" (checkpoint D1). A trip under way is
// seeded through a shared-trip link that started two days ago (as
// verify_day_autoplan); Plan home's Start, "On a trip now", "Add my trip as
// it is", the questions to Where now and Until when, then the Create step:
// a question in the flow's dress with every control of the older page.
if (process.argv.includes('--ontrip')) {
  const octx = await browser.newContext({ viewport: { width: W, height: PHONE ? 844 : 900 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: PHONE, isMobile: PHONE });
  const p = await octx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript((lg) => {
    for (const k of ['continent.guestMode.v1', 'continent.mapGuideDismissed.v1', 'continent.homeSeen.v1', 'carta.fareNoticeSeen', 'carta.welcomeSeen', 'carta.welcomeSeen.v1']) localStorage.setItem(k, '1');
    localStorage.setItem('continent.lang.v1', lg);
  }, LANG);
  const iso = (d) => d.toISOString().slice(0, 10);
  const start = new Date(); start.setDate(start.getDate() - 2);
  const draft = {
    tripStart: iso(start),
    stops: [{ destinationId: 'LIS', nights: 3, activities: [] }, { destinationId: 'OPO', nights: 3, activities: [] }],
    groupSize: 2, transportPref: 'public', pace: 'balanced', baggage: 'small', label: 'Portugal',
  };
  const step = () => p.locator(Q).first().getAttribute('data-step').catch(() => '');
  const goMain = async () => {
    const go = p.locator(`${Q} [data-foot="main"]`).filter({ visible: true }).first();
    if (await go.isDisabled().catch(() => true)) {
      const rows = p.locator(`${Q} .ui-crow:not([aria-checked="true"]):not(:disabled)`);
      if (await rows.count()) await rows.first().click().catch(() => {});
      for (const sel of ['.ui-tile', '.pf-like', '.ui-chip', '.seg button']) {
        if (!(await go.isDisabled().catch(() => true))) break;
        const el = p.locator(`${Q} ${sel}`).first();
        if (await el.count()) await el.click().catch(() => {});
      }
    }
    if (await go.isDisabled().catch(() => true)) return false;
    await go.click();
    return true;
  };
  /** Walk on from the question on screen to the Create step, answering Where now and Until when. */
  const toCreate = async () => {
    for (let i = 0; i < 14; i += 1) {
      await p.waitForTimeout(800);
      const s = await step();
      if (s === 'create') return true;
      if (s === 'nowWhere') {
        await p.locator('.pf-from input').first().fill('Lisbon');
        await p.waitForTimeout(1200);
        await p.locator('.pf-from [role=option], .pf-from li button, .pf-from button').filter({ hasText: /Lisbo/ }).first().click({ timeout: 10000 }).catch(() => {});
        // The last open faults, item 8 (final-ontrip-comp-s5.png): the rows' icons stand on
        // round discs, the chosen town's filled, and the button names the next question.
        await p.waitForTimeout(500);
        const now = await p.evaluate(() => {
          const icons = [...document.querySelectorAll('.pf-q[data-step="nowWhere"] .from-row-icon')].map((i) => {
            const r = i.getBoundingClientRect(); const c = getComputedStyle(i);
            return { w: Math.round(r.width), h: Math.round(r.height), round: parseFloat(c.borderRadius) >= r.width / 2, bg: c.backgroundColor };
          });
          const on = document.querySelector('.pf-q[data-step="nowWhere"] .from-row.is-on .from-row-icon');
          const go = [...document.querySelectorAll('.pf-q[data-step="nowWhere"] [data-foot="main"]')].find((b) => b.getClientRects().length);
          return { icons, onBg: on ? getComputedStyle(on).backgroundColor : '', go: go ? go.innerText.replace(/\s+/g, ' ').trim() : '' };
        });
        check('on a trip, where: each row icon on a round disc, the chosen one filled',
          now.icons.length > 0 && now.icons.every((i) => i.w >= 40 && i.w === i.h && i.round && !/rgba\(0, 0, 0, 0\)|transparent/.test(i.bg)) && now.onBg !== '' && now.onBg !== now.icons.find((i) => i.bg !== now.onBg)?.bg,
          JSON.stringify(now).slice(0, 300));
        check('on a trip, where: the button reads "Next: Until when"', LANG !== 'en' || now.go === 'Next: Until when', now.go);
        await p.screenshot({ path: `${OUT}/ontrip-where-${W}-${LANG}.png` });
      } else if (s === 'nowUntil') {
        const home = new Date(); home.setDate(home.getDate() + 6);
        await p.locator('.pf-until button:not([disabled])').filter({ hasText: new RegExp(`^\\s*${home.getDate()}\\s*$`) }).first().click().catch(() => {});
      }
      await p.waitForTimeout(300);
      if (!(await goMain())) return false;
    }
    return (await step()) === 'create';
  };
  try {
    await p.goto(`${BASE}/?o=CRL#trip=0.${Buffer.from(JSON.stringify(draft)).toString('base64url')}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await p.locator('.pf-open, button').filter({ hasText: /Open trip|Reis openen|Reise öffnen|Ouvrir|Abrir|Apri/i }).first().click({ timeout: 120000 });
    await p.locator('.tpg-reel').waitFor({ timeout: 120000 });
    await p.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    // With a trip open, Plan opens on it: its back arrow leads to Plan home.
    for (let i = 0; i < 3; i += 1) {
      await p.waitForTimeout(3000);
      if (await p.locator('.pfx-go').first().isVisible().catch(() => false)) break;
      await p.locator('.tpg-reel button, .tpage-bar button').filter({ visible: true }).first().click().catch(() => {});
    }
    await p.locator('.pfx-go').first().click({ timeout: 60000 });
    await p.locator('.pf-kind-sheet .ui-crow').nth(1).click({ timeout: 20000 });
    await p.locator('.pf-kind-sheet .pf-foot button').first().click();
    await p.locator('.pf-kind-sheet.is-now .ui-crow').nth(1).click({ timeout: 10000 });
    await p.locator('.pf-kind-sheet.is-now .pf-foot button').first().click();
    const reached = await toCreate();
    check('on a trip: the run reaches the Create step', reached, await step());
    if (reached) {
      await p.waitForTimeout(700);
      const m = await measure(p);
      const tt = (await p.locator(`${Q} > .pf-title`).first().innerText()).replace(/\s+/g, ' ').trim();
      if (LANG === 'en') check('create: the question "Give your trip a name."', tt === 'Give your trip a name.', tt);
      check('create: a question step (.pf-step.pf-q.pf-create)', (await p.locator(`${Q}.pf-create[data-step="create"]`).count()) === 1);
      check('create: back left-most, cross right-most', m.backLeft && m.closeRight);
      check('create: the count is the last of the run, on its dashes', /(\d+)\D+\1$/.test(m.count) && m.group === 'now'
        && (await p.locator(`${Q} .pf-dash`).count()) === Number((m.count.match(/(\d+)$/) || [])[1]), m.count);
      check('create: no Style tab on a trip under way', !m.hasTab);
      if (PHONE) check('create: 44 px targets', m.small.length === 0, m.small.slice(0, 4).join('; '));
      check('create: one loud pill, no quiet line', m.mains === 1 && m.quiets === 0, `${m.mains}/${m.quiets}`);
      if (LANG === 'en') check('create: the pill says "Create trip"', m.mainText === 'Create trip', m.mainText);
      check('create: no old parts, no dock', m.old.length === 0 && !m.dockShown && (await p.locator('.pf-create-head, .pf-cover-pill, .pf-dates-row').count()) === 0, [...m.old, m.dockShown ? 'dock' : ''].filter(Boolean).join(' '));
      check('create: no sideways scroll, button words whole', !m.sideways && !m.cut);
      // Every control of the older page, in the picture's order.
      const parts = await p.evaluate((q) => {
        const s = document.querySelector(q);
        const top = (sel) => { const el = s.querySelector(sel); return el ? el.getBoundingClientRect().top : null; };
        const covers = s.querySelector('.pf-covers');
        const cb = covers?.getBoundingClientRect();
        const inView = covers ? [...covers.querySelectorAll('[role="radio"]')].filter((r) => { const b = r.getBoundingClientRect(); return b.left >= cb.left - 1 && b.right <= cb.right + 1; }).length : 0;
        return {
          name: top('#pf-trip-name'), covers: top('.pf-covers'), card: top('.pf-create-card'), vis: top('.pf-vis-seg'), foot: top(':scope > .pf-foot'),
          radios: covers ? covers.querySelectorAll('[role="radio"]').length : 0, inView,
          visRadios: s.querySelectorAll('.pf-vis-seg [role="radio"]').length,
          dates: Boolean(s.querySelector('.pf-dates-line')), buddies: s.querySelector('.pf-buddies-line')?.getAttribute('aria-expanded'),
        };
      }, Q);
      check('create: name, covers, the dates and buddies card, who can see it, then the pill', [parts.name, parts.covers, parts.card, parts.vis, parts.foot].every((v, i, a) => v != null && (i === 0 || v > a[i - 1])), JSON.stringify(parts));
      check('create: covers are radios, three in view', parts.radios >= 3 && parts.inView === 3, `${parts.radios} radios, ${parts.inView} in view`);
      check('create: who can see it has three answers', parts.visRadios === 3);
      // The trip's own place first (it was a harbour, the Eiffel Tower and a castle for Lisbon).
      const firstCover = await p.locator(`${Q} .pf-covers [role="radio"]`).first().getAttribute('aria-label');
      check('create: the first cover is the place you are in', firstCover === 'Lisbon', String(firstCover));
      // "Change" opens When, as each date cell did; the walk comes back to Create.
      await p.locator(`${Q} .pf-dates-line`).click();
      await p.waitForTimeout(600);
      const at = await step();
      check('create: "Change" on the dates opens When', at === 'when', at);
      check('create: from When the walk comes back to Create', await toCreate(), await step());
      // Fill it in as a traveller would.
      await p.locator('#pf-trip-name').fill('Lisbon, as it is');
      const cover = p.locator(`${Q} .pf-covers [role="radio"]`).first();
      await cover.click();
      check('create: a cover tap picks it', (await cover.getAttribute('aria-checked')) === 'true');
      await p.locator(`${Q} .pf-buddies-line`).click();
      check('create: the buddies row opens the names', (await p.locator(`${Q} .pf-buddies-line`).getAttribute('aria-expanded')) === 'true');
      const addBtn = p.locator(`${Q} .pf-buddy-add .btn`);
      check('create: Add waits for a name', await addBtn.isDisabled());
      await p.locator(`${Q} .pf-buddy-add input`).fill('Lena');
      await p.locator(`${Q} .pf-buddy-add input`).press('Enter');
      check('create: Enter adds the name, it shows on the row with a Remove', /Lena/.test(await p.locator(`${Q} .pf-buddies-line`).innerText()) && (await p.locator(`${Q} .pf-buddy-list .icon-btn, ${Q} .pf-buddy-list button`).count()) === 1);
      await p.locator(`${Q} .pf-buddies-line`).click();
      await p.locator(`${Q} .pf-vis-seg [role="radio"]`).nth(1).click();
      check('create: a tap on Friends picks it', (await p.locator(`${Q} .pf-vis-seg [role="radio"]`).nth(1).getAttribute('aria-checked')) === 'true');
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.waitForTimeout(400);
      await p.screenshot({ path: `${OUT}/ontrip-create-${W}-${LANG}.png` });
      // The pill's states: a circle while the trip is stored, then the tick
      // and the trip opens. ("Try again" needs a store that throws: not here.)
      await p.evaluate((q) => {
        window.__pill = [];
        const b = document.querySelector(`${q} [data-foot="main"]`);
        new MutationObserver(() => window.__pill.push({ cls: b.className, busy: b.getAttribute('aria-busy') })).observe(b, { attributes: true });
      }, Q);
      await p.locator(`${Q} [data-foot="main"]`).click();
      const left = await p.waitForFunction(() => !document.querySelector('.pf-step.pf-q.pf-create') || /is-done/.test(document.querySelector('.pf-step.pf-q.pf-create [data-foot="main"]')?.className || ''), null, { timeout: 30000 }).then(() => true).catch(() => false);
      const log = await p.evaluate(() => window.__pill);
      check('create: the pill is a busy circle while the trip is stored', log.some((x) => /is-loading/.test(x.cls) && x.busy === 'true'), log.map((x) => x.cls.replace(/btn /, '')).join(' > '));
      check('create: then the tick, or the trip opens', left && (log.some((x) => /is-done/.test(x.cls)) || !(await p.locator(`${Q}.pf-create`).isVisible().catch(() => false))));
      await p.waitForTimeout(1500);
      const kept = await p.evaluate(() => localStorage.getItem('carta.plannerDraft.v1') || '');
      check('create: the name, buddies and who can see it are stored', kept.includes('Lisbon, as it is') && kept.includes('"Lena"') && kept.includes('"friends"'));
    }
  } catch (e) {
    check('on a trip: the walk ran', false, e.message.split('\n')[0]);
    await p.screenshot({ path: `${OUT}/ontrip-${W}-error.png` }).catch(() => {});
  }
  await octx.close();
  await finish();
}

await page.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.pfx-go', { timeout: 120000 });
await page.locator('.pfx-go').first().click();
await page.waitForSelector(Q, { timeout: 60000 });

const seen = [];
let crossed = false;
let landed = false;
for (let i = 0; i < 30; i += 1) {
  await page.waitForTimeout(700);
  const m = await measure();
  if (!m) { landed = true; break; }
  const tt = (await titleOf()).replace(/\s+/g, ' ').trim();
  seen.push(m);
  await page.screenshot({ path: `${OUT}/flow-${W}-${LANG}-${String(i + 1).padStart(2, '0')}-${m.step.replace(':', '_')}.png` });
  check(`${m.step}: title and Style tab apart`, m.hasTab && !m.meets);
  check(`${m.step}: content right under the title`, m.gap <= 24, `${m.gap}px`);
  check(`${m.step}: back left-most, cross right-most`, m.backLeft && m.closeRight);
  if (PHONE) check(`${m.step}: 44 px targets`, m.small.length === 0, m.small.slice(0, 4).join('; '));
  check(`${m.step}: one main button, at most one quiet`, m.mains === 1 && m.quiets <= 1, `${m.mains}/${m.quiets}`);
  check(`${m.step}: no old parts, no dock`, m.old.length === 0 && !m.dockShown, [...m.old, m.dockShown ? 'dock' : ''].filter(Boolean).join(' '));
  check(`${m.step}: no sideways scroll, button words whole`, !m.sideways && !m.cut);

  // 8: the cross and Continue, once, on the second question.
  if (!crossed && i === 1) {
    crossed = true;
    await page.locator(`${Q} .pf-head-close`).click();
    const home = await page.waitForSelector('.pfx-go', { timeout: 20000 }).then(() => true).catch(() => false);
    const toast = await page.locator('.pf-kept').count();
    check('the cross lands on Plan home with the toast', home && toast === 1);
    await page.locator('.pf-kept-go').click().catch(() => {});
    await page.waitForSelector(Q, { timeout: 20000 }).catch(() => {});
    check('"Continue" returns to the same question', (await titleOf()).replace(/\s+/g, ' ').trim() === tt, tt);
    if (DOCK) {
      await page.locator(`${Q} .pf-head-close`).click().catch(() => {});
      await page.waitForSelector('.pfx-go', { timeout: 20000 }).catch(() => {});
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.pfx-go', { timeout: 120000 }).catch(() => {});
      check('after a reload the run is still paused on Plan home', (await page.locator(Q).count()) === 0);
      await page.locator('.bottom-nav-plus').first().click().catch(() => {});
      await page.waitForSelector(Q, { timeout: 20000 }).catch(() => {});
      check('the + returns to the same question after a reload', (await titleOf()).replace(/\s+/g, ' ').trim() === tt, tt);
    }
  }

  if (!(await answer(m))) { check(`${m.step}: an answer wakes the button`, false, 'stuck'); break; }
  const after = await measure();
  if (m.step === 'g:budget') check(`${m.step}: the typed amount is one big figure, at the euro sign's size`, Boolean(m.budget) && m.budget[0] === m.budget[1], (m.budget || ['none']).join(' vs '));
  check(`${m.step}: the chosen row has one edge, the foot no hairline`, after ? after.onShadow === 'none' && after.footEdge === 0 : true, after ? `${after.onShadow} / ${after.footEdge}px` : '');
  // 6: at the fork take "Fine-tune first"; everywhere else the main button.
  const fork = after && after.group === 'basics' && after.quiets === 1;
  if (fork) seen.push({ ...after, fork: true });
  await page.locator(`${Q} [data-foot="${fork ? 'quiet' : 'main'}"]`).first().click();
  const moved = await page.waitForFunction((prev) => {
    const q = document.querySelector('.pf-step.pf-q');
    return !q || q.getAttribute('data-step') !== prev;
  }, m.step, { timeout: 60000 }).then(() => true).catch(() => false);
  if (!moved) { check(`${m.step}: the button moves on`, false); break; }
}

// 10 and the pill's states: the booking sheet's loud pill is the one that
// waits on a real promise (the file read). A file of the wrong type fails at
// once (ink "Try again", no red); a picture goes busy (the circle) before
// the read ends. "Done" needs the parse-booking function: not checked here.
{
  // A fresh visitor: the walk above made a trip, so its Plan opens on that.
  // Reduced motion, so a box is measured at its end and not mid-transition;
  // haptics switched on by hand, since reduced motion turns the default off.
  const bctx = await browser.newContext({ viewport: { width: W, height: PHONE ? 844 : 900 }, serviceWorkers: 'block', hasTouch: PHONE, isMobile: PHONE, reducedMotion: 'reduce' });
  const page = await bctx.newPage();
  await page.addInitScript((lg) => {
    window.__vib = 0;
    try { navigator.vibrate = () => { window.__vib += 1; return true; }; } catch { /* none */ }
    localStorage.setItem('continent.lang.v1', lg); localStorage.setItem('continent.homeSeen.v1', '1'); localStorage.setItem('continent.mapGuideDismissed.v1', '1'); localStorage.setItem('carta.fareNoticeSeen', '1');
    localStorage.setItem('carta.haptics.v1', 'on');
  }, LANG);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.pfx-go', { timeout: 120000 });
  await page.locator('.pfx-go').first().click();
  await page.waitForSelector(`${Q}[data-step="booked"], ${Q}`, { timeout: 60000 });
  // 12: one haptic for one tap, on an answer and on the step's button (a touch screen).
  if (PHONE) {
    const vib = () => page.evaluate(() => window.__vib);
    const v0 = await vib();
    await page.locator(`${Q} .ui-crows:not(.pf-who-discs) > .ui-crow`).nth(1).tap();
    await page.waitForTimeout(200);
    check('one haptic for one tap on an answer', (await vib()) - v0 === 1, `${(await vib()) - v0}`);
    const v1 = await vib();
    await page.locator(`${Q} [data-foot="main"]`).first().tap();
    await page.waitForTimeout(400);
    check('one haptic for one tap on the step button', (await vib()) - v1 === 1, `${(await vib()) - v1}`);
    await page.locator(`${Q} .pf-head-back`).first().tap().catch(() => {});
    await page.waitForSelector(`${Q}[data-step="booked"]`, { timeout: 10000 }).catch(() => {});
  }
  const row = page.locator(`${Q} .pf-book-row`).first();
  if (!(await row.count())) check('the booking row on the first question', false, await page.locator(Q).first().getAttribute('data-step'));
  else {
    await row.click();
    await page.waitForSelector('.pf-book-sheet .btn-go', { timeout: 10000 });
    const pill = () => page.evaluate(() => {
      const b = document.querySelector('.pf-book-sheet .btn-go');
      const r = b.getBoundingClientRect();
      const ic = b.querySelector('.btn-icon');
      return { cls: b.className, w: Math.round(r.width), h: Math.round(r.height), bg: getComputedStyle(b).backgroundColor, ink: getComputedStyle(document.body).color, disc: ic ? getComputedStyle(ic).backgroundColor : '', text: b.textContent.trim(), name: b.querySelector('.btn-label')?.textContent || '' };
    });
    const rest = await pill();
    check('the pill at rest: terracotta, a disc at its end', /btn-go/.test(rest.cls) && !/is-/.test(rest.cls) && rest.disc !== '' && rest.w > rest.h * 2, `${rest.w}x${rest.h} ${rest.bg}`);
    // Record every class the pill wears from here, so a short busy is not missed.
    await page.evaluate(() => {
      window.__pill = [];
      const b = document.querySelector('.pf-book-sheet .btn-go');
      new MutationObserver(() => { const r = b.getBoundingClientRect(); window.__pill.push({ cls: b.className, w: Math.round(r.width), h: Math.round(r.height), busy: b.getAttribute('aria-busy') }); }).observe(b, { attributes: true });
    });
    const input = page.locator(`${Q} input[type="file"]`).first();
    await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a booking') });
    await page.waitForSelector('.pf-book-sheet .btn-go.is-failed', { timeout: 10000 }).catch(() => {});
    const failed = await pill();
    check('a failed read: the pill is ink and says so', /is-failed/.test(failed.cls) && failed.bg === failed.ink && failed.disc !== failed.bg && (LANG !== 'en' || failed.text === 'Try again'), `${failed.text} ${failed.bg}`);
    // A real picture: the pill goes busy (a circle with a spinner and its name kept) while it is read.
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await input.setInputFiles({ name: 'booking.png', mimeType: 'image/png', buffer: png });
    await page.waitForFunction(() => window.__pill.some((x) => /is-loading/.test(x.cls)), null, { timeout: 15000 }).catch(() => {});
    const busy = (await page.evaluate(() => window.__pill)).find((x) => /is-loading/.test(x.cls));
    check('while the file is read the pill is a busy circle', Boolean(busy) && busy.busy === 'true' && Math.abs(busy.w - busy.h) <= 1, busy ? `${busy.w}x${busy.h}` : 'never busy');
    await page.waitForFunction(() => !/is-loading/.test(document.querySelector('.pf-book-sheet .btn-go')?.className || ''), null, { timeout: 30000 }).catch(() => {});
    const end = await pill();
    check('after the read the pill shows how it ended', /is-failed|is-done/.test(end.cls) || !(await page.locator('.pf-book-sheet').count()), end.cls);
  }
  await bctx.close();
}

// 11: reduced motion shows the end state at once.
{
  const rctx = await browser.newContext({ viewport: { width: W, height: PHONE ? 844 : 900 }, serviceWorkers: 'block', hasTouch: PHONE, isMobile: PHONE, reducedMotion: 'reduce' });
  const rp = await rctx.newPage();
  await rp.addInitScript((lg) => { localStorage.setItem('continent.lang.v1', lg); localStorage.setItem('continent.homeSeen.v1', '1'); localStorage.setItem('continent.mapGuideDismissed.v1', '1'); localStorage.setItem('carta.fareNoticeSeen', '1'); }, LANG);
  await rp.goto(`${BASE}/?tab=plan`, { waitUntil: 'domcontentloaded' });
  await rp.waitForSelector('.pfx-go', { timeout: 120000 });
  await rp.locator('.pfx-go').first().click();
  await rp.waitForSelector(Q, { timeout: 60000 });
  const moving = await rp.evaluate((q) => [...document.querySelectorAll(`${q} *`)].filter((el) => {
    const cs = getComputedStyle(el);
    return cs.animationName !== 'none' && parseFloat(cs.animationDuration) > 0.01;
  }).map((el) => String(el.className).split(' ')[0]), Q);
  check('reduced motion: nothing on the question animates', moving.length === 0, moving.slice(0, 4).join(' '));
  await rctx.close();
}

const steps = seen.filter((m) => !m.fork);
const basics = steps.filter((m) => m.group === 'basics');
const fine = steps.filter((m) => m.group === 'fine');
const forkAt = seen.find((m) => m.fork);
console.log(`[${W} ${LANG}] walked: ${steps.map((m) => `${m.step} [${m.count}] "${m.mainText}"${m.quietText ? ` + "${m.quietText}"` : ''}`).join(' | ')}`);
check('the walk reaches the trips', landed || steps.length > 8, `${steps.length} questions`);
check('the basics come first and count from 1', basics.length >= 4 && /1\D+\d+$/.test(basics[0].count), basics.map((m) => m.step).join(','));
check('the fork: one loud button and one quiet one on the last basic', Boolean(forkAt) && forkAt.step === basics.at(-1)?.step, forkAt ? `${forkAt.step}: "${forkAt.mainText}" + "${forkAt.quietText}"` : 'none');
check('fine-tune restarts at 1 with a quiet way to the trips', fine.length >= 2 && /1\D+\d+$/.test(fine[0].count) && fine[0].quiets === 1, fine[0] ? `${fine[0].step} [${fine[0].count}]` : 'none');
if (LANG === 'en') {
  check('the fork says "Show my trips" and "Fine-tune first"', forkAt?.mainText === 'Show my trips' && forkAt?.quietText === 'Fine-tune first');
  check('a fine-tune question says "Next: ..." and "Show my trips"', /^Next: /.test(fine[0]?.mainText || '') && fine[0]?.quietText === 'Show my trips');
  check('the counts read Basics then Fine-tune', /^Basics, /.test(basics[0]?.count || '') && /^Fine-tune, /.test(fine[0]?.count || ''));
  const last = fine.at(-1);
  check('the last question has one button', Boolean(last) && last.quiets === 0, last ? `${last.step}: "${last.mainText}"` : '');
}
await finish();
