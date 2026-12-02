// K1 (reel tabs v2), G15 phase 2, costs commit 3: what the Costs tab prints
// (src/lib/costs/costsView.js). The estimate lines add up to the trip's own
// total with no Rounding line; paid figures come from paidSoFar, once each;
// a person's sums explain their balance; the balance has a side.
import test from "node:test";
import assert from "node:assert/strict";
import { costLines, fitCents, partOf, personSums, balanceSide, underWay } from "../src/lib/costs/costsView.js";
import { paidSoFar } from "../src/lib/costs/paidSoFar.js";
import { kasBalances } from "../src/lib/spend/model.js";

const priced = (over = {}) => ({
  parts: { travel: 312.4, beds: 900.33, days: 400.335, transfers: 0 },
  flight: { own: true, driving: false },
  travelSplit: { legacy: true },
  stayCosts: [{ ownAccom: true, accomTotal: 540 }, { ownAccom: false, accomTotal: 360.33 }],
  stopDetails: [{ destinationId: "lis" }, { destinationId: "opo" }],
  grandTotal: 1613.07,
  ...over,
});

test("fitCents: the left cents go to the largest part; a real gap is never hidden", () => {
  assert.deepEqual(fitCents([100.4, 200.4, 300.4], 602), [100, 200, 302]);
  assert.deepEqual(fitCents([100, null, 200], 300), [100, null, 200]);
  assert.deepEqual(fitCents([100, 200], 900), [100, 200], "a 600 cent gap is not rounding");
});

test("costLines: estimates add up to the total exactly, Not yet stays out", () => {
  const p = priced();
  const lines = costLines(p, paidSoFar(p, []));
  const est = lines.filter((l) => l.estCents != null);
  assert.equal(est.reduce((n, l) => n + l.estCents, 0), 161307);
  const around = lines.find((l) => l.key === "around");
  assert.equal(around.notYet, true);
  assert.equal(around.estCents, null);
});

test("costLines: paid on the line it belongs to, once; costs the plan does not estimate get their own line", () => {
  const p = priced();
  const rows = [
    { id: "a", cents: 30000, mine: 15000, cat: "other", about: "travel", payer: "p0", split: { me: 15000, p0: 15000 } },
    { id: "b", cents: 6400, mine: 3200, cat: "food", payer: "me", split: { me: 3200, p0: 3200 } },
    { id: "c", cents: 1600, mine: 800, cat: "activities", payer: "me", split: { me: 800, p0: 800 } },
  ];
  const psf = paidSoFar(p, rows);
  const lines = costLines(p, psf);
  const by = Object.fromEntries(lines.map((l) => [l.key, l]));
  assert.equal(by.travel.paidCents, 30000, "the row replaces the plan's own fare");
  assert.deepEqual(by.travel.payers, ["p0"]);
  assert.equal(by.stay.paidCents, 54000, "the plan's own bed price");
  assert.equal(by.food.paidCents, 6400);
  assert.equal(by.activities.paidCents, 1600);
  assert.equal(by.activities.estCents, null);
  assert.equal(lines.reduce((n, l) => n + l.paidCents, 0), psf.paidCents, "the list sums to Paid so far");
});

test("costLines per person: the estimates add up to the person's total", () => {
  const p = priced({ grandTotal: 1613.07 });
  const lines = costLines(p, paidSoFar(p, [], { unit: "person", head: 3 }), { div: 3 });
  const sum = lines.filter((l) => l.estCents != null).reduce((n, l) => n + l.estCents, 0);
  assert.equal(sum, Math.round(161307 / 3));
});

test("partOf maps every key", () => {
  assert.equal(partOf("stay:lis"), "stay");
  assert.equal(partOf("leg:a-b"), "around");
  assert.equal(partOf("cat:transport"), "around");
  assert.equal(partOf("cat:other"), "other");
});

test("personSums explains kasBalances, and the balances sum to zero", () => {
  const people = [{ id: "me" }, { id: "p0" }, { id: "p1" }];
  const rows = [
    { id: "1", cents: 9000, payer: "me", split: { me: 3000, p0: 3000, p1: 3000 } },
    { id: "2", cents: 4001, payer: "p0", split: { me: 2001, p0: 2000 } },
    { id: "3", cents: 500, payer: "p1", split: { p1: 500 }, priv: true },
  ];
  const settled = [{ from: "p1", to: "me", cents: 1000 }];
  const net = kasBalances(rows, settled, people);
  people.forEach((p) => assert.equal(personSums(rows, settled, p.id).net, net[p.id], p.id));
  assert.equal(Object.values(net).reduce((a, b) => a + b, 0), 0);
  assert.equal(balanceSide(net.me), "plus");
  assert.equal(balanceSide(net.p1), "minus");
  assert.equal(balanceSide(0), "even");
});

test("underWay: start and end count", () => {
  assert.equal(underWay("2026-05-12", "2026-05-19", "2026-05-12"), true);
  assert.equal(underWay("2026-05-12", "2026-05-19", "2026-05-19"), true);
  assert.equal(underWay("2026-05-12", "2026-05-19", "2026-05-20"), false);
  assert.equal(underWay(null, "2026-05-19", "2026-05-13"), false);
});
