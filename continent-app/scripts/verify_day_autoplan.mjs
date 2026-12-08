// K1 step D, stage 7 fixes: "Plan them for me" fills every day it counts, and
// the phone map frames the shown day's stops on every day change.
//
// Two bugs this guards:
//   1. The first day of a town started on the render that still held the
//      town's placeholder list (no coordinates), so Viantra's answer matched
//      no place: the day stayed empty while the bar said "planned 7 days".
//   2. An easeTo with padding (an empty day framing its town) left that
//      padding on the map, MapLibre added it to every later fitBounds, the
//      fit did not fit a phone map, and the map kept the last day's town.
//
// Needs a build with the verify seams (VITE_E2E_SEAMS=1, for ?aiplanmock),
// served at CARTA_BASE or http://127.0.0.1:$CARTA_PORT (default 4193).
// Run from inside continent-app/:  node scripts/verify_day_autoplan.mjs
import { chromium } from 'playwright';

const BASE = process.env.CARTA_BASE || `http://127.0.0.1:${Number(process.env.CARTA_PORT) || 4193}`;

let failed = 0;
const fail = (msg) => { failed += 1; console.error('  FAIL:', msg); };
const pass = (msg) => console.log('  ok:', msg);

const draft = {
  tripStart: '2027-05-08',
  stops: [{ destinationId: 'gem:como', nights: 3, activities: [] }, { destinationId: 'VCE', nights: 4, activities: [] }],
  anchorId: 'BGY', groupSize: 2, transportPref: 'auto', pace: 'balanced', baggage: 'small', label: '',
};
const hash = `trip=0.${Buffer.from(JSON.stringify(draft)).toString('base64url')}`;

// Numbered pins inside the part of the phone map the sheet leaves open.
const pinsInView = (page) => page.evaluate(() => {
  const m = document.querySelector('.dayws-map .maplibregl-map');
  if (!m) return { all: 0, inView: 0 };
  const r = m.getBoundingClientRect();
  const all = [...document.querySelectorAll('.dayws-map .maplibregl-marker')];
  const inView = all.filter((e) => {
    const b = e.getBoundingClientRect();
    return b.left >= r.left && b.right <= r.right && b.top >= r.top && b.bottom <= Math.min(r.bottom, innerHeight * 0.55);
  });
  return { all: all.length, inView: inView.length };
});

for (const reducedMotion of ['reduce', 'no-preference']) {
  console.log(`phone 390, motion ${reducedMotion}`);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    for (const k of ['continent.guestMode.v1', 'continent.mapGuideDismissed.v1', 'continent.homeSeen.v1', 'carta.fareNoticeSeen', 'carta.welcomeSeen', 'carta.welcomeSeen.v1']) localStorage.setItem(k, '1');
    localStorage.setItem('continent.lang.v1', 'en');
  });
  try {
    await page.goto(`${BASE}/?o=CRL&aiplanmock=1#${hash}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.locator('.pf-open, button').filter({ hasText: /Open trip/ }).first().click({ timeout: 120000 });
    // K1, reel tabs v2: the trip page opens on the Itinerary; the cost card's
    // total is the Costs tab's below 1024 px, so wait for the page itself.
    await page.locator('.tpg-reel').waitFor({ timeout: 120000 });
    await page.locator('.tpg-plan, .tpg-dock-go').filter({ visible: true }).first().click();
    await page.locator('.pdh').waitFor();
    // Plan them for me is the default choice: Continue, then Plan my days.
    await page.locator('.pdh-foot .btn-primary').click();
    await page.waitForTimeout(400);
    await page.locator('.pdh-foot .btn-primary').click();
    await page.waitForFunction(() => /planned/i.test(document.querySelector('[data-testid=autoplan]')?.innerText || ''), null, { timeout: 90000 });
    const bar = (await page.locator('[data-testid=autoplan]').innerText()).replace(/\s+/g, ' ');
    const counted = Number(bar.match(/planned (\d+)/i)?.[1] || 0);
    const rows = await page.locator('.tdo-day').allInnerTexts();
    const empty = rows.filter((r) => /Nothing planned yet/i.test(r)).length;
    if (counted === rows.length - empty && empty === 0) pass(`the bar counts ${counted} days and every day row is filled`);
    else fail(`the bar counts ${counted}, ${empty} of ${rows.length} rows are empty`);

    await page.locator('.autoplan-close').click().catch(() => {});
    await page.waitForTimeout(1200);
    // The run ended on Venice; Lake Como days must bring the map to Lake Como.
    for (const [label, open] of [
      ['day 2 from All days', () => page.locator('.tdo-day').nth(1).click()],
      // The trip page keeps its own strip in the DOM, hidden behind the day
      // page and first in order (final pass 2: no sheet covered it): the
      // day's strip is the one in .day-ws.
      ['day 5 from the strip', () => page.locator('.day-ws .daystrip-day').nth(4).click()],
      ['day 1 from the strip', () => page.locator('.day-ws .daystrip-day').nth(0).click()],
    ]) {
      await open();
      // The sheet and the map settle in their own time: poll up to 8 s.
      let p = { all: 0, inView: 0 };
      for (let i = 0; i < 16; i += 1) {
        await page.waitForTimeout(500);
        p = await pinsInView(page);
        if (p.all > 0 && p.inView === p.all && i >= 3) break;
      }
      if (p.all > 0 && p.inView === p.all) pass(`${label}: all ${p.all} numbered pins in view`);
      else { fail(`${label}: ${p.inView} of ${p.all} numbered pins in view`); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/autoplan-fail-${reducedMotion}.png` }); }
    }
    // K1, reel tabs v2: the day strip, then the name, then the stops, then
    // Google Maps; the Ask Viantra door; a dated day reads its weekday.
    const order = await page.evaluate(() => {
      const y = (s) => document.querySelector(s)?.getBoundingClientRect().top ?? null;
      return { pills: y('.day-ws .daystrip'), name: y('.dayws-title'), stop: y('.dayt-stop'), acts: y('.dayws-acts'), ask: Boolean(document.querySelector('.day-ask-go')), wd: document.querySelector('.day-ws .daystrip-day.is-on .daystrip-week')?.textContent || '' };
    });
    // In a trip the day's Share sits in the head (DayBody's shareInHead), so
    // Google Maps is that sheet's outside row, not a row after the stops.
    let gmaps = order.acts != null && order.stop < order.acts;
    if (!gmaps && order.acts == null) {
      await page.locator('.dayh .dayh-share').click();
      gmaps = await page.locator('.dayh-share-sheet a.dayh-share-gmaps[href*="google"]').first()
        .waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
    if (order.pills < order.name && order.name < order.stop && gmaps && order.ask) pass('the day reads the strip, name, stops; Google Maps in the head\'s Share; the Ask Viantra door');
    else fail(`day order wrong: ${JSON.stringify({ ...order, gmaps })}`);
    if (order.wd === 'Sat') pass('day 1 in the strip reads its weekday (Sat, 2027-05-08)');
    else fail(`day 1 in the strip reads "${order.wd}", not Sat`);
  } catch (e) {
    fail(e.message.split('\n')[0]);
  }
  // K1, judgement plan B4: Ask Viantra's answer opens at its top (the
  // request, the summary, then the places), not scrolled to the list's end;
  // one Add under the places, a state mark a place, and the quiet row's More
  // keeps the other changes, Change something, Copy and Try again. Its own
  // try, so a miss above does not skip it.
  try {
    // The fill runs inside the Ask Viantra sheet, which may still be open on its last answer.
    if (await page.locator('.dbot').count()) await page.locator('.dbot .dbot-card').first().waitFor({ timeout: 30000 });
    else {
      if (!(await page.locator('.day-ask-go').isVisible().catch(() => false))) await page.locator('.tdo-day').first().click({ timeout: 15000 });
      await page.locator('.day-ask-go').click({ timeout: 15000 });
      // After a fill the door may open on the fill's own ask (no example chips).
      await page.locator('.dbot .dbot-ask, .dbot .dbot-user').first().waitFor({ timeout: 20000 });
      if (!(await page.locator('.dbot .dbot-user').count())) await page.locator('.dbot .dbot-ask').first().click();
      await page.locator('.dbot .dbot-card').first().waitFor({ timeout: 20000 });
    }
    await page.waitForTimeout(600);
    const ans = await page.evaluate(() => {
      const list = document.querySelector('.dbot .dbot-msgs').getBoundingClientRect();
      const users = document.querySelectorAll('.dbot .dbot-user');
      const u = users[users.length - 1].getBoundingClientRect();
      const sums = document.querySelectorAll('.dbot .dbot-bot > p');
      const s = sums[sums.length - 1]?.getBoundingClientRect();
      const row = document.querySelector('.dbot .dbot-row')?.getBoundingClientRect();
      return {
        atTop: u.top >= list.top - 1 && u.top - list.top < 16,
        summary: Boolean(s && s.bottom <= list.bottom),
        firstRow: Boolean(row && row.top >= list.top && row.bottom <= list.bottom),
        adds: document.querySelectorAll('.dbot .dbot-add').length,
        marks: document.querySelectorAll('.dbot .dbot-row-state').length === document.querySelectorAll('.dbot .dbot-row').length,
      };
    });
    if (ans.atTop && ans.summary && ans.firstRow) pass('Ask Viantra: the answer opens at the top, the request, the summary and the first place in view');
    else fail(`Ask Viantra: the answer opens scrolled ${JSON.stringify(ans)}`);
    if (ans.adds === 1 && ans.marks) pass('Ask Viantra: one Add under the places and a state mark on each place');
    else fail(`Ask Viantra: adds ${ans.adds}, marks ${ans.marks}`);
    await page.locator('.dbot .dbot-more').click();
    const more = (await page.locator('#dbot-more-row .btn').allInnerTexts()).join('|');
    if (/Change something/.test(more) && /Copy/.test(more) && /Try again/.test(more)) pass('Ask Viantra: More holds Change something, Copy and Try again');
    else fail(`Ask Viantra: More holds "${more}"`);
    await page.locator('.dbot .dbot-more').click();
    await page.waitForTimeout(300);
    // K1, the Fable judgement of the days (fixes 1 and 2): the newest
    // answer's Add is pinned outside the scrolling list and in view, no
    // place is cut at the list's fold, a place not on the day draws no empty
    // ring, the button says "Replace" on a day that has stops, and the dark
    // Undo line after it puts the day's stops back.
    const pin = await page.evaluate(() => {
      const add = document.querySelector('.dbot .dbot-add');
      const a = add.getBoundingClientRect();
      const list = document.querySelector('.dbot .dbot-msgs').getBoundingClientRect();
      const held = Boolean(document.querySelector('.dbot.is-sheet.is-held'));
      const bots = document.querySelectorAll('.dbot .dbot-bot');
      const cut = [...bots[bots.length - 1].querySelectorAll('.dbot-row')].filter((r) => {
        const b = r.getBoundingClientRect();
        return b.top < list.bottom - 2 && b.bottom > list.bottom + 2;
      }).length;
      return {
        pinned: !add.closest('.dbot-msgs'), inView: a.top >= 0 && a.bottom <= window.innerHeight, held, cut,
        rings: [...document.querySelectorAll('.dbot .dbot-row-state:not([data-on])')].filter((s) => getComputedStyle(s).borderTopColor !== 'rgba(0, 0, 0, 0)').length,
        label: add.textContent.trim(), stops: document.querySelectorAll('.dayt-stop').length,
      };
    });
    if (pin.pinned && pin.inView && (!pin.held || pin.cut === 0) && pin.rings === 0) pass('Ask Viantra: Add is pinned in view, no place cut at the fold, no empty ring');
    else fail(`Ask Viantra: Add or the fold ${JSON.stringify(pin)}`);
    if (pin.stops > 0 ? /^Replace Day \d+ with this$/.test(pin.label) : /^Add to Day \d+$/.test(pin.label)) pass('Ask Viantra: the button says Replace on a day with stops, Add on an empty one');
    else fail(`Ask Viantra: the button reads "${pin.label}" with ${pin.stops} stops on the day`);
    const names = () => page.evaluate(() => [...document.querySelectorAll('.dayt-stop .dayt-name')].map((e) => e.firstChild?.textContent.trim()).join('|'));
    const before = await names();
    await page.locator('.dbot .dbot-add').click();
    await page.locator('.day-undo').waitFor({ timeout: 10000 });
    const lineText = (await page.locator('.day-undo').innerText()).replace(/\s+/g, ' ').trim();
    await page.waitForTimeout(600);
    const applied = await names();
    await page.locator('.day-undo button').first().click();
    await page.waitForTimeout(900);
    const after = await names();
    if ((pin.stops > 0 ? /^Day \d+ replaced/.test(lineText) : /^Added to Day \d+/.test(lineText)) && applied.length > 0 && after === before) pass('Ask Viantra: the dark line follows the Add, and Undo puts the day back as it was');
    else fail(`Ask Viantra: Undo after Add: line "${lineText}", before "${before}", applied "${applied}", after Undo "${after}"`);
  } catch (e) {
    fail(`Ask Viantra answer: ${e.message.split('\n')[0]}`);
    if (process.env.SHOTS) {
      await page.screenshot({ path: `${process.env.SHOTS}/autoplan-ask-fail-${reducedMotion}.png` });
      console.log(await page.evaluate(() => {
        const b = document.querySelector('.dbot .dbot-more')?.getBoundingClientRect();
        const hit = b ? document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) : null;
        return JSON.stringify({ dbots: document.querySelectorAll('.dbot').length, more: document.querySelectorAll('.dbot .dbot-more').length, hit: hit?.className || null });
      }));
    }
  }
  await browser.close();
}

if (failed) { console.error(`verify_day_autoplan: ${failed} failure(s)`); process.exit(1); }
console.log('verify_day_autoplan: all ok');
