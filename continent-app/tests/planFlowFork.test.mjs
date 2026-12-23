// K1 (reel tabs v2, checkpoint D1): the question flow's two groups, its one
// count and what the foot of each question offers. Pure functions only
// (flowGraph.js, flowMemory.js, tripStyleDoor.js); the screens are walked by
// scripts/verify_plan_flow.mjs.
//   - the basics are booked, who, ages, when, from; the rest fine-tunes
//   - the count restarts at 1 in the fine-tune group and is one count for
//     the setup questions and the help-me-choose ones
//   - the last basic offers the trips, with "Fine-tune first" beside it
//   - a fine-tune question offers the next one, with the trips beside it
//   - the cross keeps a paused place; another trip reads as nothing paused
//   - the Studio's trip door is set and cleared
// Run: npm test (from continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { BASICS, basicsOf, fineOf, footOf, stepCount, askedSetup, openGuideQuestions } from "../src/planner/flow/flowGraph.js";
import { normalizeSettings } from "../src/planner/flow/tripSettings.js";
import { pausedRun, rememberPlace, resetFlowMemory } from "../src/planner/flow/flowMemory.js";
import { setTripStyleDoor, subscribeTripStyleDoor, tripStyleDoor } from "../src/planner/flow/tripStyleDoor.js";

const s = (patch = {}) => normalizeSettings(patch);
const family = () => s({ party: { adults: 2, kids: 2, kidAges: [] } });

test("K1: the basics are what a price hangs on; everything else fine-tunes", () => {
  const x = s({});
  assert.deepEqual(BASICS, ["booked", "who", "ages", "when", "from"]);
  assert.deepEqual(basicsOf(x), ["booked", "who", "when", "from"]);
  assert.deepEqual(fineOf(x).slice(0, 4), ["sleep", "priority", "way", "airports"]);
  assert.deepEqual(fineOf(x).slice(4), openGuideQuestions(x));
  // Every asked setup question is in exactly one group.
  for (const id of askedSetup(x)) assert.equal(basicsOf(x).includes(id) !== fineOf(x).includes(id), true, id);
});

test("K1: children add Ages to the basics, and it keeps its place once answered", () => {
  const x = family();
  assert.deepEqual(basicsOf(x), ["booked", "who", "ages", "when", "from"]);
  const done = normalizeSettings({ ...x, party: { ...x.party, kidAges: [6, 9] }, answered: [...x.answered, "ages"] });
  assert.deepEqual(stepCount(done, "when"), { group: "basics", x: 4, n: 5 });
});

test("K1: a typed line makes Tell the first basic", () => {
  const x = s({});
  assert.deepEqual(stepCount(x, "tell", { tell: true }), { group: "basics", x: 1, n: 5 });
  assert.deepEqual(stepCount(x, "booked", { tell: true }), { group: "basics", x: 2, n: 5 });
  assert.equal(stepCount(x, "tell"), null);
});

test("K1: the count restarts at 1 in the fine-tune group and runs through the guide questions", () => {
  const x = s({});
  const fine = fineOf(x);
  assert.deepEqual(stepCount(x, "sleep"), { group: "fine", x: 1, n: fine.length });
  assert.deepEqual(stepCount(x, "g:how"), { group: "fine", x: fine.length, n: fine.length });
});

test("K1: the last basic shows the trips, with Fine-tune first beside it", () => {
  const x = s({});
  assert.deepEqual(footOf(x, "booked"), { main: "next", nextId: "who", quiet: null, group: "basics" });
  assert.deepEqual(footOf(x, "from"), { main: "show", nextId: null, quiet: "fine", group: "basics" });
  // Booked flights fix When and From: the fork moves to the last basic left.
  const flown = s({ booked: { flights: true } });
  const last = basicsOf(flown).at(-1);
  assert.notEqual(last, "from");
  assert.deepEqual(footOf(flown, last), { main: "show", nextId: null, quiet: "fine", group: "basics" });
});

test("K1: a fine-tune question offers the next one, the trips beside it; the last has one button", () => {
  const x = s({});
  assert.deepEqual(footOf(x, "sleep"), { main: "next", nextId: "priority", quiet: "show", group: "fine" });
  // The seam: the last setup question names the first guide question.
  assert.equal(footOf(x, "airports").nextId, openGuideQuestions(x)[0]);
  assert.deepEqual(footOf(x, "g:how"), { main: "show", nextId: null, quiet: null, group: "fine" });
  assert.equal(footOf(x, "g:how", { pickedHow: "flight" }).main, "flights");
});

test("K1: an answer that returns to the trips offers only the trips", () => {
  const x = family();
  assert.deepEqual(footOf(x, "ages", { resume: "trips" }), { main: "show", nextId: null, quiet: null, group: "basics" });
  assert.equal(footOf(s({}), "g:budget", { returnTo: "g:trips" }).quiet, null);
});

test("K1: a trip under way has one run that ends in Create trip", () => {
  const x = s({ kind: "now" });
  const at = stepCount(x, "booked");
  assert.equal(at.group, "now");
  assert.equal(footOf(x, "booked").main, "next");
  assert.deepEqual(footOf(x, "nowUntil"), { main: "create", nextId: null, quiet: null, group: "now" });
});

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test("K1: the cross keeps a paused place for this trip only", () => {
  resetFlowMemory();
  const st = fakeStorage();
  assert.equal(pausedRun("trip-1", st), null);
  rememberPlace("opening", "trip-1", { screen: "when", kindAsked: false, paused: true }, st);
  assert.deepEqual(pausedRun("trip-1", st), { where: "opening", at: "when" });
  // Starting another trip drops the run.
  assert.equal(pausedRun("trip-2", st), null);
  // A place kept without the cross (a reload mid question) is not a paused run.
  rememberPlace("opening", "trip-1", { screen: "when", kindAsked: false }, st);
  assert.equal(pausedRun("trip-1", st), null);
  rememberPlace("trip", "trip-1", { phase: "g:shape", walked: true, quick: true, paused: true }, st);
  assert.deepEqual(pausedRun("trip-1", st), { where: "trip", at: "g:shape" });
});

test("K1: the Studio's trip door is set, heard and cleared", () => {
  let heard = 0;
  const off = subscribeTripStyleDoor(() => { heard += 1; });
  assert.equal(tripStyleDoor(), null);
  const picked = [];
  setTripStyleDoor({ styleId: "a", pick: (id) => picked.push(id) });
  tripStyleDoor().pick("b");
  assert.deepEqual(picked, ["b"]);
  setTripStyleDoor(null);
  assert.equal(tripStyleDoor(), null);
  assert.equal(heard, 2);
  off();
});
