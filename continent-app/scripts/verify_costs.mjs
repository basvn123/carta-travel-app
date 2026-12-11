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
// Sharing by link (commit 6), against the ?costsmock stand-in for migration
// 079 (costs/backends/linkMemory.js; NOT the real 079, which is not applied):
// the owner makes a link, a guest page opens it, joins by name, adds a cost,
// the balances move on both sides, the owner revokes, the guest sees gone.
// Without ?costsmock a guest link answers gone after one probe (PGRST202,
// intercepted here, so no database is reached) and no link entry is drawn.
//
// Build (fast build), serve it with the data, then from continent-app/:
//   node scripts/serve_static.mjs ../.fastbuild public 5873
//   node scripts/verify_costs.mjs <width> <base> [lang] [shotdir]
// Screenshots go to the shot folder (gitignored), never into the repo.
// Exits 1 on a failed check.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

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
  side: b.querySelector('.cst-sg')?.dataset.side, color: getComputedStyle(b.querySelector('.cst-sg')).color, word: b.querySelector('.sr-only')?.textContent || '',
})));
// The amount is typed in its own field (the device's keyboard), as the picture's sheet.
const typeAmount = (v, p = page) => p.locator('.sp-sheet .sp-amt-in').fill(v);
const sheetGone = () => page.waitForSelector('.sp-sheet', { state: 'detached', timeout: 5000 }).catch(() => {});
// The estimate's parts live in a sheet behind the Overview's row (Reizen round 2:
// the head is one line that opens the Overview): open it, read each part, close it again.
const estParts = async () => {
  await page.locator('[data-testid="cst-overview-open"]').click();
  await page.waitForSelector('[data-testid="cst-overview"]', { timeout: 5000 }).catch(() => {});
  const door = page.locator('[data-testid="cst-ov-estimate"]');
  if (!(await door.count())) { await page.keyboard.press('Escape'); await sheetGone(); return { open: false, parts: [] }; }
  await door.click();
  const open = await page.waitForSelector('[data-testid="cst-est"]', { timeout: 5000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(300);
  const parts = await page.evaluate(() => [...document.querySelectorAll('[data-testid="cst-est"] .cst-line')].map((e) => ({
    key: e.dataset.line, cents: e.querySelector('.cst-amt')?.dataset.cents || null, paid: e.classList.contains('is-paid'), ny: e.classList.contains('is-ny'), button: e.tagName === 'BUTTON',
  })));
  await page.keyboard.press('Escape');
  await sheetGone();
  return { open, parts };
};
const estStay = async () => (await estParts()).parts.find((p) => p.key === 'stay')?.cents ?? null;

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
const cardStay = W >= 1024 ? await page.locator('.tpg-side [data-tile="stay"] .money').getAttribute('data-eur').catch(() => '') : '';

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
check('costs: the slim head below 1024 (no photo, no guesses pill, no stub), the hero from 1024', await page.evaluate((w) => {
  const vis = (sel) => [...document.querySelectorAll(sel)].some((e) => e.getClientRects().length > 0);
  const top = document.querySelector('[data-testid="cst-head"]').getBoundingClientRect().top;
  return w < 1024 ? !vis('.tpg-photo') && !vis('.tpg-stub') && !vis('.tpg-check') && vis('.tpg-name') && vis('.ts-back') && vis('.trip-more-btn') && top < 200 : vis('.tpg-name');
}, W));
// K1 trip overview phase 5a: the unit is the Overview's one segmented control.
const openOverview = async () => {
  await page.locator('[data-testid="cst-overview-open"]').click();
  await page.waitForSelector('[data-testid="cst-overview"]', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
};
const closeSheet = async () => { await page.keyboard.press('Escape'); await sheetGone(); };
check('costs: the unit is one control in the Overview and still switches', await (async () => {
  await openOverview();
  const seg = page.locator('[data-testid="cst-overview"] .cst-oseg-b');
  const n = await seg.count();
  await closeSheet();
  if (!n) return (await page.locator('.cst-per').count()) === 0;
  const lines0 = await estStay();
  await openOverview(); await seg.nth(1).click(); await page.waitForTimeout(300); await closeSheet();
  const lines1 = await estStay();
  await openOverview(); await seg.nth(0).click(); await page.waitForTimeout(300); await closeSheet();
  const lines2 = await estStay();
  return n === 2 && lines0 === lines2 && (lines0 == null || Number(lines1) < Number(lines0));
})());
check('costs: the Overview holds the figure, the panel rows and no stacked bar', await (async () => {
  await openOverview();
  const ok = await page.evaluate(() => {
    const o = document.querySelector('[data-testid="cst-overview"]');
    return !!o && !!o.querySelector('.cst-ofig [data-paid-cents]') && !!o.querySelector('[data-testid="cst-ov-share"]') && !o.querySelector('.cst-bar');
  });
  await closeSheet();
  return ok;
})());
check('costs: Add a cost pinned (or under the empty drawing), one main button', (await page.locator('[data-testid="cst-pin"] .qa-add:visible, [data-testid="cst-none-add"] .qa-add:visible').count()) === 1 && (await page.locator('[data-testid="tpg-dock"]').count()) === 0);
const est0 = await estParts();
const est = {
  lines: est0.parts.filter((p) => !p.ny && !p.paid).map((p) => Number(p.cents || 0)),
  head: await page.evaluate(() => document.querySelectorAll('.cst-sum b')[1]?.textContent || ''),
};
// K1 trip overview phase 5a (comp v4, owner note 48): the list holds paid costs only;
// a part not paid yet lives in the estimate's sheet, dashed, with the word.
// K1 Reizen round 2 (comp v6, L2 and L4): the switch is centred and bigger than the
// one line under it; "The estimate, line by line" is gone from the tab.
check('costs: no estimate line in the list, no fold, the switch over one line', await page.evaluate(() => {
  const tabs = document.querySelector('.cst-tabs')?.getBoundingClientRect();
  const sum = document.querySelector('.cst-sum')?.getBoundingClientRect();
  const page = document.querySelector('.cst')?.getBoundingClientRect();
  const tab = document.querySelector('.cst-tabs [role="tab"]');
  return !document.querySelector('.cst-panel .cst-line.is-est, .cst-panel .cst-line.is-ny, [data-testid="cst-est-door"], #cst-estimate')
    && !!tabs && !!sum && tabs.top < sum.top && Math.abs((tabs.left + tabs.width / 2) - (page.left + page.width / 2)) < 2
    && tab.getBoundingClientRect().height >= 48 && parseFloat(getComputedStyle(tab).fontSize) > parseFloat(getComputedStyle(document.querySelector('.cst-sum')).fontSize);
}));
check('costs: no day rail and no food tiles on the first screen', (await page.locator('.cst .jl, .cst .sp-plan10, .cst-spendline').count()) === 0);
check('costs: nothing paid is a drawing with its title and one add row', (await page.locator('.cst-panel .sp-row, .cst-panel .cst-line').count()) > 0
  || ((await page.locator('[data-testid="cst-none"] .cst-none-art:visible').count()) === 1 && (await page.locator('[data-testid="cst-pin"]').count()) === 0),
  await page.evaluate(() => `rows ${document.querySelectorAll('.cst-panel .sp-row, .cst-panel .cst-line').length}, none ${document.querySelectorAll('[data-testid="cst-none"]').length}, pin ${document.querySelectorAll('[data-testid="cst-pin"]').length}, pane ${document.querySelector('.cst-panel')?.dataset.pane}`));
check('costs: the Overview opens the estimate with a line a part, stay and food with their door', est0.open && est0.parts.length >= 3
  && est0.parts.filter((p) => ['stay', 'food'].includes(p.key)).every((p) => p.button), JSON.stringify(est0.parts));
check('costs: the line under the switch is 44 px', await page.evaluate(() => { const r = document.querySelector('.cst-sum')?.getBoundingClientRect(); return !!r && r.height >= 44; }));
const estHead = cents(est.head.replace(/[^\d.,]/g, '').replace(/[.,]\d{2}$/, ''));
const estSum = est.lines.reduce((a, b) => a + b, 0);
check('costs: the estimate lines add up to the estimate', !est.head || Math.abs(Math.round(estSum / 100) - estHead) <= 1, JSON.stringify({ estSum, head: est.head }));
const head0 = await paidHead();
check('costs: Paid so far is a figure', Number.isFinite(head0), String(head0));
await cardSame('costs', false);
if (W >= 1024) {
  // Each once: beside the tab the card drops its rows and its Group / Per person switch.
  check('costs: the price column shows, without the lines the tab holds', (await page.locator('.tpg-side .tpc').count()) === 1 && (await page.locator('.tpg-side .tpc-lines, .tpg-side .ccard-rows').count()) === 0);
  check('costs: one Group / Per person switch on the page', (await page.locator('.tpg-side .tpc-seg, .tpg-side .ccard-per').count()) === 0 && (await page.locator('.cst-per').count()) <= 1);
  const tabStay = await estStay();
  // The column prints whole euros that add up to its whole total (the leftover euro on the largest part); the tab prints cents.
  check('costs: Stay reads the same on the column and in the tab, to the euro', Boolean(cardStay) && Boolean(tabStay) && Math.abs(Number(cardStay) - Number(tabStay) / 100) <= 1, `${cardStay} vs ${tabStay}`);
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
  // Owner, checkpoint F note 3: no helper line; who came along is a row in the people's own shape, its disc under their faces.
  check('balances: no helper line, Add who came along is a row aligned with the people', await page.evaluate(() => {
    const face = document.querySelector('.cst-bw .sp-face')?.getBoundingClientRect();
    const disc = document.querySelector('.cst-crew .mt-crew-row .icon-btn')?.getBoundingClientRect();
    const row = document.querySelector('.cst-crew .mt-crew-row')?.getBoundingClientRect();
    return !document.querySelector('.cst-tap') && !!face && !!disc && !!row && Math.abs(face.left - disc.left) <= 1 && disc.width >= 44 && disc.height >= 44 && row.height >= 44;
  }));
}
check('balances: two people', (await page.locator('.cst-bw').count()) === 2);

// Add a cost: 64.00, paid by you, split between both.
await page.locator('.cst-tabs [role="tab"]').nth(0).click();
await page.locator(':is([data-testid="cst-pin"], [data-testid="cst-none-add"]) .qa-add').click();
await page.waitForSelector('.sp-sheet[data-kind="add"]', { timeout: 5000 }).catch(() => {});
await typeAmount('64');
await page.waitForTimeout(600);
await shot('add');
check('add: comp v6: a title, What for, kinds as round discs, Say it and Scan it at the foot, no keypad', await page.evaluate(() => {
  const sh = document.querySelector('.sp-sheet[data-kind="add"]');
  const disc = sh?.querySelector('.sp-cats .sp-cat-disc');
  return !!sh?.querySelector('.sp-ctitle') && sh.querySelectorAll('.sp-addfoot .sp-disc').length >= 1 && !!sh.querySelector('.sp-what')
    && !sh.querySelector('.sp-keys') && !!disc && parseFloat(getComputedStyle(disc).borderRadius) > 20;
}));
check('add: the amount is the loudest thing in the sheet', await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.sp-amt-in')).fontSize) >= 40));
const vib0 = await page.evaluate(() => window.__vib);
await page.locator('.sp-sheet .sp-go').tap();
await sheetGone();
await page.waitForTimeout(300);
check('add: one vibrate on save', (await page.evaluate(() => window.__vib)) - vib0 === 1, String((await page.evaluate(() => window.__vib)) - vib0));
check('add: Paid so far rose by the cost', (await paidHead()) === head0 + 6400, String(await paidHead()));
check('add: the cost is in the list', (await page.locator('.cst .sp-row').count()) === 1);
check('add: Undo offered', (await page.locator('.cst-toast button').count()) === 1);
// K1 trip overview, phase 2 point 3: the new line on top, lit, and a short notice with its amount.
check('add: the new line is on top and lit', await page.evaluate(() => {
  const first = document.querySelector('.cst-panel [data-testid="cst-list"] .cst-line');
  return !!first && first.classList.contains('sp-row') && first.classList.contains('is-fresh');
}));
check('add: the notice names the amount', /64/.test(await page.locator('.cst-toast').innerText().catch(() => '')), await page.locator('.cst-toast').innerText().catch(() => ''));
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
check('balances: gets back is green with + and a word', plus && plus.side === 'plus' && /^\+/.test(plus.text) && /[a-z]/i.test(plus.word) && plus.color === 'rgb(47, 107, 79)', plus && `${plus.text} ${plus.color}`);
check('balances: owes is red with a minus and a word', minus && minus.side === 'minus' && /^−/.test(minus.text) && /[a-z]/i.test(minus.word) && minus.color === 'rgb(176, 42, 55)', minus && `${minus.text} ${minus.color}`);
// Phase 5a: where you stand is the Overview's first row, green with its sign when money comes back.
const standRow = async () => {
  await openOverview();
  const r = await page.evaluate(() => {
    const e = document.querySelector('[data-testid="cst-ov-stand"]');
    return e ? { plus: e.classList.contains('is-plus'), text: e.textContent } : null;
  });
  await closeSheet();
  return r;
};
const stand0 = await standRow();
check('balances: the Overview shows your balance, green with a plus', !!stand0 && stand0.plus && /\+/.test(stand0.text), stand0 && stand0.text);
check('balances: a centre line, owing left and getting back right', await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.cst-sx')];
  return rows.length >= 2 && rows.every((r) => {
    const sg = r.querySelector('.cst-sg');
    const side = sg?.dataset.side;
    return side === 'minus' ? !!r.querySelector('.cst-sx-l .cst-sg') : !!r.querySelector('.cst-sx-r .cst-sg');
  });
}));

// The shares add up to the cost, in the cost's sheet.
await page.locator('.cst-tabs [role="tab"]').nth(0).click();
await page.locator('.cst .sp-row').first().click();
await page.waitForSelector('.sp-sheet[data-kind="detail"]', { timeout: 5000 }).catch(() => {});
const shares = await page.evaluate(() => [...document.querySelectorAll('.sp-sheet .sp-cl .sp-cline b')].map((b) => b.textContent));
check('detail: the shares add up to the cost', shares.length === 2 && shares.reduce((a, s) => a + cents(s), 0) === 6400, JSON.stringify(shares));
check('detail: the sheet is on stone, not white', await page.evaluate(() => !/rgb\(255, 255, 255\)/.test(getComputedStyle(document.querySelector('.sp-sheet')).backgroundColor)));

// Edit: 64 to 90.
await page.locator('.sp-sheet [data-testid="cst-edit"]').click();
await page.waitForSelector('.sp-sheet[data-kind="add"]', { timeout: 5000 }).catch(() => {});
await typeAmount('90');
await page.locator('.sp-sheet .sp-go').click();
await sheetGone();
await page.waitForTimeout(300);
check('edit: Paid so far follows the change', (await paidHead()) === head0 + 9000, String(await paidHead()));
check('edit: still one cost', (await page.locator('.cst .sp-row').count()) === 1);
await cardSame('edit', true);

// Settle (phase 5a): the Overview's row opens Verrekenen; a slide (here the
// handle's key press) marks it paid, the card folds and the stamp lands.
await openOverview();
await page.locator('[data-testid="cst-ov-stand"]').click();
await page.waitForSelector('.sp-sheet[data-kind="settle"]', { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(600);
await shot('settle');
check('settle: the card says who pays whom and how much, with the slide', (await page.locator('.cst-mom .cst-who').count()) === 2
  && /\d/.test(await page.locator('.cst-mom .cst-mid b').innerText().catch(() => '')) && (await page.locator('.cst-mom .cst-slide').count()) === 1
  && (await page.locator('.cst-vr').getAttribute('data-left-cents')) === '4500');
check('settle: one payment of 45.00', (await page.locator('.cst-mom').count()) === 1 && cents(await page.locator('.cst-mom .cst-mid b').innerText()) === 4500);
await page.locator('.cst-mark').focus();
await page.keyboard.press('Enter');
await page.waitForSelector('[data-testid="cst-done"]', { timeout: 5000 }).catch(() => {});
await shot('settled');
check('settle: everyone at zero, the stamp lands', (await page.locator('[data-testid="cst-done"]').count()) === 1 && (await page.locator('.cst-vr').getAttribute('data-left-cents')) === '0');
check('settle: the card folded to its paid row with Undo', (await page.locator('.cst-paidrow').count()) === 1 && (await page.locator('.cst-paidrow-u').count()) === 1);
await closeSheet();
await page.locator('.cst-tabs [role="tab"]').nth(1).click();
await page.waitForTimeout(300);
n = await nets();
check('settle: everyone even', n.every((x) => x.net === 0 && x.side === 'even'), JSON.stringify(n.map((x) => x.net)));
check('settle: no stand once even', (await standRow()) === null);

// Delete.
await page.locator('.cst-tabs [role="tab"]').nth(0).click();
await page.locator('.cst .sp-row').first().click();
await page.waitForSelector('.sp-sheet[data-kind="detail"]', { timeout: 5000 }).catch(() => {});
const vib1 = await page.evaluate(() => window.__vib);
await page.waitForTimeout(400);
await page.locator('.sp-sheet [data-testid="cst-delete"]').tap();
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
check('delete: no You owe left by the earlier payment', (await standRow()) === null && n.every((x) => x.net === 0), JSON.stringify(n.map((x) => x.net)));
check('delete: the payment shows as made, with Undo', (await page.locator('[data-testid="cst-pays"] .cst-pay-row').count()) === 1 && (await page.locator('[data-testid="cst-pays"] .cst-takeback').count()) === 1);
await page.locator('[data-testid="cst-pays"] .cst-takeback').click();
await page.waitForTimeout(300);
check('delete: Undo removes the payment', (await page.locator('[data-testid="cst-pays"]').count()) === 0);
await page.locator('.cst-tabs [role="tab"]').nth(0).click();
await page.waitForTimeout(200);

// The move to a group (commit 4), against the ?friendsmock seam: the group
// ledger is kept in memory (costs/backends/groupMemory.js), no database.
await page.locator(':is([data-testid="cst-pin"], [data-testid="cst-none-add"]) .qa-add').click();
await page.waitForSelector('.sp-sheet[data-kind="add"]', { timeout: 5000 }).catch(() => {});
await typeAmount('40');
await page.locator('.sp-sheet .sp-go').tap();
await sheetGone();
await page.waitForTimeout(400);
const openMore = async () => { await page.locator('.trip-more-btn').first().click(); await page.waitForSelector('.trip-more-menu', { timeout: 5000 }).catch(() => {}); };
await openMore();
check('move: Share these costs in More', (await page.locator('.trip-share-costs-item').count()) === 1,
  `${await page.locator('[data-testid="cst"]').getAttribute('data-ledger').catch(() => '')}, ${await page.locator('.cst .sp-row').count()} rows (a build with VITE_E2E_SEAMS=1 is needed)`);
await page.locator('.trip-share-costs-item').click();
await page.waitForSelector('[data-testid="cst-share"]', { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(500);
await shot('share');
check('move: the group sheet, no link entry', (await page.locator('[data-testid="cst-share"]').count()) === 1 && !/link/i.test(await page.locator('[data-testid="cst-share"]').innerText()));
check('move: not without a confirmed match', await page.locator('[data-testid="cst-share-go"]').isDisabled());
const other = page.locator('.cst-mp:not([data-person="me"])').first();
// Owner, checkpoint F note 5: the picker shows its value whole (it read "Pick a ..." at 390 px).
const pickRoom = () => page.evaluate(() => {
  const s = document.querySelector('.cst-mp:not([data-person="me"]) select');
  if (!s) return { ok: false };
  const cs = getComputedStyle(s);
  const c = document.createElement('canvas').getContext('2d');
  c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const text = s.options[s.selectedIndex]?.textContent || '';
  const need = Math.ceil(c.measureText(text).width);
  const room = Math.floor(s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
  return { ok: need <= room, text, need, room };
});
const room0 = await pickRoom();
check('move: the picker has room for its words', room0.ok, JSON.stringify(room0));
check('move: who is who, the two sides named once and a row a person', await page.evaluate(() => {
  const h = document.querySelectorAll('.cst-mp-h span').length;
  const rows = [...document.querySelectorAll('.cst-mp')];
  const lefts = rows.map((r) => Math.round(r.children[1].getBoundingClientRect().left));
  const cf = [...document.querySelectorAll('.cst-mp .cst-cf')].map((e) => e.getBoundingClientRect());
  return h === 2 && rows.length >= 2 && lefts.every((x) => x === lefts[0]) && cf.every((r) => r.width >= 44 && r.height >= 44)
    && document.querySelector('.cst-share').scrollWidth <= document.querySelector('.cst-share').clientWidth + 1;
}));
await other.locator('select').selectOption('u-sam');
const room1 = await pickRoom();
check('move: the picker has room for the chosen name', room1.ok, JSON.stringify(room1));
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
// The trip of a Friends group links to that group in Vrienden, with no made-up figure.
check('move: Balances link the group, all its trips, without a figure', await page.evaluate(() => {
  const g = document.querySelector('[data-testid="cst-group"]');
  return !!g && !/€/.test(g.textContent) && g.getBoundingClientRect().height >= 44;
}), await page.locator('[data-testid="cst-group"]').innerText().catch(() => 'none'));
await shot('group-balances');
await page.locator('.cst-tabs [role="tab"]').nth(0).click();
await page.locator('[data-testid="cst-shared"] .cst-takeback').click();
await page.waitForTimeout(800);
check('move: Take back makes the phone live again', (await page.locator('[data-testid="cst"]').getAttribute('data-ledger')) === 'phone' && (await page.locator('.cst .sp-row').count()) === 1);
await page.locator('.cst .sp-row').first().click();
await page.waitForSelector('.sp-sheet[data-kind="detail"]', { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(400);
await page.locator('.sp-sheet [data-testid="cst-delete"]').tap();
await sheetGone();
await page.waitForTimeout(300);

// A trip day (the device clock moved into the trip): K1 Reizen round 2 (L8)
// took the trip day's bar (Paid so far, the calendar, Add a cost) away; Add a
// cost lives on the Costs tab. The Costs tab folds out Spending per day.
const start = await page.locator('[data-testid="cst"]').getAttribute('data-start');
if (start) {
  await page.clock.setSystemTime(new Date(`${start}T12:00:00`).getTime() + 86400000);
  await page.locator('.tpg-seg [role="radio"]').nth(0).click();
  await page.waitForTimeout(600);
  if (W < 1024) {
    check('trip day: no Paid so far and Add a cost bar (L8)', (await page.locator('.tpg-dock.is-trip, .tpg-dock-paid, .tpg-dock-add').count()) === 0);
    await shot('tripday-bar');
  }
  await page.locator('.tpg-seg [role="radio"]').nth(1).click();
  await page.waitForTimeout(400);
  // K1 trip overview phase 5a: the day rail and the food tiles live behind the Overview's "Per day".
  check('trip day: no day rail on the first screen', (await page.locator('.cst .jl').count()) === 0);
  await openOverview();
  await page.locator('[data-testid="cst-ov-days"]').click().catch(() => {});
  await page.waitForTimeout(300);
  check('trip day: Per day shows the days and food against the plan', (await page.locator('[data-testid="cst-food"] .cst-bar').count()) === 1 && (await page.locator('#cst-days .cst-day').count()) >= 1);
  await shot('tripday-costs');
  await closeSheet();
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
// ── Sharing by link, against the ?costsmock stand-in (not the real 079) ──
const axeOn = async (p, sel) => {
  let b = new AxeBuilder({ page: p }).include(sel);
  if (await p.locator('.cst-layer').count()) b = b.include('.cst-layer');
  const r = await b.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return r.violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes[0]?.target?.join(' ')}`);
};
// Without the stand-in: 079 missing (every rpc answers PGRST202), the guest page says gone after one probe.
{
  const ctx0 = await browser.newContext({ viewport: { width: W, height: 844 }, serviceWorkers: 'block' });
  let rpcs = 0;
  await ctx0.route('**/rest/v1/rpc/**', (r) => { rpcs += 1; return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'missing' }) }); });
  const p0 = await ctx0.newPage();
  await p0.goto(`${BASE}/#costs=${'ab'.repeat(32)}`, { waitUntil: 'domcontentloaded' });
  await p0.waitForSelector('[data-testid="gc"][data-screen="gone"]', { timeout: 30000 }).catch(() => {});
  check('link hidden: a guest link without 079 reads gone', (await p0.locator('[data-testid="gc-gone"]').count()) === 1);
  check('link hidden: at most one probe call', rpcs <= 1, String(rpcs));
  check('link hidden: the token left the address bar', !p0.url().includes('costs='), p0.url());
  await ctx0.close();
}
const lctx = await browser.newContext({ viewport: { width: W, height: W < 769 ? 844 : 900 }, serviceWorkers: 'block', hasTouch: true });
await lctx.route('https://data.carta-europetravel.com/**', async (route) => {
  try { const r = await route.fetch(); await route.fulfill({ response: r, headers: { ...r.headers(), 'access-control-allow-origin': '*' } }); } catch { route.abort(); }
});
let realRpc = 0;
await lctx.route('**/rest/v1/**', (r) => { realRpc += 1; return r.abort(); });
await lctx.addInitScript((lang) => {
  try { localStorage.setItem('continent.lang.v1', lang); localStorage.setItem('continent.homeSeen.v1', '1'); localStorage.setItem('continent.mapGuideDismissed.v1', '1'); localStorage.setItem('carta.fareNoticeSeen', '1'); } catch { /* none */ }
}, LANG);
await lctx.addInitScript(() => { window.__vib = 0; navigator.vibrate = () => { window.__vib += 1; return true; }; });
const op = await lctx.newPage();
op.on('pageerror', (e) => errors.push(`owner: ${e.message}`));
await op.goto(`${BASE}/?tab=plan&costsmock=1`, { waitUntil: 'domcontentloaded' });
await op.waitForSelector('[data-quick="surprise"]', { timeout: 60000 });
await op.locator('[data-quick="surprise"]').click();
await op.waitForSelector('.tff-trips', { timeout: 120000 }).catch(() => {});
await op.waitForFunction(() => !document.querySelector('.tff-trips .tff-pricing'), null, { timeout: 120000 }).catch(() => {});
await op.waitForTimeout(800);
await op.locator('.tff-list .tff-card').first().click({ position: { x: 30, y: 200 } });
await op.waitForSelector('.tff-tp', { timeout: 30000 }).catch(() => {});
await op.waitForTimeout(1000);
await op.locator('.tff-tp [data-foot="main"]:visible').first().click();
await op.waitForSelector('.tpg-reel', { timeout: 30000 }).catch(() => {});
await op.waitForTimeout(1000);
await op.locator('.tpg-seg [role="radio"]').nth(1).click();
await op.waitForSelector('[data-testid="cst"]', { timeout: 10000 }).catch(() => {});
await op.locator(':is([data-testid="cst-pin"], [data-testid="cst-none-add"]) .qa-add').click();
await op.waitForSelector('.sp-sheet[data-kind="add"]', { timeout: 5000 }).catch(() => {});
await typeAmount('40', op);
await op.locator('.sp-sheet .sp-go').tap();
await op.waitForSelector('.sp-sheet', { state: 'detached', timeout: 5000 }).catch(() => {});
await op.waitForTimeout(400);
await op.locator('.trip-more-btn').first().click();
await op.waitForSelector('.trip-more-menu', { timeout: 5000 }).catch(() => {});
check('link: Share these costs in More (stand-in answers)', (await op.locator('.trip-share-costs-item').count()) === 1);
await op.locator('.trip-share-costs-item').click();
await op.waitForSelector('[data-testid="cst-share-ways"]', { timeout: 5000 }).catch(() => {});
check('link: two ways, group and link', (await op.locator('[data-testid="cst-way-group"]').count()) === 1 && (await op.locator('[data-testid="cst-way-link"]').count()) === 1);
await op.screenshot({ path: `${OUT}/${W}-${LANG}-link-ways.png` }).catch(() => {});
await op.locator('[data-testid="cst-way-link"]').click();
await op.waitForSelector('[data-testid="cst-link-make"]', { timeout: 5000 }).catch(() => {});
check('link: no link before a name', await op.locator('[data-testid="cst-link-make"]').isDisabled());
await op.locator('[data-testid="cst-link-me"]').fill('Bas');
const vibL = await op.evaluate(() => window.__vib);
await op.locator('[data-testid="cst-link-make"]').tap();
await op.waitForSelector('[data-testid="cst-link-url"]', { timeout: 8000 }).catch(() => {});
await op.waitForTimeout(400);
const url = await op.locator('[data-testid="cst-link-url"]').inputValue().catch(() => '');
check('link: made, the token in the fragment only', /\/#costs=[0-9a-f]{64}$/.test(url) && !/\?/.test(url), url.replace(/[0-9a-f]{64}/, '<token>'));
check('link: one firm haptic for the link', (await op.evaluate(() => window.__vib)) - vibL === 1);
check('link: the tab reads the link ledger', (await op.locator('[data-testid="cst"]').getAttribute('data-ledger')) === 'link');
check('link: Lock and Remove link drawn', (await op.locator('[data-testid="cst-link-lock"]').count()) === 1 && (await op.locator('[data-testid="cst-link-remove"]').count()) === 1);
const axOwner = await axeOn(op, '.cst-layer');
check('link: axe on the link sheet', axOwner.length === 0, axOwner.join(' | '));
await op.screenshot({ path: `${OUT}/${W}-${LANG}-link-sheet.png` }).catch(() => {});
await op.keyboard.press('Escape');
await op.waitForSelector('.sp-sheet', { state: 'detached', timeout: 5000 }).catch(() => {});

const gp = await lctx.newPage();
gp.on('pageerror', (e) => errors.push(`guest: ${e.message}`));
await gp.goto(`${BASE}/?costsmock=1${url.slice(url.indexOf('#'))}`, { waitUntil: 'domcontentloaded' });
await gp.waitForSelector('[data-testid="gc-who"]', { timeout: 30000 }).catch(() => {});
check('guest: Who are you?', (await gp.locator('[data-testid="gc-who"]').count()) === 1);
check('guest: the token left the address bar', !gp.url().includes('costs='), gp.url());
check('guest: no-referrer', (await gp.locator('meta[name="referrer"][content="no-referrer"]').count()) === 1);
check('guest: nothing else of the app', (await gp.locator('.tpg-reel, .app-dock, [data-testid="tpg-dock"], .maplibregl-map, header.app-header').count()) === 0);
check('guest: the token is not in the page', !(await gp.content()).includes(url.slice(-64)));
const axWho = await axeOn(gp, '[data-testid="gc"]');
check('guest: axe on Who are you?', axWho.length === 0, axWho.join(' | '));
await gp.screenshot({ path: `${OUT}/${W}-${LANG}-guest-who.png` }).catch(() => {});
await gp.locator('[data-testid="gc-name"]').fill('Sam');
await gp.locator('[data-testid="gc-join"]').click();
await gp.waitForSelector('[data-testid="cst"]', { timeout: 8000 }).catch(() => {});
check('guest: joined, the costs show', (await gp.locator('[data-testid="cst"][data-ledger="link"]').count()) === 1 && (await gp.locator('.cst .sp-row').count()) === 1);
check('guest: no estimate, no plan lines of the trip', (await gp.locator('.cst-fig > span, .cst-est-open, .cst-estimate').count()) === 0);
await gp.locator(':is([data-testid="cst-pin"], [data-testid="cst-none-add"]) .qa-add').click();
await gp.waitForSelector('.sp-sheet[data-kind="add"]', { timeout: 5000 }).catch(() => {});
await typeAmount('60', gp);
await gp.locator('.sp-sheet .sp-go').tap();
await gp.waitForSelector('.sp-sheet', { state: 'detached', timeout: 5000 }).catch(() => {});
await gp.waitForTimeout(600);
check('guest: the cost added', (await gp.locator('.cst .sp-row').count()) === 2);
await gp.locator('.cst-tabs [role="tab"]').nth(1).click();
await gp.waitForTimeout(300);
const gn = await gp.evaluate(() => [...document.querySelectorAll('.cst-bw')].map((b) => ({ id: b.dataset.person, net: Number(b.dataset.net), side: b.querySelector('.cst-sg')?.dataset.side, text: b.querySelector('.cst-sg')?.textContent || '' })));
const gme = gn.find((x) => x.id === 'me');
check('guest: balances sum to zero', gn.length >= 2 && gn.reduce((a, b) => a + b.net, 0) === 0, JSON.stringify(gn.map((x) => x.net)));
check('guest: you get back, green with a plus and a word', gme && gme.net > 0 && gme.side === 'plus' && /^\+/.test(gme.text) && /\D{3,}/.test(gme.text.replace(/[+\d€.,\s]/g, ' ')), JSON.stringify(gme));
const axCosts = await axeOn(gp, '[data-testid="gc"]');
check('guest: axe on the costs', axCosts.length === 0, axCosts.join(' | '));
check('guest: no sideways scroll', (await gp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 1);
await gp.screenshot({ path: `${OUT}/${W}-${LANG}-guest-balances.png` }).catch(() => {});
await gp.locator('.cst-tabs [role="tab"]').nth(0).click();
await gp.screenshot({ path: `${OUT}/${W}-${LANG}-guest-costs.png` }).catch(() => {});

await op.bringToFront();
await op.evaluate(() => window.dispatchEvent(new Event('focus')));
await op.waitForTimeout(600);
check('link: the owner sees the guest\'s cost', (await op.locator('.cst .sp-row').count()) === 2);
await op.locator('.trip-more-btn').first().click();
await op.waitForSelector('.trip-more-menu', { timeout: 5000 }).catch(() => {});
await op.locator('.trip-share-costs-item').click();
await op.waitForSelector('[data-testid="cst-link-remove"]', { timeout: 5000 }).catch(() => {});
await op.locator('[data-testid="cst-link-remove"]').click();
await op.waitForSelector('[data-testid="cst-link-none"]', { timeout: 5000 }).catch(() => {});
check('link: removed, no live link', (await op.locator('[data-testid="cst-link-none"]').count()) === 1);
await gp.bringToFront();
await gp.evaluate(() => window.dispatchEvent(new Event('focus')));
await gp.waitForSelector('[data-testid="gc-gone"]', { timeout: 5000 }).catch(() => {});
check('guest: after revoke, gone', (await gp.locator('[data-testid="gc-gone"]').count()) === 1);
await gp.reload({ waitUntil: 'domcontentloaded' });
await gp.waitForSelector('[data-testid="gc"]', { timeout: 30000 }).catch(() => {});
await gp.waitForTimeout(800);
check('guest: a reload stays gone', (await gp.locator('[data-testid="gc-gone"]').count()) === 1);
check('link: no real database call under the stand-in', realRpc === 0, String(realRpc));
await lctx.close();

check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`[${W} ${LANG}] ${results.length - failed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
