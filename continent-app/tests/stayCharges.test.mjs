// D10 (owner, 2026-12-24): a home price that says "included" never gets a fee on top. The scraped
// Booking price holds taxes, cleaning and service; until this rule the app added half a night and 14%
// to it, a third too much over three nights. Run: node --test tests/stayCharges.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { annualRate, bedPrice, bedBlock, chargesIn, tiersAt, STAY_TIERS } from "../src/lib/stayPrice.js";
import { setStayRecords, stayFileHotels } from "../src/lib/staysData.js";
import { quoteTrip } from "../src/lib/price/trip.js";
import { bedTierOf, bedTotalOf } from "../src/lib/price/stay.js";
import { tripPriceView, tripHasDay } from "../src/planner/trip/tripPrice.js";
import { budgetCheck } from "../src/planner/flow/budget.js";
import { tripStays } from "../src/browse/stopBeds.js";
import { tripFigure } from "../src/lib/myTrips.js";
import { receiptModel, receiptExpected } from "../src/lib/share/receipt.js";
import { DEFAULT_PRICE_REQUEST } from "../src/lib/price/request.js";
import { tripLines } from "../src/lib/tripTotal.js";
import { costTiles } from "../src/lib/price/tiles.js";
import { computeCosts } from "../src/lib/costIndex.js";
import { budgetPartial, bedGap } from "../src/lib/price/gaps.js";
import { priorityPull } from "../src/lib/recommend/rank.js";
import { rule } from "../src/lib/price/config.js";
import { accommodationPerPerson } from "../src/lib/runtime_pricing.js";
import { withFlags } from "../src/lib/flags.js";

const FEES = { service_fee_pct: 14, cleaning_fee_frac_of_night: 0.5, weekly_discount_pct: 8, min_nights_for_weekly: 7 };
const flat = (v) => Array(12).fill(v);
// As live on 2026-12-24: the block is the old Airbnb one, the stays record is the scrape.
const OLD_BLOCK = { beds: { bnb_home: { 2: 75, 4: 91, 6: 121, 8: 170 }, bnb_room: 157, hotel3: 328 }, q: "modelled", captured: null, supply: { bnb: true, hotel: true } };
const SCRAPED_BLOCK = { beds: { bnb_home: { 2: 169 }, hotel3: 146 }, q: "measured", captured: "2026-10-29", supply: { bnb: true, hotel: true } };
const RECORD = { beds: { bnb_home: { 2: 169 }, hotel3: 146 }, month: { bnb_home: flat(164), hotel3: flat(142) }, src: { bnb_home: { q: "measured", n: 25 } }, weekend: 1, peak: {}, q: "measured", captured: "2026-10-29" };
const place = (accommodation) => ({ id: "x", iso2: "FR", accommodation });
const both = (fn) => { for (const E3 of ["old", "new"]) withFlags({ E3 }, () => fn(E3)); };

test("the guard: a price that holds its charges never gets a fee, at any stay, party, date or flag", () => {
  for (const block of [SCRAPED_BLOCK, OLD_BLOCK]) {
    setStayRecords({ x: RECORD });
    both((E3) => {
      for (const nights of [1, 2, 3, 6, 7, 14]) for (const adults of [1, 2, 3, 4, 7]) for (const when of [{ start: "2027-01-12" }, { month: 5 }]) {
        const b = bedPrice({ dest: place(block), tier: "home", adults, nights, fees: FEES, ...when });
        const label = `E3 ${E3}, ${nights} nights, ${adults} adults, ${JSON.stringify(when)}`;
        assert.equal(b.cleaning, 0, label);
        assert.equal(b.service, 0, label);
        assert.ok(Math.abs(b.total - b.rate * b.units * nights * (nights >= 7 ? 0.92 : 1)) < 0.05 * nights, label);
      }
    });
  }
});

test("a couple pays the measured price, whatever block the place still has", () => {
  setStayRecords({ x: RECORD });
  for (const block of [SCRAPED_BLOCK, OLD_BLOCK]) {
    const b = bedPrice({ dest: place(block), tier: "home", adults: 2, nights: 3, start: "2027-01-12", fees: FEES });
    assert.equal(b.total, 3 * 164);
    assert.equal(accommodationPerPerson(place(block), 3, "2027-01-12", FEES, 2, "home").total, (3 * 164) / 2);
  }
  // Four in one place: the size step of the block (91 against 75), not the price for two.
  assert.ok(Math.abs(bedPrice({ dest: place(OLD_BLOCK), tier: "home", adults: 4, nights: 1, month: 1 }).total - (164 * 91) / 75) < 1);
});

test("a price that leaves them out keeps its fees: an Airbnb block, or a later source that says so", () => {
  setStayRecords({});
  const airbnb = bedPrice({ dest: place(OLD_BLOCK), tier: "home", adults: 2, nights: 3, fees: FEES });
  assert.ok(Math.abs(airbnb.total - (75 * 3 + 0.5 * 75) * 1.14) < 0.02);
  setStayRecords({ x: { ...RECORD, src: { bnb_home: { q: "measured", charges: "out" } } } });
  const later = bedPrice({ dest: place(SCRAPED_BLOCK), tier: "home", adults: 2, nights: 3, month: 1, fees: FEES });
  assert.ok(later.cleaning > 0 && later.service > 0);
  // The same without a date and without the bed file: the block says it too (apply_stays.py compact).
  setStayRecords({});
  const baked = bedPrice({ dest: place({ ...SCRAPED_BLOCK, charges: "out" }), tier: "home", adults: 2, nights: 3, fees: FEES });
  assert.ok(baked.cleaning > 0 && baked.service > 0);
});

test("the newer bed file prices the place: its kinds of bed, its yearly price, its months", () => {
  setStayRecords({ x: RECORD });
  // As live for Moustiers: the old block says there is no entire place and offers a modelled room at 471.
  const moustiers = place({ beds: { ...OLD_BLOCK.beds, private: 471, dorm: 439 }, q: "modelled", captured: null, supply: { hostel: false, hotel: true, bnb: false } });
  assert.deepEqual(tiersAt(moustiers), ["home", "hotel3"]);
  assert.equal(annualRate(moustiers, "home", 2), 169);
  const b = bedPrice({ dest: moustiers, tier: "home", adults: 2, nights: 3, start: "2027-01-12", fees: FEES });
  assert.deepEqual([b.tier, b.fallback, b.total, b.measured, b.captured], ["home", false, 492, true, "2026-10-29"]);
  assert.equal(bedPrice({ dest: moustiers, tier: "home", adults: 2, nights: 3, fees: FEES }).total, 3 * 169);
  assert.equal(bedBlock(moustiers), bedBlock(moustiers), "one object, so a memo on it holds");
  // A block from the same scrape or a later one stays; so does a place the scrape does not have.
  const same = place(SCRAPED_BLOCK);
  assert.equal(bedBlock(same), same.accommodation);
  setStayRecords({ x: { beds: {}, captured: "2026-10-29" } });
  assert.equal(bedBlock(moustiers), moustiers.accommodation);
  setStayRecords({});
  assert.equal(bedBlock(moustiers), moustiers.accommodation);
  assert.equal(bedBlock({ id: "x" }), null);
});

const fileOf = (cc, dests) => ({ cc, dests });
const seed = (...files) => setStayRecords(Object.assign({}, ...files.map((f) => f.dests)), stayFileHotels(files));

test("a home for more than two sold as one for two is not offered", () => {
  const rec = (home, beds) => ({ ...RECORD, beds: { bnb_home: { 2: home }, ...beds }, month: { bnb_home: flat(home) } });
  // Hexham: 30 homes at 1,127 a night beside a 3-star at 112.
  seed(fileOf("FR", { x: rec(1127, { dorm: 86, hotel3: 112, hotel4: 129 }) }));
  const b = bedPrice({ dest: place(OLD_BLOCK), tier: "home", adults: 2, nights: 3, month: 5, fees: FEES });
  assert.deepEqual([b.tier, b.fallback, b.total], ["hotel3", true, 336], "the ladder's hotel, never the dorm that comes first");
  // The place's tile names the bed the figure is for (Hexham said "Entire place" with the hotel's price).
  const row = computeCosts({ x: { ...place(OLD_BLOCK), city: "Hexham" } }, {}, { tier: "home" }).get("x");
  assert.deepEqual([row.tierFallback, row.stayUnits.tier], [true, "hotel3"]);
  // Twice the hotel is still a home for two; one euro more is not.
  seed(fileOf("FR", { x: rec(224, { hotel3: 112 }) }));
  assert.equal(annualRate(place(OLD_BLOCK), "home", 2), 224);
  seed(fileOf("FR", { x: rec(225, { hotel3: 112 }) }));
  assert.equal(annualRate(place(OLD_BLOCK), "home", 2), null);
  // No hotel in the place: a 3-star in the country is the measure.
  seed(fileOf("FR", { x: rec(566, {}), y: rec(100, { hotel3: 110 }) }));
  assert.equal(annualRate(place(OLD_BLOCK), "home", 2), null);
  // Airbnb's own measured home stands in, with its fees.
  seed(fileOf("FR", { x: rec(1127, { hotel3: 112 }) }));
  const own = bedPrice({ dest: place({ ...OLD_BLOCK, q: "measured" }), tier: "home", adults: 2, nights: 3, month: 5, fees: FEES });
  assert.deepEqual([own.tier, own.rate, own.cleaning > 0], ["home", 75, true]);
  setStayRecords({});
});

test("one modelled price for a whole country is no price, once the country's file is in", () => {
  const village = place({ ...OLD_BLOCK, beds: { ...OLD_BLOCK.beds, dorm: 439 } });
  assert.equal(annualRate(village, "dorm"), 439, "file not in yet: as it is");
  seed(fileOf("FR", { other: RECORD }));
  assert.deepEqual(tiersAt(village), []);
  assert.equal(bedPrice({ dest: village, tier: "hotel3", adults: 2, nights: 3 }), null);
  const airbnb = place({ ...OLD_BLOCK, q: "measured", beds: { ...OLD_BLOCK.beds, dorm: 439 } });
  assert.deepEqual(tiersAt(airbnb), ["room", "home"], "what Airbnb measured in the town stays");
  // A later build may bring a labelled estimate: it comes as a record, and keeps its label.
  seed(fileOf("FR", { x: { beds: { hotel3: 90 }, month: {}, src: { hotel3: { q: "modelled" } }, q: "modelled", captured: "2027-01-10" } }));
  assert.deepEqual([annualRate(village, "hotel3"), bedPrice({ dest: village, tier: "hotel3", adults: 2, nights: 1 }).q], [90, "modelled"]);
  setStayRecords({});
});

test("a scrape that listed another town's beds is not used: London's hotels were Heathrow's", () => {
  const { ids, before } = rule("stay.wrong_lists");
  assert.ok(ids.includes("LHR") && ids.includes("CDG") && ids.includes("gem:trevi"));
  const lhr = { id: "LHR", iso2: "GB", accommodation: { ...OLD_BLOCK, q: "measured", beds: { ...OLD_BLOCK.beds, bnb_home: { 2: 200 }, bnb_room: 103 } } };
  seed(fileOf("GB", { LHR: { ...RECORD, beds: { hotel3: 82, bnb_home: { 2: 125 } } } }));
  assert.deepEqual(tiersAt(lhr), ["room", "home"]);
  assert.equal(bedPrice({ dest: lhr, tier: "home", adults: 2, nights: 1, month: 7, fees: FEES }).rate, 200);
  seed(fileOf("GB", { LHR: { ...RECORD, captured: before, beds: { hotel3: 140, bnb_home: { 2: 190 } } } }));
  assert.equal(annualRate(lhr, "hotel3"), 140, "a list read after the search was mended counts");
  // The same wrong list baked into the catalogue is no better, with or without its record.
  const baked = { ...lhr, accommodation: { ...SCRAPED_BLOCK, captured: "2026-11-03", beds: { hotel3: 82, bnb_home: { 2: 125 } } } };
  for (const files of [{}, { LHR: { ...RECORD, beds: { hotel3: 82 } } }]) { seed(fileOf("GB", files)); assert.deepEqual(tiersAt(baked), []); }
  assert.equal(annualRate({ ...baked, accommodation: { ...baked.accommodation, captured: before } }, "hotel3"), 82);
  setStayRecords({});
});

test("a place without a bed price is never the cheapest, whatever E1 says", () => {
  seed(fileOf("FR", { other: RECORD }));
  const costs = { price_source: "x", level: "city", meal_mid_eur: 20, meal_cheap_eur: 12, fastfood_eur: 9, drink_out_eur: 5, coffee_eur: 3, grocery_day_eur: 9, club_entry_eur: 10, cocktail_eur: 9 };
  const village = { ...place(OLD_BLOCK), city: "Village", costs };
  const row = computeCosts({ x: village }, {}).get("x");
  assert.deepEqual([row.stayEur, row.dayEur], [null, null]);
  for (const E1 of ["old", "new"]) withFlags({ E1 }, () => {
    const priced = quoteTrip({ groupSize: 2, stops: [{ destinationId: "x", nights: 3 }], tripStart: "2027-05-11", tripEnd: "2027-05-14" }, { data: { destinations: { x: village } } });
    assert.equal(priced.complete, false);
    assert.deepEqual(costTiles(priced).find((tile) => tile.key === "stay").leftOut, ["Village"]);
    assert.ok(tripLines(priced).some((line) => line.key === "bedsMissing"));
    const trip = (id, perPerson, stay) => ({ id, slots: [{ id: "stay", eur: stay }, { id: "food", eur: 50 }], total: { perPerson } });
    const [cheap, whole, dear] = [trip("cheap", 50, null), trip("whole", 200, 150), trip("dear", 300, 250)];
    assert.equal(bedGap(cheap.slots), true);
    assert.equal(budgetPartial(cheap, "trip"), true);
    const pull = priorityPull([cheap, whole, dear], { priority: "price" });
    assert.ok(pull.get("whole") > pull.get("dear") && pull.get("dear") > pull.get("cheap"), E1);
  });
  setStayRecords({});
});

test("a trip page never prints a missing bed as zero, nor spreads the other beds over its nights", () => {
  seed(fileOf("FR", { other: RECORD, y: RECORD, h: { ...RECORD, beds: { hotel3: 100 }, month: { hotel3: flat(100) } } }));
  const costs = { price_source: "x", level: "city", meal_mid_eur: 20, meal_cheap_eur: 12, fastfood_eur: 9, drink_out_eur: 5, coffee_eur: 3, grocery_day_eur: 9, club_entry_eur: 10, cocktail_eur: 9 };
  const at = (id, i) => ({ ...place(OLD_BLOCK), id, city: id, country: "France", lat: 45 + i, lon: 5 + i, costs });
  const destinations = { x: at("x", 0), y: at("y", 1), h: at("h", 2) };
  const quote = (...ids) => quoteTrip({ groupSize: 2, stops: ids.map((destinationId) => ({ destinationId, nights: 3 })), tripStart: "2027-05-11", tripEnd: "2027-05-17" }, { data: { destinations } });
  const part = quote("x", "y");
  assert.deepEqual([bedTotalOf(part.stayCosts[0]), bedTotalOf(part.stayCosts[1]) > 0, bedTotalOf(null)], [null, true, null]);
  assert.equal(bedTotalOf({ ...part.stayCosts[0], ownAccom: true, accomTotal: 90 }), 90, "what the traveller paid stands");
  const view = tripPriceView(part, { span: "day", people: 2, nights: 6 });
  assert.deepEqual([view.span, view.soFar, view.noBed, tripHasDay(part, 6)], ["trip", true, ["x"], false]);
  assert.ok(tripPriceView(quote("x"), { people: 2, nights: 3 }).apart.includes("stay"), "no bed at all reads Not yet, never Not needed");
  assert.equal(budgetCheck(part, { kind: "total", eur: 9000 }, { party: 2, nights: 6 }), null);
  assert.equal(budgetCheck(part, { kind: "total", eur: 10 }, { party: 2, nights: 6 }).over, true);
  // The row names the bed it prices.
  assert.deepEqual([bedTierOf(quote("h").stayCosts[0], "home"), bedTierOf(part.stayCosts[1], "home")], ["hotel3", "home"]);
  setStayRecords({});
});

test("a ready-made trip, My trips and the shared receipt name a missing bed and print no price for it", () => {
  seed(fileOf("FR", { other: RECORD, y: RECORD }));
  const costs = { price_source: "x", level: "city", meal_mid_eur: 20, meal_cheap_eur: 12, fastfood_eur: 9, drink_out_eur: 5, coffee_eur: 3, grocery_day_eur: 9, club_entry_eur: 10, cocktail_eur: 9 };
  const at = (id, i) => ({ ...place(OLD_BLOCK), id, city: id.toUpperCase(), country: "France", lat: 45 + i, lon: 5 + i, costs });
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

test("which prices hold their charges", () => {
  assert.equal(chargesIn(SCRAPED_BLOCK), true);
  assert.equal(chargesIn(RECORD), true);
  assert.equal(chargesIn(OLD_BLOCK), false);
  // Eight cities carry a capture date from the day before the scrape, on Airbnb homes.
  assert.equal(chargesIn({ ...OLD_BLOCK, captured: "2026-10-21" }), false);
  assert.equal(chargesIn({ ...SCRAPED_BLOCK, charges: "out" }), false);
  assert.equal(chargesIn({ ...OLD_BLOCK, charges: "in" }), true);
  assert.equal(chargesIn(null), false);
});

test("no other kind of bed ever carries a fee", () => {
  setStayRecords({});
  const beds = { dorm: 20, private: 60, bnb_room: 50, hotel2: 70, hotel3: 90, hotel4: 120, hotel5: 200 };
  const all = place({ beds, q: "modelled", captured: null, supply: {} });
  both(() => {
    for (const tier of STAY_TIERS.filter((t) => t !== "home")) {
      const b = bedPrice({ dest: all, tier, adults: 2, nights: 3, fees: FEES });
      assert.equal(b.cleaning + b.service, 0, tier);
      assert.equal(b.total, Math.round(b.rate * b.units * 3 * 100) / 100, tier);
    }
  });
});
