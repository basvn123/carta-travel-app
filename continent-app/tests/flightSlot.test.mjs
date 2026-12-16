// K1 Plan round 2 (owner note 83): the flight's own slot beside bed and food,
// in exactly three states read from the real data (src/planner/finder/flightSlot.js).
// No fare is invented: outside "priced" the figures are null.
import test from "node:test";
import assert from "node:assert/strict";
import { choseGround, flightSlot, flightWord } from "../src/planner/finder/flightSlot.js";

const flight = (eurGroup, over = {}) => ({ id: "flight", eurGroup, eur: eurGroup == null ? null : eurGroup / 2, quality: eurGroup == null ? "missing" : "measured", pick: eurGroup == null ? null : { id: "swept" }, ...over });
const trip = (over = {}) => ({
  id: "tf_x", transport: "auto", gateway: { iata: "OPO", swept: true },
  slots: [flight(null), { id: "stay", eurGroup: 690 }, { id: "food", eurGroup: 414 }],
  ...over,
});

test("a fare on the slot is priced, with the slot's own figures", () => {
  const fs = flightSlot(trip({ slots: [flight(312)] }));
  assert.equal(fs.state, "priced");
  assert.equal(fs.eurGroup, 312);
  assert.equal(fs.eur, 156);
  assert.equal(fs.kind, "fly");
  assert.equal(fs.estimate, false);
  assert.equal(flightWord(fs), "with");
});

test("the drive there is priced as an estimate, and says so", () => {
  const fs = flightSlot(trip({ transport: "owncar", slots: [flight(180, { quality: "modelled", pick: { id: "drive" } })] }));
  assert.equal(fs.state, "priced");
  assert.equal(fs.kind, "car");
  assert.equal(fs.estimate, true);
  assert.equal(flightWord(fs), "withDrive");
});

test("the traveller's own fare is priced as theirs", () => {
  const fs = flightSlot(trip({ slots: [flight(250, { pick: { id: "yours" } })] }));
  assert.equal(fs.kind, "yours");
});

test("a trip that flies with no fare yet is open, with no figure", () => {
  const fs = flightSlot(trip());
  assert.equal(fs.state, "open");
  assert.equal(fs.eurGroup, null);
  assert.equal(fs.eur, null);
  assert.equal(flightWord(fs), "without");
  // An unswept gateway is still a flight to search live, never "none".
  assert.equal(flightSlot(trip({ gateway: { iata: "GOA", swept: false } })).state, "open");
});

test("a zero or missing slot is never a fare", () => {
  assert.equal(flightSlot(trip({ slots: [flight(0)] })).state, "open");
  assert.equal(flightSlot(trip({ slots: [] })).state, "open");
});

test("the train or the car the traveller chose is none, the ground way", () => {
  for (const s of [{ way: "train" }, { way: "car" }, { guide: { reach: "overland" } }]) {
    const fs = flightSlot(trip({ gateway: null }), { guide: {}, ...s });
    assert.equal(fs.state, "none");
    assert.equal(fs.why, "ground");
    assert.equal(flightWord(fs), "");
  }
  assert.equal(flightSlot(trip({ transport: "train", gateway: null })).why, "ground");
});

test("a trip with no airport is none, no airport", () => {
  const fs = flightSlot(trip({ gateway: null }));
  assert.equal(fs.state, "none");
  assert.equal(fs.why, "noAirport");
});

test("a booked arrival is marked booked", () => {
  assert.equal(flightSlot(trip({ gateway: { iata: "OPO", booked: true } })).booked, true);
});

test("choseGround reads the way and the reach, and a missing guide", () => {
  assert.equal(choseGround(null), false);
  assert.equal(choseGround({ way: "fly" }), false);
  assert.equal(choseGround({ way: "train" }), true);
  assert.equal(choseGround({ guide: { reach: "overland" } }), true);
});
