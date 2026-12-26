// E4 (ROADMAP D10, D13; programme lead, 2026-12-26): a place only a ferry reaches is priced to the shore and every
// figure it stands in says the ferry is not in it. Before, the old path priced it as if the flight or the drive ended in
// its street, and the first version of E4 gave it no price at all.
// Run: node --test tests/ferryLeftOut.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { withFlags } from "../src/lib/flags.js";
import { ferryLeftOut, shoreOf } from "../src/lib/price/ferry.js";
import { planeRoutes, planeWay } from "../src/lib/price/planeWay.js";
import { groundReturn, partyOf, wayFor } from "../src/lib/travelWay.js";
import { wayRowsFor } from "../src/lib/settings/ways.js";
import { priceFigure, priceSortValue } from "../src/lib/settings/prices.js";
import { receiptLines, wayLegNote } from "../src/lib/price/priceSheet.js";
import { waysThere } from "../src/browse/placeWays.js";
import { quoteTrip, tripLines } from "../src/lib/tripTotal.js";
import { costTiles, tileNotYet } from "../src/lib/price/tiles.js";
import { budgetCheck } from "../src/planner/flow/budget.js";
import { tripPriceView } from "../src/planner/trip/tripPrice.js";
import { buildSlots } from "../src/lib/recommend/slots.js";
import { tripVerdict } from "../src/lib/recommend/budgetCompass.js";
import { totalUnit } from "../src/planner/finder/priceCard.js";
import { airportThatFlies, airportsLeft } from "../src/browse/otherAirport.js";
import { atDates, DEFAULT_PRICE_REQUEST } from "../src/lib/price/request.js";
import { rule } from "../src/lib/price/config.js";
import { legTransportOptions } from "../src/lib/transport.js";

const NEW = (fn) => withFlags({ E4: "new" }, fn);
const OLD = (fn) => withFlags({ E4: "old" }, fn);
const NOW = Date.parse("2027-01-10T12:00:00Z");
const HOME = { lat: 50.85, lon: 4.35, name: "Brussels", iso2: "BE" };

const place = (id, city, iso2, lat, lon, more = {}) => [id, { id, city, iso2, country: iso2, lat, lon, tier: "gem", local_transport: {}, ...more }];
const airport = (iata, city, iso2, lat, lon, more = {}) => place(iata, city, iso2, lat, lon, { tier: "airport", iata, ...more });
const near = (iata, transfer_min) => ({ iata, transfer_min });
const DESTS = Object.fromEntries([
  airport("ATH", "Athens", "GR", 37.98, 23.73),
  airport("PMO", "Palermo", "IT", 38.12, 13.36),
  airport("AMS", "Amsterdam", "NL", 52.37, 4.9),
  airport("OLB", "Olbia (Costa Smeralda)", "IT", 40.92, 9.5),
  place("helder", "Den Helder", "NL", 52.96, 4.76),
  place("texel", "De Koog", "NL", 53.1, 4.76, { airports: [near("AMS", 105)] }),
  place("hydra", "Hydra", "GR", 37.35, 23.47, { local_transport: { road_connected: false }, airports: [near("ATH", 94)] }),
  place("reggio", "Reggio Calabria", "IT", 38.11, 15.65),
  place("milazzo", "Milazzo", "IT", 38.22, 15.24),
  place("cefalu", "Cefalù", "IT", 38.04, 14.02, { airports: [near("PMO", 60)] }),
  place("bonifacio", "Bonifacio", "FR", 41.39, 9.16, { airports: [near("OLB", 90)] }),
  place("nuoro", "Nuoro", "IT", 40.32, 9.33, { airports: [near("OLB", 80)] }),
  place("lyon", "Lyon", "FR", 45.76, 4.84),
]);
const checked = Math.floor((NOW - 86400000) / 60000);
const sweep = (from, codes) => {
  const day = (code, dep, arr) => Object.fromEntries(Array.from({ length: 28 }, (_, i) => [`2027-02-${String(i + 1).padStart(2, "0")}`, [60, "FR", dep, arr, 0, checked]]));
  return { from, to: Object.fromEntries(codes.map((c) => [c, day(c, "09:00", "12:00")])), back: Object.fromEntries(codes.map((c) => [c, day(c, "17:00", "20:00")])) };
};
const REQUEST = { ...atDates(DEFAULT_PRICE_REQUEST, "2027-02-12", "2027-02-16"), transport: "any" };
const TWO = partyOf({ group_size: 2 });
const DAY = { dayEur: 100, stayEur: 60, foodEur: 40, lines: [] };
const TRIP = { price_span: "trip", price_view: "pp" };
const atNow = (fn) => {
  const real = Date.now;
  Date.now = () => NOW;
  try { return fn(); } finally { Date.now = real; }
};
const rowOf = (id, mode = "any", codes = ["ATH", "AMS", "PMO"]) => atNow(() => wayRowsFor({
  rows: [{ id, cost: DAY }], destinations: DESTS, files: [sweep("BRU", codes)], request: { ...REQUEST, transport: mode }, mode, home: HOME, party: TWO, now: NOW,
}).get(id));

test("the shore: the nearest town that can be driven to, only for a place across the water and only a short way out", () => {
  NEW(() => {
    assert.equal(shoreOf(DESTS.texel, HOME, DESTS)?.id, "helder");
    assert.equal(shoreOf(DESTS.lyon, HOME, DESTS), null, "no ferry needed");
    assert.equal(shoreOf(DESTS.bonifacio, HOME, DESTS), null, "Corsica: which harbour would be a guess");
    assert.equal(shoreOf(DESTS.texel, HOME, null), null, "no catalogue, no shore");
    assert.equal(ferryLeftOut(DESTS.ATH, DESTS.hydra), true);
    assert.equal(ferryLeftOut(DESTS.PMO, DESTS.cefalu), false, "the airport stands on the island");
    assert.equal(ferryLeftOut(null, DESTS.hydra), false, "an unknown start says nothing");
  });
  assert.equal(rule("way.choice").shore_km, 60);
});

test("the plane: an airport across the water counts only where no airport on the place's own shore serves it", () => {
  NEW(() => {
    assert.deepEqual(planeRoutes(DESTS.hydra, DESTS).map((r) => [r.airport, !!r.ferry]), [["ATH", true]]);
    const cefalu = planeRoutes(DESTS.cefalu, DESTS);
    assert.equal(cefalu[0].airport, "PMO");
    assert.ok(cefalu.every((r) => !r.ferry));
    // Bonifacio lists Olbia, over the water in Sardinia; no airport of Corsica stands in this catalogue.
    assert.deepEqual(planeRoutes(DESTS.bonifacio, DESTS).map((r) => [r.airport, !!r.ferry]), [["OLB", true]]);
  });
});

test("Hydra and Texel have a price again, marked, and it is the price to the shore", () => {
  const hydra = NEW(() => rowOf("hydra")).cost.way;
  assert.deepEqual([hydra.mode, hydra.airport, hydra.ferry], ["plane", "ATH", true]);
  const texel = NEW(() => rowOf("texel", "car")).cost.way;
  const helder = NEW(() => groundReturn(DESTS.helder, HOME, "car", TWO));
  assert.equal(texel.ferry, true);
  assert.equal(texel.perPerson, helder.perPerson);
  assert.equal(NEW(() => rowOf("lyon", "car")).cost.way.ferry, undefined);
  assert.equal(OLD(() => rowOf("texel", "car")).cost.way.ferry, undefined, "the old path knows no mark");
});

test("behind a ferry the plane way is the fare alone, and marked", () => {
  NEW(() => {
    const [route] = planeRoutes(DESTS.hydra, DESTS);
    const way = planeWay({ route, party: { seats: 2, babies: 0 }, fare: 200 });
    assert.deepEqual([way.perPerson, way.ferry], [200, true]);
  });
});

test("the train to Sicily rides on the ferry: a whole way; the coach and the car stop at the shore, and no train goes to Texel", () => {
  const rome = { lat: 41.9, lon: 12.5, name: "Rome", iso2: "IT" };
  const go = (id, mode) => groundReturn(DESTS[id], rome, mode, TWO, DESTS);
  NEW(() => {
    const train = go("milazzo", "train");
    assert.ok(train.perPerson > 0);
    assert.equal(train.ferry, undefined);
    const dry = legTransportOptions(rome, { ...DESTS.milazzo, landmass: "continent" }, 2).modes.train;
    assert.ok(Math.abs(train.hours - dry.hours - 1) < 0.02, "the rails and an hour for the ferry");
    for (const mode of ["bus", "car"]) assert.equal(go("milazzo", mode).ferry, true, mode);
    assert.equal(groundReturn(DESTS.milazzo, HOME, "train", TWO, DESTS), null, "from Brussels it is over the cap, never a price to the strait");
    const leg = legTransportOptions(DESTS.reggio, DESTS.milazzo, 2);
    assert.deepEqual([Object.keys(leg.modes), leg.no_road, leg.recommended], [["train"], false, "train"], "a planned hop too");
    assert.equal(groundReturn(DESTS.texel, HOME, "train", TWO, DESTS).ferry, true);
    assert.equal(legTransportOptions(DESTS.OLB, DESTS.reggio, 2).no_road, true, "Sardinia has no such train");
  });
  OLD(() => {
    const leg = legTransportOptions({ ...DESTS.reggio }, { ...DESTS.PMO, local_transport: { road_connected: false } }, 2);
    assert.deepEqual([leg.no_road, leg.modes], [true, {}], "the old path knows no such train");
  });
});

test("a way that stops at the shore never beats a whole one", () => {
  NEW(() => {
    const flight = { perSeat: 400, door: { airport: "XXX", transferMinutes: 30 } };
    const ground = (mode) => (mode === "car" ? { mode, perPerson: 50, hours: 3, ferry: true } : null);
    const pick = wayFor(DESTS.texel, "any", { home: HOME, party: TWO, flight, ground });
    assert.equal(pick.mode, "plane");
    assert.equal(wayFor(DESTS.texel, "any", { home: HOME, party: TWO, ground }).ferry, true, "alone it stands");
  });
});

test("Explore: the trip figure holds the way, says the ferry is missing, and sorts after every whole figure", () => {
  NEW(() => {
    const row = rowOf("hydra");
    const f = priceFigure(row, TRIP);
    assert.deepEqual([f.missing, f.notKnown], [["ferry"], true]);
    assert.ok(f.parts.way > 0 && f.eur > f.parts.way, "the way is in the figure");
    assert.ok(priceSortValue(row, TRIP) > 1e9);
    assert.equal(priceFigure(row, { price_span: "day" }).notKnown, false, "a day holds no way there");
    assert.deepEqual(wayLegNote(receiptLines(row, TRIP).way), ["plan.lineFerryMissing"]);
    assert.deepEqual(priceFigure(rowOf("lyon", "car"), TRIP).missing, []);
  });
});

test("the place page: the same row and mark as Explore, and the car chosen for an island is shown, not swapped", () => {
  atNow(() => NEW(() => {
    const w = waysThere({ dest: DESTS.texel, allDests: DESTS, chosen: "car", home: HOME, party: TWO, flights: [sweep("BRU", ["AMS"])], request: REQUEST });
    const car = w.rows.find((r) => r.mode === "car");
    assert.deepEqual([w.pick, car.ferry, !!w.needsFerry], ["car", true, false]);
    assert.equal(car.perPerson, rowOf("texel", "car").cost.way.perPerson);
    const sicily = waysThere({ dest: DESTS.cefalu, allDests: DESTS, home: HOME, party: TWO, flights: [sweep("BRU", ["PMO"])], request: REQUEST });
    assert.ok(sicily.rows.length > 0 && sicily.rows.every((r) => !r.ferry));
  }));
});

const quote = (ids, transportPref = "owncar", more = {}) => quoteTrip({
  stops: ids.map((destinationId) => ({ destinationId, nights: 2, activities: [] })), tripStart: "2027-02-12", tripEnd: "2027-02-16",
  groupSize: 2, transportPref, baggage: "priority_10kg", carHome: HOME, stayTier: "home", ...more,
}, { data: { destinations: DESTS, meta: {} } });
const ferries = (q) => q.missing.filter((m) => m.kind === "ferry").map((m) => m.stop);
const tileOf = (q, name) => costTiles(q).find(({ key }) => key === name);
const ferryLines = (q) => tripLines(q).filter(({ key }) => key === "ferryMissing").length;

test("a trip total never looks whole with a ferry left out: its own part, one receipt line, never under a trip budget unsaid", () => {
  NEW(() => {
    const q = quote(["texel"]);
    assert.deepEqual([ferries(q), q.complete], [[0], false]);
    assert.ok(q.parts.drive > 0, "the drive to the shore is in it");
    const tile = tileOf(q, "ferry");
    assert.ok(tile && tileNotYet(tile) && tile.eur === 0);
    assert.equal(ferryLines(q), 1);
    const view = tripPriceView(q, { people: 2, nights: 2 });
    assert.equal(view.soFar, true);
    assert.ok(view.apart.includes("ferry"));
    assert.equal(budgetCheck({ ...q, perPerson: 100 }, { kind: "total", eur: 500 }, { party: 2, nights: 2 }).noFerry, true);
    assert.equal(budgetCheck(q, { kind: "day", eur: 500 }, { party: 2, nights: 2 }).noFerry, undefined, "a day budget holds no way there");
  });
});

test("a trip on the mainland, and the old path, have no ferry part at all", () => {
  NEW(() => {
    const lyon = quote(["lyon"]);
    assert.deepEqual([ferries(lyon), tileOf(lyon, "ferry"), ferryLines(lyon)], [[], undefined, 0]);
  });
  OLD(() => {
    const old = quote(["texel"]);
    assert.deepEqual([ferries(old), tileOf(old, "ferry"), ferryLines(old)], [[], undefined, 0]);
  });
});

test("a figure the traveller typed for the whole way holds the ferry; one for the flight does not", () => {
  NEW(() => {
    assert.deepEqual(ferries(quote(["texel"], "auto", { ownFlight: { mode: "ferry", costTotal: 90 } })), []);
    assert.deepEqual(ferries(quote(["texel"], "owncar", { ownFlight: { mode: "car", costOut: 60, costBack: 60, costTotal: 120 } })), []);
    assert.deepEqual(ferries(quote(["hydra"], "auto", { anchorId: "ATH", ownFlight: { mode: "fly", costTotal: 300 } })), [0]);
  });
});

test("a hop to an island is a ferry left out too, once a stop", () => {
  NEW(() => {
    assert.deepEqual(ferries(quote(["helder", "texel"])), [1]);
    assert.deepEqual(ferries(quote(["helder", "texel", "helder"])), [1, 2]);
  });
});

test("a drive nobody can price is missing, not free (Hydra by the own car)", () => {
  NEW(() => {
    const q = quote(["hydra"]);
    assert.equal(q.driveLegs.out, null);
    assert.equal(tileOf(q, "travel").missing, true);
  });
  assert.equal(OLD(() => tileOf(quote(["hydra"]), "travel")).missing, false, "the old path as it was");
});

test("a found trip: the ferry is a line with no figure, so it is 'so far' and never within a trip budget", () => {
  NEW(() => {
    const state = { transportPref: "owncar" };
    const slots = buildSlots({ trip: {}, quote: quote(["texel"]), state, ctx: {} });
    const s = slots.find((x) => x.id === "ferry");
    assert.deepEqual([s?.eur, s?.quality], [null, "missing"]);
    const priced = slots.map((x) => (x.id === "ferry" || x.id === "activities" ? x : { ...x, eur: 50, eurGroup: 100 }));
    const trip = { slots: priced, total: { perPerson: 200, group: 400 }, nights: 2, party: { head: 2 } };
    assert.equal(totalUnit(trip), "SoFar");
    assert.equal(tripVerdict(trip, { kind: "total", eur: 1000, mode: "cap" }).state, "unknown");
    assert.equal(buildSlots({ trip: {}, quote: quote(["lyon"]), state, ctx: {} }).some((x) => x.id === "ferry"), false);
  });
});

test("another airport near you: the nearest swept one in reach that flies to the place's own airport, never one already ticked", async () => {
  const meta = { origins: {
    BRU: { lat: 50.9, lon: 4.48, city: "Brussels" }, CRL: { lat: 50.46, lon: 4.45, city: "Charleroi" }, EIN: { lat: 51.45, lon: 5.37, city: "Eindhoven" },
    LGG: { lat: 50.64, lon: 5.44, city: "Liège" }, ATH: { lat: 37.9, lon: 23.9, city: "Athens" },
  } };
  const left = airportsLeft(meta, HOME, { BRU: 9, CRL: 9, EIN: 9, LGG: 0, ATH: 9 }, ["BRU"]);
  assert.deepEqual(left.map((a) => a.iata), ["CRL", "EIN"]);
  const asked = [];
  const load = (files) => async (iata) => { asked.push(iata); return files[iata] || null; };
  const real = Date.now;
  Date.now = () => NOW;
  try {
    const was = await withFlags({ E4: "new" }, async () => {
      const routes = planeRoutes(DESTS.cefalu, DESTS);
      return {
        hit: await airportThatFlies(left, routes, REQUEST, load({ CRL: sweep("CRL", ["PMO"]) })),
        later: await airportThatFlies(left, routes, REQUEST, load({ CRL: sweep("CRL", ["ATH"]), EIN: sweep("EIN", ["PMO"]) })),
        none: await airportThatFlies(left, routes, REQUEST, load({})),
        island: await airportThatFlies(left, planeRoutes(DESTS.hydra, DESTS), REQUEST, load({ CRL: sweep("CRL", ["ATH"]) })),
      };
    });
    assert.deepEqual(was, { hit: { iata: "CRL", city: "Charleroi" }, later: { iata: "EIN", city: "Eindhoven" }, none: null, island: null });
    assert.deepEqual(asked, ["CRL", "CRL", "EIN", "CRL", "EIN"], "one file at a time, and it stops at the first that flies");
  } finally { Date.now = real; }
});
