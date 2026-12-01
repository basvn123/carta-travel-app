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
// Not here yet (see the run's build-flow-progress.md): 9 the held style,
// 10 the booking row, 11 reduced motion, 12 haptics, 14 axe.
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
const measure = () => page.evaluate(({ phone, dock }) => {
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
  return {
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
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ width: W, lang: LANG, checks: results.length, failed: failed.map((r) => r.name) }));
process.exit(failed.length ? 1 : 0);
