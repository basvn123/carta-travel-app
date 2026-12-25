// K1 (reel tabs v2), G15 phase 2: one "Paid so far" (src/lib/costs/paidSoFar.js).
// The plan's own paid prices and the ledger's rows are added and never
// counted twice: a ledger row about a plan line replaces the plan's figure
// for that line. Whole cents; the lines add up to the total exactly.
import test from "node:test";
import assert from "node:assert/strict";
import { paidSoFar } from "../src/lib/costs/paidSoFar.js";

// quoteTrip's shape, only the fields paidSoFar reads: an own flight of €312.40
// for the group, a bed in Lisbon priced by the traveller (€540), one in Porto not.
const priced = (over = {}) => ({
  parts: { travel: 312.4, beds: 900, days: 400 },
  flight: { own: true, driving: false },
  stayCosts: [{ ownAccom: true, accomTotal: 540 }, { ownAccom: false, accomTotal: 360 }],
  stopDetails: [{ destinationId: "lis" }, { destinationId: "opo" }],
  grandTotal: 1612.4,
  ...over,
});
const row = (id, cents, over = {}) => ({ id, cents, mine: Math.round(cents / 2), cat: "food", payer: "me", split: { me: Math.round(cents / 2), p0: cents - Math.round(cents / 2) }, ...over });
const sum = (r) => r.lines.reduce((n, l) => n + l.paidCents, 0);

test("plan only: the own flight and the priced bed, no payer", () => {
  const r = paidSoFar(priced(), []);
  assert.equal(r.paidCents, 31240 + 54000);
  assert.equal(r.estimateCents, 161240);
  assert.deepEqual(r.lines.map((l) => [l.key, l.source]), [["travel", "plan"], ["stay:lis", "plan"]]);
  assert.equal(sum(r), r.paidCents);
});

test("R3: the same town twice, both booked: one line with both prices, and a ledger row about the town replaces it", () => {
  const twice = priced({
    flight: null,
    stayCosts: [{ ownAccom: true, accomTotal: 400 }, { ownAccom: false, accomTotal: 90 }, { ownAccom: true, accomTotal: 250 }],
    stopDetails: [{ destinationId: "BCN" }, { destinationId: "opo" }, { destinationId: "BCN" }],
  });
  const r = paidSoFar(twice, []);
  assert.deepEqual(r.lines.map((l) => [l.key, l.paidCents]), [["stay:BCN", 65000]]);
  assert.equal(r.paidCents, 65000);
  assert.equal(paidSoFar(twice, [row("b", 60000, { about: "stay:BCN" })]).paidCents, 60000);
});

test("ledger only: rows add under their category", () => {
  const r = paidSoFar(null, [row("a", 2450), row("b", 1000, { cat: "transport" })]);
  assert.equal(r.paidCents, 3450);
  assert.equal(r.estimateCents, null);
  assert.deepEqual(r.lines.map((l) => l.key), ["cat:food", "cat:transport"]);
});

test("both on one key counts once: the rows win, the plan's own price is left out", () => {
  const r = paidSoFar(priced(), [row("f1", 30000, { about: "travel", payer: "p0" }), row("f2", 1500, { about: "travel" })]);
  const travel = r.lines.find((l) => l.key === "travel");
  assert.equal(travel.paidCents, 31500, "the rows' sum, not 312.40 + 315.00");
  assert.equal(travel.source, "ledger");
  assert.deepEqual(travel.payers, ["p0", "me"]);
  assert.deepEqual(travel.rowIds, ["f1", "f2"]);
  assert.equal(r.paidCents, 31500 + 54000);
  assert.equal(sum(r), r.paidCents);
});

test("a row about a bed the plan did not price adds that bed", () => {
  const r = paidSoFar(priced(), [row("s", 36000, { about: "stay:opo" })]);
  assert.equal(r.lines.find((l) => l.key === "stay:opo").paidCents, 36000);
  assert.equal(r.paidCents, 31240 + 54000 + 36000);
});

test("mirror rows are never counted (the shared ledger is the truth)", () => {
  const r = paidSoFar(null, [row("a", 1000), row("m:a", 1000, { mirror: true })]);
  assert.equal(r.paidCents, 1000);
});

test("a person: your share of each row, the plan's figures over the party in whole cents", () => {
  const r = paidSoFar(priced(), [row("a", 1001, { mine: 501 })], { unit: "person", head: 3 });
  assert.equal(r.lines.find((l) => l.key === "travel").paidCents, 10413, "31240 / 3 rounded");
  assert.equal(r.lines.find((l) => l.key === "stay:lis").paidCents, 18000);
  assert.equal(r.lines.find((l) => l.key === "cat:food").paidCents, 501);
  assert.equal(r.paidCents, 10413 + 18000 + 501);
  assert.equal(sum(r), r.paidCents);
  assert.equal(r.estimateCents, 53747);
});

test("private and legacy rows are paid money and count; an invalid about falls back to the category", () => {
  const r = paidSoFar(null, [row("p", 800, { priv: true }), row("l", 600, { legacy: true, payer: null }), row("x", 500, { about: "nonsense" })]);
  assert.equal(r.paidCents, 1900);
  assert.deepEqual(r.lines.map((l) => l.key), ["cat:food"]);
});

test("a driven trip or no own price: nothing from the plan, Not yet is an array and in no sum", () => {
  const r = paidSoFar(priced({ flight: { own: true, driving: true }, stayCosts: [{ ownAccom: false }, { ownAccom: false }] }), []);
  assert.equal(r.paidCents, 0);
  assert.deepEqual(r.lines, []);
  assert.ok(Array.isArray(r.notYet));
});
