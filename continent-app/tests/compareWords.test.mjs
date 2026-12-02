// K1 (reel tabs v2, round 5): Compare in sentences (src/planner/finder/compareWords.js).
// Every sentence reads the trips' own figures; a sentence whose figure is
// missing is left out, never guessed; a total that leaves the flight out is
// never set against a whole one; the weather speaks of "what you asked for"
// only when the weather was answered.
import test from "node:test";
import assert from "node:assert/strict";
import { compareSays, SAME_PRICE_SHARE } from "../src/planner/finder/compareWords.js";
import { countWord } from "../src/planner/finder/finderText.js";

const slot = (id, eur, extra = {}) => ({ id, labelKey: `tf.slot.${id}`, owner: "carta", eur, eurGroup: eur == null ? null : eur * 2, ...extra });
const flight = (eur, minutes) => slot("flight", eur, { pick: { id: "swept", facts: { stops: 0, out: { minutes, airline: "TP" } } } });
const trip = (id, over = {}) => ({
  id, country: "Portugal", iso2: "PT", nights: 7, month: 5,
  dates: { out: "2027-05-12", back: "2027-05-19" },
  places: [{ id: `${id}-a`, nights: 7 }],
  party: { adults: 2, children: 0, babies: 0, head: 2 },
  gateway: { minutes: 30 },
  slots: [flight(155, 160), slot("stay", 259), slot("food", 206), slot("local", 40), { id: "activities", eur: null }],
  total: { perPerson: 660, group: 1320 },
  match: { pct: 88, bars: [{ key: "beach", kind: "like", p: 0.9 }] },
  ...over,
});
const dest = (id, tmax, crowd) => ({ [`${id}-a`]: { taste: { tmax_by_month: Array(12).fill(tmax), crowd_by_month: Array(12).fill(crowd) } } });
const destinations = { ...dest("a", 23, 1), ...dest("b", 27, 2) };
const settings = (answered = []) => ({ answered, guide: { weather: "warm" } });

test("the price: the cheaper trip wins by the group's difference", () => {
  const a = trip("a", { total: { perPerson: 655, group: 1310 } });
  const b = trip("b", { total: { perPerson: 740, group: 1480 } });
  const s = compareSays([a, b], { destinations, settings: settings() });
  const price = s.says.find((x) => x.key === "price");
  assert.equal(price.win, 0);
  assert.deepEqual(price.diffs, [0, 170]);
  assert.equal(price.head, 2);
  assert.deepEqual(s.sum.find((x) => x.i === 0).words.slice(0, 1), ["cheaper"]);
});

test("a total without the flight is never set against a whole one", () => {
  const a = trip("a", { slots: [slot("flight", null), slot("stay", 259), slot("food", 206), slot("local", 40)], total: { perPerson: 505, group: 1010 } });
  const b = trip("b");
  const s = compareSays([a, b], { destinations, settings: settings() });
  assert.equal(s.says.find((x) => x.key === "price"), undefined, "no price sentence");
  assert.deepEqual(s.notPriced.flight, [0], "the trip without a flight price is named apart");
});

test("a sentence whose figure is missing on one trip is left out", () => {
  const a = trip("a", { slots: [slot("flight", 155), slot("stay", 259), slot("food", 206), slot("local", 40)], gateway: null });
  const b = trip("b");
  const s = compareSays([a, b], { destinations: { ...dest("b", 27, 2) }, settings: settings() });
  assert.equal(s.says.find((x) => x.key === "there"), undefined, "no minutes on one trip: no getting-there sentence");
  assert.equal(s.says.find((x) => x.key === "warmer"), undefined, "no highs on one trip: no weather sentence");
  assert.equal(s.says.find((x) => x.key === "crowds"), undefined);
});

test("the weather: warmer when not asked, closer to the answer when asked", () => {
  const a = trip("a");
  const b = trip("b");
  const plain = compareSays([a, b], { destinations, settings: settings() });
  const w = plain.says.find((x) => x.key === "warmer");
  assert.equal(w.win, 1);
  assert.deepEqual(w.each, [23, 27]);
  const asked = compareSays([a, b], { destinations, settings: settings(["g:weather"]) });
  assert.ok(asked.says.find((x) => x.key === "weatherAsked"), "asked: the sentence names the answer");
  assert.equal(asked.says.find((x) => x.key === "warmer"), undefined);
});

test("what is the same is said once, not as a sentence", () => {
  const a = trip("a");
  const b = trip("b");
  const s = compareSays([a, b], { destinations: { ...dest("a", 22, 1), ...dest("b", 22, 1) }, settings: settings() });
  const keys = s.same.map((x) => x.key);
  for (const k of ["price", "direct", "high", "crowd", "likes", "nights"]) assert.ok(keys.includes(k), k);
  assert.equal(s.says.filter((x) => ["price", "warmer", "crowds", "likes", "nights"].includes(x.key)).length, 0);
  assert.deepEqual(s.sum, [], "nothing won: no summary line, the title stays Compare trips");
});

test("three trips: no summary line, every trip still has its figures", () => {
  const s = compareSays([trip("a"), trip("b", { total: { perPerson: 700, group: 1400 } }), trip("c", { total: { perPerson: 600, group: 1200 } })], { destinations, settings: settings() });
  assert.deepEqual(s.sum, []);
  assert.equal(s.says.find((x) => x.key === "price").win, 2);
  assert.ok(s.rows.every((r) => r.cells.length === 3));
});

// Judgement trips 5: a "so far" total is never set against another.
const unpricedLocal = slot("local", 0, { pick: { id: "public" } });
test("getting around not priced on one trip: no price sentence, no 'cheaper', the postcard says so far", () => {
  const a = trip("a", { slots: [flight(155, 160), slot("stay", 259), slot("food", 206), unpricedLocal], total: { perPerson: 620, group: 1240 } });
  const b = trip("b", { total: { perPerson: 800, group: 1600 } });
  const s = compareSays([a, b], { destinations, settings: settings() });
  assert.equal(s.says.find((x) => x.key === "price"), undefined);
  assert.equal(s.same.find((x) => x.key === "price"), undefined);
  assert.ok(s.sum.every((x) => !x.words.includes("cheaper")));
  assert.equal(s.heldBack, true);
  assert.deepEqual(s.notPriced.around, [0]);
  assert.deepEqual(s.units, ["soFar", ""]);
});

test("the bed or food not priced: held back and named apart", () => {
  const a = trip("a", { slots: [flight(155, 160), slot("stay", null), slot("food", 206), slot("local", 40)] });
  const s = compareSays([a, trip("b")], { destinations, settings: settings() });
  assert.equal(s.says.find((x) => x.key === "price"), undefined);
  assert.deepEqual(s.notPriced.other, [0]);
});

test("a flight left out: the postcard says without the flight", () => {
  const a = trip("a", { slots: [slot("flight", null), slot("stay", 259), slot("food", 206), slot("local", 40)] });
  assert.deepEqual(compareSays([a, trip("b")], { destinations, settings: settings() }).units, ["partial", ""]);
});

test("a gap under SAME_PRICE_SHARE of the lower total reads about the same price", () => {
  assert.equal(SAME_PRICE_SHARE, 0.02);
  const near = compareSays([trip("a", { total: { perPerson: 500, group: 1000 } }), trip("b", { total: { perPerson: 509.5, group: 1019 } })], { destinations, settings: settings() });
  assert.deepEqual(near.same.find((x) => x.key === "price"), { key: "price", about: true });
  assert.equal(near.says.find((x) => x.key === "price"), undefined);
  assert.ok(near.sum.every((x) => !x.words.includes("cheaper")));
  const far = compareSays([trip("a", { total: { perPerson: 500, group: 1000 } }), trip("b", { total: { perPerson: 510.5, group: 1021 } })], { destinations, settings: settings() });
  assert.equal(far.says.find((x) => x.key === "price").win, 0);
  const tie = compareSays([trip("a"), trip("b")], { destinations, settings: settings() });
  assert.deepEqual(tie.same.find((x) => x.key === "price"), { key: "price", about: false });
});

test("different nights: the price sentence names them, the summary does not call it cheaper, no second nights sentence", () => {
  const a = trip("a", { nights: 5, total: { perPerson: 500, group: 1000 } });
  const b = trip("b", { nights: 7, total: { perPerson: 700, group: 1400 } });
  const s = compareSays([a, b], { destinations, settings: settings() });
  const price = s.says.find((x) => x.key === "price");
  assert.equal(price.win, 0);
  assert.deepEqual(price.nights, [5, 7]);
  assert.ok(s.sum.every((x) => !x.words.includes("cheaper")));
  assert.equal(s.says.find((x) => x.key === "nights"), undefined);
});

test("different nights at about the same price: one sentence for the longer trip", () => {
  const a = trip("a", { nights: 7, total: { perPerson: 976, group: 1952 } });
  const b = trip("b", { nights: 5, total: { perPerson: 970.5, group: 1941 } });
  const s = compareSays([a, b], { destinations, settings: settings() });
  assert.equal(s.same.find((x) => x.key === "price").about, true);
  const n = s.says.find((x) => x.key === "nights");
  assert.equal(n.win, 0);
  assert.equal(n.more, 2);
  assert.deepEqual(n.each, [7, 5]);
});

test("three trips of different lengths: each its own nights", () => {
  const s = compareSays([trip("a", { nights: 5 }), trip("b", { nights: 7 }), trip("c", { nights: 6 })], { destinations, settings: settings() });
  const n = s.says.find((x) => x.key === "nights");
  assert.equal(n.win, undefined);
  assert.deepEqual(n.each, [5, 7, 6]);
});

test("a small party as a word", () => {
  const t = (k) => k;
  assert.equal(countWord(t, 2), "tf.n.2");
  assert.equal(countWord(t, 4), "tf.n.4");
  assert.equal(countWord(t, 5), "5");
  assert.equal(countWord(t, 1), "1");
});
