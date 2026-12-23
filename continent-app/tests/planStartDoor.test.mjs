// K1 Plan round 1 (owner note 73 b): one Plan flow, many doors. Every door
// that plans a trip enters PlanFlow's startTrip through startDoor
// (src/lib/plan/startDoor.js); Met vrienden on Plan home now takes that
// entrance with Vrienden's own seed instead of the window event detour.
// Run: node --test tests/planStartDoor.test.mjs (from continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { startDoor } from "../src/lib/plan/startDoor.js";
import { friendsSeed } from "../src/lib/plan/seedWriters.js";
import { seedToSettings } from "../src/lib/plan/seed.js";
import { normalizeSettings } from "../src/planner/flow/tripSettings.js";
import { askOpen, firstAsked } from "../src/planner/flow/flowGraph.js";

const group = {
  id: "g1", title: "Lisbon with the club",
  members: [{ userId: "u1", status: "joined" }, { userId: "u2", status: "joined" }],
  band: { top: 900, ready: true },
};
const place = { destId: "LIS", iso2: "PT", name: "Lisbon", start: "2027-05-01", end: "2027-05-08" };

test("Plan met Viantra: no seed, no Tell; the kind sheet only while a trip is under way", () => {
  assert.deepEqual(startDoor({}), { seed: null, text: "", tell: false, fast: false, kindSheet: false });
  assert.equal(startDoor({}, { underWay: true }).kindSheet, true);
  assert.equal(startDoor(undefined).tell, false);
});

test("Naar: onStart({ tell: true }) opens Tell, the kind sheet still guards it while a trip is under way", () => {
  const d = startDoor({ tell: true });
  assert.equal(d.tell, true);
  assert.equal(d.fast, false);
  assert.equal(d.kindSheet, false);
  assert.equal(startDoor({ tell: true }, { underWay: true }).kindSheet, true);
});

test("a typed line opens Tell; blank words do not", () => {
  assert.equal(startDoor({ text: "Lisbon in May" }).tell, true);
  assert.equal(startDoor({ text: "   " }).tell, false);
});

test("Verras me is the fast path, never with Tell", () => {
  assert.equal(startDoor({ fast: true }).fast, true);
  assert.equal(startDoor({ fast: true, tell: true }).fast, false);
  assert.equal(startDoor({ fast: true, text: "Rome" }).fast, false);
});

test("Met vrienden: Vrienden's own seed, no kind sheet even while a trip is under way", () => {
  const d = startDoor({ group: { group, place } }, { underWay: true });
  assert.deepEqual(d.seed, friendsSeed(group, place));
  assert.equal(d.kindSheet, false);
  assert.equal(d.tell, false);
  // Its pins hold (the place, the dates, the band), Who is a prefill and still asked.
  const s = normalizeSettings(seedToSettings(d.seed));
  assert.equal(askOpen(s, "when"), false);
  assert.equal(askOpen(s, "who"), true);
  assert.equal(s.party.adults, 2);
  assert.ok(firstAsked(s), "the flow still has a question to ask");
  assert.deepEqual(s.places.map((p) => p.id), ["LIS"]);
});

test("a group with nothing to seed starts nothing", () => {
  assert.equal(startDoor({ group: { group: null, place } }), null);
  assert.equal(startDoor({ group: { group: { title: "no id" } } }), null);
});

test("a seed from another tab (openPlan, Vrienden's event) never asks the kind sheet", () => {
  const seed = friendsSeed(group, place);
  assert.equal(startDoor({ seed, kindSheet: false }, { underWay: true }).kindSheet, false);
  assert.equal(startDoor({ seed, kindSheet: false }).seed, seed);
  // A Plan home door with a seed (Zoals {past trip}) keeps today's rule.
  assert.equal(startDoor({ seed }, { underWay: true }).kindSheet, true);
});
