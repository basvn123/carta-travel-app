// E4b (ROADMAP D13): the one car trip and its toll model (decision .work/2026-11-19-fix-logic-w4/decision.md).
// Run: node --test tests/carTrip.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { carTrip, carReach, carHours } from "../src/lib/price/car.js";
import { tollOf, countryAt } from "../src/lib/price/tolls.js";
import { rule } from "../src/lib/price/config.js";
import { withFlags } from "../src/lib/flags.js";
import { groundReturn, homePoint, partyOf } from "../src/lib/travelWay.js";
import { drivingEstimate } from "../src/lib/runtime_pricing.js";
import { quoteTrip } from "../src/lib/tripTotal.js";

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

test("toll model: a vignette and a tunnel only where the road runs, not where the line does", () => {
  const drive = (to, from = BRU) => { const r = tollOf(from, to, to.iso2); return { v: r.vignettes.map((x) => x.iso2).sort().join(" "), x: r.crossings.map((c) => c.key).join(" ") }; };
  const VIE = pt(48.21, 16.37, "AT");
  for (const [name, got, v, x] of [
    ["Nice, by Lyon", drive(pt(43.7, 7.27, "FR")), "", ""],
    ["Genoa, by the Gotthard", drive(pt(44.41, 8.93, "IT")), "CH", ""],
    ["Innsbruck", drive(pt(47.27, 11.39, "AT")), "AT", ""],
    ["Ljubljana, by the Tauern", drive(pt(46.06, 14.51, "SI")), "AT SI", "tauern karawanken"],
    ["Zadar, by the Tauern", drive(pt(44.12, 15.23, "HR")), "AT SI", "tauern karawanken"],
    ["Vienna to Ljubljana, by Graz", drive(pt(46.06, 14.51, "SI"), VIE), "AT SI", ""],
    ["Vienna to Budapest, not by Slovakia", drive(pt(47.5, 19.04, "HU"), VIE), "AT HU", ""],
    ["Bern is Switzerland", drive(pt(46.95, 7.45, "CH")), "CH", ""],
    ["Hamburg to Trento, over the Brenner and not by Switzerland too", drive(pt(46.07, 11.12, "IT"), pt(53.55, 9.99, "DE")), "AT", "brenner"],
    ["Turin, by Switzerland", drive(pt(45.07, 7.69, "IT")), "CH", ""],
  ]) assert.deepEqual(got, { v, x }, name);
  // What is driven around is still driven: no kilometre is lost.
  const km = (to) => Object.values(tollOf(BRU, to, to.iso2).countries).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(km(pt(43.7, 7.27, "FR")) - 1073) <= 15);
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

/* ---- one vignette a country a car (the judge of E4, 2026-12-23) ---- */

const NEW = (fn) => withFlags({ E4: "new" }, fn);
const cents = (v) => Math.round(v * 100) / 100;
const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 0.05, `${what}: ${a} against ${b}`);
const VIGNETTE = Object.fromEntries(Object.entries(rule("car.toll").vignettes).map(([k, v]) => [k, v.eur]));
const place = (id, city, iso2, lat, lon, country) => ({ id, city, name: city, iso2, lat, lon, country, local_transport: { road_connected: true } });
const CH = {
  lucerne: place("lucerne", "Lucerne", "CH", 47.05, 8.309, "Switzerland"),
  interlaken: place("interlaken", "Interlaken", "CH", 46.686, 7.863, "Switzerland"),
  zermatt: place("zermatt", "Zermatt", "CH", 46.02, 7.749, "Switzerland"),
  salzburg: place("salzburg", "Salzburg", "AT", 47.8, 13.04, "Austria"),
  annecy: place("annecy", "Annecy", "FR", 45.8992, 6.1294, "France"),
};
const DOOR = { ...BRU, name: "Brussels", country: "Belgium" };
const stop = (destinationId, nights = 2, dayTrips) => ({ destinationId, nights, activities: [], ...(dayTrips ? { dayTrips } : {}) });
const trip = (stops, state = {}, carModel = null) => quoteTrip({
  stops, tripStart: "2027-02-12", groupSize: 2, transportPref: "owncar", carHome: DOOR, stayTier: "home", legModes: {}, ...state,
}, { data: { destinations: CH, meta: { origins: {}, ...(carModel ? { car_model: carModel } : {}) } } });
/** Fuel, distance tolls and crossings of one drive one way, no vignette. */
const road = (a, b, seats = 2) => { const t = carTrip(a, b, { seats }); return t.fuel + t.tolls; };
const roadParts = (t) => t.parts.drive + t.parts.between + t.parts.daytrips + t.parts.car;

test("carTrip: the vignettes are the config's, once a car, one way and there and back", () => {
  const cases = [[CH.interlaken, 1, VIGNETTE.CH], [CH.interlaken, 5, 2 * VIGNETTE.CH], [CH.salzburg, 4, VIGNETTE.AT], [CH.annecy, 2, 0]];
  for (const [to, seats, eur] of cases) {
    for (const roundTrip of [false, true]) assert.equal(carTrip(BRU, to, { seats }, undefined, { roundTrip }).vignettes, eur, `${to.city} for ${seats}`);
    const one = carTrip(BRU, to, { seats });
    near(carTrip(BRU, to, { seats }, undefined, { roundTrip: true }).eur, 2 * one.eur - eur, `${to.city} there and back`);
  }
});

test("E4b: Explore's return drive buys the vignette once, over land and over the Channel", () => {
  const london = { lat: 51.5074, lon: -0.1278, iso2: "GB", name: "London", country: "United Kingdom" };
  for (const home of [DOOR, london]) for (const to of [CH.interlaken, CH.salzburg]) for (const group_size of [1, 4, 5]) NEW(() => {
    near(groundReturn(to, home, "car", partyOf({ group_size })).total, drivingEstimate(to, home, { group_size }, null).total, `${home.name} to ${to.city} for ${group_size}`);
  });
});

test("E4b: Lucerne, Interlaken and Zermatt by own car with a day trip hold one Swiss vignette in the whole total", () => {
  const t = NEW(() => trip([stop("lucerne"), stop("interlaken", 2, [{ destinationId: "lucerne", day: 1 }]), stop("zermatt")]));
  const roads = road(BRU, CH.lucerne) + road(CH.zermatt, BRU) + road(CH.lucerne, CH.interlaken)
    + road(CH.interlaken, CH.zermatt) + 2 * road(CH.interlaken, CH.lucerne);
  near(roadParts(t), roads + VIGNETTE.CH, "the driving in the total");
  // What a hop shows is what it adds, and the total is still the sum of its parts.
  for (const l of t.legs) assert.equal(l.ground_total, l.modes.car.eur_total);
  near(t.grandTotal, Object.values(t.parts).reduce((n, v) => n + v, 0), "the parts");
  assert.ok(t.legs.every((l) => l.ground_eur_per_person === cents(l.ground_total / 2)));
});

test("E4b: a trip out over one vignette country and home over another buys each once; five seats buy two", () => {
  for (const groupSize of [2, 5]) {
    const t = NEW(() => trip([stop("interlaken"), stop("annecy"), stop("salzburg")], { groupSize }));
    const cars = groupSize === 5 ? 2 : 1;
    const roads = road(BRU, CH.interlaken, groupSize) + road(CH.interlaken, CH.annecy, groupSize) + road(CH.annecy, CH.salzburg, groupSize) + road(CH.salzburg, BRU, groupSize);
    near(roadParts(t), roads + cars * (VIGNETTE.CH + VIGNETTE.AT), `the driving for ${groupSize}`);
  }
});

test("E4b: a day trip by car and a hired car buy the vignette once, a typed drive already holds its own", () => {
  const day = NEW(() => trip([stop("annecy", 3, [{ destinationId: "interlaken", day: 2 }])]));
  near(day.parts.daytrips, 2 * road(CH.annecy, CH.interlaken) + VIGNETTE.CH, "there and back, one vignette");
  const hire = NEW(() => trip([stop("lucerne"), stop("interlaken"), stop("zermatt")], { transportPref: "car" }));
  near(hire.parts.between, road(CH.lucerne, CH.interlaken) + road(CH.interlaken, CH.zermatt) + VIGNETTE.CH, "the hops of a hired car");
  const typed = NEW(() => trip([stop("lucerne"), stop("interlaken")], { ownFlight: { mode: "car", costTotal: 300 } }));
  near(typed.parts.between, road(CH.lucerne, CH.interlaken), "the typed drive (fuel, tolls, the lot) covers Switzerland");
});

test("E4b: the wire's vignette table never adds a second vignette with E4 on, and still does with it off", () => {
  const model = { toll_model: { distance_rates_eur_per_100km: {}, vignettes_eur: { CH: 43 } } };
  const stops = [stop("annecy"), stop("lucerne"), stop("annecy")];
  const on = NEW(() => trip(stops, {}, model));
  assert.equal(on.vignettes, null);
  near(roadParts(on), roadParts(NEW(() => trip(stops))), "the same with and without the table");
  assert.equal(withFlags({ E4: "old" }, () => trip(stops, {}, model)).vignettes?.eur_total, 43);
});

/* ---- a home on an island (B-2) ---- */

const ISLANDS = {
  PMI: { id: "PMI", city: "Palma de Mallorca", iso2: "ES", country: "Spain", lat: 39.5517, lon: 2.7388, city_lat: 39.56939, city_lon: 2.65024, local_transport: { road_connected: false } },
  // The catalogue calls this Mallorca town road connected: the airport beside it still says which island a home there is on.
  arenal: { id: "arenal", city: "s'Arenal", iso2: "ES", country: "Spain", lat: 39.5025, lon: 2.7536, local_transport: { road_connected: true } },
  "gem:soller": { id: "gem:soller", city: "Soller", iso2: "ES", country: "Spain", lat: 39.77, lon: 2.71, local_transport: { road_connected: false } },
  BCN: { id: "BCN", city: "Barcelona", iso2: "ES", country: "Spain", lat: 41.2974, lon: 2.0833, city_lat: 41.38343, city_lon: 2.18263, local_transport: { road_connected: true } },
  HER: { id: "HER", city: "Heraklion (Crete)", iso2: "GR", country: "Greece", lat: 35.3397, lon: 25.1803, local_transport: { road_connected: false } },
};
const ISLE = { destinations: ISLANDS, meta: { origins: { PMI: { city: "Palma", country: "Spain", lat: 39.5517, lon: 2.7388 } } } };

test("E4a: a home on an island drives on its own island and not to the continent, from a town or from its airport", () => {
  for (const choices of [{ drive_home: { name: "Palma", lat: 39.57, lon: 2.65, country: "Spain" } }, { origin: "PMI" }]) {
    const home = NEW(() => homePoint(choices, ISLE));
    assert.deepEqual(NEW(() => carReach(home, ISLANDS["gem:soller"])), { ok: true, sea: null });
    assert.deepEqual(NEW(() => carReach(home, ISLANDS.BCN)), { ok: false, why: "ferry" });
    assert.equal(NEW(() => groundReturn(ISLANDS.BCN, home, "car", partyOf({ group_size: 2 }))), null);
    assert.ok(NEW(() => groundReturn(ISLANDS["gem:soller"], home, "car", partyOf({ group_size: 2 }))).total > 0);
  }
  const bcn = NEW(() => homePoint({ drive_home: { name: "Barcelona", lat: 41.38, lon: 2.18 } }, ISLE));
  assert.equal(NEW(() => carReach(bcn, ISLANDS["gem:soller"])).ok, false);
  // Far from every place of the catalogue the home reads as before, and with the flag off nothing is added.
  assert.equal(NEW(() => homePoint({ drive_home: { name: "Madrid", lat: 40.42, lon: -3.7 } }, ISLE)).landmass, undefined);
  assert.equal(withFlags({ E4: "old" }, () => homePoint({ origin: "PMI" }, ISLE)).landmass, undefined);
});

test("E2 with E4: a baby has a seat in the car between stops and on a day trip too, and pays no fare", () => {
  const place = (id, lat, lon, iso2) => ({ id, city: id, iso2, country: iso2, lat, lon, local_transport: { road_connected: true } });
  const SWISS = { destinations: Object.fromEntries([place("interlaken", 46.69, 7.86, "CH"), place("zermatt", 46.02, 7.75, "CH"), place("lucerne", 47.05, 8.31, "CH")].map((d) => [d.id, d])), meta: {} };
  const q = (babies, E2 = "new", pref = "owncar") => withFlags({ E2, E4: E2 }, () => quoteTrip({ stops: [
    { destinationId: "interlaken", nights: 2, activities: [], dayTrips: [{ destinationId: "lucerne", day: 1, mode: pref === "owncar" ? "car" : "train" }] },
    { destinationId: "zermatt", nights: 2, activities: [] }], tripStart: "2027-02-12", groupSize: 4, babies, transportPref: pref, carHome: { name: "Brussels", ...BRU }, stayTier: "home" }, { data: SWISS }));
  const four = q(0);
  const baby = q(2); // the sixth car seat: a second car
  assert.equal(q(1).driveLegs.out.cars, 1, "the fifth seat of the first car");
  const near = (a, b) => assert.ok(Math.abs(a - b) <= 0.03, `${a} and ${b}`);
  assert.equal(baby.driveLegs.out.cars, 2);
  near(baby.legs[0].modes.car.fuel_eur, 2 * four.legs[0].modes.car.fuel_eur);
  near(baby.dayTrips[0].eur_total, 2 * four.dayTrips[0].eur_total);
  near(baby.legs[0].modes.train.eur_total, four.legs[0].modes.train.eur_total);
  near(q(1, "old").legs[0].modes.car.eur_total, q(0, "old").legs[0].modes.car.eur_total); // as main, while the flags are old
});

test("E4a: the planner's own-car drive from an island home follows the same rule", () => {
  const q = (id) => NEW(() => quoteTrip({ stops: [{ destinationId: id, nights: 3, activities: [] }], tripStart: "2027-02-12", groupSize: 2,
    transportPref: "owncar", carHome: { name: "Palma", lat: 39.57, lon: 2.65 }, stayTier: "home" }, { data: ISLE }));
  assert.ok(q("gem:soller").driveLegs.out.ground_total > 0);
  assert.equal(q("BCN").driveLegs.out, null);
});
