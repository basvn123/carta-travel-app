// E4b (ROADMAP D13): the one car trip and its toll model (decision .work/2026-11-19-fix-logic-w4/decision.md).
// Run: node --test tests/carTrip.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { carTrip, carReach, carHours } from "../src/lib/price/car.js";
import { tollOf, countryAt } from "../src/lib/price/tolls.js";
import { rule } from "../src/lib/price/config.js";

const BRU = { lat: 50.8466, lon: 4.3528, iso2: "BE" };
const pt = (lat, lon, iso2) => ({ lat, lon, iso2 });

test("car.toll: dated, and the grid knows the countries", () => {
  assert.match(rule("car.toll").asof, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(countryAt(50.85, 4.35), "BE");
  assert.equal(countryAt(48.85, 2.35), "FR");
  assert.equal(countryAt(40.0, -20.0), "");
});

test("toll model: a Munich run has no toll, a Barcelona run crosses French toll roads, Austria needs a vignette", () => {
  assert.equal(tollOf(BRU, pt(48.14, 11.58, "DE"), "DE").distanceOneWay, 0);
  assert.ok(tollOf(BRU, pt(41.39, 2.17, "ES"), "ES").distanceOneWay > 40);
  assert.ok(tollOf(BRU, pt(48.21, 16.37, "AT"), "AT").vignettes.some((v) => v.iso2 === "AT"));
  const prague = tollOf(BRU, pt(50.08, 14.43, "CZ"), "CZ");
  assert.ok(prague.vignettes.some((v) => v.iso2 === "CZ"));
});

test("carTrip: one way, round trip, party cars, fuel at the two countries' average", () => {
  const annecy = pt(45.8992, 6.1294, "FR");
  const one = carTrip(BRU, annecy, { seats: 2 });
  const back = carTrip(BRU, annecy, { seats: 2 }, undefined, { roundTrip: true });
  assert.ok(Math.abs(back.eur - 2 * one.eur) < 1);
  assert.equal(carTrip(BRU, annecy, { seats: 5 }).cars, 2);
  assert.equal(one.fuelPrice, 1.96);
  assert.ok(Math.abs(carHours(735) - 8.06) < 0.01);
});

test("carReach: one reach rule by landmass (B-2)", () => {
  const york = { iso2: "GB", city: "York", lat: 53.96, lon: -1.09, local_transport: { road_connected: false } };
  assert.deepEqual(carReach(pt(51.5, -0.13), york), { ok: true, sea: null });
  assert.deepEqual(carReach(BRU, york), { ok: true, sea: "channel" });
  const palma = { iso2: "ES", city: "Palma de Mallorca", lat: 39.57, lon: 2.65, local_transport: { road_connected: false } };
  assert.equal(carReach(BRU, palma).ok, false);
  assert.ok(carTrip(BRU, york, { seats: 2 }).ferry > 0, "the Channel crossing is priced");
  assert.equal(carTrip(BRU, palma, { seats: 2 }), null);
});
