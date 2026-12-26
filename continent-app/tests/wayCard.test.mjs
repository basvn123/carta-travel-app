// E4c (ROADMAP D13), the judge of 2026-12-23: the place card's total holds the plane way its own plate shows. The card
// is rendered as the page renders it (vite, no browser), on the way-there golden catalogue and its stand-in sweep.
// Run: node --test tests/wayCard.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { DEPART, HOMES, NOW, RETURN, flightFile } from "../scripts/eval/lib/way-engine.mjs";

// The price alert under the card asks for the signed-in account; it is no part of the price, so it renders nothing here.
const noAlert = { name: "no-price-alert", enforce: "pre", load: (id) => (id.includes("/PriceAlertControl.jsx") ? "export const PriceAlertControl = () => null;" : null) };
const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent", optimizeDeps: { noDiscovery: true }, plugins: [noAlert] });
// React says on every server render that a layout effect does not run there; the card draws the same without it.
const say = console.error;
console.error = (...a) => { if (!String(a[0]).includes("useLayoutEffect does nothing on the server")) say(...a); };
test.after(() => vite.close());
/** The modules one after the other: all at once on a busy machine, one can wait past vite's own 60 seconds. */
async function inTurn(paths) {
  const out = [];
  for (const p of paths) out.push(await vite.ssrLoadModule(p));
  return out;
}
const [{ DestPriceCard }, { waysThere }, { FirstRunContext }, { I18nProvider }, { withFlags }, { partyOf }, { atDates, DEFAULT_PRICE_REQUEST }, { withOriginRoutes, destAnchor }, firstRun] = await inTurn([
  "/src/browse/DestPriceCard.jsx", "/src/browse/placeWays.js", "/src/lib/firstRunContext.js", "/src/i18n/index.jsx",
  "/src/lib/flags.js", "/src/lib/travelWay.js", "/src/lib/price/request.js", "/src/lib/origins.js", "/src/lib/firstRun.js",
]);

const FX = JSON.parse(readFileSync(new URL("./fixtures/logic-golden/way-places.json", import.meta.url), "utf8"));
const { destinations } = withOriginRoutes({ destinations: structuredClone(FX.destinations), meta: { origins: FX.origins } }, "BRU");
const file = flightFile("BRU");
const NIGHTS = 4;
const DAY = { dayEur: 100, stayEur: 60, foodEur: 40, stayLevel: "city", foodLevel: "city", lines: [{ key: "bed", status: "included", eur: 60, basis: { tier: "home" } }, { key: "food", status: "included", eur: 40 }] };

/** What the card prints, in whole euros: the receipt's lines, its total, the plates of the ways and the notes under them. */
function card({ id, mode = "plane", people = 2, babies = 0, flags = {}, fare = null, excluded = [] }) {
  const realNow = Date.now;
  Date.now = () => NOW;
  if (fare) typed(id, fare);
  try {
    return withFlags({ E4: "new", E2: "old", ...flags }, () => {
      const dest = destinations[id];
      const choices = { group_size: people, babies, origin: "BRU", stay_tier: "home", lifestyle: {} };
      const priceRequest = { ...atDates(DEFAULT_PRICE_REQUEST, DEPART, RETURN), transport: mode, excluded };
      const ways = waysThere({ dest, anchor: destAnchor(dest) || null, allDests: destinations, chosen: mode, home: HOMES.BRU, party: partyOf(choices), flights: [file], request: priceRequest });
      const ctx = { choices, departDate: DEPART, returnDate: RETURN, defaultDates: { start: DEPART, end: RETURN }, priceRequest,
        indices: new Map([[id, DAY]]), data: { destinations, flights: file, meta: { origins: FX.origins } }, dateBounds: {} };
      const html = renderToStaticMarkup(React.createElement(I18nProvider, {},
        React.createElement(FirstRunContext.Provider, { value: ctx }, React.createElement(DestPriceCard, { dest, city: dest.city, ways }))));
      const words = (s) => s.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/\s+/g, " ").trim();
      const eur = (s) => { const m = /\u20ac\s?([\d.,]+)/.exec(s.replace(/<[^>]+>/g, "")); return m ? Number(m[1].replace(/\D/g, "")) : null; }; // whole euros, the machine's own thousands mark
      const receipt = /<dl class="tcard-lines[\s\S]*?<\/dl>/.exec(html)[0];
      const rows = [...receipt.matchAll(/<dt[\s\S]*?<\/dd>/g)].map((m) => ({ text: words(m[0]), eur: eur(m[0]) }));
      return { html, rows, ways, total: rows.find((r) => /^Total/.test(r.text))?.eur, hire: rows.filter((r) => /Car hire/.test(r.text)), plane: ways?.rows.find((w) => w.mode === "plane") || null, seats: people };
    });
  } finally { Date.now = realNow; delete globalThis.window; }
}
/** A device that holds the traveller's own fare for one place. */
function typed(id, eur) {
  const m = new Map();
  const off = () => {};
  globalThis.window = {
    localStorage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) },
    matchMedia: () => ({ matches: false, addEventListener: off, removeEventListener: off }), addEventListener: off, removeEventListener: off,
  };
  firstRun.writeOwnFare(`dest:${id}`, { costTotal: eur });
}
const STAY = (people) => 100 * NIGHTS * people;

test("E4c: by plane the card's total is its own plate and the stay, and no hire car is guessed into either", () => {
  for (const [id, people] of [["PMI", 2], ["gem:annecy", 2], ["PMI", 4], ["LIS", 2]]) {
    const c = card({ id, people });
    assert.ok(id === "LIS" || destinations[id].local_transport.car_needed, `${id}: its category words ask for a car`);
    assert.ok(Math.abs(c.total - STAY(people) - c.plane.perPerson * people) <= 1, `${id} for ${people}: ${c.total} against plate ${c.plane.perPerson * people} and stay ${STAY(people)}`);
    assert.equal(c.hire.length, 0, "no hire line");
    assert.equal(c.rows.filter((r) => r.eur != null && !/^Total/.test(r.text)).reduce((n, r) => n + r.eur, 0), c.total, "the lines add up");
  }
});

test("E4c: a fare the traveller typed is the whole way there", () => {
  assert.equal(card({ id: "PMI", fare: 300 }).total, STAY(2) + 300);
  assert.equal(card({ id: "PMI", people: 4, babies: 1, fare: 300, flags: { E2: "new" } }).total, STAY(4) + 300);
});

test("E4: a dearer way than the cheapest says why it stands open: the hours, or that the traveller chose it", () => {
  const any = card({ id: "gem:annecy", mode: "any" });
  const { pick, cheapest } = any.ways;
  assert.notEqual(pick, cheapest, "Annecy opens on a dearer way");
  assert.match(any.html, /door to door, against/);
  assert.ok(!any.html.includes("way-yours"));
  const mine = card({ id: "gem:annecy", mode: "plane" });
  assert.equal(mine.ways.pick, "plane");
  assert.match(mine.html, /way-yours[^>]*>Plane: your choice\./);
  assert.ok(!card({ id: "gem:annecy", mode: "plane", flags: { E4: "old" } }).html.includes("way-yours"));
});

test("E4: with the flag at old the card has no hire line and no line about the way", () => {
  assert.equal(card({ id: "PMI", flags: { E4: "old" } }).total, STAY(2) + 388, "the fare and the stay, as before");
  assert.equal(card({ id: "PMI", fare: 300, flags: { E4: "old" } }).total, STAY(2) + 300);
  for (const q of [{ id: "PMI" }, { id: "PMI", mode: "car" }, { id: "gem:annecy", mode: "plane" }, { id: "PMI", fare: 300 }]) {
    const c = card({ ...q, flags: { E4: "old" } });
    assert.equal(c.hire.length, 0);
    assert.ok(!/way-chosen-missing|way-needs-ferry/.test(c.html));
  }
});

test("E4c: the ferry line only for a traveller who chose the car, and never two lines", () => {
  const car = card({ id: "PMI", mode: "car" });
  assert.ok(car.html.includes("way-needs-ferry"));
  assert.ok(!car.html.includes("way-chosen-missing"), "one line, not two");
  for (const mode of ["any", "plane"]) assert.ok(!/way-needs-ferry|way-chosen-missing/.test(card({ id: "PMI", mode }).html), mode);
  assert.ok(card({ id: "PMI", mode: "train" }).html.includes("way-chosen-missing"));
});
