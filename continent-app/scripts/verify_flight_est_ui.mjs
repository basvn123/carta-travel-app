// Verifies the trip page's flights and its price (T273, T278, T511; K1
// all-tabs polish, owner notes 86 and 87) in a real browser: Viantra makes up
// no flight, a fare the traveller typed counts once, and no figure holds the
// way from the airport to the bed. Four shared trips, on a desktop (the price
// column) and on a 380 px phone (the pill's total):
//   1. unpriced: two towns on a day with no fare. Both ways are tickets with
//      no figure, no airline and no time; the way there reads Not yet; the
//      parts add up to the total without it.
//   2. own-fare: a typed fare of EUR 240. The price's row says EUR 240, once,
//      and the route holds it.
//   3. own-anchor: the same fare landing at Bergamo with Lake Como as the
//      first stop. Getting around is the hop between the stops alone.
//   4. one-town: one town by public transport. Getting around has no row and
//      no "Not yet": there is nothing to price in it.
//
//   node scripts/verify_flight_est_ui.mjs [url]   (default http://127.0.0.1:$CARTA_PORT or 4173)
//
// Needs a server already running; it does not start one. Exits 1 on a failure.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || `http://127.0.0.1:${process.env.CARTA_PORT || 4173}/`;
mkdirSync('scripts/shots', { recursive: true });

const OWN_FARE = 240;
// A date past every sweep, so no fare is ever found for it, whenever this runs.
const START = `${new Date().getFullYear() + 2}-08-24`;
const stop = (destinationId, nights = 2) => ({ destinationId, nights, activities: [] });
const draft = (extra = {}) => ({
  tripStart: START, stops: [stop('BGY'), stop('VCE')], groupSize: 2, transportPref: 'auto', pace: 'balanced', baggage: 'small',
  label: 'Flight verify trip', ...extra,
});
const hashOf = (d) => `trip=0.${Buffer.from(JSON.stringify(d)).toString('base64url')}`;
const ownFlight = { airline: 'Test Air', costTotal: OWN_FARE, mode: 'fly' };
const CASES = [
  { name: 'unpriced', hash: hashOf(draft()) },
  { name: 'own-fare', hash: hashOf(draft({ ownFlight })) },
  { name: 'own-anchor', hash: hashOf(draft({ stops: [stop('gem:como'), stop('VCE')], anchorId: 'BGY', ownFlight })) },
  { name: 'one-town', hash: hashOf(draft({ stops: [stop('VCE', 3)] })) },
];

let failures = 0;
const check = (name, pass, extra = '') => {
  console.log(`${pass ? 'ok   ' : 'FAIL:'} ${name}${extra && !pass ? `  (${extra})` : ''}`);
  if (!pass) { failures += 1; process.exitCode = 1; }
};

async function openTrip(page, hash) {
  await page.addInitScript(() => {
    for (const k of ['continent.guestMode.v1', 'continent.mapGuideDismissed.v1', 'continent.homeSeen.v1', 'carta.fareNoticeSeen',
      'carta.welcomeSeen', 'carta.welcomeSeen.v1']) localStorage.setItem(k, '1');
    localStorage.setItem('continent.lang.v1', 'en');
  });
  await page.goto(`${BASE}?o=CRL#${hash}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.getByRole('button', { name: 'Open trip' }).click({ timeout: 120000 });
  await page.locator('.tpg-reel .itin-steps').waitFor({ timeout: 120000 });
  await page.waitForTimeout(2500);
  // A pass prompt can sit over the planner for a guest; close it like a person would.
  const pass = page.locator('.pass-overlay .day-saved-close');
  if (await pass.count()) { await pass.first().click(); await page.waitForTimeout(500); }
}

/** What the page says: the route's rows and, where it stands, the price column. */
const read = (page) => page.evaluate(() => {
  const euros = (s) => { const m = String(s || '').replace(/[^0-9.]/g, ''); return m ? Number(m) : NaN; };
  const col = document.querySelector('.tpc');
  return {
    tickets: [...document.querySelectorAll('.itin-flight.ftk')].map((e) => e.innerText.replace(/\s+/g, ' ')),
    route: document.querySelector('.itin-steps').innerText.replace(/\s+/g, ' '),
    typed: [...document.querySelectorAll('.plan-paid-input')].map((e) => euros(e.value)).filter((n) => n > 0),
    hops: [...document.querySelectorAll('.itin-leg-fig .money')].reduce((n, e) => n + euros(e.textContent), 0),
    transfer: document.querySelectorAll('.transfer-picker, .itin-transfer, .itin-airport-hop').length,
    pill: euros(document.querySelector('.tpg-dock-go .money')?.textContent),
    total: col ? Number(col.querySelector('.tpc-n')?.getAttribute('data-total')) : null,
    rows: col ? Object.fromEntries([...col.querySelectorAll('.tpc-line')].map((r) => [r.dataset.tile,
      { eur: r.querySelector('.money') ? Number(r.querySelector('.money').dataset.eur) : null, text: r.innerText.replace(/\s+/g, ' ') }])) : null,
    over: document.documentElement.scrollWidth - window.innerWidth,
  };
});

const browser = await chromium.launch();
try {
  for (const [tag, viewport] of [['desktop', { width: 1360, height: 900 }], ['phone', { width: 380, height: 820 }]]) {
    for (const c of CASES) {
      const page = await browser.newPage({ viewport });
      const at = `[${tag} ${c.name}]`;
      await openTrip(page, c.hash);
      const r = await read(page);
      const seen = JSON.stringify(r).slice(0, 600);
      check(`${at} no airport transfer on the route`, r.transfer === 0, seen);
      check(`${at} no sideways scroll`, r.over <= 1, `${r.over}px`);
      const typed = c.name.startsWith('own');
      if (typed) check(`${at} the route holds the typed fare, once`, r.typed.length === 1 && r.typed[0] === OWN_FARE, seen);
      else {
        check(`${at} the way there and home are two tickets`, r.tickets.length === 2, seen);
        check(`${at} no ticket carries a figure, an airline or a time`, !/[€~]|Ryanair|Wizz|easyJet|\d{2}:\d{2}/i.test(r.tickets.join(' ')), r.tickets.join(' / '));
      }
      if (r.rows) {
        const sum = Object.values(r.rows).reduce((n, x) => n + (x.eur || 0), 0);
        check(`${at} the parts add up to the total`, Math.abs(sum - Math.round(r.total)) < 0.5, `${sum} against ${r.total}`);
        if (typed) check(`${at} getting there is the typed fare`, r.rows.travel?.eur === OWN_FARE, seen);
        else check(`${at} getting there reads Not yet`, r.rows.travel?.eur === null && /not yet/i.test(r.rows.travel?.text || ''), seen);
        if (c.name === 'one-town') check(`${at} getting around has no row and no Not yet`, !r.rows.around, seen);
        else check(`${at} getting around is the hops alone`, r.hops > 0 && Math.abs((r.rows.around?.eur || 0) - r.hops) <= 1.5, `${r.rows.around?.eur} against ${r.hops}`);
      } else check(`${at} the pill holds the total`, r.pill > (typed ? OWN_FARE : 0), seen);
      await page.screenshot({ path: `scripts/shots/flight-${c.name}-${tag}.png` });
      await page.close();
    }
  }
} catch (e) {
  check(String(e.message || e).split('\n')[0], false);
} finally {
  await browser.close();
}
console.log(failures ? `verify_flight_est_ui: ${failures} FAILURES` : 'verify_flight_est_ui OK');
