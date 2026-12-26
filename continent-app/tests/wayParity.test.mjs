// PT-E4 (ROADMAP G4, D13, D12, D22, logic audit E4): one way there. Explore, the place page, Places and the planner
// agree within EUR 1 and on the mode for the same traveller and place. Written first as `todo` in wave 0b; wave 4
// made them real. The changed answers sit behind flag E4 (default old): each is checked with E4 forced new and, where
// it moved, forced old. Inputs are the audit's own (.work/2026-11-17-app-logic-audit/proposal-simplify.md E4) on the
// way-there golden catalogue (tests/fixtures/logic-golden/way-places.json: real places, a stand-in sweep).
// Run: node --test tests/wayParity.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { withFlags } from "../src/lib/flags.js";
import { surfaces, wayPaths } from "../scripts/eval/lib/way-engine.mjs";
import { sweptDay, pickLeg, sweptLegs } from "../src/lib/flights/flights.js";
import { seedToSharedTrip } from "../src/lib/plan/seed.js";
import { routeSeedOf } from "../src/lib/plan/seedWriters.js";

const NEW = (fn) => withFlags({ E4: "new" }, fn);
const OLD = (fn) => withFlags({ E4: "old" }, fn);

const CASES = [
  { from: "BRU", to: "gem:annecy", mode: "car", why: "Brussels to Annecy: one car price on all four screens (B-1: 205, 311 and 311 before)" },
  { from: "LON", to: "gem:york", mode: "car", why: "London to York: York is drivable from London on every screen (B-2)" },
  { from: "BRU", to: "gem:annecy", mode: "plane", why: "Brussels to Annecy by plane: the airport and the fare are one price (B-3, B-14)" },
  { from: "BRU", to: "PMI", mode: "any", why: "Brussels to Palma: a plane, one price on every screen (B-3)" },
  { from: "BRU", to: "gem:annecy", mode: "any", why: "Brussels to Annecy under any way: one mode and one price (B-1)" },
  { from: "BRU", to: "gem:interlaken", mode: "car", party: { adults: 4 }, why: "Brussels to Interlaken: one Swiss vignette on all four screens (325 and 282 before)" },
  { from: "BRU", to: "LJU", mode: "car", party: { adults: 5 }, why: "Brussels to Ljubljana for five: two cars, one Austrian and one Slovenian vignette each" },
  { from: "LON", to: "SZG", mode: "car", party: { adults: 4 }, why: "London to Salzburg: the Channel and one Austrian vignette on all four screens" },
  { from: "BRU", to: "gem:bruges", mode: "train", why: "A train choice: every screen prices the train (K-11)" },
];

for (const c of CASES) {
  test(`E4: ${c.why}`, () => {
    const s = NEW(() => surfaces({ from: c.from, to: c.to, mode: c.mode, party: c.party }));
    const list = Object.values(s).filter(Boolean);
    assert.ok(list.length >= 3, `three screens price it: ${JSON.stringify(s)}`);
    assert.equal(new Set(list.map((w) => w.mode)).size, 1, `one mode: ${JSON.stringify(s)}`);
    const eur = list.map((w) => w.eur);
    assert.ok(Math.max(...eur) - Math.min(...eur) <= 1, `within 1 euro: ${JSON.stringify(s)}`);
  });
}

test("E4: the parity does not hold on the old path (the test would pass vacuously otherwise)", () => {
  const old = OLD(() => surfaces({ from: "BRU", to: "gem:annecy", mode: "car" }));
  const eur = Object.values(old).filter(Boolean).map((w) => w.eur);
  assert.ok(Math.max(...eur) - Math.min(...eur) > 50, JSON.stringify(old));
});

test("E4a: York is drivable from London, Galway reaches Shannon, Mallorca is not drivable from the continent (B-2)", () => {
  const york = NEW(() => wayPaths.new({ kind: "drivable", from: "LON", to: "gem:york" }));
  assert.deepEqual(york, { explore: true, place: true, places: true, planner: true });
  assert.deepEqual(OLD(() => wayPaths.old({ kind: "drivable", from: "LON", to: "gem:york" })), { explore: true, place: true, places: false, planner: false });
  assert.equal(NEW(() => wayPaths.new({ kind: "airport", from: "BRU", to: "gem:galway-cliffs" })).flies, "SNN");
  assert.equal(OLD(() => wayPaths.old({ kind: "airport", from: "BRU", to: "gem:galway-cliffs" })).flies, null);
  for (const to of ["PMI", "gem:soller"]) {
    assert.deepEqual(NEW(() => wayPaths.new({ kind: "drivable", from: "BRU", to })), { explore: false, place: false, places: false, planner: false });
  }
});

test("E4b: one cap on the hours of a ground way (B-11): Lisbon by car is out everywhere, Annecy in everywhere", () => {
  assert.deepEqual(NEW(() => wayPaths.new({ kind: "cap", from: "BRU", to: "LIS" })), { explore: false, place: false, places: false, planner: false });
  assert.deepEqual(NEW(() => wayPaths.new({ kind: "cap", from: "BRU", to: "gem:annecy" })), { explore: true, place: true, places: true, planner: true });
  assert.equal(OLD(() => wayPaths.old({ kind: "cap", from: "BRU", to: "LIS" })).planner, true);
});

test("E4c: one plane way with the baby's lap fee on every screen, never the airport transfer (B-3, A-16, owner notes 86 and 87)", () => {
  const baby = NEW(() => surfaces({ from: "BRU", to: "gem:annecy", mode: "plane", party: { adults: 2, babies: 1 } }));
  const bare = NEW(() => surfaces({ from: "BRU", to: "gem:annecy", mode: "plane", party: { adults: 2 } }));
  for (const k of ["explore", "place", "places"]) {
    assert.ok(baby[k].eur > bare[k].eur, `${k} adds the lap fee`);
    assert.equal(baby[k].mode, "plane");
  }
  assert.ok(Math.abs(baby.explore.eur - baby.places.eur) <= 1);
  // Soller on Mallorca flies to Palma: the same fare as Palma itself, with nothing added for the way into town.
  const soller = NEW(() => surfaces({ from: "BRU", to: "gem:soller", mode: "plane" }));
  assert.equal(Object.values(soller).filter(Boolean).length, 3);
  const palma = NEW(() => surfaces({ from: "BRU", to: "PMI", mode: "plane" }));
  assert.equal(soller.explore.eur, palma.explore.eur);
});

test("E4c: the chosen way is the way priced, never a silent swap (K-2, K-11)", () => {
  assert.deepEqual(NEW(() => wayPaths.new({ kind: "named", from: "BRU", to: "gem:annecy", mode: "plane" })), { explore: "plane", place: "plane", places: "plane" });
  assert.deepEqual(NEW(() => wayPaths.new({ kind: "named", from: "BRU", to: "gem:annecy", mode: "train" })), { explore: "train", place: "train", places: "train" });
  // Before E4 Explore priced the car when the plane was chosen and the place page had no plane at all.
  const was = OLD(() => wayPaths.old({ kind: "named", from: "BRU", to: "gem:annecy", mode: "plane" }));
  assert.equal(was.explore, "car");
  assert.equal(was.place, null);
});

test("E4c: no screen counts a hire car nobody asked for; with E4 at old Places still does (programme lead, 2026-12-26)", () => {
  const palma = () => surfaces({ from: "BRU", to: "PMI", mode: "plane", party: { adults: 4 } });
  const now = NEW(palma);
  assert.equal(new Set([now.explore.eur, now.place.eur, now.places.eur]).size, 1, "one flight, one price");
  assert.ok(Math.abs(OLD(palma).places.eur - now.places.eur - 102) <= 0.05, "the small car for these nights, on Places only");
  const lap = 60; // the baby's lap fee there and back (party.baby_lap_fee_leg twice)
  const baby = NEW(() => surfaces({ from: "BRU", to: "PMI", mode: "plane", party: { adults: 4, babies: 1 } }));
  for (const k of ["explore", "place", "places"]) assert.ok(Math.abs(baby[k].eur - now[k].eur - lap) <= 0.05, `${k}: the lap fee and nothing else`);
});

const PICK = { sweep: { "2027-02-12": 80, "2027-02-14": 95 }, date: "2027-02-13", kind: "pick" };

test("E4d: a planned flight has its exact day's price or none, on either path (owner l9; B-7 left out)", () => {
  assert.deepEqual(NEW(() => wayPaths.new(PICK)), { price: "unknown", date: null, exact: false });
  assert.deepEqual(OLD(() => wayPaths.old(PICK)), { price: "unknown", date: null, exact: false });
});

test("E4b: a library car trip opens as the traveller's own car when their way is the car, else as a priced hire car (H-6)", () => {
  const seed = routeSeedOf({ id: "x", name: "Alps", transport: "car", stops: [{ dest: "gem:annecy", nights: 3 }] });
  const pref = (way) => seedToSharedTrip(seed, { way }).transportPref;
  assert.deepEqual(NEW(() => ["car", "any", "plane", null].map(pref)), ["owncar", "car", "car", "car"]);
  assert.deepEqual(OLD(() => ["car", "any", "plane", null].map(pref)), ["owncar", "owncar", "owncar", "owncar"]);
  const bus = routeSeedOf({ id: "y", transport: "bus", stops: [{ dest: "gem:annecy", nights: 3 }] });
  assert.equal(NEW(() => seedToSharedTrip(bus, { way: "car" }).transportPref), "public");
});

test("E4d: flight file v2 (B-12, B-13) is read beside v1: a fare ages by its own tier, a no-flight day ages", () => {
  const late = { sweep: { "2027-04-01": 110 }, ageDays: 20, tier: "l", v2: true, date: "2027-04-01", kind: "pick" };
  assert.equal(NEW(() => wayPaths.new(late)).price, 110);
  assert.equal(NEW(() => wayPaths.new({ ...late, tier: undefined, v2: false })).price, "unknown", "no tier: the days-ahead rule");
  const nul = { sweep: { "2027-02-13": null }, v2: true, date: "2027-02-13", kind: "pick" };
  assert.equal(NEW(() => wayPaths.new({ ...nul, nullChecked: 1 })).price, "none");
  assert.equal(NEW(() => wayPaths.new({ ...nul, nullChecked: 40 })).price, "unknown", "checked 40 days ago: unknown again");
  assert.equal(NEW(() => wayPaths.new({ ...nul, v2: false })).price, "unknown", "a plain null is from before Google's proof (l9, 2026-12-24): not checked");
  // A v2 no-flight day is never a leg with a null price, on either path.
  const NOW = Date.parse("2027-01-10T12:00:00Z");
  const file = { to: { GVA: { "2027-02-13": [null, null, null, null, null, Math.floor(NOW / 60000) - 60, "n"] } } };
  assert.equal(OLD(() => sweptDay(file, "out", "GVA", "2027-02-13", NOW)), null);
  assert.deepEqual(OLD(() => sweptLegs(file, "out", "GVA", null, NOW)), []);
  assert.equal(typeof pickLeg, "function");
});
