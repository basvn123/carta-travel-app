// T654: the planner's first free field fills the questions it answers.
// T857: the one trip parser (lib/plan/parseTrip.js) reads the words; likes
// said in the words answer the likes question too. K1 Plan round 1: the old
// wrapper (planner/flow/prefill.js) had no caller left and is gone; these
// readings now run on the parser and applyTrip, as Tell runs them.
// Run: npm test (from continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { parseTrip, applyTrip } from "../src/lib/plan/parseTrip.js";
import { defaultSettings } from "../src/planner/flow/tripSettings.js";

const read = (text) => {
  const { patch, answered } = applyTrip(defaultSettings(), parseTrip(text, {}));
  return { patch, answered: answered.filter((id) => id !== "places") };
};

test("an English sentence", () => {
  const r = read("A cheap week in Portugal with my girlfriend in May, beaches and food");
  assert.equal(r.patch.party.kind, "couple");
  assert.equal(r.patch.priority, "price");
  assert.deepEqual(r.patch.when.months, [5]);
  assert.equal(r.patch.when.nights, 7);
  assert.deepEqual(r.patch.guide.likes, ["beach", "food"]);
  assert.deepEqual(r.answered.sort(), ["g:likes", "priority", "when", "who"]);
});

test("a Dutch sentence with a family and booked flights", () => {
  const r = read("Met het gezin en 2 kinderen, vlucht geboekt naar Italië, 10 dagen wandelen");
  assert.equal(r.patch.party.kind, "family");
  assert.equal(r.patch.party.adults, 2);
  assert.ok(r.patch.party.kids >= 1);
  assert.equal(r.patch.booked.flights, true);
  assert.equal(r.patch.when.nights, 9);
  assert.equal(r.answered.includes("when"), false);
  assert.deepEqual(r.patch.guide.likes, ["hiking"]);
});

test("words inside other words do not fire", () => {
  const r = read("best season for a city");
  assert.deepEqual(r.patch.guide.likes, ["city"]);
  assert.equal(r.patch.when, undefined);
});

test("a head count and train only", () => {
  const r = read("we are 5, road trip by train, luxury please");
  assert.equal(r.patch.party.kind, "friends");
  assert.equal(r.patch.party.adults, 5);
  assert.equal(r.patch.priority, "comfort");
  assert.equal(r.patch.guide.shape, "road");
  assert.equal(r.patch.guide.reach, "overland");
});

test("empty text answers nothing", () => {
  assert.deepEqual(read("   "), { patch: {}, answered: [] });
});
