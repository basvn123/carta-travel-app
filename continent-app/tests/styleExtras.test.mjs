// K1 round 4, lane S (decision-b.md sections 3 and 7): the travel style's own
// extras (souvenirs a person a trip, a margin in percent) as lines of the
// traveller's own wherever a price is built, the daytrips fix in the trip's
// shares (B1), and Sfeer with a middle. Pure parts run everywhere; the
// catalogue parts use public/app_data.json and skip without it.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { costOverview } from "../src/planner/days/tripCost.js";
import { extrasFor, fitWhole, normalizeExtras, hasExtras } from "../src/lib/price/extras.js";
import { priceDay } from "../src/lib/price/priceDay.js";
import { priceRequest, DEFAULT_NIGHTS } from "../src/lib/price/request.js";
import { dayParts, styleDayEur, styleDayParts } from "../src/lib/price/styleDay.js";
import { quoteTrip, tripLines, wizardPlannerState } from "../src/lib/tripTotal.js";
import { costTiles, tileOfLine } from "../src/lib/price/tiles.js";
import { DEFAULT_LIFESTYLE } from "../src/lib/runtime_pricing.js";
import {
  choicesFromStyle, choicesMatchStyle, derivePersonas, draftFromTemplate, normalizeStyle, tasteFromStyle, QUIET,
} from "../src/lib/travelStyles.js";

const DATA = new URL("../public/app_data.json", import.meta.url);
const have = existsSync(DATA);
const data = have ? JSON.parse(readFileSync(DATA, "utf8")) : null;
const skip = have ? false : "public/app_data.json is not on this machine";
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.011, `${msg}: ${a} vs ${b}`);

// ---- B1 ----

test("B1: day trips count in the trip's shares (getting around)", () => {
  const priced = {
    grandTotal: 1040, perPerson: 520,
    parts: { travel: 0, flights: 300, transfers: 20, drive: 0, between: 30, car: 0, daytrips: 40, beds: 450, days: 200 },
    travelSplit: { legacy: false, out: 0, back: 0 },
    cartaFlight: { out: { cost: { total: 150 } }, back: { cost: { total: 150 } } },
    legs: [{ ground_total: 30 }], stayCosts: [{ ownAccom: false }], flight: null, driveLegs: null,
  };
  const by = Object.fromEntries(costOverview(priced, { party: 2, nights: 5 }).parts.map((p) => [p.key, p.eur]));
  assert.deepEqual(by, { getting: 320, stays: 450, food: 200, around: 70 });
  const sum = Object.values(by).reduce((s, v) => s + v, 0);
  assert.equal(sum, priced.grandTotal, "the parts add up to the total");
});

// ---- the extras themselves ----

test("extras are made safe: steps, own whole amounts, nothing else", () => {
  assert.deepEqual(normalizeExtras(null), { souvenirs: 0, buffer_pct: 0 });
  assert.deepEqual(normalizeExtras({ souvenirs: 37.6, buffer_pct: 10 }), { souvenirs: 38, buffer_pct: 10 });
  assert.deepEqual(normalizeExtras({ souvenirs: -5, buffer_pct: 12 }), { souvenirs: 0, buffer_pct: 0 });
  assert.equal(hasExtras({ souvenirs: 0, buffer_pct: 0 }), false);
  assert.equal(hasExtras({ souvenirs: 0, buffer_pct: 5 }), true);
});

test("extrasFor: souvenirs for the people and the share, margin on parts and souvenirs", () => {
  assert.deepEqual(extrasFor({ souvenirs: 50, buffer_pct: 10 }, 113, { share: 1 / 7 }), { souvenirsEur: 7.14, marginEur: 12.01 });
  assert.deepEqual(extrasFor({ souvenirs: 50, buffer_pct: 0 }, 1000, { people: 3 }), { souvenirsEur: 150, marginEur: 0 });
  assert.deepEqual(extrasFor({}, 1000), { souvenirsEur: 0, marginEur: 0 });
});

test("fitWhole: whole figures that add up, the rest on the largest line", () => {
  const parts = [62.4, 51.4, 7.14, 12.09];
  const total = parts.reduce((s, v) => s + v, 0);
  const out = fitWhole(parts, total);
  assert.equal(out.reduce((s, v) => s + v, 0), Math.round(total));
  assert.deepEqual(out, [63, 51, 7, 12]);
  assert.deepEqual(fitWhole([10.5, 10.5], 21), [10, 11]);
});

test("the style day's parts add up to its figure, and 0 and 0 change nothing", () => {
  const base = { bed: 62.37, food: 50.81 };
  const none = dayParts(base, { souvenirs: 0, buffer_pct: 0 });
  assert.equal(none.souvenirs + none.margin, 0);
  close(none.total, 113.18, "bed and food");
  const set = dayParts(base, { souvenirs: 50, buffer_pct: 10 });
  close(set.souvenirs, 50 / DEFAULT_NIGHTS, "souvenirs a day");
  close(set.total, set.bed + set.food + set.souvenirs + set.margin, "the parts add up");
  const whole = fitWhole([set.bed, set.food, set.souvenirs, set.margin], set.total);
  assert.equal(whole.reduce((s, v) => s + v, 0), Math.round(set.total));
});

// ---- the style ----

test("an old style gets no extras and keeps every other answer", () => {
  const old = { id: "s1", who: { kind: "couple", adults: 2 }, stay: "home", explore: { quiet: "quiet" } };
  const s = normalizeStyle(old);
  assert.deepEqual(s.extras, { souvenirs: 0, buffer_pct: 0 });
  assert.equal(s.explore.quiet, "quiet");
  assert.deepEqual(choicesFromStyle(s).extras, { souvenirs: 0, buffer_pct: 0 });
  // Choices saved before the extras existed still match the style.
  const { extras: _x, ...before } = choicesFromStyle(s);
  assert.ok(choicesMatchStyle(s, before));
});

test("Sfeer has a middle: quiet, mix, lively; old booleans still read", () => {
  assert.deepEqual(QUIET, ["quiet", "mix", "lively"]);
  assert.equal(normalizeStyle({ explore: { quiet: "mix" } }).explore.quiet, "mix");
  assert.equal(normalizeStyle({ explore: { quiet: true } }).explore.quiet, "quiet");
  assert.equal(normalizeStyle({ explore: { quiet: false } }).explore.quiet, "");
  const mix = normalizeStyle({ explore: { quiet: "mix", size: "city" } });
  assert.equal(tasteFromStyle(mix, {}).quiet, null, "the taste reads a mix as no lean");
  assert.ok(!derivePersonas(mix.explore, mix.days).includes("lively"));
});

// ---- the prices (catalogue) ----

const someDest = () => Object.values(data.destinations).find((d) => priceDay(d, priceRequest({ choices: {} }), data.destinations)?.dayEur != null);

test("the day row: with 0 and 0 nothing changes; with extras the lines add up", { skip }, () => {
  const d = someDest();
  const plain = priceDay(d, priceRequest({ choices: {} }), data.destinations);
  const zero = priceDay(d, priceRequest({ choices: { extras: { souvenirs: 0, buffer_pct: 0 } } }), data.destinations);
  assert.equal(zero.dayEur, plain.dayEur);
  assert.deepEqual(zero.lines.map((l) => l.key), plain.lines.map((l) => l.key));
  const set = priceDay(d, priceRequest({ choices: { extras: { souvenirs: 70, buffer_pct: 15 } } }), data.destinations);
  const souv = set.lines.find((l) => l.key === "souvenirs");
  const marg = set.lines.find((l) => l.key === "margin");
  assert.equal(souv.quality, "yours");
  close(souv.eur, 70 / DEFAULT_NIGHTS, "souvenirs over the nights");
  close(marg.eur, (plain.dayEur + souv.eur) * 0.15, "margin on the parts");
  const counted = set.lines.filter((l) => l.status === "included").reduce((s, l) => s + l.eur, 0);
  close(set.dayEur, counted, "the day is its lines");
});

test("an old style prices the same as before; extras add on top", { skip }, () => {
  const tpl = draftFromTemplate("couple");
  const old = styleDayEur({ ...tpl, extras: undefined }, data.destinations);
  const zero = styleDayEur({ ...tpl, extras: { souvenirs: 0, buffer_pct: 0 } }, data.destinations);
  assert.ok(old > 0);
  assert.equal(zero, old);
  const p = styleDayParts({ ...tpl, extras: { souvenirs: 50, buffer_pct: 10 } }, data.destinations);
  close(p.total, p.bed + p.food + p.souvenirs + p.margin, "the parts add up");
  close(p.bed + p.food, old, "bed and food are the old figure");
});

test("the trip: souvenirs for every seat, the margin on every other part, lines add up", { skip }, () => {
  const ids = Object.values(data.destinations).filter((d) => d.accommodation?.beds).slice(0, 2).map((d) => d.id);
  const h = {
    startDate: "2027-05-10", groupSize: 2, children: 0, babies: 0, transport: "auto", pace: "balanced", baggage: "cabin",
    ownFlight: { airline: "", mode: "fly", costTotal: 300, costOut: 150, costBack: 150 }, legModes: {}, ownLegs: {}, ownStays: {},
    stops: ids.map((id) => ({ destinationId: id, nights: 3, activities: [] })),
  };
  const st = wizardPlannerState(h, { stayTier: "home", lifestyle: DEFAULT_LIFESTYLE });
  const plain = quoteTrip(st, { data });
  const zero = quoteTrip({ ...st, extras: { souvenirs: 0, buffer_pct: 0 } }, { data });
  assert.equal(zero.grandTotal, plain.grandTotal);
  assert.equal(costTiles(zero).length, 4, "no extras tile without extras");
  const set = quoteTrip({ ...st, extras: { souvenirs: 50, buffer_pct: 10 } }, { data });
  assert.equal(set.parts.souvenirs, 100);
  close(set.parts.margin, (plain.grandTotal + 100) * 0.1, "margin on the parts");
  const lines = tripLines(set).filter((l) => l.kind !== "missing");
  close(lines.reduce((s, l) => s + l.eur, 0), set.grandTotal, "receipt lines add up");
  assert.equal(lines.find((l) => l.key === "souvenirs").kind, "yours");
  const tiles = costTiles(set);
  assert.equal(tiles.at(-1).key, "extras");
  close(tiles.reduce((s, t) => s + t.eur, 0), set.grandTotal, "tiles add up");
  assert.equal(tileOfLine("margin"), "extras");
});
