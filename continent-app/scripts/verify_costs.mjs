// verify_costs.mjs (K1 reel tabs v2, G15 phase 2, build-plan-costs.md commit 3):
// the trip's Costs tab at one width. Plans a trip (Surprise me, the first
// card, Plan this trip), opens Costs and walks it on the phone ledger:
// Paid so far equal on the tab and the cost card, the estimate lines adding
// up to the estimate, no Rounding line, no white card; a person added, a
// cost added (the balances change and sum to zero, the shares add up to the
// cost), edited, settled (All settled, everyone even) and deleted; green and
// red each with a sign and a word; one vibrate on a save; 44 px targets
// below 769; no sideways scroll; no page error.
//
// Build (fast build), serve it with the data, then from continent-app/:
//   node scripts/serve_static.mjs ../.fastbuild public 5873
//   node scripts/verify_costs.mjs <width> <base> [lang] [shotdir]
// Screenshots go to the shot folder (gitignored), never into the repo.
// Exits 1 on a failed check.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const W = Number(process.argv[2] || 390);
const BASE = process.argv[3] || 'http://localhost:5873';
const LANG = process.argv[4] || 'en';
const OUT = path.resolve(process.argv[5] || 'scripts/shots/costs');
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
await ctx.route('https://data.carta-europetravel.com/**', async (route) => {
  try { const r = await route.fetch(); await route.fulfill({ response: r, headers: { ...r.headers(), 'access-control-allow-origin': '*' } }); } catch { route.abort(); }
});
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`[${W} ${LANG}] ${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? `  (${extra})` : ''}`); };
const shot = (n) => page.screenshot({ path: `${OUT}/${W}-${LANG}-${n}.png` }).catch(() => {});
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const cents = (s) => Number(String(s || '').replace(/[^\d]/g, ''));
const paidHead = () => page.locator('.cst-paid').getAttribute('data-paid-cents').then(Number);
// From 1024 the side card prints the same Paid so far (one ledger instance, judgement costs 1).
const cardSame = async (step, mustShow) => {
  if (W < 1024) return;
  const head = await paidHead();
  const chip = await page.locator('.tpg-side [data-paid-cents]').getAttribute('data-paid-cents', { timeout: 2000 }).catch(() => null);
  const ok = chip == null ? (!mustShow && head === 0) : Number(chip) === head;
  check(`${step}: the cost card shows the same Paid so far`, ok, `${chip} vs ${head}`);
};
const amountText = (s) => (String(s || '').match(/[\d.,]+\d/g) || []).pop() || '';
const nets = () => page.evaluate(() => [...document.querySelectorAll('.cst-bw')].map((b) => ({
  id: b.dataset.person, net: Number(b.dataset.net), text: b.querySelector('.cst-sg')?.textContent || '',
  side: b.querySelector('.cst-sg')?.dataset.side, color: getComputedStyle(b.querySelector('.cst-sg')).color,
})));
const tapKeys = async (digits) => {
  for (const d of digits) await page.locator(`.sp-keys button[aria-label="${d}"]`).dispatchEvent('pointerdown');
};
const sheetGone = () => page.waitForSelector('.sp-sheet', { state: 'detached', timeout: 5000 }).catch(() => {});

// Plan a trip and land on its page.
// The device clock is Playwright's, so the trip-day pass can move it into the trip.
await page.clock.install();
// ?friendsmock: a signed-in account with groups, in memory (the move runs against a mock).
await page.goto(`${BASE}/?tab=plan&friendsmock=1`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-quick="surprise"]', { timeout: 60000 });
await page.locator('[data-quick="surprise"]').click();
await page.waitForSelector('.tff-trips', { timeout: 120000 }).catch(() => {});
await page.waitForFunction(() => !document.querySelector('.tff-trips .tff-pricing'), null, { timeout: 120000 }).catch(() => {});
await page.waitForTimeout(800);
await page.locator('.tff-list .tff-card').first().click({ position: { x: 30, y: 200 } });
await page.waitForSelector('.tff-tp', { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1000);
await page.locator('.tff-tp [data-foot="main"]:visible').first().click();
await page.waitForSelector('.tpg-reel', { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1200);
check('trip page: shows', (await page.locator('.tpg-reel').count()) > 0);
// The card's Stay row on the Itinerary tab, to read against the Costs tab's line.
const cardStay = W >= 1024 ? await page.locator('.tpg-side [data-tile="stay"]').innerText().catch(() => '') : '';

// The Costs tab.
await page.locator('.tpg-seg [role="radio"]').nth(1).click();
await page.waitForSelector('[data-testid="cst"]', { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(500);
await page.evaluate(() => window.scrollTo(0, 0));
await shot('costs');
check('costs: the tab shows', (await page.locator('[data-testid="cst"]').count()) === 1);
check('costs: the phone ledger', (await page.locator('[data-testid="cst"]').getAttribute('data-ledger')) === 'phone');
check('costs: no Rounding line on the page', !/Rounding/i.test(await page.locator('.tpg-reel').innerText()));
check('costs: no white card under the tab', await page.evaluate(() => [...document.querySelectorAll('.cst, .cst-head, .cst-line, .cst-lines, .cst-panel')]
  .every((e) => !/rgb\(255, 255, 255\)/.test(getComputedStyle(e).backgroundColor))));
check('costs: Add a cost pinned, one main button', (await page.locator('.cst-add:visible').count()) === 1 && (await page.locator('[data-testid="tpg-dock"]').count()) === 0);
const est = await page.evaluate(() => {
  const lines = [...document.querySelectorAll('.cst-line:not(.is-ny):not(.is-paid) .cst-amt')].map((e) => Number(e.dataset.cents || 0));
  const head = document.querySelector('.cst-fig > span')?.textContent || '';
  return { lines, head };
});
const estHead = cents(est.head.replace(/[^\d.,]/g, '').replace(/[.,]\d{2}$/, ''));
const estSum = est.lines.reduce((a, b) => a + b, 0);
check('costs: the estimate lines add up to the estimate', !est.head || Math.abs(Math.round(estSum / 100) - estHead) <= 1, JSON.stringify({ estSum, head: est.head }));
const head0 = await paidHead();
check('costs: Paid so far is a figure', Number.isFinite(head0), String(head0));
await cardSame('costs', false);
if (W >= 1024) {
  // Each once: beside the tab the card drops its rows and its Group / Per person switch.
  check('costs: the card does not repeat the lines beside the tab', (await page.locator('.tpg-side .ccard-rows').count()) === 0);
  check('costs: one Group / Per person switch on the page', (await page.locator('.tpg-side .ccard-per').count()) === 0 && (await page.locator('.cst-per').count()) <= 1);
  const tabStay = await page.locator('.cst-line[data-line="stay"] .cst-amt').getAttribute('data-cents').catch(() => null);
  check('costs: Stay reads the same on the card and in the tab', !cardStay || !tabStay || cents(amountText(cardStay)) === Number(tabStay), `${amountText(cardStay)} vs ${tabStay}`);
}

// Nobody to share with: add a person through the crew.
await page.locator('.cst-tabs [role="tab"]').nth(1).click();
await page.waitForTimeout(300);
// A party of two has its second seat already; a party of one adds Sam.
if (await page.locator('.cst-nobody').count()) {
  check('balances: nobody yet, the crew to add people', (await page.locator('.cst-nobody .mt-crew').count()) === 1);
  await page.locator('.cst-nobody .mt-crew-row button').first().click();
  await page.locator('.cst-nobody .mt-crew-type input').fill('Sam');
  await page.locator('.cst-nobody .mt-crew-type input').press('Enter');
  await page.waitForTimeout(400);
} else {
  check('balances: the crew is editable under the balances', (await page.locator('.cst-crew .mt-crew').count()) === 1);
}
check('balances: two people', (await page.locator('.cst-bw').count()) === 2);

// Add a cost: 64.00, paid by you, split between both.
await page.locator('.cst-tabs [role="tab"]').nth(0).click();
await page.locator('.cst-add').click();
await page.waitForSelector('.sp-sheet[data-kind="add"]', { timeout: 5000 }).catch(() => {});
await tapKeys(['6', '4']);
await page.waitForTimeout(600);
await shot('add');
const vib0 = await page.evaluate(() => window.__vib);
await page.locator('.sp-sheet .sp-go').tap();
await sheetGone();
await page.waitForTimeout(300);
check('add: one vibrate on save', (await page.evaluate(() => window.__vib)) - vib0 === 1, String((await page.evaluate(() => window.__vib)) - vib0));
check('add: Paid so far rose by the cost', (await paidHead()) === head0 + 6400, String(await paidHead()));
check('add: the cost is in the list', (await page.locator('.cst .sp-row').count()) === 1);
check('add: Undo offered', (await page.locator('.cst-toast button').count()) === 1);
await cardSame('add', true);
await page.locator('.cst-tabs [role="tab"]').nth(1).click();
await page.waitForTimeout(300);
// The Undo line never lies over Settle up (judgement costs 1, at 390).
const cover = await page.evaluate(() => {
  const a = document.querySelector('.cst-toast')?.getBoundingClientRect();
  const b = document.querySelector('.cst-settle')?.getBoundingClientRect();
  if (!a || !b) return 'none';
  return a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right ? 'clear' : 'covers';
});
check('balances: the Undo line leaves Settle up clear', cover !== 'covers', cover);
let n = await nets();
await shot('balances');
check('balances: change and sum to zero', n.length === 2 && n.reduce((a, b) => a + b.net, 0) === 0 && n.some((x) => x.net === 3200), JSON.stringify(n.map((x) => x.net)));
const plus = n.find((x) => x.net > 0);
const minus = n.find((x) => x.net < 0);
check('balances: gets back is green with + and a word', plus && plus.side === 'plus' && /^\+/.test(plus.text) && /[a-z]/i.test(plus.text.replace(/[€\d.,+]/g, '')) && plus.color === 'rgb(47, 107, 79)', plus && `${plus.text} ${plus.color}`);
check('balances: owes is red with a minus and a word', minus && minus.side === 'minus' && /^−/.test(minus.text) && /[a-z]/i.test(minus.text.replace(/[€\d.,−]/g, '')) && minus.color === 'rgb(176, 42, 55)', minus && `${minus.text} ${minus.color}`);
check('balances: the head shows your balance with Settle up', (await page.locator('.cst-stand.is-plus').count()) === 1);

// The shares add up to the cost, in the cost's sheet.
await page.locator('.cst-tabs [role="tab"]').nth(0).click();
await page.locator('.cst .sp-row').first().click();
await page.waitForSelector('.sp-sheet[data-kind="detail"]', { timeout: 5000 }).catch(() => {});
const shares = await page.evaluate(() => [...document.querySelectorAll('.sp-sheet .sp-cl .sp-cline b')].map((b) => b.textContent));
check('detail: the shares add up to the cost', shares.length === 2 && shares.reduce((a, s) => a + cents(s), 0) === 6400, JSON.stringify(shares));
check('detail: the sheet is on stone, not white', await page.evaluate(() => !/rgb\(255, 255, 255\)/.test(getComputedStyle(document.querySelector('.sp-sheet')).backgroundColor)));

// Edit: 64 to 90.
await page.locator('.sp-sheet .sp-go').click();
await page.waitForSelector('.sp-sheet[data-kind="add"]', { timeout: 5000 }).catch(() => {});
await page.locator('.sp-keys button[aria-label]').last().dispatchEvent('pointerdown');
await page.locator('.sp-keys button[aria-label]').last().dispatchEvent('pointerdown');
await page.locator('.sp-keys button[aria-label]').last().dispatchEvent('pointerdown');
await page.locator('.sp-keys button[aria-label]').last().dispatchEvent('pointerdown');
await page.locator('.sp-keys button[aria-label]').last().dispatchEvent('pointerdown');
await tapKeys(['9', '0']);
await page.locator('.sp-sheet .sp-go').click();
await sheetGone();
await page.waitForTimeout(300);
check('edit: Paid so far follows the change', (await paidHead()) === head0 + 9000, String(await paidHead()));
check('edit: still one cost', (await page.locator('.cst .sp-row').count()) === 1);
await cardSame('edit', true);

// Settle: the stand opens Settle up; Mark as paid ends in All settled.
await page.locator('.cst-stand').click();
await page.waitForSelector('.sp-sheet[data-kind="settle"]', { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(600);
await shot('settle');
if (LANG === 'en') check('settle: the count takes its plural', /^0 of 1 payment made$/.test((await page.locator('.cst-prog').innerText().catch(() => '')).trim()), await page.locator('.cst-prog').innerText().catch(() => ''));
check('settle: one payment of 45.00', (await page.locator('.cst-mom').count()) === 1 && cents(await page.locator('.cst-mom .cst-mid b').innerText()) === 4500);
await page.locator('.cst-mark').click();
await page.waitForSelector('[data-testid="cst-done"]', { timeout: 5000 }).catch(() => {});
await shot('settled');
check('settle: All settled', (await page.locator('[data-testid="cst-done"]').count()) === 1);
await page.locator('[data-testid="cst-done"] .btn').click();
await sheetGone();
await page.locator('.cst-tabs [role="tab"]').nth(1).click();
await page.waitForTimeout(300);
n = await nets();
check('settle: everyone even', n.every((x) => x.net === 0 && x.side === 'even'), JSON.stringify(n.map((x) => x.net)));
check('settle: no stand once even', (await page.locator('.cst-stand').count()) === 0);

// Delete.
await page.locator('.cst-tabs [role="tab"]').nth(0).click();
await page.locator('.cst .sp-row').first().click();
await page.waitForSelector('.sp-sheet[data-kind="detail"]', { timeout: 5000 }).catch(() => {});
const vib1 = await page.evaluate(() => window.__vib);
await page.waitForTimeout(400);
await page.locator('.sp-sheet .sp-pill.is-big').tap();
await sheetGone();
await page.waitForTimeout(300);
check('delete: one vibrate', (await page.evaluate(() => window.__vib)) - vib1 === 1, String((await page.evaluate(() => window.__vib)) - vib1));
check('delete: Paid so far back where it was', (await paidHead()) === head0, String(await paidHead()));
check('delete: the list is empty', (await page.locator('.cst .sp-row').count()) === 0);
await cardSame('delete', false);
// The payment marked before the delete: no debt on a tab with no costs; it
// shows as a payment made, with its own Undo.
await page.locator('.cst-tabs [role="tab"]').nth(1).click();
await page.waitForTimeout(300);
n = await nets();
check('delete: no You owe left by the earlier payment', (await page.locator('.cst-stand').count()) === 0 && n.every((x) => x.net === 0), JSON.stringify(n.map((x) => x.net)));
check('delete: the payment shows as made, with Undo', (await page.locator('[data-testid="cst-pays"] .cst-pay-row').count()) === 1 && (await page.locator('[data-testid="cst-pays"] .cst-takeback').count()) === 1);
await page.locator('[data-testid="cst-pays"] .cst-takeback').click();
await page.waitForTimeout(300);
check('delete: Undo removes the payment', (await page.locator('[data-testid="cst-pays"]').count()) === 0);
await page.locator('.cst-tabs [role="tab"]').nth(0).click();
await page.waitForTimeout(200);

// The move to a group (commit 4), against the ?friendsmock seam: the group
// ledger is kept in memory (costs/backends/groupMemory.js), no database.
await page.locator('.cst-add').click();
await page.waitForSelector('.sp-sheet[data-kind="add"]', { timeout: 5000 }).catch(() => {});
await tapKeys(['4', '0']);
await page.locator('.sp-sheet .sp-go').tap();
await sheetGone();
await page.waitForTimeout(400);
const openMore = async () => { await page.locator('.trip-more-btn').first().click(); await page.waitForSelector('.trip-more-menu', { timeout: 5000 }).catch(() => {}); };
await openMore();
check('move: Share these costs in More', (await page.locator('.trip-share-costs-item').count()) === 1,
  page.url());
await page.locator('.trip-share-costs-item').click();
await page.waitForSelector('[data-testid="cst-share"]', { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(500);
await shot('share');
check('move: the group sheet, no link entry', (await page.locator('[data-testid="cst-share"]').count()) === 1 && !/link/i.test(await page.locator('[data-testid="cst-share"]').innerText()));
check('move: not without a confirmed match', await page.locator('[data-testid="cst-share-go"]').isDisabled());
const other = page.locator('.cst-mp:not([data-person="me"])').first();
await other.locator('select').selectOption('u-sam');
await other.locator('.cst-cf').click();
check('move: Share once every match is confirmed', !(await page.locator('[data-testid="cst-share-go"]').isDisabled()));
const vibM = await page.evaluate(() => window.__vib);
await page.locator('[data-testid="cst-share-go"]').tap();
await sheetGone();
await page.waitForTimeout(800);
check('move: one firm haptic for the share', (await page.evaluate(() => window.__vib)) - vibM === 1, String((await page.evaluate(() => window.__vib)) - vibM));
check('move: the tab reads the group', (await page.locator('[data-testid="cst"]').getAttribute('data-ledger')) === 'group');
check('move: Shared with the group, Take back offered', (await page.locator('[data-testid="cst-shared"] .cst-takeback').count()) === 1);
check('move: the cost moved once, Paid so far kept', (await page.locator('.cst .sp-row').count()) === 1 && (await paidHead()) === head0 + 4000, String(await paidHead()));
const moved = await page.evaluate(() => Object.entries(localStorage).map(([, v]) => v).find((v) => v.includes('"moved"')) || '');
check('move: the phone copy kept and marked moved', /"moved":\{"backend":"group"/.test(moved) && /"done":true/.test(moved));
await openMore();
check('move: no second Share once moved', (await page.locator('.trip-share-costs-item').count()) === 0);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.locator('.cst-tabs [role="tab"]').nth(1).click();
await page.waitForTimeout(300);
n = await nets();
check('move: group balances sum to zero', n.length >= 2 && n.reduce((a, b) => a + b.net, 0) === 0, JSON.stringify(n.map((x) => x.net)));
await shot('group-balances');
await page.locator('.cst-tabs [role="tab"]').nth(0).click();
await page.locator('[data-testid="cst-shared"] .cst-takeback').click();
await page.waitForTimeout(800);
check('move: Take back makes the phone live again', (await page.locator('[data-testid="cst"]').getAttribute('data-ledger')) === 'phone' && (await page.locator('.cst .sp-row').count()) === 1);
await page.locator('.cst .sp-row').first().click();
await page.waitForSelector('.sp-sheet[data-kind="detail"]', { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(400);
await page.locator('.sp-sheet .sp-pill.is-big').tap();
await sheetGone();
await page.waitForTimeout(300);

// A trip day (the device clock moved into the trip): the pinned bar on the
// Itinerary shows Paid so far and Add a cost (below 1024), and the Costs tab
// draws the food plan's ten tiles.
const start = await page.locator('[data-testid="cst"]').getAttribute('data-start');
if (start) {
  await page.clock.setSystemTime(new Date(`${start}T12:00:00`).getTime() + 86400000);
  await page.locator('.tpg-seg [role="radio"]').nth(0).click();
  await page.waitForTimeout(600);
  if (W < 1024) {
    check('trip day: the bar shows Paid so far and Add a cost', (await page.locator('.tpg-dock.is-trip .tpg-dock-paid').count()) === 1 && (await page.locator('.tpg-dock.is-trip .tpg-dock-add').count()) === 1);
    check('trip day: Plan your days stays on the bar', (await page.locator('.tpg-dock.is-trip .tpg-dock-days').count()) === 1);
    await shot('tripday-bar');
    await page.locator('.tpg-dock-add').click();
    await page.waitForSelector('.sp-sheet[data-kind="add"]', { timeout: 5000 }).catch(() => {});
    check('trip day: Add a cost opens Costs with the add sheet', (await page.locator('.sp-sheet[data-kind="add"]').count()) === 1 && (await page.locator('[data-testid="cst"]').count()) === 1);
    await page.keyboard.press('Escape');
    await sheetGone();
  } else {
    await page.locator('.tpg-seg [role="radio"]').nth(1).click();
    await page.waitForTimeout(400);
  }
  check('trip day: the food plan tiles', (await page.locator('[data-testid="cst-food"] .sp-plan10-t i').count()) === 10);
  await shot('tripday-costs');
} else {
  check('trip day: the trip has dates', false);
}

// Every width. (The receipt under the estimate keeps its own controls,
// checked by the trip page scripts, so it is left out of the 44 px check.)
check('costs: no sideways scroll', (await overflow()) <= 1, `${await overflow()}px`);
if (W < 769) {
  const small = await page.evaluate(() => [...document.querySelectorAll('.cst button, .cst a, .cst [role="tab"]')]
    .filter((e) => e.offsetParent && !e.closest('.mt-crew-pop, .cst-estimate'))
    .map((e) => { const r = e.getBoundingClientRect(); return { c: e.className, w: Math.round(r.width), h: Math.round(r.height) }; })
    .filter((r) => r.w < 44 || r.h < 44));
  check('costs: 44 px targets', small.length === 0, JSON.stringify(small.slice(0, 4)));
}
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`[${W} ${LANG}] ${results.length - failed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
