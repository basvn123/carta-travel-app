// D10: a town without a bed price in a trip. The trip printed "EUR 0,00" for the bed and a total without a
// word; now the town is named, the sum is a floor, and nothing reads it as a cheap or a finished price.
// Run: node --test tests/noBed.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { setStayRecords } from "../src/lib/staysData.js";
import { quoteTrip } from "../src/lib/price/trip.js";
import { bedEur } from "../src/lib/price/gaps.js";
import { stayIsGuess } from "../src/lib/price/display.js";
import { tripPriceView, tripHasDay } from "../src/planner/trip/tripPrice.js";
import { budgetCheck } from "../src/planner/flow/budget.js";
import { tripStays } from "../src/browse/stopBeds.js";
import { tripFigure } from "../src/lib/myTrips.js";
import { receiptModel, receiptExpected } from "../src/lib/share/receipt.js";
import { DEFAULT_PRICE_REQUEST } from "../src/lib/price/request.js";

const flat = (v) => Array(12).fill(v);
const RECORD = { beds: { bnb_home: { 2: 169 }, hotel3: 146 }, month: { bnb_home: flat(164), hotel3: flat(142) }, src: { bnb_home: { q: "measured", n: 25 } }, weekend: 1, peak: {}, q: "measured", captured: "2026-10-29" };
const BLOCK = { beds: { bnb_home: { 2: 169 }, hotel3: 146 }, q: "measured", captured: "2026-10-29", supply: { bnb: true, hotel: true } };
// The build gives a place nobody has a price for no accommodation block at all (apply_stays.py).
const NO_BED = undefined;
const place = (accommodation) => ({ id: "x", iso2: "FR", accommodation });
const costs = { price_source: "x", level: "city", meal_mid_eur: 20, meal_cheap_eur: 12, fastfood_eur: 9, drink_out_eur: 5, coffee_eur: 3, grocery_day_eur: 9, club_entry_eur: 10, cocktail_eur: 9 };

test("a trip page never prints a missing bed as zero, nor spreads the other beds over its nights", () => {
  setStayRecords({ y: RECORD });
  const at = (id, i) => ({ ...place(id === "x" ? NO_BED : BLOCK), id, city: id, country: "France", lat: 45 + i, lon: 5 + i, costs });
  const destinations = { x: at("x", 0), y: at("y", 1) };
  const quote = (...ids) => quoteTrip({ groupSize: 2, stops: ids.map((destinationId) => ({ destinationId, nights: 3 })), tripStart: "2027-05-11", tripEnd: "2027-05-17" }, { data: { destinations } });
  const part = quote("x", "y");
  assert.deepEqual([bedEur(part.stayCosts[0]), bedEur(part.stayCosts[1]) > 0, bedEur(null)], [null, true, null]);
  assert.equal(bedEur({ ...part.stayCosts[0], ownAccom: true, accomTotal: 90 }), 90, "what the traveller paid stands");
  const view = tripPriceView(part, { span: "day", people: 2, nights: 6 });
  assert.deepEqual([view.span, view.soFar, view.noBed, tripHasDay(part, 6)], ["trip", true, ["x"], false]);
  assert.ok(tripPriceView(quote("x"), { people: 2, nights: 3 }).apart.includes("stay"), "no bed at all reads Not yet, never Not needed");
  assert.equal(budgetCheck(part, { kind: "total", eur: 9000 }, { party: 2, nights: 6 }), null);
  assert.equal(budgetCheck(part, { kind: "total", eur: 10 }, { party: 2, nights: 6 }).over, true);
  setStayRecords({});
});

test("a trip says estimate at a bed resting on too few prices, as the place page does, and not at a measured one", () => {
  const thin = { ...RECORD, src: { ...RECORD.src, bnb_home: { q: "modelled", n: 2 } } };
  setStayRecords({ x: thin, y: RECORD });
  const at = (id, i, est) => ({ ...place(est ? { ...BLOCK, est: ["bnb_home"] } : BLOCK), id, city: id, country: "France", lat: 45 + i, lon: 5 + i, costs });
  const destinations = { x: at("x", 0, true), y: at("y", 1) };
  for (const tripStart of ["2027-05-11", undefined]) {
    const q = quoteTrip({ groupSize: 2, stops: ["x", "y"].map((destinationId) => ({ destinationId, nights: 3 })), tripStart }, { data: { destinations } });
    assert.deepEqual(q.stayCosts.map(stayIsGuess), [true, false], String(tripStart));
    assert.equal(stayIsGuess({ ...q.stayCosts[0], ownAccom: true }), false);
  }
  setStayRecords({});
});

test("a ready-made trip, My trips and the shared receipt name a missing bed and print no price for it", () => {
  setStayRecords({ y: RECORD });
  const at = (id, i) => ({ ...place(id === "x" ? NO_BED : BLOCK), id, city: id.toUpperCase(), country: "France", lat: 45 + i, lon: 5 + i, costs });
  const destinations = { x: at("x", 0), y: at("y", 1) };
  const detail = (...ids) => ({ stops: ids.map((dest) => ({ dest, city: dest.toUpperCase(), nights: 2 })), cost: { stay_eur: 326 } });
  const part = tripStays(detail("x", "y"), destinations, DEFAULT_PRICE_REQUEST);
  assert.deepEqual([part.noBed, part.nights], [["X"], 2]);
  assert.equal(part.beds, tripStays(detail("y"), destinations, DEFAULT_PRICE_REQUEST).beds);
  assert.deepEqual([tripStays(detail("x"), destinations, DEFAULT_PRICE_REQUEST).beds], [0], "the file's 326 euro does not come back");
  assert.equal(tripStays(detail("x", "elsewhere"), destinations, DEFAULT_PRICE_REQUEST), null, "only a stop we do not have leaves it to the file");
  const plan = (...ids) => ({ id: "p", start_date: "2027-05-11", end_date: "2027-05-17", destination_ids: ids, choices: { groupSize: 2 },
    stops: ids.map((destination_id, i) => ({ destination_id, city: destination_id, arrive_date: `2027-05-${11 + 3 * i}`, depart_date: `2027-05-${14 + 3 * i}`, nights: 3 })) });
  const opts = { data: { destinations }, stayTier: "home" };
  const half = tripFigure(plan("x", "y"), opts);
  assert.deepEqual([half.noBed, half.beds, half.perPersonDay], [true, null, null]);
  assert.ok(tripFigure(plan("y"), opts).perPersonDay > 0);
  assert.equal(receiptModel(plan("x", "y"), opts).perPersonDay, null);
  assert.equal("perPersonDay" in receiptExpected(plan("x", "y"), opts), false);
  setStayRecords({});
});
