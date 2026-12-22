// ROADMAP F3, K1: the interests sheet under Account, at a phone and a desktop
// width. DOM checks, no screenshots unless SHOTS is set:
//   1. With seeded saves and trips, tiles render, and every tile that rests on
//      evidence has a "Not me" of at least 44 px high.
//   2. A tap on a tile is a Yes, "Not me" a no; both are stored in
//      carta.taste.v1 and survive a reload; a second "Not me" takes it back.
//   3. The evidence fold lists what each interest rests on, item by item.
//   4. No sideways scroll.
// Needs a dev server: npx vite --port 5231
// Run from continent-app/:  CARTA_PORT=5231 node scripts/verify_taste_profile.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const PORT = Number(process.env.CARTA_PORT) || 5231;
const URL_ = `http://127.0.0.1:${PORT}/?tab=account&accountmock`;
const SHOTS = process.env.SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const SEED = {
  userId: null,
  trips: [
    { id: 't1', name: 'Coast', at: '2026-10-01', destIds: ['OPO', 'NAP', 'LIS'] },
    { id: 't2', name: 'Island', at: '2026-09-01', destIds: ['PMI', 'DBV', 'SPU'] },
  ],
  saves: ['NCE', 'BCN', 'VCE', 'FAO', 'AGP'].map((id) => ({ key: `dest:${id}`, kind: 'dest', id, name: id })),
};

let failed = 0;
const check = (pass, msg) => {
  if (pass) console.log('  ok:', msg);
  else { console.error('FAIL:', msg); failed += 1; }
};

async function openSheet(page) {
  await page.goto(URL_, { waitUntil: 'commit' });
  await page.locator('[data-choice=interests]').waitFor({ timeout: 90000 });
  await page.waitForTimeout(2500);   // the catalogue behind the lift
  await page.locator('[data-choice=interests]').click();
  await page.locator('.cho-no').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
}

async function run(width, height, label) {
  console.log(`${label} (${width} x ${height})`);
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((seed) => localStorage.setItem('carta.tasteInputs.v1', JSON.stringify(seed)), SEED);
  await openSheet(page);

  const cells = page.locator('.cho-cell', { has: page.locator('.cho-no') });
  const n = await cells.count();
  check(n >= 2, `${n} tiles rest on evidence`);
  const heights = await page.locator('.cho-no').evaluateAll((e) => e.map((x) => x.getBoundingClientRect().height));
  check(heights.every((h) => h >= 44), 'every "Not me" is 44 px high or more');

  await cells.nth(0).locator('.cho-no').click();
  await cells.nth(1).locator('.cho-tile').click({ position: { x: 90, y: 90 } });
  const verdicts = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('carta.taste.v1') || '{}').verdicts || {}).map((v) => v.v).sort());
  check(verdicts.join() === 'accept,reject', `stored verdicts: ${verdicts.join(', ')}`);
  await openSheet(page);
  check(await page.locator('.cho-tile.is-no').count() === 1, 'the no survives a reload');
  check(await page.locator('.cho-tile[aria-pressed=true]').count() === 1, 'the yes survives a reload');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/taste-${label}.png` });
  await page.locator('.cho-cell', { has: page.locator('.is-no') }).locator('.cho-no').click();
  check(await page.locator('.cho-tile.is-no').count() === 0, 'a second press takes the no back');

  await page.locator('.cho-fold').click();
  const toggle = page.locator('.tp-all-toggle').first();
  await toggle.click();
  const listId = await toggle.getAttribute('aria-controls');
  check(await page.locator(`#${listId} .tp-all-row`).count() > 0, 'the evidence lists its items');
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(sideways <= 1, 'no sideways scroll');
  check(!errors.length, `no page errors ${errors.join(' | ')}`);
  await browser.close();
}

await run(390, 844, 'phone');
await run(1440, 900, 'desktop');
if (failed) { console.error(`${failed} check(s) failed`); process.exit(1); }
console.log('taste profile: all checks passed');
