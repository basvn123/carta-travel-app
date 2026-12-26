// D10 (2026-12-26): a place where the scrape found no home and no hotel may carry a home for two from outside
// it (pipeline/stays/home_extra.py). It prices the place as an estimate and counts in no median or comparison.
// Run: node --test tests/homeGuess.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bedPrice, tierQuality, tiersAt } from "../src/lib/stayPrice.js";
import { setStayRecords } from "../src/lib/staysData.js";
import { hotelBeside, priceDay, priceDays, typicalNight } from "../src/lib/price/priceDay.js";
import { DEFAULT_PRICE_REQUEST } from "../src/lib/price/request.js";
import { bedIsGuess, bedTier, bedWord } from "../src/lib/price/display.js";
import { usualDayEur } from "../src/lib/price/styleDay.js";
import { compareCountries } from "../src/lib/countryCompare.js";
import { nearestPricedDest } from "../src/lib/firstRun.js";
import { comparisonNotes } from "../src/lib/ask/context.js";
import { answerFacts } from "../src/lib/ask/rank.js";

const FX = JSON.parse(readFileSync(new URL("./fixtures/price/destinations.json", import.meta.url), "utf8"));
const FEES = { service_fee_pct: 14, cleaning_fee_frac_of_night: 0.5, weekly_discount_pct: 8, min_nights_for_weekly: 7 };
const flat = (v) => Array(12).fill(v);
const place = (accommodation, id = "x") => ({ ...structuredClone(FX.destinations.LIS), id, iso2: "GB", lat: 53, lon: -1, city_lat: 53, city_lon: -1, accommodation });
const only = (extra = {}) => ({ beds: {}, q: "modelled", captured: null, supply: { bnb: true, hostel: false, hotel: false }, guess: { bnb_home: 100 }, ...extra });
const home = (dest, q = {}) => bedPrice({ dest, tier: "home", adults: 2, nights: 3, fees: FEES, ...q });

test("the estimate prices the entire place asked for, with its month, and stands in for nothing else", () => {
  setStayRecords({});
  const dest = place(only());
  const b = home(dest);
  assert.deepEqual([b.total, b.guess, b.guessFrom, b.q, b.measured, b.fallback, b.tier], [300, true, null, "modelled", false, false, "home"]);
  assert.equal(b.cleaning + b.service, 0, "a worked out price holds everything, as the prices it comes from do");
  assert.equal(home(dest, { adults: 5 }).units, 3, "a place for two each");
  assert.equal(tierQuality(dest, "home"), "modelled");
  assert.deepEqual(tiersAt(dest), [], "no bed of the town is priced");
  for (const tier of ["dorm", "private", "hotel3"]) assert.equal(bedPrice({ dest, tier, nights: 3 }), null, tier);
  setStayRecords({ x: { id: "x", beds: {}, month: {}, src: {}, guess: { bnb_home: { eur: 100, month: flat(100).fill(140, 7, 8) } } } });
  assert.equal(home(dest, { month: 8 }).total, 420);
  assert.equal(home(dest, { month: 2 }).total, 300);
});

test("a source that leaves cleaning and service out gets them, before its record is here and after", () => {
  const dest = place(only({ guess_from: { bnb_home: "airbnb" } }));
  const want = (100 * 3 + 0.5 * 100) * 1.14;
  setStayRecords({});
  assert.ok(Math.abs(home(dest).total - want) < 0.02);
  assert.equal(home(dest).guessFrom, "airbnb");
  setStayRecords({ x: { id: "x", beds: {}, month: {}, src: {}, guess: { bnb_home: { eur: 100, month: flat(100), from: "airbnb", charges: "out" } } } });
  assert.ok(Math.abs(home(dest).total - want) < 0.02);
  assert.ok(Math.abs(home(dest, { month: 5 }).total - want) < 0.02);
});

test("a price found in the place ends it, and a private room never hides it", () => {
  setStayRecords({});
  const found = home(place(only({ beds: { bnb_home: { 2: 80 } }, q: "measured", captured: "2026-12-20" })));
  assert.deepEqual([found.rate, found.guess], [80, false]);
  const row = priceDay(place(only({ beds: { dorm: 30, private: 90 }, q: "measured", captured: "2026-12-20" })), DEFAULT_PRICE_REQUEST);
  assert.equal(row.stayEur, 46, "half of 100, less the week's 8%");
  assert.equal(row.room, undefined, "the room stands in only where nothing else does");
  assert.equal(bedIsGuess(row), true);
  assert.equal(bedTier(row), "home");
  assert.equal(row.stayMeasured, false);
  assert.equal(hotelBeside(place(only()), row), null);
});

test("no median and no comparison takes it", async () => {
  setStayRecords({});
  const real = (eur, id) => place({ beds: { bnb_home: { 2: eur } }, q: "measured", captured: "2026-12-20", supply: { bnb: true } }, id);
  const three = { a: real(80, "a"), b: real(100, "b"), c: real(120, "c") };
  const extra = { ...three, x: place(only({ guess: { bnb_home: 400 } }), "x"), y: place(only({ guess: { bnb_home: 420 } }), "y") };
  assert.deepEqual(typicalNight(extra, "home"), typicalNight(three, "home"));
  const choices = { group_size: 2, stay_tier: "home" };
  assert.equal(await usualDayEur(choices, extra), await usualDayEur(choices, three));
  const costs = priceDays(extra, DEFAULT_PRICE_REQUEST);
  const country = Object.values(three)[0].country;
  const [all] = compareCountries({ names: [country], destinations: extra, dayCosts: costs });
  const [some] = compareCountries({ names: [country], destinations: three, dayCosts: costs });
  assert.deepEqual([all.night, all.day, all.dayMin], [some.night, some.day, some.dayMin]);
  assert.equal(nearestPricedDest({ x: extra.x }, 53, -1), null, "it prices no trip nearby");
  assert.equal(nearestPricedDest(extra, 53, -1).id, "a");
  const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.match(src("src/lib/countryBrief.js"), /!day\.stayGuess\) stays\.push/);
  assert.match(src("src/browse/CountryPage.jsx"), /c\.dayEur != null && !c\.stayGuess/);
  assert.match(src("scripts/prerender/build.mjs"), /!d\.hasCost \|\| costs\.get\(d\.id\)\?\.stayGuess\) continue;/);
});

test("Ask never calls a place cheaper on an estimate", () => {
  const pick = (city, dayEur, guess) => ({ dest: { city }, why: [{ k: "cost", dayEur, est: true, ...(guess ? { guess } : {}) }] });
  const says = (type, ...picks) => comparisonNotes({ type, facets: {}, picks }).join(" ");
  assert.match(says("compare", pick("A", 60), pick("B", 90)), /A costs less a day than B/);
  assert.doesNotMatch(says("compare", pick("A", 60, true), pick("B", 90)), /cost/);
  assert.match(says("find", pick("A", 60), pick("B", 90)), /A costs the least a day/);
  assert.doesNotMatch(says("find", pick("A", 60), pick("B", 90), pick("C", 40, true)), /costs the least/);
});

test("the opened price names Airbnb where the price is Airbnb's, in six languages, and nothing else does", async () => {
  setStayRecords({});
  const at = (extra) => priceDay(place(only(extra)), DEFAULT_PRICE_REQUEST);
  assert.equal(bedWord(at({ guess_from: { bnb_home: "airbnb" } })), "price.bedAirbnb");
  assert.equal(bedWord(at({})), "price.bedGuess");
  assert.equal(bedWord(at({ guess_from: { bnb_home: "elsewhere" } })), "price.bedGuess", "a source without a word of its own is an estimate");
  assert.equal(bedWord(null), "price.bedGuess");
  const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
  for (const l of ["en", "nl", "de", "fr", "es", "it"]) {
    const m = src(`i18n/${l}.js`);
    assert.match(m, /"price\.bedAirbnb": "[^"]*Airbnb"/, l);
    assert.match(m, /"price\.bedAirbnbSub": "\{bed\}, [^"]*Airbnb"/, l);
  }
  for (const f of ["browse/styles/DayTiles.jsx", "browse/styles/sheet/StylePane.jsx", "browse/styles/sheet/placeDay.js", "components/price/PriceSheet.jsx", "components/PriceNotes.jsx"]) assert.match(src(f), /bedWord\(/, f);
  assert.match(src("browse/DestPriceCard.jsx"), /<GuessBedNote row=\{costRow\} \/>/);
});

test("Ask under a sum of money leaves a place without a price out, never as free, and says so", () => {
  const row = (id, dayEur, extra = {}) => ({ id, city: id, iso2: "FR", lat: 45 + id.length, lon: 2, rating: { score: 8 }, cost: { dayEur }, ...extra });
  const rows = [row("a", 60), row("bb", 70), row("ccc", 80), row("dddd", 200), row("eeeee", null)];
  const ask = (facets, list = rows) => answerFacts({ type: "find", facets }, { rows: list, byId: new Map(list.map((p) => [p.id, p])), guided: { d: {} }, today: new Date("2026-12-26") });
  const cheap = ask({ country: "FR", budget: 100 });
  assert.deepEqual(cheap.picks.map((p) => p.id).sort(), ["a", "bb", "ccc"]);
  assert.ok(cheap.notes.includes("noPrice"));
  assert.ok(!ask({ country: "FR" }).notes.includes("noPrice"), "no sum asked, nothing left out");
  assert.ok(!ask({ country: "FR", budget: 100 }, rows.slice(0, 4)).notes.includes("noPrice"), "every place has a price");
});
