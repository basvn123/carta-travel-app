// T058-a: the planner's round flight resolves its airports the same way as
// Explore's composeTrip: the stop's own route, else a served airport within
// reach. T511 removed the fares, so no flight figure is left in the result.
// Run: npm test  (from continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { combineTripLegs } from "../src/lib/trip_planner_pricing.js";

const rec = (extra = {}) => ({
  anchor_airport: "AAA",
  ground_transport_one_way_eur: 0,
  ground_transport_minutes: 0,
  ...extra,
});
const served = (id, lat, lon, routes) => ({ id, iata: id.toUpperCase(), city: id, lat, lon, routes });
const dests = {
  a: served("a", 45, 5, { BRU: rec() }),
  // Unserved town about 60 km from a, no routes of its own.
  town: { id: "town", city: "town", lat: 45.5, lon: 5.3, routes: {} },
};

test("an unserved town flies into the nearest served airport when the catalogue is given", () => {
  const without = combineTripLegs(dests.town, "2026-11-10", dests.town, "2026-11-17");
  assert.equal(without.combinable, false);
  const r = combineTripLegs(dests.town, "2026-11-10", dests.town, "2026-11-17", null, { allDests: dests });
  assert.equal(r.combinable, true);
  assert.equal(r.into_via.id, "a");
});

// T273, then T511, then K1 (note 86): the planner keeps the route and carries
// no flight figure and no airport transfer.
test("combineTripLegs keeps the route and carries no flight figure", () => {
  const r = combineTripLegs(dests.town, "2026-11-10", dests.town, "2026-11-17", null, { allDests: dests });
  assert.equal(r.combinable, true);
  assert.equal(r.priced, false);
  assert.equal(r.origin, "BRU");
  assert.equal(r.into_anchor, "AAA");
  assert.equal(r.into_via.id, "a");
  for (const k of ["into_fare_eur", "out_of_fare_eur", "fare_per_person", "fare_total", "bag_total", "grand_total", "into_prov", "out_of_prov",
    "into_carrier", "out_of_carrier", "into_time", "out_of_time",
    "into_ground_eur", "out_ground_eur", "ground_per_person", "ground_total"]) {
    assert.equal(k in r, false, k);
  }
});
