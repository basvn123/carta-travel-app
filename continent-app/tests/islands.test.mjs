// E4a (ROADMAP D13): which island a place or a home stands on, by its position (config/islands.json).
// Run: node --test tests/islands.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { landmassOf, islandAt } from "../src/lib/countryTransport.js";
import { carReach, onLandmass } from "../src/lib/price/car.js";
import { legTransportOptions } from "../src/lib/transport.js";
import { withFlags } from "../src/lib/flags.js";
import ISLANDS from "../config/islands.json" with { type: "json" };

const NEW = (fn) => withFlags({ E2: "new", E4: "new" }, fn);
const OLD = (fn) => withFlags({ E2: "old", E4: "old" }, fn);
// As the catalogue has them: only the island airports carry road_connected false.
const at = (city, iso2, lat, lon, flagged = false) => ({ id: city, city, iso2, country: iso2, lat, lon, local_transport: { road_connected: !flagged } });
const BRU = { name: "Brussels", iso2: "BE", lat: 50.8467, lon: 4.3525 };

const SAME = [
  [at("Palermo", "IT", 38.11, 13.35, true), at("Cefalù", "IT", 38.03, 14.02)],
  [at("Catania", "IT", 37.5, 15.08, true), at("Taormina", "IT", 37.85, 15.29)],
  [at("Palermo", "IT", 38.11, 13.35, true), at("Messina", "IT", 38.19, 15.55)],
  [at("Palma de Mallorca", "ES", 39.57, 2.65, true), at("Valldemossa", "ES", 39.71, 2.62)],
  [at("Heraklion (Crete)", "GR", 35.34, 25.13, true), at("Rethymno", "GR", 35.37, 24.47)],
  [at("Cagliari", "IT", 39.22, 9.11, true), at("Nuoro", "IT", 40.32, 9.33)],
  [at("Ajaccio (Corsica)", "FR", 41.92, 8.74, true), at("Bonifacio", "FR", 41.39, 9.16)],
  [at("Ibiza", "ES", 38.9, 1.41, true), at("Sant Antoni de Portmany", "ES", 38.98, 1.3)],
  [at("Corfu", "GR", 39.62, 19.92, true), at("Kassiopi", "GR", 39.79, 19.92)],
  [at("Cres (Lubenice)", "HR", 44.96, 14.41, true), at("Mali Lošinj", "HR", 44.53, 14.47, true)],
  [at("Île de Ré", "FR", 46.2, -1.42, true), at("La Rochelle", "FR", 46.16, -1.15)],
];
const APART = [
  [at("Messina", "IT", 38.19, 15.55), at("Reggio Calabria", "IT", 38.11, 15.65)],
  [at("Corfu", "GR", 39.62, 19.92, true), at("Igoumenitsa", "GR", 39.5, 20.27)],
  [at("Kassiopi", "GR", 39.79, 19.92), at("Ksamil", "AL", 39.77, 20.0)],
  [at("Portoferraio", "IT", 42.81, 10.31), at("Piombino", "IT", 42.93, 10.52)],
  [at("Santa Teresa Gallura", "IT", 41.24, 9.19), at("Bonifacio", "FR", 41.39, 9.16)],
  [at("La Maddalena", "IT", 41.22, 9.41, true), at("Olbia (Costa Smeralda)", "IT", 40.92, 9.5, true)],
  [at("Rønne", "DK", 55.1, 14.71), at("Copenhagen", "DK", 55.68, 12.57)],
  [at("De Koog", "NL", 53.1, 4.76), at("Den Helder", "NL", 52.96, 4.76)],
  [at("Åland (Mariehamn)", "FI", 60.1, 19.93), at("Turku", "FI", 60.45, 22.27)],
  [at("Samos", "GR", 37.75, 26.98, true), at("Kusadasi", "TR", 37.86, 27.26)],
];

test("every box is a box, and names one country", () => {
  for (const { id, iso2, box: [s, n, w, e] } of ISLANDS.boxes) {
    assert.ok(s < n && w < e && n - s < 3 && e - w < 4, id);
    assert.match(iso2, /^[A-Z]{2}$/);
  }
});

test("E4a: towns of one island share it, and drive, ride and take the bus to each other", () => {
  for (const [a, b] of SAME) {
    assert.equal(NEW(() => landmassOf(a)), NEW(() => landmassOf(b)), `${a.city} and ${b.city}`);
    assert.deepEqual(NEW(() => carReach(a, b)), { ok: true, sea: null });
    assert.ok(NEW(() => legTransportOptions(a, b, 2)).modes.bus.eur_total > 0, `${a.city} to ${b.city} by bus`);
  }
});

test("E4a: a strait is a strait, on both of its shores", () => {
  for (const [a, b] of APART) {
    assert.notEqual(NEW(() => landmassOf(a)), NEW(() => landmassOf(b)), `${a.city} and ${b.city}`);
    assert.deepEqual(NEW(() => carReach(a, b)), { ok: false, why: "ferry" });
  }
  for (const to of [SAME[1][1], SAME[3][1]]) assert.equal(NEW(() => carReach(BRU, to)).ok, false, `Brussels to ${to.city} needs a ferry`);
});

test("E4a: a home far from every catalogue place still stands on its island, and a bridged one on the mainland", () => {
  const none = {};
  const home = (lat, lon, iso2) => NEW(() => onLandmass({ name: "Home", lat, lon, ...(iso2 ? { iso2 } : {}) }, none));
  assert.equal(home(39.57, 3.21).landmass, "mallorca");       // Manacor
  assert.equal(home(37.8, 12.44).landmass, "sicily");         // Marsala
  assert.equal(home(40.73, 8.56, "IT").landmass, "sardinia"); // Sassari
  assert.equal(home(45.03, 14.58, "HR").landmass, undefined); // Krk, over its bridge
  assert.equal(home(41.38, 2.18, "ES").landmass, undefined);  // Barcelona
  assert.equal(NEW(() => carReach(home(37.8, 12.44), SAME[0][1])).ok, true);
  assert.equal(islandAt({}), null);
});

test("E4a: a home on the shore beside an island stays on its own side", () => {
  const near = Object.fromEntries([
    at("Procida", "IT", 40.76, 14.02, true), at("Monte Isola", "IT", 45.71, 10.08, true), at("Messina", "IT", 38.19, 15.55),
    at("Scilla", "IT", 38.25, 15.72), at("Spetses", "GR", 37.26, 23.15, true), at("Korčula", "HR", 42.96, 17.13, true),
    at("Marstrand", "SE", 57.885, 11.58, true), at("Belfast", "GB", 54.6, -5.93),
  ].map((d) => [d.id, d]));
  const land = (lat, lon, iso2) => NEW(() => landmassOf(onLandmass({ name: "Home", lat, lon, iso2 }, near)));
  for (const [name, lat, lon, iso2] of [["Bacoli", 40.8, 14.08, "IT"], ["Monte di Procida", 40.8, 14.05, "IT"], ["Iseo", 45.66, 10.05, "IT"],
    ["Sulzano", 45.69, 10.1, "IT"], ["Villa San Giovanni", 38.22, 15.64, "IT"], ["Porto Cheli", 37.33, 23.14, "GR"],
    ["Orebić", 42.98, 17.18, "HR"], ["Tjuvkil", 57.9, 11.67, "SE"]]) assert.equal(land(lat, lon, iso2), "continent", name);
  for (const [id, lat, lon, iso2] of [["sicily", 38.27, 15.65, "IT"], ["procida", 40.76, 14.03, "IT"], ["korcula", 42.96, 16.72, "HR"],
    ["la-graciosa", 29.23, -13.5, "ES"], ["lanzarote", 29.22, -13.45, "ES"], ["ireland", 54.18, -6.34, "GB"]]) assert.equal(land(lat, lon, iso2), id);
});

test("E4a: a town in Northern Ireland stands on Ireland, not on Britain", () => {
  const lisburn = at("Lisburn", "GB", 54.52, -6.06);
  assert.equal(NEW(() => landmassOf(lisburn)), "ireland");
  assert.equal(OLD(() => landmassOf(lisburn)), "britain");
  assert.equal(NEW(() => landmassOf(at("Rathlin Island", "GB", 55.29, -6.2))), "gb:Rathlin Island");
  assert.equal(NEW(() => landmassOf(at("Glasgow", "GB", 55.86, -4.25))), "britain");
});

test("with E4 at old every place reads as it did", () => {
  assert.equal(OLD(() => landmassOf(SAME[3][1])), "continent");
  assert.equal(OLD(() => landmassOf(SAME[3][0])), "mallorca");
  assert.equal(OLD(() => landmassOf(SAME[10][0])), "island:Île de Ré");
  assert.equal(OLD(() => onLandmass({ lat: 39.57, lon: 3.21 }, {})).landmass, undefined);
});
