// T517: flight prices in a trip: swept file, live answer, hours, bags,
// freshness, and a typed fare winning.
// Run: npm test (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import {
  sweptDay, sweptNear, sweptCheapest, pickLeg, legCost, fitsHours, cheapestReturn, roundTripNear, MAX_AGE_MS,
} from "../src/lib/flights/flights.js";
import { bagFee, bagTier } from "../src/lib/flights/bagFees.js";
import { withFlags } from "../src/lib/flags.js";
import { existsSync, readFileSync } from "node:fs";
import { quoteTrip, tripLines } from "../src/lib/tripTotal.js";
import { withOriginRoutes, destAnchor } from "../src/lib/origins.js";

const NOW = Date.UTC(2026, 9, 21, 20, 0);
const fresh = Math.floor((NOW - 3600000) / 60000);
const stale = Math.floor((NOW - MAX_AGE_MS - 60000) / 60000);
// T692, T780: a far date (over 14 days ahead) is swept every 2 weeks, so it may be 16 days old.
const farOk = Math.floor((NOW - 10 * 86400000) / 60000);
const farStale = Math.floor((NOW - 16 * 86400000 - 60000) / 60000);
const file = {
  v: 1, from: "BRU", checked: "2026-10-21T19:07:00Z",
  to: {
    BCN: {
      "2026-11-18": [87, "VY", "21:55", "23:59", 0, fresh],
      "2026-11-20": null,
      "2026-11-22": [64, "FR", "06:30", "08:40", 0, fresh],
      "2026-10-27": [9, "FR", "06:30", "08:40", 0, stale],
      "2026-11-24": [12, "FR", "06:30", "08:40", 0, farStale],
      "2026-11-26": [99, "FR", "06:30", "08:40", 0, farOk],
    },
  },
  back: { BCN: { "2026-11-25": [70, "VY", "19:10", "21:15", 0, fresh] } },
  none: { to: { BCN: { "2026-11-21": [fresh, "f"], "2026-11-23": [farStale, "f"] } }, back: {} },
};

test("a swept day is a leg, a proven day without a flight is null, anything else undefined (l9)", () => {
  assert.deepEqual(sweptDay(file, "out", "BCN", "2026-11-18", NOW), {
    date: "2026-11-18", price: 87, airline: "VY", dep: "21:55", arr: "23:59", stops: 0, checked: fresh * 60000, source: "swept",
  });
  assert.equal(sweptDay(file, "out", "BCN", "2026-11-21", NOW), null, "Google said none");
  assert.equal(sweptDay(file, "out", "BCN", "2026-11-23", NOW), undefined, "said so too long ago");
  assert.equal(sweptDay(file, "out", "BCN", "2026-11-20", NOW), undefined, "a null from before the proof is not checked");
  assert.equal(sweptDay(file, "out", "BCN", "2026-11-19", NOW), undefined);
  assert.equal(sweptDay(file, "back", "BCN", "2026-11-25", NOW).price, 70);
});

test("a price older than its sweep cycle is never shown: 5 days near, 16 days far (T692, T780)", () => {
  assert.equal(sweptDay(file, "out", "BCN", "2026-10-27", NOW), undefined, "near, over 5 days");
  assert.equal(sweptDay(file, "out", "BCN", "2026-11-24", NOW), undefined, "far, over 16 days");
  assert.equal(sweptDay(file, "out", "BCN", "2026-11-26", NOW).price, 99, "far, 10 days old");
  assert.equal(sweptCheapest(file, "out", "BCN", "2026-11", NOW).price, 64);
});

test("a late date (past day 90: the slow far weeks and the box, every 4 weeks) may be 32 days old (T798, D10)", () => {
  const age = (d) => Math.floor((NOW - d * 86400000) / 60000);
  const late = { v: 1, from: "BRU", to: { BCN: {
    "2027-06-15": [41, "VY", "07:00", "09:00", 0, age(25)],
    "2027-06-22": [45, "VY", "07:00", "09:00", 0, age(33)],
    "2027-01-05": [50, "VY", "07:00", "09:00", 0, age(25)],
  } }, back: {} };
  assert.equal(sweptDay(late, "out", "BCN", "2027-06-15", NOW).price, 41, "late, 25 days old");
  assert.equal(sweptDay(late, "out", "BCN", "2027-06-22", NOW), undefined, "late, over 32 days");
  assert.equal(sweptDay(late, "out", "BCN", "2027-01-05", NOW), undefined, "far (day 76), 25 days is over 16");
});

test("a fare at day 300, from the late tier's last weeks, is kept and found near its day (T805)", () => {
  const age = (d) => Math.floor((NOW - d * 86400000) / 60000);
  const day300 = new Date(NOW + 300 * 86400000).toISOString().slice(0, 10);
  assert.equal(day300, "2027-08-17");
  const file = { v: 1, from: "BRU", to: { BCN: { [day300]: [88, "VY", "07:00", "09:00", 0, age(30)] } }, back: {} };
  assert.equal(sweptDay(file, "out", "BCN", day300, NOW).price, 88, "day 300, 30 days old");
  assert.equal(sweptNear(file, "out", "BCN", "2027-08-19", { now: NOW }).date, day300, "two days off");
  const old = { v: 1, from: "BRU", to: { BCN: { [day300]: [88, "VY", "07:00", "09:00", 0, age(33)] } }, back: {} };
  assert.equal(sweptDay(old, "out", "BCN", day300, NOW), undefined, "day 300, over 32 days");
});

test("D10: a fare or an empty day from a far tier goes by the near limit once its day is close, with E4 old and new", () => {
  const age = (d) => Math.floor((NOW - d * 86400000) / 60000);
  const near = "2026-10-28";
  const f = { v: 2, from: "BRU",
    to: { BCN: { [near]: [30, "VY", "07:00", "09:00", 0, age(12), "f"], "2027-01-09": [50, "VY", "07:00", "09:00", 0, age(20), "l"] } }, back: {},
    none: { to: { LIS: { [near]: [age(12), "f"], "2026-12-01": [age(12), "f"] } }, back: {} } };
  for (const mode of ["old", "new"]) {
    withFlags({ E4: mode }, () => {
      assert.equal(sweptDay(f, "out", "BCN", near, NOW), undefined, `${mode}: a week off, checked 12 days ago`);
      assert.equal(sweptDay(f, "out", "LIS", near, NOW), undefined, `${mode}: an old empty day is not checked`);
      assert.equal(sweptDay(f, "out", "LIS", "2026-12-01", NOW), null, `${mode}: further off it still stands`);
    });
  }
  assert.equal(withFlags({ E4: "new" }, () => sweptDay(f, "out", "BCN", "2027-01-09", NOW)).price, 50, "new: the late tier's own limit, 80 days off");
});

test("the cheapest return in a month", () => {
  const r = cheapestReturn(file, "BCN", "2026-11", NOW);
  assert.equal(r.perSeat, 64 + 70);
  assert.equal(r.out.airline, "FR");
  assert.equal(cheapestReturn(file, "LIS", "2026-11", NOW), null);
});

test("T1019: the cheapest return never flies home before it flies out", () => {
  const f = { v: 1, from: "BRU", to: { FCO: {
    "2027-01-16": [33, "U2", "20:50", "23:00", 0, fresh],
    "2027-01-05": [48, "U2", "20:50", "23:00", 0, fresh],
  } }, back: { FCO: {
    "2027-01-12": [35, "U2", "06:20", "08:40", 0, fresh],
    "2027-01-20": [61, "U2", "06:20", "08:40", 0, fresh],
  } } };
  const r = cheapestReturn(f, "FCO", "2027-01", NOW);
  assert.ok(r.back.date > r.out.date, `${r.out.date} then ${r.back.date}`);
  assert.equal(r.perSeat, 48 + 35, "out 5 Jan, home 12 Jan beats out 16 Jan, home 20 Jan");
  const late = { ...f, back: { FCO: { "2027-01-12": [35, "U2", "06:20", "08:40", 0, fresh] } } };
  assert.equal(cheapestReturn({ ...late, to: { FCO: { "2027-01-16": [33, "U2", "20:50", "23:00", 0, fresh] } } }, "FCO", "2027-01", NOW), null);
});

test("T1019: of equal prices, the shorter trip", () => {
  const f = { v: 1, from: "BRU", to: { FCO: {
    "2027-01-16": [48, "U2", "20:50", "23:00", 0, fresh],
    "2027-01-17": [48, "U2", "20:50", "23:00", 0, fresh],
  } }, back: { FCO: {
    "2027-01-20": [50, "U2", "06:20", "08:40", 0, fresh],
    "2027-02-05": [50, "U2", "06:20", "08:40", 0, fresh],
  } } };
  const r = cheapestReturn(f, "FCO", "2027-01", NOW);
  assert.deepEqual([r.out.date, r.back.date], ["2027-01-17", "2027-01-20"]);
});

test("T1019: near the dates, the way home is still after the way out", () => {
  const f = { v: 1, from: "BRU", to: { FCO: { "2027-01-10": [40, "U2", "08:00", "10:00", 0, fresh] } },
    back: { FCO: { "2027-01-09": [20, "U2", "06:20", "08:40", 0, fresh], "2027-01-12": [35, "U2", "06:20", "08:40", 0, fresh] } } };
  const r = roundTripNear(f, "FCO", "2027-01-10", "2027-01-10", { now: NOW });
  assert.equal(r.back.date, "2027-01-12");
});

test("live beats swept, and the hours filter picks inside the window", () => {
  const live = {
    checked: "2026-10-21T19:55:00Z", link: "https://www.google.com/travel/flights?q=x",
    flights: [
      { price: 80, airline: "VY", dep: "21:55", arr: "23:59", stops: 0, flightNo: "VY1083" },
      { price: 113, airline: "SN", dep: "14:50", arr: "16:50", stops: 0, flightNo: "SN3703" },
      { price: 132, airline: "KL", dep: "07:05", arr: "11:15", stops: 1, flightNo: "KL1702" },
    ],
  };
  const any = pickLeg({ file, live, dir: "out", airport: "BCN", date: "2026-11-18", now: NOW });
  assert.equal(any.price, 80);
  assert.equal(any.source, "live");
  const morning = pickLeg({ file, live, dir: "out", airport: "BCN", date: "2026-11-18", hours: "morning", now: NOW });
  assert.equal(morning.airline, "KL");
  // No live answer: the swept flight, if it fits the hours.
  assert.equal(pickLeg({ file, live: null, dir: "out", airport: "BCN", date: "2026-11-18", now: NOW }).source, "swept");
  assert.equal(pickLeg({ file, live: null, dir: "out", airport: "BCN", date: "2026-11-18", hours: "morning", now: NOW }), undefined);
  // A live day with no flights at all: no flight.
  assert.equal(pickLeg({ file, live: { checked: "x", flights: [] }, dir: "out", airport: "BCN", date: "2026-11-18", now: NOW }), null);
});

test("hours bands", () => {
  assert.ok(fitsHours("06:30", "morning"));
  assert.ok(!fitsHours("12:00", "morning"));
  assert.ok(fitsHours("12:00", "midday"));
  assert.ok(fitsHours("23:30", "evening"));
  assert.ok(fitsHours("03:10", "any"));
});

test("bags: per person per way, by airline, full-service cabin bag included", () => {
  assert.equal(bagTier("small"), "none");
  assert.equal(bagTier("priority_10kg"), "cabin");
  assert.equal(bagTier("checked"), "checked");
  assert.deepEqual(bagFee("FR", "priority_10kg"), { eur: 20, known: true });
  assert.deepEqual(bagFee("KL", "priority_10kg"), { eur: 0, known: true });
  assert.equal(bagFee("KL", "checked_20kg").eur, 35);
  assert.deepEqual(bagFee("ZZ", "checked_20kg"), { eur: 0, known: false });
  const leg = { price: 33, airline: "FR" };
  assert.deepEqual(legCost(leg, { paying: 3, bagKey: "priority_10kg" }),
    { fare: 99, bags: 60, bagsKnown: true, total: 159, perSeat: 53 });
  assert.equal(legCost(null), null);
});

// ---- In a whole trip (quoteTrip) ------------------------------------------

const DATA = new URL("../public/app_data.json", import.meta.url);
const raw = existsSync(DATA) ? JSON.parse(readFileSync(DATA, "utf8")) : null;
const skip = raw ? false : "public/app_data.json is not on this machine";

test("a trip's total carries Viantra's flight there and home, and a typed fare replaces it", { skip }, () => {
  const data = withOriginRoutes(raw, "BRU");
  const bcn = Object.values(data.destinations).find((d) => destAnchor(d) === "BCN" && d.iata === "BCN");
  assert.ok(bcn, "Barcelona is in the catalogue");
  const t = Date.now() - 60000;
  const min = Math.floor(t / 60000);
  const start = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 23 * 86400000).toISOString().slice(0, 10);
  data.flights = {
    v: 1, from: "BRU",
    to: { BCN: { [start]: [87, "VY", "21:55", "23:59", 0, min] } },
    back: { BCN: { [end]: [64, "FR", "06:30", "08:40", 0, min] } },
  };
  const state = {
    stops: [{ destinationId: bcn.id, nights: 3, activities: [] }],
    tripStart: start, tripEnd: end, groupSize: 2, baggage: "priority_10kg", transportPref: "auto",
  };
  const p = quoteTrip(state, { data });
  assert.equal(p.cartaFlight.out.price, 87);
  assert.equal(p.cartaFlight.back.airline, "FR");
  // Vueling cabin bag 18, Ryanair 20, for two people each way.
  assert.equal(p.parts.flights, (87 + 18) * 2 + (64 + 20) * 2);
  const lines = tripLines(p);
  assert.deepEqual(lines.filter((l) => l.kind === "flight").map((l) => l.key), ["out", "back"]);
  const sum = lines.reduce((n, l) => n + l.eur, 0);
  assert.ok(Math.abs(sum - p.grandTotal) < 0.05, `lines ${sum} sum to the total ${p.grandTotal}`);

  const typed = quoteTrip({ ...state, ownFlight: { mode: "fly", costOut: 150, costBack: 0 } }, { data });
  assert.equal(typed.cartaFlight.out, null);
  assert.equal(typed.parts.flights, (64 + 20) * 2);
  assert.equal(tripLines(typed).find((l) => l.key === "out").kind, "yours");
});

test("near the wanted day: the cheapest within four days, with its own date", async () => {
  const { sweptNear, roundTripNear } = await import("../src/lib/flights/flights.js");
  assert.equal(sweptNear(file, "out", "BCN", "2026-11-19", { now: NOW }).date, "2026-11-18");
  assert.equal(sweptNear(file, "out", "BCN", "2026-11-21", { now: NOW }).price, 64);
  assert.equal(sweptNear(file, "out", "BCN", "2026-12-10", { now: NOW }), null);
  const rt = roundTripNear(file, "BCN", "2026-11-21", "2026-11-26", { paying: 2, bagKey: "small", now: NOW });
  assert.equal(rt.total, (64 + 70) * 2);
  assert.equal(rt.out.date, "2026-11-22");
  assert.equal(roundTripNear(file, "BRU", "2026-11-21", "2026-11-26", { now: NOW }), null);
});

// T657: the trip settings' "what matters most" orders the day's flights.
test("rankFlights: price keeps the cheapest, comfort takes the direct flight at a decent hour", async () => {
  const { rankFlights, pickLeg } = await import("../src/lib/flights/flights.js");
  const day = [
    { price: 49, stops: 1, dep: "06:05", arr: "11:40", airline: "A" },
    { price: 79, stops: 0, dep: "09:30", arr: "11:45", airline: "B" },
    { price: 60, stops: 0, dep: "05:50", arr: "08:05", airline: "C" },
  ];
  assert.equal(rankFlights(day, "price")[0].airline, "A");
  assert.equal(rankFlights(day, "balanced")[0].airline, "B");
  assert.equal(rankFlights(day, "comfort")[0].airline, "B");
  const live = { checked: new Date().toISOString(), flights: day };
  assert.equal(pickLeg({ file: null, live, dir: "out", airport: "PSA", date: "2027-05-03" }).airline, "A");
  assert.equal(pickLeg({ file: null, live, dir: "out", airport: "PSA", date: "2027-05-03", rank: "comfort" }).airline, "B");
});

test("an unfinished live list prices nothing: the swept fare stays, or the day is unknown (l9)", () => {
  const live = { checked: "2026-10-21T21:00:00Z", partial: true, flights: [{ price: 838, airline: "LH", dep: "10:00", arr: "12:00", stops: 1 }] };
  const leg = pickLeg({ file, live, dir: "out", airport: "BCN", date: "2026-11-18", now: NOW });
  assert.equal(leg.source, "swept");
  assert.notEqual(leg.price, 838);
  assert.equal(pickLeg({ file: null, live, dir: "out", airport: "BCN", date: "2026-11-18", now: NOW }), undefined);
});
