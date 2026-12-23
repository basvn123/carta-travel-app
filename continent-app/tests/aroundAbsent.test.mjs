// K1 all-tabs polish (owner note 86): with the airport transfer gone, a trip
// to one town by public transport has nothing to price under getting around.
// That line is then absent: no "not yet", no "so far", on the found trip, the
// list, the trip page, the receipts. A leg between stops or a hire car that
// has no figure still reads "not yet", and the total "so far".
// Run: npm test (continent-app/). The engine cases skip without public/app_data.json.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { aroundNeeded, costTiles, tileNotYet } from "../src/lib/price/tiles.js";
import { tripPriceView } from "../src/planner/trip/tripPrice.js";
import { costLines } from "../src/lib/costs/costsView.js";
import { priceCardView, totalUnit, unpricedSlot } from "../src/planner/finder/priceCard.js";
import { tripReading, unitWords } from "../src/planner/finder/tripFigure.js";
import { buildSlots, chooseOption, slotTotals } from "../src/lib/recommend/slots.js";
import { quoteTrip } from "../src/lib/price/trip.js";
import { tripLines, wizardPlannerState } from "../src/lib/tripTotal.js";

const quote = (over = {}) => ({
  parts: { travel: 0, flights: 300, airport: 0, transfers: 0, drive: 0, between: 0, car: 0, daytrips: 0, beds: 500, days: 200, ...over.parts },
  grandTotal: 1000, perPerson: 500, stayCosts: [], legs: [], dayTrips: [], tripHasCar: false,
  flight: { combinable: true }, cartaFlight: { out: { cost: { total: 150 } }, back: { cost: { total: 150 } } },
  travelSplit: { legacy: false, out: 0, back: 0 },
  ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== "parts")),
});
const around = (q) => costTiles(q).find((x) => x.key === "around");
const view = (q, span = "trip") => tripPriceView(q, { span, group: true, people: 2, nights: 5 });

test("one town by public transport: getting around is absent, the total is whole", () => {
  const q = quote();
  assert.equal(aroundNeeded(q), false);
  assert.equal(around(q).absent, true);
  assert.equal(tileNotYet(around(q)), false);
  for (const span of ["trip", "day"]) {
    const v = view(q, span);
    assert.equal(v.soFar, false, span);
    assert.deepEqual([v.apart, v.none, v.absent], [[], [], ["around"]], span);
  }
  assert.ok(!costLines(q, null).some((line) => line.key === "around"), "no line on the Costs tab");
});

test("something to price without a figure still reads not yet, and the total so far", () => {
  const cases = {
    "a leg with no route": { legs: [null] },
    "a leg with no road": { legs: [{ no_road: true }] },
    "a hire car with no rate": { tripHasCar: true },
    "a day trip with no way there": { dayTrips: [{ no_road: true, eur_total: 0 }] },
    "a quote that does not say": { legs: undefined },
  };
  for (const [name, over] of Object.entries(cases)) {
    const q = quote(over);
    assert.equal(around(q).absent, undefined, name);
    assert.equal(tileNotYet(around(q)), true, name);
    assert.equal(view(q).soFar, true, name);
    assert.deepEqual(view(q).apart, ["around"], name);
  }
});

test("a cost paid on a trip with no getting around still has its line", () => {
  const psf = { lines: [{ key: "cat:transport", paidCents: 1200, payers: ["p0"], rowIds: ["r"], source: "ledger" }] };
  const line = costLines(quote(), psf).find((x) => x.key === "around");
  assert.equal(line.paidCents, 1200);
  assert.equal(line.notYet, false);
});

const slot = (id, eurGroup, extra = {}) => ({ id, labelKey: `tf.slot.${id}`, owner: "carta", eurGroup, eur: eurGroup == null ? null : eurGroup / 2, ...extra });
const found = (local) => ({
  id: "x", nights: 5, party: { adults: 2, head: 2 }, quote: quote(),
  slots: [slot("flight", 300), slot("stay", 500), slot("food", 200), local], total: { perPerson: 500, group: 1000 },
});

test("the found trip and the list: absent draws nothing, a missing fare says so far", () => {
  const none = found(slot("local", 0, { pick: { id: "public" }, absent: true }));
  assert.equal(totalUnit(none), "");
  assert.deepEqual(priceCardView(none).apart, []);
  assert.ok(!priceCardView(none).sum.some((x) => x.id === "local"), "no €0 line either");
  assert.deepEqual(tripReading(none).apart, []);
  assert.deepEqual(unitWords({ state: "priced", kind: "fly" }, tripReading(none).apart), ["with"]);
  for (const pick of ["public", "car"]) {
    const gap = found(slot("local", 0, { pick: { id: pick } }));
    assert.equal(totalUnit(gap), "SoFar", pick);
    assert.deepEqual(priceCardView(gap).apart, ["local"], pick);
    assert.deepEqual(unitWords({ state: "priced", kind: "fly" }, tripReading(gap).apart), ["with", "soFar"], pick);
  }
});

const url = new URL("../public/app_data.json", import.meta.url);
const data = existsSync(url) ? JSON.parse(readFileSync(url, "utf8")) : null;
const skip = data ? false : "public/app_data.json is not on this machine";
const built = (ids, transport = "auto") => {
  const state = wizardPlannerState({ startDate: "2027-05-09", groupSize: 2, transport, baggage: "priority", stops: ids.map((id) => ({ destinationId: id, nights: 3 })) }, {});
  const q = quoteTrip(state, { data });
  return { q, slots: buildSlots({ trip: null, quote: q, state, ctx: { data, priority: "balance" } }) };
};

test("from the engine: one town has no line, a swap to a hire car brings it, two towns keep it", { skip }, () => {
  const one = built(["LJU"]);
  const local = one.slots.find((s) => s.id === "local");
  assert.equal(local.absent, true);
  assert.equal(unpricedSlot(local), false);
  assert.equal(around(one.q).absent, true);
  assert.ok(!tripLines(one.q).some((line) => line.key === "between" || line.key === "car"), "no line on the receipt or the PDF");
  const car = chooseOption(local, "car");
  assert.ok(car.eurGroup > 0, "a hire car has a price");
  assert.equal(car.absent, undefined);
  assert.equal(chooseOption(car, "public").absent, true, "and back again");
  assert.equal(slotTotals(one.slots).group, Math.round((one.q.grandTotal - one.q.parts.flights) * 100) / 100, "the total did not move");
  const two = built(["LJU", "gem:bled"]);
  assert.equal(two.slots.find((s) => s.id === "local").absent, undefined);
  assert.ok(around(two.q).eur > 0);
});
