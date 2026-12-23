// K1, owner note 86 (2 and 3), approved in 87: the way between the airport and
// the bed is in no figure Viantra prints. These tests hold it out of every
// total, receipt, share, print, budget search and finder figure, keep the legs
// between real stops, keep a stored choice on a saved trip, and hold the
// Places trip and the planned trip to one figure.
// Run: npm test (continent-app/). Uses public/app_data.json; skips without it.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { quoteTrip, tripLines } from "../src/lib/tripTotal.js";
import { quoteComposed } from "../src/lib/price/compose.js";
import { costTiles } from "../src/lib/price/tiles.js";
import { DEFAULT_LIFESTYLE } from "../src/lib/runtime_pricing.js";
import { legTransportOptions } from "../src/lib/transport.js";
import { withOriginRoutes } from "../src/lib/origins.js";
import { priceForBudget, normalizeQuery, budgetReceipt } from "../src/lib/budgetSearch.js";
import { localOf, localFares } from "../src/lib/recommend/adapters/local.js";
import { receiptModel, RECEIPT_LINE_KEY } from "../src/lib/share/receipt.js";
import { plannerStateFromPlan, tripFigure } from "../src/lib/myTrips.js";
import { likeWayHome } from "../src/lib/plan/openJaw.js";
import { tripPrintHtml, tripSummaryText } from "../src/lib/tripExport.js";

const url = new URL("../public/app_data.json", import.meta.url);
const raw = existsSync(url) ? JSON.parse(readFileSync(url, "utf8")) : null;
const data = raw ? withOriginRoutes(raw, "BRU") : null;
const skip = raw ? false : "public/app_data.json is not on this machine";
const START = "2027-05-10";
const c100 = (v) => Math.round(v * 100);

const state = (ids, over = {}) => ({
  stops: ids.map((id) => ({ destinationId: id, nights: 3, activities: [] })),
  tripStart: START, groupSize: 4, children: 0, babies: 0, stayTier: "home", lifestyle: DEFAULT_LIFESTYLE, transportPref: "auto", ...over,
});
// Trips that carried a transfer before: a town reached through an airport, a
// named arrival elsewhere, a flight home from the first airport, a typed fare.
const TRIPS = () => ({
  "a town without an airport": state(["gem:como", "VCE"]),
  "taxi stored on it": state(["gem:como", "VCE"], { transferMode: "taxi" }),
  "one choice a way stored on it": state(["gem:amalfi-coast", "FCO"], { transferMode: { in: "taxi", out: "public" } }),
  "home from the first airport": state(["FCO", "TSF"], { returnAnchorId: "FCO" }),
  "a named arrival elsewhere": state(["gem:amalfi-coast", "FCO"], { anchorId: "MXP" }),
  "a typed fare": state(["gem:como", "VCE"], { ownFlight: { mode: "fly", costTotal: 320, costOut: 160, costBack: 160 } }),
  "with a hire car": state(["gem:como", "VCE"], { transportPref: "car" }),
  "own car": state(["gem:como", "VCE"], { transportPref: "owncar", carHome: { name: "Ghent", lat: 51.05, lon: 3.72 } }),
  "with extras": state(["gem:como", "VCE"], { extras: { souvenirs: 50, buffer_pct: 10 } }),
});
const price = (s) => quoteTrip(s, { data, countryInsights: null });

test("no total holds a transfer, every part is a number, the lines and the tiles add up", { skip }, () => {
  for (const [name, s] of Object.entries(TRIPS())) {
    const q = price(s);
    assert.equal(q.parts.transfers, 0, name);
    for (const [k, v] of Object.entries(q.parts)) assert.ok(Number.isFinite(v), `${name}: ${k} is ${v}`);
    assert.ok(Number.isFinite(q.grandTotal) && q.grandTotal > 0 && Number.isFinite(q.perPerson), name);
    const lines = tripLines(q);
    assert.ok(!lines.some((line) => line.key === "transfers"), name);
    assert.equal(c100(lines.reduce((n, line) => n + line.eur, 0)), c100(q.grandTotal), `${name}: receipt`);
    assert.equal(c100(costTiles(q).reduce((n, x) => n + x.eur, 0)), c100(q.grandTotal), `${name}: tiles`);
  }
});

test("a stored transfer choice changes no figure and stays on the saved trip", { skip }, () => {
  const plain = price(TRIPS()["a town without an airport"]);
  for (const mode of ["auto", "public", "taxi", "rental", { in: "taxi", out: "rental" }]) {
    assert.equal(price(state(["gem:como", "VCE"], { transferMode: mode })).grandTotal, plain.grandTotal, JSON.stringify(mode));
  }
  const kept = plannerStateFromPlan({ stops: [{ destination_id: "gem:como", arrive_date: START, depart_date: "2027-05-13" }], choices: { transferMode: { in: "taxi", out: "taxi" } } });
  assert.deepEqual(kept.transferMode, { in: "taxi", out: "taxi" });
});

test("the legs between real stops keep the hop engine's own figure", { skip }, () => {
  for (const ids of [["gem:como", "VCE"], ["FCO", "TSF"], ["gem:amalfi-coast", "FCO"]]) {
    const q = price(state(ids));
    const [a, b] = ids.map((id) => data.destinations[id]);
    const leg = legTransportOptions(a, b, 4, { carModel: data.meta?.car_model || null, countryInsights: null, hasCar: false });
    assert.equal(q.legs[0].ground_total, leg.modes[q.legs[0].mode].eur_total);
    assert.equal(q.parts.between, q.legs[0].ground_total);
    assert.ok(q.parts.between > 0);
  }
});

test("the share receipt, My trips, the print and the shared text carry no transfer", { skip }, () => {
  const plan = {
    stops: [
      { destination_id: "gem:como", arrive_date: START, depart_date: "2027-05-13" },
      { destination_id: "VCE", arrive_date: "2027-05-13", depart_date: "2027-05-16" },
    ],
    choices: { groupSize: 4, transportPref: "auto", transferMode: { in: "taxi", out: "taxi" }, priceRequest: { stay: "home", lifestyle: DEFAULT_LIFESTYLE } },
  };
  const q = price(state(["gem:como", "VCE"]));
  assert.equal(tripFigure(plan, { data }).total, q.grandTotal);
  const r = receiptModel(plan, { data });
  assert.equal(r.total, q.grandTotal);
  assert.ok(!r.lines.some((line) => line.key === "transfers"));
  assert.ok(!("transfers" in RECEIPT_LINE_KEY));
  for (const s of Object.values(TRIPS())) {
    const p = price(s);
    const bag = {
      label: "Test", stopDetails: p.stopDetails, flight: p.flight, legs: p.legs, driveLegs: p.driveLegs, stayCosts: p.stayCosts,
      carRental: p.carRental, carLocal: p.carLocal, vignettes: p.vignettes, tripHasCar: p.tripHasCar,
      grandTotal: p.grandTotal, groupSize: p.groupSize, cartaFlight: p.cartaFlight,
    };
    for (const text of [tripPrintHtml(bag), tripSummaryText(bag)]) {
      assert.doesNotMatch(text, /transfer|taxi|NaN|undefined/i);
    }
  }
});

test("budget search: getting there is the flight alone, and the receipt adds up", { skip }, () => {
  const now = Math.floor(Date.now() / 60000);
  const como = data.destinations["gem:como"];
  const at = como.anchor_airport;
  const flights = {
    v: 1, from: "BRU",
    to: { [at]: { "2026-10-24": [50, "FR", "07:00", "09:00", 0, now] } },
    back: { [at]: { "2026-10-28": [60, "FR", "18:00", "20:00", 0, now] } },
  };
  const q = normalizeQuery({ budget: 5000, adults: 2, days: 5, month: 10, mode: "fly" }, new Date("2026-09-18T12:00:00Z"));
  const p = priceForBudget(como, q, { flights });
  assert.ok(p, "Lake Como is priced with a flight");
  assert.equal(p.there, p.flight.total);
  assert.ok(!("transfers" in p.flight));
  assert.equal(budgetReceipt(p, q).lines.reduce((n, line) => n + line.eur, 0), p.total);
});

test("the finder's getting around is the hops, the hire and the local fares, never NaN", { skip }, () => {
  for (const [name, s] of Object.entries(TRIPS())) {
    const q = price(s);
    assert.ok(Number.isFinite(localOf(q)), name);
    assert.equal(c100(localOf(q)), c100(q.parts.between + q.parts.car + localFares(q)), name);
  }
});

test("a place costs the same on Places and as a planned trip, flight included", { skip }, () => {
  const now = Math.floor(Date.now() / 60000);
  const HOME = "2027-05-13";
  let checked = 0;
  for (const id of ["gem:como", "gem:amalfi-coast", "gem:berat", "FCO", "VCE"]) {
    const d = data.destinations[id];
    if (!d) continue;
    const at = d.anchor_airport || d.iata;
    const flights = {
      v: 1, from: "BRU",
      to: { [at]: { [START]: [50, "FR", "07:00", "09:00", 0, now] } },
      back: { [at]: { [HOME]: [60, "FR", "18:00", "20:00", 0, now] } },
    };
    const choices = { group_size: 2, stay_tier: "home", transport_mode: "plane", origin: "BRU", lifestyle: DEFAULT_LIFESTYLE };
    const place = quoteComposed(d, START, HOME, choices, data.destinations, { flights });
    const trip = quoteTrip(state([id], { groupSize: 2 }), { data: { ...data, flights }, countryInsights: null });
    if (!place?.flight || !trip.parts.flights) continue;
    // A place that needs a car adds its hire on Places; a planned trip adds
    // it once the traveller hires one. The rest is one figure.
    assert.equal(c100(place.grand_total - place.rental_total), c100(trip.grandTotal), id);
    assert.ok(!Object.keys(place).some((k) => /transfer|ground_one_way/.test(k)), id);
    checked += 1;
  }
  assert.ok(checked >= 3, `${checked} places compared`);
});

test("open jaw: a difference shows only when both airports are about as far from the last stop", () => {
  const D = {
    ROM: { id: "ROM", lat: 41.9, lon: 12.5 }, VEN: { id: "VEN", lat: 45.44, lon: 12.33 }, TSF: { id: "TSF", lat: 45.65, lon: 12.19 },
  };
  assert.equal(likeWayHome({ inId: "ROM", outId: "VEN", lastId: "VEN" }, D), false, "back to Rome is a journey no total holds");
  assert.equal(likeWayHome({ inId: "TSF", outId: "VEN", lastId: "VEN" }, D), true);
  assert.equal(likeWayHome({ inId: "XXX", outId: "VEN", lastId: "VEN" }, D), false, "an unknown airport compares nothing");
});
