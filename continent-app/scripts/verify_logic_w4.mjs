// Logic wave 4 (ROADMAP D13, D12, D22, G4): DOM checks with flag E4 on (build with config/flags.json E4 "new").
// At 390, 820, 1180 and 1440, and a width sweep, on real places of the shipped data:
//   - Annecy with the plane chosen: the card opens on the plane and names the airport it prices ("Fly to GVA"), not a car (K-2, B-3, B-14)
//   - Palma with the car chosen: the card says "By car: this place needs a ferry." (H-4, B-2)
//   - Bruges with the train chosen: the plate that is on is the train, and no "quicker way" line (K-11)
//   - no page error, no sideways scroll
//
//   node scripts/verify_logic_w4.mjs [url]     (default http://localhost:$CARTA_PORT or 4173)
import { chromium } from 'playwright';
import { mirrorData } from './lib/dataMirror.mjs';

const URL = process.argv[2] || `http://localhost:${process.env.CARTA_PORT || 4173}/`;
const browser = await chromium.launch();
const checks = [];
const check = (label, ok, note = '') => checks.push({ label, ok, note });
const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

const open = async (viewport, hash, search) => {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
  await mirrorData(page);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('continent.lang.v1', 'en');
      localStorage.setItem('continent.guestMode.v1', '1');
      localStorage.setItem('continent.homeSeen.v1', '1');
      localStorage.setItem('carta.welcomeSeen.v1', '1');
    } catch { /* storage unavailable */ }
  });
  await page.goto(`${URL}${search}${hash}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(4000);
  return { page, errors };
};
const waysOf = async (page) => {
  await page.locator('.tcard-way').first().waitFor({ timeout: 45000 }).catch(() => {});
  return page.evaluate(() => ({
    on: document.querySelector('.tcard-way.is-on .tcard-way-name')?.textContent?.trim() || '',
    all: [...document.querySelectorAll('.tcard-way-name')].map((e) => e.textContent.trim()),
    pickLine: [...document.querySelectorAll('.tcard-note')].map((e) => e.textContent).find((x) => /quicker way/.test(x)) || '',
  }));
};
const textOf = async (page, testid) => {
  const loc = page.locator(`[data-testid="${testid}"]`).first();
  const ok = await loc.waitFor({ state: 'attached', timeout: 15000 }).then(() => true, () => false);
  return { ok, text: ok ? ((await loc.textContent()) || '').trim() : '', visible: ok ? await loc.isVisible() : false };
};

const SIZES = [['phone 390', 390, 844], ['tablet 820', 820, 1180], ['tablet 1180', 1180, 820], ['desktop 1440', 1440, 900]];
for (const [label, width, height] of SIZES) {
  try {
    const a = await open({ width, height }, '#dest=gem:annecy', '?g=2&t=plane');
    const w = await waysOf(a.page);
    // With a fare the card opens on the flight and names the airport it prices; the shipped sweep may hold none for this day,
    // then the card must say the plane is not priced instead of opening on another way unannounced (K-2).
    const miss = await textOf(a.page, 'way-chosen-missing');
    check(`${label}: Annecy with the plane chosen names the flight's airport or says the plane is not priced`,
      /GVA|LYS/.test(w.on) || (miss.ok && /^Plane is not priced for this place/.test(miss.text)), `on: ${w.on}; note: ${miss.text}; all: ${w.all.join(' | ')}`);
    check(`${label}: Annecy does not scroll sideways`, await noSideways(a.page));
    check(`${label}: no page error (Annecy)`, a.errors.length === 0, a.errors.join(' | '));
    await a.page.close();

    const b = await open({ width, height }, '#dest=PMI', '?g=2&t=car');
    const f = await textOf(b.page, 'way-needs-ferry');
    check(`${label}: Palma by car says it needs a ferry`, f.ok && f.visible && f.text === 'By car: this place needs a ferry.', f.text);
    check(`${label}: Palma does not scroll sideways`, await noSideways(b.page));
    check(`${label}: no page error (Palma)`, b.errors.length === 0, b.errors.join(' | '));
    await b.page.close();

    const c = await open({ width, height }, '#dest=gem:bruges', '?g=2&t=train');
    const t = await waysOf(c.page);
    check(`${label}: Bruges with the train chosen opens on the train`, /train/i.test(t.on), `on: ${t.on}; all: ${t.all.join(' | ')}`);
    check(`${label}: no "quicker way" line over a chosen way`, t.pickLine === '', t.pickLine);
    check(`${label}: no page error (Bruges)`, c.errors.length === 0, c.errors.join(' | '));
    await c.page.close();
  } catch (e) { check(`${label}: ran`, false, String(e).split('\n')[0]); }
}

for (const width of [320, 360, 414, 600, 768, 1024, 1280, 1680]) {
  try {
    const { page } = await open({ width, height: 900 }, '#dest=gem:annecy', '?g=2&t=plane');
    await waysOf(page);
    check(`sweep ${width}: no sideways scroll`, await noSideways(page));
    await page.close();
  } catch (e) { check(`sweep ${width}: ran`, false, String(e).split('\n')[0]); }
}

await browser.close();
for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.label}${c.ok || !c.note ? '' : `  [${c.note}]`}`);
const bad = checks.filter((c) => !c.ok).length;
console.log(`${checks.length - bad} of ${checks.length} checks pass`);
process.exit(bad ? 1 : 0);
