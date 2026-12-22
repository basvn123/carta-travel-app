// K1 Friends round 4 follow-up: the trip finder ("Trips for you",
// lib/recommend/) adds the travel style's own extras (lib/price/extras.js,
// souvenirs and a margin) the way a planned trip does (lib/price/trip.js
// quoteTrip parts.souvenirs, parts.margin), as their own slot
// (config/slots.json "extras", adapters/extras.js). So a finder card's
// total is the planned trip's total for the same state, a trip with no
// extras has no extras line at all, and the printed lines add up to the
// total. The pure checks always run; the catalogue checks use public/ and
// the fixed T795 flight fixture, and skip without public/app_data.json.
// Run: npm test (continent-app/).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { findTrips } from "../src/lib/recommend/rank.js";
import { answerKey, receiptOf } from "../src/lib/recommend/trips.js";
import { buildSlots, chooseOption, slotTotals, SLOT_ROWS } from "../src/lib/recommend/slots.js";
import { quoteTrip, wizardPlannerState } from "../src/lib/tripTotal.js";
import { normalizeSettings } from "../src/planner/flow/tripSettings.js";
import { selectionOfPlan } from "../src/lib/plan/doors.js";
import { planOf } from "../src/planner/finder/planOf.js";
import { withSlot } from "../src/planner/finder/finderText.js";
import { priceCardView, totalUnit } from "../src/planner/finder/priceCard.js";
import { tripReading } from "../src/planner/finder/tripFigure.js";

const EXTRAS = { souvenirs: 50, buffer_pct: 10 };

// ---- Pure: the slot list with and without extras ---------------------------

/** A quote with only the parts the slots read (no stops, so the other adapters answer missing or skip). */
const fakeQuote = (parts) => ({ groupSize: 2, parts, stayCosts: [], stopDetails: [], legs: [], plannedNights: 0, request: {} });

test("no extras in the quote: no extras slot, not a 0 line and not a Not yet line", () => {
  const slots = buildSlots({ quote: fakeQuote({ beds: 100, days: 50 }), state: {}, ctx: {} });
  assert.equal(slots.find((s) => s.id === "extras"), undefined);
  assert.ok(SLOT_ROWS.some((r) => r.id === "extras" && r.status === "live" && !r.pickable), "the row is live and not on question 7");
});

test("extras in the quote: one slot, the souvenirs plus the margin, Viantra's line", () => {
  const slots = buildSlots({ quote: fakeQuote({ beds: 100, souvenirs: 100, margin: 20.01 }), state: { extras: EXTRAS }, ctx: {} });
  const x = slots.find((s) => s.id === "extras");
  assert.ok(x, "an extras slot");
  assert.equal(x.eurGroup, 120.01);
  assert.equal(x.eur, 60.01, "a person, to the cent");
  assert.equal(x.owner, "carta");
  assert.equal(x.labelKey, "tf.slot.extras");
  assert.deepEqual(x.pick.facts, { souvenirs: 100, margin: 20.01, bufferPct: 10 });
  assert.equal(x.options, null, "nothing to swap");
});

test("the extras change the answer key, so a cache keyed on answers prices again", () => {
  const settings = normalizeSettings({ answered: ["who"], party: { kind: "couple", adults: 2 } });
  const base = { settings, data: {}, origin: null };
  assert.equal(answerKey(base), answerKey({ ...base, extras: { souvenirs: 0, buffer_pct: 0 } }), "zero extras are no extras");
  assert.notEqual(answerKey(base), answerKey({ ...base, extras: EXTRAS }));
  assert.notEqual(answerKey({ ...base, extras: EXTRAS }), answerKey({ ...base, extras: { souvenirs: 50, buffer_pct: 5 } }));
});

// ---- The catalogue: the finder against the planned trip ---------------------

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const pub = (p) => new URL(`../public/${p}`, import.meta.url);
const read = (p) => (existsSync(pub(p)) ? JSON.parse(readFileSync(pub(p), "utf8")) : null);
const data = read("app_data.json");
const skip = data ? false : "public/app_data.json is not on this machine";
const countryInsights = read("country_insights.json")?.countries || null;
const layerIndexes = data ? {
  trails: read("trails/index.json"), beaches: read("beaches/index.json"), lakes: read("lakes/index.json"),
  mountains: read("mountains/index.json"), cycling: read("cycling/index.json"),
} : {};

/** The T795 sweep, marked fresh, so the flight slot is priced. */
function sweep() {
  const f = fixture("tf1-flights-BRU.json");
  const at = Math.floor(Date.now() / 60000) - 30;
  for (const side of [f.to, f.back]) {
    for (const days of Object.values(side)) for (const v of Object.values(days)) if (Array.isArray(v)) v[5] = at;
  }
  f.checked = at;
  return f;
}
const flights = data ? sweep() : null;
const BRU = { iata: "BRU", lat: 50.85, lon: 4.35, name: "Brussels" };
const appData = data ? { ...data, flights, meta: { ...data.meta, selected_origin: "BRU" } } : null;

const answers = normalizeSettings({
  answered: ["who", "when"], party: { kind: "couple", adults: 2 }, priority: "balance",
  when: { mode: "exact", start: "2026-11-21", end: "2026-11-28", nights: 7 },
  guide: { shapes: ["towns"], likes: ["hiking", "food"], weather: "mild", reach: "short", avoid: ["crowds"], budget: { kind: "total", eur: 1200 } },
});
const trips = (extras) => findTrips({ data, countryInsights, layerIndexes, settings: answers, origin: BRU, flights, today: "2026-10-28", extras });

/** The trip once planned: Plan this trip's hand-over (lib/plan/doors.js
 *  selectionOfPlan), priced the way the planner prices it, with the style's
 *  extras the planner adds (hooks/useTripPlanner.js styleExtras). */
function planned(trip, extras) {
  const plan = planOf(trip);
  const sel = selectionOfPlan(plan);
  const state = {
    ...wizardPlannerState(sel, { stayTier: sel.stayTier || "home", lifestyle: sel.lifestyle }),
    flightPicks: sel.flightPicks, flightRank: plan.flightRank, extras,
  };
  return quoteTrip(state, { data: appData, countryInsights });
}

/** The lines printed on the found trip, whole euros, add up to its printed
 *  total, and each line is its own figure (only rounding moved): no line
 *  quietly carries the extras. */
function printedAddsUp(trip) {
  for (const group of [true, false]) {
    const v = priceCardView(trip, { span: "trip", group });
    assert.equal(v.sum.reduce((n, l) => n + l.eur, 0), v.total, `${trip.id} printed lines, group ${group}`);
    for (const l of v.sum) {
      const s = trip.slots.find((x) => x.id === l.id);
      const own = group ? s.eurGroup : s.eur;
      assert.ok(Math.abs(l.eur - own) <= v.sum.length, `${trip.id} ${l.id}: printed ${l.eur} against its own ${own}`);
    }
    const shown = new Set(v.sum.map((l) => l.id));
    // Getting around with nothing to price (one town by public transport, K1
    // note 86) has no line and no "not yet"; every other slot prints.
    for (const s of trip.slots) {
      if (s.eur == null || s.id === "activities") continue;
      if (s.absent) assert.ok(!shown.has(s.id) && !v.apart.includes(s.id), `${trip.id} leaves ${s.id} out`);
      else assert.ok(shown.has(s.id), `${trip.id} prints its ${s.id} line`);
    }
  }
}

test("a finder trip with extras: the card's total is the planned trip's, to the cent", { skip }, () => {
  const top = trips(EXTRAS).slice(0, 6);
  assert.equal(top.length, 6);
  for (const t of top) {
    const x = t.slots.find((s) => s.id === "extras");
    assert.ok(x && x.eurGroup > 0, `${t.id} has an extras line`);
    assert.equal(x.eurGroup, Math.round((t.quote.parts.souvenirs + t.quote.parts.margin) * 100) / 100);
    const q = planned(t, EXTRAS);
    assert.ok(q.parts.souvenirs > 0 && q.parts.margin > 0, "the planned trip holds the extras");
    assert.ok(Math.abs(t.total.group - q.grandTotal) <= 0.01, `${t.id}: card ${t.total.group} against planned ${q.grandTotal}`);
    assert.ok(Math.abs(t.total.perPerson - q.perPerson) <= 0.01, `${t.id}: a person ${t.total.perPerson} against ${q.perPerson}`);
    // The lines sum to the total, to the cent and as printed.
    const sum = slotTotals(t.slots);
    assert.deepEqual(sum, t.total);
    assert.deepEqual(receiptOf(t).total, t.total);
    printedAddsUp(t);
  }
});

test("without extras: no extras line, and the extras are the only difference", { skip }, () => {
  const plain = trips(null).slice(0, 6);
  const withX = new Map(trips(EXTRAS).map((t) => [t.id, t]));
  for (const t of plain) {
    assert.equal(t.slots.find((s) => s.id === "extras"), undefined, `${t.id} has no extras line`);
    assert.equal(t.quote.parts.souvenirs, undefined);
    printedAddsUp(t);
    const w = withX.get(t.id);
    if (!w) continue;
    const x = w.slots.find((s) => s.id === "extras");
    assert.ok(Math.abs(w.total.group - t.total.group - x.eurGroup) <= 0.01, `${t.id}: only the extras differ`);
    // Souvenirs for both seats, then the margin on everything.
    assert.equal(w.quote.parts.souvenirs, 100);
    assert.ok(Math.abs(w.quote.parts.margin - (t.quote.grandTotal + 100) * 0.1) <= 0.01);
  }
});

test("a swap prices the trip again with its extras: the margin follows, the planned trip agrees", { skip }, () => {
  const t0 = trips(EXTRAS).find((t) => t.slots.find((s) => s.id === "stay")?.options?.some((o) => o.id === "hotel3" && o.id !== t.slots.find((s) => s.id === "stay").pick?.id));
  assert.ok(t0, "a trip that can swap to a hotel");
  const t = withSlot(t0, chooseOption(t0.slots.find((s) => s.id === "stay"), "hotel3"), slotTotals);
  const before = t0.slots.find((s) => s.id === "extras").eurGroup;
  const after = t.slots.find((s) => s.id === "extras").eurGroup;
  assert.ok(after > before, `the margin on a dearer bed is more (${before} to ${after})`);
  const q = planned(t, EXTRAS);
  assert.ok(Math.abs(t.total.group - q.grandTotal) <= 0.01, `swapped: card ${t.total.group} against planned ${q.grandTotal}`);
  assert.deepEqual(slotTotals(t.slots), t.total);
  printedAddsUp(t);
});

test("a swap's delta carries the margin's share (the total after the swap moves by it)", () => {
  const rows = [
    { id: "stay", order: 20, labelKey: "x", adapter: "stay", pickable: true, status: "live" },
    { id: "extras", order: 60, labelKey: "y", adapter: "extras", pickable: false, status: "live" },
  ];
  const adapters = {
    stay: { price: () => ({ eurGroup: 400, pick: { id: "home", eurGroup: 400 }, options: [{ id: "home", eurGroup: 400 }, { id: "hotel3", eurGroup: 600 }], quality: "measured" }) },
    extras: { price: () => ({ eurGroup: 40, pick: { id: "extras", eurGroup: 40 }, options: null, quality: "measured" }) },
  };
  const slots = buildSlots({ quote: { groupSize: 2 }, state: { extras: EXTRAS } }, { rows, adapters });
  const stay = slots.find((s) => s.id === "stay");
  // 600 - 400 for two is 100 a person; the 10 % margin adds 10.
  assert.equal(stay.options.find((o) => o.id === "hotel3").delta, 110);
  const swapped = chooseOption(stay, "hotel3");
  assert.equal(swapped.options.find((o) => o.id === "home").delta, -110);
  // Without extras the delta is the plain difference.
  const plain = buildSlots({ quote: { groupSize: 2 }, state: {} }, { rows: rows.slice(0, 1), adapters });
  assert.equal(plain[0].options.find((o) => o.id === "hotel3").delta, 100);
  assert.equal("lift" in plain[0], false);
});

test("found trips to one town by public transport are never \"so far\" for getting around (K1, note 86)", { skip }, () => {
  const all = trips(null);
  const oneTown = all.filter((t) => t.places.length === 1 && t.slots.find((s) => s.id === "local")?.pick?.id === "public");
  assert.ok(oneTown.length > 0, "the finder has such trips");
  for (const t of oneTown) {
    assert.equal(t.slots.find((s) => s.id === "local").absent, true, t.id);
    assert.ok(!tripReading(t).apart.includes("local"), `${t.id}: no chip`);
    if (t.slots.find((s) => s.id === "flight").eurGroup > 0) assert.equal(totalUnit(t), "", `${t.id}: the total is whole`);
  }
  for (const t of all.filter((x) => x.places.length > 1)) assert.equal(t.slots.find((s) => s.id === "local").absent, undefined, `${t.id} has a leg`);
});
