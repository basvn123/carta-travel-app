// D10 (owner, 2026-12-24): a home price that says "included" never gets a fee on top. The scraped
// Booking price holds taxes, cleaning and service; until this rule the app added half a night and 14%
// to it, a third too much over three nights. Run: node --test tests/stayCharges.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { bedPrice, chargesIn, STAY_TIERS } from "../src/lib/stayPrice.js";
import { setStayRecords } from "../src/lib/staysData.js";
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
