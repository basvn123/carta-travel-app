// No word is cut on the day strip or in "Your days" (owner: cut words are the worst fault).
//
// Opens six trips (short stays, one-day stops, a long one, and three opened in the middle of a long stay) in six languages at the widths of a
// small phone, a phone, a tablet and a desktop, turns the screen and back on the last three, and looks at every word a traveller sees in
//   1. the strip of days on the trip page,
//   2. the choices of "Plan your days", second step,
//   3. the strip on All days and on a day.
// A word fails when it sticks out of its bracket, its choice, the choices' track or the sheet, or
// when its box holds more than it shows (an ellipsis). A bracket with nothing in it, a long name that
// starts in the fade and a figure off the middle of the ticket fail too. Needs a build with data, as verify_day_workspace.
//
// Run from inside continent-app/:  node scripts/verify_day_labels.mjs [url]
//   LANGS=nl,de WIDTHS=360,390 ONLY=weeks SHOTS=<folder> narrow the run and keep pictures
import { chromium } from 'playwright';

const BASE = (process.argv[2] || `http://127.0.0.1:${Number(process.env.CARTA_PORT) || 4193}`).replace(/\/$/, '');
const LANGS = (process.env.LANGS || 'en,nl,de,fr,es,it').split(',');
const WIDTHS = (process.env.WIDTHS || '360,390,820,1180,1440').split(',').map(Number);
const SHOTS = process.env.SHOTS || '';
const HEIGHT = { 360: 740, 390: 844, 820: 1180, 1180: 820, 1440: 900 };
const stop = (destinationId, nights) => ({ destinationId, nights, activities: [] });
const TRIPS = {
  short: [stop('gem:como', 1), stop('VCE', 2)],
  ones: [stop('gem:como', 1), stop('VCE', 1), stop('SZG', 1), stop('BCN', 4)],
  long: [stop('gem:como', 2), stop('VCE', 1), stop('SZG', 9)],
  weeks: [stop('gem:rothenburg', 7), stop('gem:como', 7)],
  fortnight: [stop('VCE', 14)],
  turn: [stop('BCN', 3), stop('gem:rothenburg', 10), stop('gem:como', 2)],
};
// The day to open in the planner: the last of a stay with a long name, the first after it, the middle of a fortnight, and a day deep in a strip that scrolls.
const OPENS = { weeks: [7, 8], fortnight: [7], turn: [8] };
// Counted from today, so the ticket always has two figures (24) and three (134) to show. The fortnight is under way: the
// trip page opens on its seventh day.
const ahead = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const START = { short: ahead(24), fortnight: ahead(-6) };
const hashOf = (stops, tripStart = ahead(134)) => `trip=0.${Buffer.from(JSON.stringify({ tripStart, stops, anchorId: 'BGY', groupSize: 2, transportPref: 'auto', pace: 'balanced', baggage: 'small', label: '' })).toString('base64url')}`;

// saved.openTrip and pf.home.more.open in the six languages: a shared trip's own button.
const OPEN = /Open trip|Open reis|Reis openen|Reise öffnen|Ouvrir le voyage|Abrir viaje|Apri (il )?viaggio/;

let failed = 0;
let looked = 0;

/** Every word on show inside `root` that sticks out of a box it belongs to. */
const cutWords = (page, root) => page.evaluate((sel) => {
  const boxes = ['.daystrip-bracket', '.seg-item', '.seg', '.ui-chip', '.btn', '.fsheet'];
  const cut = [];
  let words = 0;
  for (const el of document.querySelectorAll(sel)) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      const at = node.parentElement;
      if (!node.data.trim() || at.closest('.sr-only') || !at.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const w = range.getBoundingClientRect();
      if (!w.width) continue;
      words += 1;
      const out = boxes.map((b) => at.closest(b)).filter(Boolean)
        .find((b) => { const r = b.getBoundingClientRect(); const scrolls = b.matches('.fsheet'); // its body scrolls: below the fold is not cut
          return w.left < r.left - 1 || w.right > r.right + 1 || (!scrolls && (w.top < r.top - 1 || w.bottom > r.bottom + 1)); });
      const short = getComputedStyle(at).overflowX !== 'visible' && at.scrollWidth > at.clientWidth + 1;
      if (out || short) cut.push(`"${node.data.trim()}" ${out ? `out of .${out.classList[0]}` : 'ends in dots'}`);
    }
  }
  return { cut, words };
}, root);

/**
 * A strip, and the trip page's ticket: no bracket without a sign in it; the chosen day, the chosen town's words, and those of the
 * first town in view while its days leave room for them, whole in the clear part of a strip that scrolls; the same air left and right of the ticket's
 * figure, and its words on two lines at most (German, Spanish and Italian three).
 */
const PAINTED = 12; // the ticket's terracotta edge with its dots, TripSummary.css .tpg-stub::before
const oddParts = (page, root) => page.evaluate(([painted, sel]) => {
  const odd = [];
  const wrap = [...document.querySelectorAll(sel)].find((x) => x.checkVisibility()).closest('.daystrip-wrap');
  const view = wrap.getBoundingClientRect();
  const left = view.left + (wrap.classList.contains('has-more-l') ? 56 : 0);
  const right = view.right - (wrap.classList.contains('has-more-r') ? 56 : 0);
  const all = [...wrap.querySelectorAll('.daystrip-bracket[data-from]')];
  const first = all.find((b) => b.getBoundingClientRect().right > left + 20);
  for (const b of all) {
    const label = b.querySelector(':scope > .daystrip-label');
    const r = label?.getBoundingClientRect();
    if (!r?.width) { odd.push(`an empty bracket at day ${b.dataset.from}`); continue; }
    const out = Math.round(Math.max(left - r.left, r.right - right));
    const box = b.getBoundingClientRect();
    const room = Math.min(box.right, right) - Math.max(box.left, left) >= r.width + 20; // 20: the bracket's own air
    if (((b === first && room) || b.classList.contains('is-on')) && out > 1) odd.push(`"${label.textContent}" is ${out} px in the fade or gone`);
  }
  const day = wrap.querySelector('.daystrip-day.is-on')?.getBoundingClientRect();
  if (day && (day.left < left - 1 || day.right > right + 1)) odd.push(`the chosen day is ${Math.round(Math.max(left - day.left, day.right - right))} px in the fade or gone`);
  const three = /^(de|es|it)/.test(document.documentElement.lang); // a word a line, as before the ticket grew with its figure
  const stub = document.querySelector('.tpg-stub');
  const figure = stub?.checkVisibility() && stub.querySelector('b'); // the trip page stays under the planner, out of sight
  if (figure) {
    stub.style.transition = 'none';
    stub.style.rotate = 'none';
    const box = stub.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(figure);
    const f = range.getBoundingClientRect();
    const [left, right] = [f.left - box.left - painted, box.right - f.right];
    stub.style.rotate = '';
    const words = stub.querySelector('span');
    const lines = Math.round(words.offsetHeight / parseFloat(getComputedStyle(words).lineHeight));
    if (lines > (three ? 3 : 2)) odd.push(`"${words.textContent}" on the ticket takes ${lines} lines`);
    if (left < 4 || right < 4 || Math.abs(left - right) > 2) odd.push(`"${figure.textContent}" on the ticket has ${left.toFixed(1)} px left and ${right.toFixed(1)} right`);
  }
  return odd;
}, [PAINTED, root]);

const browser = await chromium.launch();
for (const width of WIDTHS) {
  for (const lang of LANGS) {
    for (const [trip, stops] of Object.entries(TRIPS).filter(([k]) => !process.env.ONLY || process.env.ONLY.split(',').includes(k))) {
      const ctx = await browser.newContext({ viewport: { width, height: HEIGHT[width] || 900 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block', reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      await page.addInitScript((l) => {
        for (const k of ['continent.guestMode.v1', 'continent.mapGuideDismissed.v1', 'continent.homeSeen.v1', 'carta.fareNoticeSeen', 'carta.welcomeSeen', 'carta.welcomeSeen.v1']) localStorage.setItem(k, '1');
        localStorage.setItem('continent.lang.v1', l);
      }, lang);
      const look = async (where, root) => {
        const { cut, words } = await cutWords(page, root);
        looked += words;
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${lang}-${width}-${trip}-${where}.png` });
        const odd = root.endsWith('.daystrip') ? await oddParts(page, root) : [];
        if (cut.length || odd.length || !words) { failed += 1; console.error(`  FAIL ${width} ${lang} ${trip} ${where}: ${words ? [...cut, ...odd].join('; ') : 'no words found'}`); }
      };
      try {
        await page.goto(`${BASE}/?o=CRL#${hashOf(stops, START[trip])}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
        await page.locator('button').filter({ hasText: OPEN }).filter({ visible: true }).first().click({ timeout: 120000 });
        await page.locator('.tpg-reel .daystrip').waitFor({ timeout: 120000 });
        await page.waitForTimeout(900);
        await look('trip', '.tpg-reel .daystrip');
        await page.locator('.tpg-plan, .tpg-dock-go').filter({ visible: true }).first().click();
        await page.locator('.pds-go').waitFor();
        if (trip === 'short') {
          await page.locator('.pds-go').click();
          await page.locator('.pdh-prefs').waitFor();
          await page.waitForTimeout(400);
          await page.locator('.pdh-prefs .seg').scrollIntoViewIfNeeded();
          await look('choices', '.pdh-prefs');
          await page.locator('.pdh-foot .btn').first().click();
        }
        await page.locator('.pds-way').nth(2).click();
        await page.locator('.pds-go').click();
        await page.locator('.tdo-day').first().waitFor();
        await page.waitForTimeout(900);
        await look('all', '.tdo .daystrip');
        const [open, ...then] = OPENS[trip] || [2];
        await page.locator('.tdo-day').nth(open - 1).click();
        await page.locator('.day-ws .daystrip-day.is-on').filter({ visible: true }).first().waitFor();
        await page.waitForTimeout(700);
        await look(`day${open}`, '.day-ws .daystrip');
        for (const n of then) {
          await page.locator('.day-ws .daystrip-day').filter({ visible: true }).nth(n - 1).click();
          await page.waitForTimeout(700);
          await look(`day${n}`, '.day-ws .daystrip');
        }
        if (OPENS[trip]) {
          const upright = page.viewportSize();
          for (const [name, size] of [['turned', { width: upright.height, height: upright.width }], ['back', upright]]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(700);
            await look(name, '.day-ws .daystrip');
          }
        }
      } catch (e) { failed += 1; console.error(`  FAIL ${width} ${lang} ${trip}: ${e.message.split('\n')[0]}`); }
      await ctx.close();
    }
  }
  console.log(`${width}: done, ${looked} words so far, ${failed} failure(s)`);
}
await browser.close();
console.log(failed ? `${failed} FAILED` : `All ${looked} words whole.`);
process.exitCode = failed ? 1 : 0;
