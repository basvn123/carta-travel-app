// PT-E8 (ROADMAP G4, logic audit E8, rows I-4 and I-15): one day, one clock. The screen, the
// PDF, the calendar file, a tap move and the builder's preview give a day the same times. The
// real export buttons are held to the screen in dayExports.test.mjs.
// It was a todo that asked daySchedule.js for a `dayEnds`; it now runs the real callers.
// Run: node --test tests/dayClocks.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withFlags } from "../src/lib/flags.js";
import { routeDay, routedWalkMin } from "../src/lib/dayRoute.js";
import { buildDaySchedule, clockToMin, timeDay, estimateLeg, fmtClock, DAY_END_MIN } from "../src/planner/daySchedule.js";
import { clockDay, dayLegs, dayTimes, returnLegFor, stayAnchorFor, stayLegFor } from "../src/planner/dayClock.js";
import { dayPlanIcsLines } from "../src/planner/dayPlanIcs.js";
import { timedDays } from "../src/planner/days/timedDays.js";
import { previewClock } from "../src/planner/dayBuild.js";
import { dwellMinutes } from "../src/planner/dayDraft.js";

// The five Paris stops of the I-clocks probe, with a stay in the centre and one 8 km out.
const PARIS = { city: "Paris", lat: 48.8566, lon: 2.3522 };
const ITEMS = [
  { name: "Notre-Dame", kind: "Cathedral", lat: 48.853, lon: 2.3499 },
  { name: "Sainte-Chapelle", kind: "Chapel", lat: 48.8554, lon: 2.345 },
  { name: "Louvre", kind: "Museum", lat: 48.8606, lon: 2.3376 },
  { name: "Orangerie", kind: "Museum", lat: 48.8638, lon: 2.3227 },
  { name: "Palais Garnier", kind: "Opera", lat: 48.872, lon: 2.3316 },
];
const STAYS = { centre: { lat: 48.8566, lon: 2.3522 }, "8 km out": { lat: 48.892, lon: 2.2389 } };
const PINS = { 4: "evening" };
const dwellMin = (it) => dwellMinutes(it.kind);
const pinOf = (_, i) => PINS[i] || null;

// The parts of dayTimes one by one, as DayPlannerTab.jsx had them before it called dayTimes too.
function screen(stay) {
  const anchor = stayAnchorFor(stay, PARIS);
  const legs = dayLegs(ITEMS, null, {});
  const stayLeg = stayLegFor({ stay: anchor, first: ITEMS[0] });
  const back = returnLegFor({ stay: anchor, last: ITEMS[4], stayLeg });
  return clockDay({ items: ITEMS, legMin: (i) => legs[i]?.min ?? null, dwellMin, stayLegMin: stayLeg.min, returnLegMin: back.min, pinOf });
}
const pdf = (stay) => dayTimes({ items: ITEMS, dest: PARIS, stay, dwellMin, pinOf }).schedule;
const nobody = async () => null; // no router answers: every way is an estimate, as in screen()
async function ics(stay) {
  const stops = [{ dest: PARIS, nights: 1, arrive_date: "2027-07-07" }];
  const plan = { stayPoint: stay };
  const dayOf = await timedDays({
    plan, stops, assignments: { 0: { 0: [0, 1, 2, 3, 4] } }, itemsForStop: () => ({ items: ITEMS }), prefs: { bandPins: { "0:0": PINS } },
    visitFactor: 1, sources: {}, drive: nobody, walk: nobody,
  });
  const lines = dayPlanIcsLines({ stop: stops[0], stops, plan, dayOf });
  return lines.filter((l) => l.startsWith("DTSTART")).map((l) => /T(\d\d)(\d\d)/.exec(l)).map((m) => Number(m[1]) * 60 + Number(m[2]));
}

for (const flag of ["old", "new"]) {
  for (const [where, stay] of Object.entries(STAYS)) {
    test(`E8 ${flag}, stay ${where}: screen, PDF and calendar file give every stop the same time`, async () => {
      await withFlags({ E8: flag }, async () => {
        const s = screen(stay);
        assert.deepEqual(pdf(stay).rows, s.rows);
        assert.equal(pdf(stay).endMin, s.endMin);
        assert.deepEqual((await ics(stay)).slice(0, 5), s.rows.map((r) => r.arriveMin));
        assert.ok(s.rows[4].arriveMin >= 17 * 60, "the evening stop waits for the evening on every surface");
      });
    });
  }
}

test("E8 new: the builder's preview is the same clock", () => {
  withFlags({ E8: "new" }, () => {
    for (const stay of Object.values(STAYS)) {
      const legs = dayLegs(ITEMS, null, {});
      const stayLeg = stayLegFor({ stay, first: ITEMS[0] });
      const s = clockDay({ items: ITEMS, legMin: (i) => legs[i]?.min ?? null, dwellMin, stayLegMin: stayLeg.min });
      const p = previewClock(ITEMS.map((it) => ({ ...it, minutes: dwellMin(it) })), { start: stay });
      assert.deepEqual(p.rows.map((r) => r.arriveMin), s.rows.map((r) => r.arriveMin));
      assert.equal(p.endMin, s.endMin);
    }
  });
});

test("the day screen has no clock of its own", () => {
  const src = readFileSync(new URL("../src/planner/DayPlannerTab.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /buildDaySchedule\(|\* 1\.25|const rideMin =/);
  assert.equal(src.match(/clockDay\(\{/g).length, 1, "only the parts of a day in another order");
  assert.equal(src.match(/dayTimes\(\{/g).length, 1);
});

test("E8 old: clockDay is buildDaySchedule, with or without a way back", () => {
  const args = { items: ITEMS, legMin: () => 12, dwellMin, stayLegMin: 20 };
  withFlags({ E8: "old" }, () => assert.deepEqual(clockDay({ ...args, returnLegMin: 30 }), buildDaySchedule(args)));
});

const day = (dwells, legs, extra = {}) => timeDay({ items: dwells, dwellMin: (d) => d, legMin: (i) => legs[i], ...extra });

test("E8 new: the way back is part of the day", () => {
  const s = day([60, 60, 180, 100], [15, 15, 20], { returnLegMin: 30 });
  assert.equal(s.homeMin, s.endMin + 30);
  assert.equal(s.freeMin, Math.max(0, DAY_END_MIN - s.homeMin));
});

test("E8 new: lunch is at lunch time, before a visit that would run through it", () => {
  // 09:30 to 11:30, then a visit of four hours: the old clock ate at 15:45.
  const s = day([120, 240, 30], [10, 10]);
  assert.equal(s.lunch.afterIndex, 0);
  assert.equal(fmtClock(s.lunch.startMin), "11:30");
  const old = buildDaySchedule({ items: [120, 240, 30], dwellMin: (d) => d, legMin: () => 10 });
  assert.equal(fmtClock(old.lunch.startMin), "15:40");
  // A short morning eats afterwards, on its own time.
  assert.equal(day([60, 60], [10]).lunch, null);
});

test("E8 new: an end past midnight is a later minute, not an early morning", () => {
  assert.ok(day(Array(9).fill(90), Array(8).fill(20)).endMin > clockToMin("23:59"));
});

test("a walk past what this party walks is a ride", () => {
  const a = { lat: 50, lon: 4 };
  assert.equal(estimateLeg(a, { lat: 50.018, lon: 4 }).mode, "walk");
  assert.equal(estimateLeg(a, { lat: 50.018, lon: 4 }, { smallChild: true }).mode, "ride");
  assert.equal(estimateLeg(a, { lat: 50.03, lon: 4 }).mode, "ride");
  assert.equal(estimateLeg(a, {}), null);
});

test("nobody walks 15 km/h: a leg the router times too fast gets a stroll's minutes", async () => {
  assert.equal(routedWalkMin({ km: 2.26, walkKm: 2.26, walkMin: 9 }), 27);
  assert.equal(routedWalkMin({ km: 1.5, walkKm: 1.5, walkMin: 20 }), 20);
  assert.equal(routedWalkMin({ km: 0.1, walkKm: 0.1, walkMin: 1 }), 1);
  const fast = async (pts) => ({ legs: pts.slice(1).map(() => ({ km: 2.26, min: 9, walkKm: 2.26, walkMin: 9 })), snapM: [] });
  const r = await routeDay([{ lat: 62.171, lon: 5.127 }, { lat: 62.184, lon: 5.113 }], { fetchRoute: fast });
  assert.equal(r.legs[0].min, 30);
});
