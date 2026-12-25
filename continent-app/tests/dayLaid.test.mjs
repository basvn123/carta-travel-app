// ROADMAP G4: a draft and an AI answer land seconds after the tap, on the plan as it is by then;
// and the paper and the calendar know of a day what the screen knows.
// Run: node --test tests/dayLaid.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withFlags } from "../src/lib/flags.js";
import { layDraft, stillThere } from "../src/planner/days/layDraft.js";
import { dayTripMinutes, dayTripRoads, doorWay, wayTo } from "../src/planner/days/dayTripWay.js";
import { dayPlanIcsLines } from "../src/planner/dayPlanIcs.js";
import { timedDays } from "../src/planner/days/timedDays.js";

test("nothing changed during the wait: the draft is what was drafted", () => {
  const before = { 0: { 0: [1, 2], 1: [3] }, 1: { 0: [9] } };
  assert.deepEqual(layDraft({ now: before, before, stopIdx: 0, lists: [[0, [4, 5]]] }), { 0: { 0: [4, 5], 1: [3] }, 1: { 0: [9] } });
  assert.deepEqual(layDraft({ now: before, before, stopIdx: 0, lists: [[0, [4]], [1, []]], whole: true }), { 0: { 0: [4] }, 1: { 0: [9] } });
  assert.deepEqual(layDraft({ now: {}, before: {}, stopIdx: 2, lists: [[1, []]] }), { 2: { 1: [] } });
});

test("a place added during the wait stays, on its own day or behind the draft", () => {
  const before = { 0: { 0: [1], 1: [3] } };
  const now = { 0: { 0: [1, 7], 1: [3, 8] }, 1: { 0: [6] } };
  assert.deepEqual(layDraft({ now, before, stopIdx: 0, lists: [[0, [4, 5]]] }), { 0: { 0: [4, 5, 7], 1: [3, 8] }, 1: { 0: [6] } });
  assert.deepEqual(layDraft({ now, before, stopIdx: 0, lists: [[0, [4]], [1, [7]]], whole: true })[0], { 0: [4], 1: [7, 8] });
});

test("a place taken off during the wait does not come back, and none lands twice", () => {
  const before = { 0: { 0: [1, 2], 1: [3] } };
  assert.deepEqual(layDraft({ now: { 0: { 0: [2], 1: [3] } }, before, stopIdx: 0, lists: [[0, [1, 2, 4]]] })[0][0], [2, 4]);
  // 4 went to day 2 by hand while day 1 was drafted with it.
  assert.deepEqual(layDraft({ now: { 0: { 0: [1, 2], 1: [3, 4] } }, before, stopIdx: 0, lists: [[0, [4, 5]]] })[0], { 0: [5], 1: [3, 4] });
});

test("what was planned only lands where it was asked for", () => {
  const paris = { destination_id: "paris", nights: 2, arrive_date: "2027-07-01" };
  const lyon = { destination_id: "lyon", nights: 2, arrive_date: "2027-07-03" };
  const live = (stays, planId = "p") => ({ planId, towns: stays.map((s) => s.destination_id), stays });
  const asked = { planId: "p", stop: lyon, stopIdx: 1, dayIdx: 1 };
  assert.ok(stillThere(live([paris, lyon]), asked));
  assert.ok(!stillThere(live([paris, lyon], "other"), asked), "another plan");
  assert.ok(!stillThere(live([paris]), asked), "the town is gone");
  assert.ok(!stillThere(live([lyon, paris]), asked), "the towns changed places");
  assert.ok(!stillThere(live([paris, { ...lyon, nights: 1 }]), asked), "the day is gone");
  assert.ok(!stillThere(live([paris, { ...lyon, arrive_date: "2027-07-04" }]), asked), "the day is another date");
  // A draft of the whole stay is asked for a town, not for a day.
  assert.ok(stillThere(live([paris, { ...lyon, nights: 1 }]), { ...asked, dayIdx: null }));
});

const STAY = { city: "Como", country: "Italy", iso2: "IT", lat: 45.8081, lon: 9.0852 };
const AWAY = { city: "Bellagio", country: "Italy", iso2: "IT", lat: 45.9872, lon: 9.2616 };
const stop = (dest) => ({ destination_id: dest.city, dest, nights: 1, arrive_date: "2027-07-07" });
const plan = { standalone: true, stayCityId: "Como" };
const sources = { destinations: { Como: STAY, Bellagio: AWAY }, data: null, countryInsights: null };
const road = async () => ({ km: 32, min: 50 });

test("the way to another town is known for every stop, by the chosen way, and only with E8", async () => {
  const all = { plan, stops: [stop(STAY), stop(AWAY)], sources };
  const roadsOf = (extra = {}) => withFlags({ E8: "new" }, () => dayTripRoads({ ...all, lookUp: road, ...extra }));
  const to = (si, extra = {}) => withFlags({ E8: "new" }, () => wayTo(si, { ...all, ...extra }).dayTripMin);
  const roads = await roadsOf();
  assert.deepEqual(roads, { 0: null, 1: { km: 32, min: 50 } }, "no road is asked for the town of the stay");
  assert.equal(to(0, { roads }), 0);
  assert.equal(to(1, { roads, tripModes: { 1: "car" } }), 58, "50 minutes of road and the parking");
  assert.ok(to(1, { roads, tripModes: { 1: "bus" } }) > 58);
  // A router that never answers, or fails, leaves the engine's own estimate.
  assert.deepEqual(await roadsOf({ lookUp: () => new Promise(() => {}), waitMs: 5 }), { 0: null, 1: null });
  assert.deepEqual(await roadsOf({ lookUp: async () => { throw new Error("offline"); } }), { 0: null, 1: null });
  assert.ok(to(1, { roads: {}, tripModes: { 1: "car" } }) > 0);
  // A stay with an address in the town itself is a walk or a ride from the door, not a day trip.
  assert.equal(to(1, { roads, plan: { ...plan, stayPoint: { lat: AWAY.lat, lon: AWAY.lon } } }), 0);
  assert.deepEqual(await withFlags({ E8: "old" }, () => dayTripRoads({ ...all, lookUp: road })), { 0: null, 1: null });
  // With a stay in the town the road only picks the way a ride from the door goes, so it is asked for that alone.
  const far = { ...plan, stayPoint: { lat: AWAY.lat + 0.09, lon: AWAY.lon, shortLabel: "Hut" } };
  for (const E8 of ["old", "new"]) {
    const asked = (rides) => withFlags({ E8 }, () => dayTripRoads({ ...all, plan: far, stops: [stop(AWAY)], rides, lookUp: road }));
    assert.deepEqual(await asked(new Set()), { 0: null });
    assert.deepEqual(await asked(new Set([0])), { 0: { km: 32, min: 50 } });
  }
});

test("a way that is gone falls back to the one Viantra recommends", () => {
  const view = { modes: { car: { hours: 1 }, bus: { hours: 2 } }, recommended: "bus" };
  withFlags({ E8: "new" }, () => {
    assert.equal(dayTripMinutes(view, "train"), 120);
    assert.equal(doorWay(view, "train"), "bus");
    assert.equal(doorWay({ local: true }, "bus"), "car", "no way to choose: the car");
    assert.equal(dayTripMinutes({ local: true }, "car"), 0);
  });
  withFlags({ E8: "old" }, () => assert.equal(dayTripMinutes(view, "car"), 0));
});

test("the calendar starts after the ride out, and a child walks slower", async () => {
  const items = [
    { name: "Villa Melzi", kind: "Garden", lat: 45.9808, lon: 9.2512 },
    { name: "Punta Spartivento", kind: "Viewpoint", lat: 45.9905, lon: 9.2622 },
  ];
  const starts = async (extra) => dayPlanIcsLines({
    stop: stop(AWAY), stops: [stop(AWAY)], plan, dayOf: await timedDays({
      stops: [stop(AWAY)], assignments: { 0: { 0: [0, 1] } }, plan, visitFactor: 1, itemsForStop: () => ({ items }), startMin: 540,
      sources, prefs: { tripModes: { 0: "car" } }, drive: road, walk: async () => null, ...extra,
    }),
  }).filter((l) => l.startsWith("DTSTART")).map((l) => /T(\d\d)(\d\d)/.exec(l)).map((m) => Number(m[1]) * 60 + Number(m[2]));
  await withFlags({ E8: "new" }, async () => {
    const here = await starts({ plan: { ...plan, stayCityId: "Bellagio" } });
    const out = await starts({});
    assert.equal(here[0], 540, "a stay in the town: no ride");
    assert.ok(out[0] >= here[0] + 58);
    assert.ok((await starts({ party: { smallChild: true } }))[1] > out[1]);
  });
});

const src = (f) => readFileSync(new URL(`../src/planner/${f}`, import.meta.url), "utf8");

test("what waited reads the plan as it is, and a draft keeps the other answers", () => {
  const tab = src("DayPlannerTab.jsx");
  assert.match(tab, /layDraft\(\{ now: live\.assignments, before/);
  assert.match(tab, /if \(!stillThere\(live, \{ planId: plan\?\.id, stop, stopIdx \}\)\) return;/);
  assert.match(tab, /const savedPrefs = \{\s+\.\.\.has,/);
});
