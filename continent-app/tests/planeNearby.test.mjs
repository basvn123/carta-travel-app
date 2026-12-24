// l9 (ROADMAP D10, D13; engine E4): a place whose own airport has no fare is priced from the nearest airport that has one,
// on Explore's rows and on the place page alike. Run: node --test tests/planeNearby.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { withFlags } from "../src/lib/flags.js";
import { planeRoutes, pricedAirport, pricedRoute } from "../src/lib/price/planeWay.js";
import { waysThere } from "../src/browse/placeWays.js";
import { wayRowsFor } from "../src/lib/settings/ways.js";
import { DEFAULT_PRICE_REQUEST } from "../src/lib/price/request.js";
import { partyOf } from "../src/lib/party.js";

const airport = (iata, lat, extra = {}) => ({ id: iata, iata, tier: "airport", iso2: "FR", city: iata, lat, lon: 6, ...extra });
const D = {
  AAA: airport("AAA", 45), BBB: airport("BBB", 45.5), CCC: airport("CCC", 45.2),
  SEA: airport("SEA", 45.1, { local_transport: { road_connected: false } }),
  town: {
    id: "town", tier: "gem", iso2: "FR", city: "Town", lat: 45.1, lon: 6, anchor_airport: "AAA",
    routes: { BRU: { anchor_airport: "AAA", ground_transport_minutes: 20 } },
    airports: [{ iata: "AAA", transfer_min: 20 }, { iata: "BBB", transfer_min: 90 }, { iata: "CCC", transfer_min: 50 }, { iata: "SEA", transfer_min: 30 }, { iata: "ZZZ", transfer_min: 5 }],
  },
};
const NOW = Date.now();
const iso = (n) => new Date(NOW + n * 86400000).toISOString().slice(0, 10);
const minute = Math.floor(NOW / 60000) - 60;
const file = (fares) => ({
  v: 2, from: "BRU",
  to: Object.fromEntries(Object.entries(fares).map(([a, p]) => [a, { [iso(30)]: [p, "FR", "10:00", "11:30", 0, minute, "f"] }])),
  back: Object.fromEntries(Object.entries(fares).map(([a, p]) => [a, { [iso(37)]: [p, "FR", "12:00", "13:30", 0, minute, "f"] }])),
});
const request = { ...DEFAULT_PRICE_REQUEST, when: { kind: "exact", start: iso(30), end: iso(37), ym: iso(30).slice(0, 7) }, nights: 7 };
const party = partyOf({ group_size: 2 });

const screens = (fares, mode = "new") => withFlags({ E4: mode }, () => {
  const files = [file(fares)];
  const row = wayRowsFor({ rows: [{ id: "town", cost: {} }], destinations: D, files, request, mode: "plane", home: null, party }).get("town").cost.way;
  const page = waysThere({ dest: D.town, anchor: "AAA", allDests: D, party, flights: files, request })?.rows.find((r) => r.mode === "plane") || null;
  return { row, page };
});

test("the airports of a place: its own first, then the quickest into town, never one across the water or unknown to us", () => {
  assert.deepEqual(withFlags({ E4: "new" }, () => planeRoutes(D.town, D)).map((r) => r.airport), ["AAA", "CCC", "BBB"]);
  assert.deepEqual(planeRoutes(null, D), []);
});

test("its own airport is priced while it has a fare, also when another is cheaper", () => {
  const { row, page } = screens({ AAA: 90, CCC: 20 });
  assert.equal(row.airport, "AAA");
  assert.equal(page.iata, "AAA");
});

test("without a fare there, the nearest one that has one, the same on both screens, with its own minutes and no transfer cost", () => {
  const { row, page } = screens({ BBB: 30, CCC: 40 });
  assert.equal(row.airport, "CCC");
  assert.equal(row.transferMinutes, 50);
  assert.equal(page.iata, "CCC");
  assert.equal(page.transferMinutes, 50);
  assert.equal(row.perPerson, page.perPerson);
  assert.equal(row.perPerson, screens({ AAA: 40 }).row.perPerson, "the same fare costs the same: the way into town is not in it");
});

test("no fare at any of them: no plane price, as before", () => {
  const { row, page } = screens({});
  assert.equal(row.perPerson, null);
  assert.equal(page, null);
  assert.deepEqual(pricedRoute([{ airport: "AAA" }], () => null), { route: { airport: "AAA" }, fare: null });
  assert.equal(pricedRoute([], () => 1), null);
});

test("with E4 at old only its own airport counts", () => {
  const { row, page } = screens({ CCC: 40 }, "old");
  assert.equal(row.perPerson, null);
  assert.equal(page, null);
});

test("a town on an island no list names is flown to its own island, never over the sea (Deia, Syracuse)", () => {
  const isle = { local_transport: { road_connected: false } };
  const I = {
    PMI: airport("PMI", 39.55, { city: "Palma de Mallorca", iso2: "ES", ...isle, routes: { BRU: { anchor_airport: "PMI" } } }),
    BCN: airport("BCN", 41.3, { iso2: "ES", routes: { BRU: { anchor_airport: "BCN" } } }),
    JER: airport("JER", 48.8, { iso2: "JE", ...isle, routes: { BRU: { anchor_airport: "JER" } } }),
    RNS: airport("RNS", 48.3, { iso2: "FR", routes: { BRU: { anchor_airport: "RNS" } } }),
    // Its anchor's country is not its own: a coast town is not put on the island across the water.
    malo: { id: "malo", iso2: "FR", city: "Saint-Malo", lat: 48.65, lon: 6, anchor_airport: "JER", airports: [{ iata: "JER", transfer_min: 76 }, { iata: "RNS", transfer_min: 81 }] },
    deia: { id: "deia", iso2: "ES", city: "Deia", lat: 39.75, lon: 6, anchor_airport: "PMI", airports: [{ iata: "PMI", transfer_min: 28 }, { iata: "BCN", transfer_min: 214 }] },
  };
  withFlags({ E4: "new" }, () => {
    assert.deepEqual(planeRoutes(I.deia, I).map((r) => r.airport), ["PMI"]);
    assert.deepEqual(planeRoutes(I.malo, I).map((r) => r.airport), ["RNS"]);
  });
});

test("the flights screen and the price card name one airport, also when the car wins the row", () => {
  const { page } = screens({ BBB: 30, CCC: 40 });
  const fares = { BBB: 30, CCC: 40 };
  assert.equal(withFlags({ E4: "new" }, () => pricedAirport(D.town, D, (a) => fares[a])), page.iata);
  assert.equal(pricedAirport(null, D, () => 1), null);
});
