// PT-E2 (ROADMAP G4, D10, D22, logic audit E2): one party model, the same people give the same
// seats, cars, kind, caps and day budget on every screen. Written first as `todo` in wave 0b;
// wave 3 made them real. Inputs are the audit's own (.work/2026-11-17-app-logic-audit/proposal-simplify.md E2)
// and owner default 2 (a baby under 2 takes a car seat, a child is 2 to 11, a teen 12 to 17 is
// priced as an adult and keeps kind family). The changed answers sit behind flag E2 (default old):
// each is checked with E2 forced new and, where it moved, with it forced old.
// Run: node --test tests/party.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { partyOf, carsFor, carsOf, kindFits, kindOfCounts, partyFromAges } from "../src/lib/party.js";
import { withFlags } from "../src/lib/flags.js";
import { rule } from "../src/lib/price/config.js";
import { carsAt } from "../scripts/eval/lib/party-engine.mjs";
import { rentalEstimate, ENGINE_CAR_MODEL } from "../src/lib/price/car.js";
import { legKg } from "../src/lib/footprint/footprint.js";
import { budgetCheck } from "../src/planner/flow/budget.js";
import { styleFromChoices } from "../src/lib/travelStyles.js";
import { decodeState, encodeState, mergeLinkOverMirror } from "../src/lib/urlState.js";
import { decodeTripShare, encodeTripShare } from "../src/lib/shareLink.js";
import { quoteTrip, tripParty } from "../src/lib/price/trip.js";
import { groundReturn } from "../src/lib/travelWay.js";
import { flightPerSeat } from "../src/lib/party.js";
import { surfaces } from "../scripts/eval/lib/way-engine.mjs";

const NEW = (fn) => withFlags({ E2: "new" }, fn);

test("E2: 4 adults + 1 baby are one car, six car seats are two, the same on Explore, Places, the planner and the day card (B probe P8, five a car since 2026-12-26)", () => {
  const same = (n) => ({ explore: n, places: n, planner: n, day: n });
  assert.deepEqual(NEW(() => carsAt({ adults: 4, babies: 1 })), same(1));
  assert.deepEqual(NEW(() => carsAt({ adults: 4, babies: 2 })), same(2));
  assert.deepEqual(NEW(() => carsAt({ adults: 5 })), same(1));
  assert.equal(carsAt({ adults: 5 }).planner, 2, "with E2 off five still pay for two, as today");
  // Before the flag Explore and Places still count the baby out (today's answer, unchanged).
  assert.deepEqual(withFlags({ E2: "old" }, () => carsAt({ adults: 4, babies: 1 })), { explore: 1, places: 1, planner: 2, day: 2 });
});

test("E2: every screen agrees on cars for a matrix of parties (flag new)", () => {
  for (const p of [{ adults: 1 }, { adults: 2, children: 2 }, { adults: 4 }, { adults: 3, children: 1, babies: 1 }, { adults: 7 }, { adults: 2, babies: 4 }]) {
    const want = NEW(() => carsFor(partyOf({ group_size: p.adults + (p.children || 0), children: p.children || 0, babies: p.babies || 0 })));
    assert.deepEqual(NEW(() => carsAt(p)), { explore: want, places: want, planner: want, day: want }, JSON.stringify(p));
  }
});

test("E2: carsOf is the old car count of every site (unflagged refactor, same answer)", () => {
  const capacity = rule("car.model").car_capacity;
  for (let seats = 1; seats <= 20; seats += 1) {
    assert.equal(carsOf(seats, capacity), Math.max(1, Math.ceil(seats / Math.max(1, capacity))), `seats ${seats}`);
    assert.equal(carsOf(seats), carsOf(seats, undefined));
  }
  assert.equal(carsOf(0), 1);
});

test("E2: a hired car that carries five is one class up, a small one holds four with luggage", () => {
  const hire = (seats) => NEW(() => rentalEstimate(ENGINE_CAR_MODEL, "FR", 4, "2027-05-10", seats));
  const day = hire(4).eur_per_day;
  const up = rule("party.car").hire_medium_factor;
  const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 0.02, `${what}: ${a} against ${b}`);
  for (const [seats, cars, small] of [[1, 1, 1], [4, 1, 1], [5, 1, up], [6, 2, 2], [8, 2, 2], [9, 2, 1 + up], [10, 2, 2 * up], [11, 3, 3]]) {
    assert.equal(hire(seats).cars, cars, `${seats} seats`);
    near(hire(seats).eur_per_day, day * small, `${seats} seats`);
  }
  assert.ok(up < 2, "one bigger car is cheaper than two small ones");
  const old = withFlags({ E2: "old" }, () => rentalEstimate(ENGINE_CAR_MODEL, "FR", 4, "2027-05-10", 5));
  assert.equal(old.cars, 2);
  near(old.eur_per_day, 2 * day, "with E2 off, as today");
});

test("E2: a couple style with 5 adults is a group, not a couple (G-10)", () => {
  assert.equal(kindFits("couple", { adults: 5, kids: 0, babies: 0 }), false);
  assert.equal(kindFits("couple", { adults: 2, kids: 0, babies: 0 }), true);
  assert.equal(kindOfCounts(5, 0, 0), "friends");
  assert.equal(kindOfCounts(6, 0, 0), "group");
});

test("E2: a family with teens stays a family, a baby is under 2 (owner default 2)", () => {
  const p = partyFromAges([40, 38, 15, 13]);
  assert.equal(p.kind, "family");
  assert.equal(p.teens, 2);
  assert.equal(p.seats, 4, "teens are priced as adults: four seats");
  assert.equal(p.adults, 4);
  assert.equal(partyFromAges([40, 38, 1]).babies, 1);
  assert.equal(partyFromAges([40, 38, 11]).children, 1);
  assert.equal(partyFromAges([40, 38, 12]).teens, 1, "12 is the first teen year");
  assert.equal(partyFromAges([40, 38, 17]).teens, 1);
  assert.equal(partyFromAges([40, 38, 18]).teens, 0, "18 is an adult");
  assert.equal(partyFromAges([40, 38, 2]).children, 1, "2 is the first child year");
  assert.equal(partyFromAges([40, 38, 1]).children, 0);
});

test("E2: partyOf carries every field a screen needs, caps from party.limits", () => {
  const lim = rule("party.limits");
  const p = partyOf({ group_size: 4, children: 2, babies: 1 });
  assert.deepEqual({ ...p, limits: undefined }, { adults: 2, teens: 0, children: 2, babies: 1, seats: 4, paying: 4, carSeats: 5, cars: 2, kind: "family", limits: undefined });
  assert.equal(p.limits, lim);
  assert.equal(partyOf({ group_size: 99 }).seats, lim.max_seats);
  assert.equal(partyOf({ group_size: 3, babies: 30 }).babies, lim.max_babies);
  assert.equal(partyOf({ group_size: 3, kind: "couple" }).kind, "friends", "a kind that no longer fits the counts is read from them");
  assert.equal(partyOf({ group_size: 3, kind: "friends" }).kind, "friends");
  assert.equal(partyOf({ group_size: 6, kind: "group" }).kind, "group");
});

test("E2: the footprint of a car shares the grams of every car over the seats (B-10, D22)", () => {
  // 800 km x 162 g/km. Old: one car's grams over at most 5 seats. New: cars x grams over the seats.
  const old = (o) => withFlags({ E2: "old" }, () => legKg("car", 800, o));
  const now = (o) => NEW(() => legKg("car", 800, o));
  assert.equal(old({ seats: 6 }).toFixed(1), "25.9");
  assert.equal(now({ seats: 6 }).toFixed(1), "43.2");
  assert.equal(now({ seats: 4, babies: 1 }).toFixed(1), "32.4", "five car seats are one car");
  assert.equal(now({ seats: 4, babies: 2 }).toFixed(1), "64.8");
  assert.equal(now({ seats: 4 }).toFixed(1), old({ seats: 4 }).toFixed(1), "a full car is unchanged");
  assert.equal(now({ seats: 2 }).toFixed(1), old({ seats: 2 }).toFixed(1));
});

test("E2: the day budget divides by adults and children, never babies (H-8, V-9)", () => {
  const priced = { perPerson: 0, parts: { beds: 700, days: 500 }, party: { babies: 2 } };
  const check = () => budgetCheck(priced, { kind: "day", eur: 90 }, { party: 4, nights: 7 });
  assert.deepEqual(withFlags({ E2: "old" }, check), { over: false, gap: 47 });
  assert.deepEqual(NEW(check), { over: false, gap: 4 });
  const noBabies = { ...priced, party: { babies: 0 } };
  assert.deepEqual(NEW(() => budgetCheck(noBabies, { kind: "day", eur: 90 }, { party: 4, nights: 7 })), { over: false, gap: 47 });
});

test("E2: seven babies are capped at the one limit in the style, the planner and the price (G-9)", () => {
  const cap = rule("party.limits").max_babies;
  const s = NEW(() => styleFromChoices({ who: { kind: "family", adults: 2, kids: 0, babies: 0 } }, { group_size: 2, babies: 7 }));
  assert.equal(s.who.babies, cap);
  assert.equal(partyOf({ group_size: 2, babies: 7 }).babies, cap);
  const old = withFlags({ E2: "old" }, () => styleFromChoices({ who: { kind: "family", adults: 2, kids: 0, babies: 0 } }, { group_size: 2, babies: 7 }));
  assert.equal(old.who.babies, 7, "flag old keeps today's cap of 10");
});

test("E2: a style with teens keeps its kind family when the choices carry no children", () => {
  const style = { who: { kind: "family", adults: 4, kids: 0, babies: 0, teens: 2 } };
  const next = NEW(() => styleFromChoices(style, { group_size: 4 }));
  assert.equal(next.who.kind, "family");
  assert.equal(next.who.teens, 2);
  assert.equal(withFlags({ E2: "old" }, () => styleFromChoices(style, { group_size: 4 })).who.kind, "friends", "old: teens read as adults, so friends");
});

test("E2: a style and the planner give the same party as partyOf for the persona set", async () => {
  const { PERSONA_PARTY } = await import("../scripts/eval/lib/party-engine.mjs");
  const { CATALOGUE } = await import("../scripts/eval/lib/totals-engine.mjs");
  const { quoteTrip } = await import("../src/lib/tripTotal.js");
  const parties = [...Object.values(PERSONA_PARTY), [2, 0, 0], [2, 3, 6], [10, 0, 9], [1, 2, 0]];
  for (const [adults, children, babies] of parties) {
    const seats = adults + children;
    const want = partyOf({ group_size: seats, children, babies });
    const style = NEW(() => styleFromChoices({ who: { kind: "family", adults: 2, kids: 0, babies: 0 } }, { group_size: seats, children, babies }));
    const state = { stops: [{ destinationId: "BCN", nights: 3, activities: [] }], tripStart: "2027-03-06", tripEnd: "2027-03-09", groupSize: adults, children, babies, transportPref: "owncar", baggage: "priority_10kg", ownFlight: null, carHome: null, stayTier: "home", lifestyle: null };
    const q = NEW(() => quoteTrip(state, { data: { destinations: CATALOGUE } }));
    const tag = `${adults}+${children}+${babies}`;
    assert.deepEqual([style.who.adults, style.who.kids, style.who.babies], [want.adults, want.children, want.babies], `style ${tag}`);
    assert.deepEqual([q.party.adults, q.party.children, q.party.babies], [want.adults, want.children, want.babies], `planner ${tag}`);
  }
});

// A link carries no count of teens (they travel as adults), so the price must be the same without it: two adults, two
// teens, a child and a baby at the sender's, "four adults, a child and a baby" at the receiver's.
const FAMILY = { group_size: 5, children: 1, babies: 1, teens: 2 };
const PARIS = { lat: 48.86, lon: 2.35, iso2: "FR", country: "France", city: "Paris" };
const BRUSSELS = { lat: 50.85, lon: 4.35, iso2: "BE", name: "Brussels" };
/** Everything a price reads off a party: the seats, the cars and what each way costs. */
const priced = (choices) => {
  const p = partyOf(choices);
  const ways = ["train", "bus", "car"].map((mode) => groundReturn(PARIS, BRUSSELS, mode, p)?.total ?? null);
  return { seats: p.seats, adults: p.adults, children: p.children, babies: p.babies, carSeats: p.carSeats, cars: p.cars, plane: flightPerSeat(100, p), ways };
};

test("E2: a shared address without the teens prices the same for the sender and for a receiver who has set no party of their own", () => {
  NEW(() => {
    const received = decodeState(encodeState({ choices: FAMILY, departDate: "2027-06-12", returnDate: "2027-06-19" }));
    assert.equal(received.teens, undefined, "the link says nothing of teens");
    const sender = priced(FAMILY);
    assert.ok(sender.ways.every((eur) => eur > 0));
    assert.deepEqual(priced(received), sender);
    assert.deepEqual(priced(mergeLinkOverMirror(received, decodeState("?sort=price&o=BRU"))), sender);
    // A receiver who did set one keeps it whole, never a mix of the two (K-1): they see their own price.
    assert.deepEqual(priced(mergeLinkOverMirror(received, decodeState("?g=3"))), priced({ group_size: 3 }));
    // What is lost is the word only: with a child in the party both read as a family, without one the receiver reads friends.
    assert.equal(partyOf(received).kind, partyOf(FAMILY).kind);
    assert.deepEqual([partyOf({ group_size: 4, teens: 2 }).kind, partyOf({ group_size: 4 }).kind], ["family", "friends"]);
  });
});

test("E2: a shared trip without the teens has the same total for the sender and the receiver", async () => {
  await withFlags({ E2: "new", E4: "new" }, async () => {
    const seen = surfaces({ from: "BRU", to: "gem:annecy", mode: "car", party: { adults: 4, children: 1, babies: 1 } });
    assert.ok(seen.planner?.eur > 0, "the drive of this party is priced");
    const destinations = { annecy: { id: "annecy", city: "Annecy", country: "France", iso2: "FR", lat: 45.9, lon: 6.13, tier: "gem", local_transport: {} } };
    const draft = { stops: [{ destinationId: "annecy", nights: 7, activities: [] }], tripStart: "2027-06-12", groupSize: 4, children: 1, babies: 1, teens: 2, transportPref: "owncar", baggage: "priority_10kg" };
    const got = await decodeTripShare(await encodeTripShare(draft));
    assert.equal(got.teens, undefined);
    assert.deepEqual(tripParty(got), tripParty(draft));
    const total = (d) => quoteTrip({ ...d, carHome: BRUSSELS, stayTier: "home" }, { data: { destinations, meta: {} } });
    assert.ok(total(draft).parts.drive > 0);
    assert.deepEqual([total(got).parts, total(got).grandTotal], [total(draft).parts, total(draft).grandTotal]);
  });
});
