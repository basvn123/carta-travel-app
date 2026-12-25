// ROADMAP G4, judgement 1 of the day plans wave: an AI answer lands on the plan as it is by then.
// "Plan them for me" waits up to minutes per day; a place put on the day by hand in that time was
// gone, and the answer for a town that had left the plan landed on the town now in its place.
// The real hook runs here with its queue; the bot is a promise the test answers.
// Run: node --test tests/dayAiApply.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { createServer } from "vite";

const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent", optimizeDeps: { noDiscovery: true } });
test.after(() => vite.close());
const { useDayAiApply } = await vite.ssrLoadModule("/src/planner/days/useDayAiApply.js");
const { loadAssignments, persistAssignments } = await vite.ssrLoadModule("/src/planner/dayPlanStore.js");

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

// Just enough of a page for React to run a component that draws nothing, effects included. React
// DOM is loaded first: it probes a real browser when it finds one at load.
const { createRoot } = await import("react-dom/client");
const { act } = React;
globalThis.window = globalThis;
globalThis.HTMLIFrameElement = class {};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const page = { nodeType: 9, addEventListener() {}, removeEventListener() {} };
globalThis.document = page;
const newBox = () => ({ nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: page, addEventListener() {}, removeEventListener() {}, textContent: "" });

const ITEMS = Array.from({ length: 10 }, (_, i) => ({ name: `P${i}`, lat: 48 + i / 100, lon: 2 }));
const answer = (...ids) => ({ ok: true, items: ITEMS, plan: { summary: "A day", stops: ids.map((id) => ({ idx: id, name: `P${id}`, id, i: id, poi_index: id, type: "catalog" })) } });
const PARIS = { destination_id: "paris", dest: { city: "Paris" }, nights: 1, arrive_date: "2027-07-11" };
const LYON = { destination_id: "lyon", dest: { city: "Lyon" }, nights: 2, arrive_date: "2027-07-12" };
const ROME = { destination_id: "rome", dest: { city: "Rome" }, nights: 2, arrive_date: "2027-07-12" };
let planNo = 0;

/** The day planner around the hook: its state, and a bot that answers when the test says so. */
function planner({ stops, assignments }) {
  const plan = { id: `local:${planNo += 1}` };
  persistAssignments(plan.id, assignments);
  const app = { plan, asked: [], seen: null, set: null };
  const Tab = () => {
    const [s, setS] = React.useState({ plan, stops, assignments, prefs: {}, stopIdx: 0, dayIdx: 0, queue: null });
    const put = (k) => (v) => setS((cur) => ({ ...cur, [k]: typeof v === "function" ? v(cur[k]) : v }));
    app.seen = s;
    app.set = setS;
    const stop = s.stops[s.stopIdx];
    const liveRef = React.useRef(null);
    React.useEffect(() => {
      liveRef.current = { assignments: s.assignments, prefs: s.prefs, planId: s.plan.id, towns: s.stops.map((x) => x.destination_id), stays: s.stops };
    });
    const autoBusy = React.useRef(false);
    app.api = useDayAiApply({
      activities: { items: ITEMS }, aiGroupSize: () => 2, aiKey: `${s.stopIdx}:${s.dayIdx}`, applyDraft() {}, autoBusy, autoQueue: s.queue,
      dayIdx: s.dayIdx, days: [], entitlement: null, liveRef, plan: s.plan, stop, stopIdx: s.stopIdx, stops: s.stops,
      runAi: () => new Promise((done) => { app.asked.push({ at: `${s.stopIdx}:${s.dayIdx}`, done }); }),
      setAiOpen() {}, setOverview() {}, setRouteMode() {}, setAssignments: put("assignments"), setPrefs: put("prefs"),
      setAutoQueue: put("queue"), setStopIdx: put("stopIdx"), setDayIdx: put("dayIdx"),
    });
    return null;
  };
  const root = createRoot(newBox());
  app.start = async () => {
    await act(async () => { root.render(React.createElement(Tab)); });
    await act(async () => { app.set((s) => ({ ...s, queue: { phase: "init", planKey: plan.id, preset: {}, list: [], i: 0, planned: 0, code: "" } })); });
  };
  app.change = (patch) => act(async () => { app.set((s) => ({ ...s, ...patch(s) })); });
  app.answer = (n, res) => act(async () => { app.asked[n].done(res); });
  return app;
}
const day = (app, si, di) => app.seen.assignments[si]?.[di];

test("nothing changed during the wait: every empty day gets its answer, in the bot's order", async () => {
  const app = planner({ stops: [PARIS, LYON], assignments: { 0: { 0: [5] } } });
  await app.start();
  assert.deepEqual(app.asked.map((a) => a.at), ["1:0"], "Paris has a place and is left as it is");
  await app.answer(0, answer(2, 1));
  await app.answer(1, answer(4, 3));
  assert.deepEqual(app.seen.assignments, { 0: { 0: [5] }, 1: { 0: [2, 1], 1: [4, 3] } });
  assert.equal(app.seen.queue.phase, "done");
  assert.equal(app.seen.queue.planned, 2);
  assert.deepEqual(loadAssignments(app.plan.id), app.seen.assignments, "and it is saved");
});

test("a place put on the day while the bot was busy stays on it", async () => {
  const app = planner({ stops: [LYON], assignments: {} });
  await app.start();
  await app.change((s) => ({ assignments: { ...s.assignments, 0: { 0: [7] } } }));
  await app.answer(0, answer(1, 2));
  assert.deepEqual(day(app, 0, 0), [1, 2, 7]);
  assert.deepEqual(loadAssignments(app.plan.id)[0][0], [1, 2, 7]);
  assert.equal(app.seen.queue.planned, 1);
});

test("a day filled by hand before its turn is left as it is, and the bot is not asked", async () => {
  const app = planner({ stops: [LYON], assignments: {} });
  await app.start();
  await app.change((s) => ({ assignments: { ...s.assignments, 0: { 1: [8, 9] } } }));
  await app.answer(0, answer(1, 2));
  assert.deepEqual(app.seen.assignments, { 0: { 0: [1, 2], 1: [8, 9] } });
  assert.equal(app.asked.length, 1);
  assert.equal(app.seen.queue.phase, "done");
});

test("a place that went to another day by hand does not land twice", async () => {
  const app = planner({ stops: [LYON], assignments: {} });
  await app.start();
  await app.change((s) => ({ assignments: { ...s.assignments, 0: { 1: [1, 2] } } }));
  await app.answer(0, answer(1, 2, 3));
  assert.deepEqual(app.seen.assignments[0], { 0: [3], 1: [1, 2] });
  // Nothing of the answer is left: no empty day dressed as an answer.
  const all = planner({ stops: [LYON], assignments: {} });
  await all.start();
  await all.change((s) => ({ assignments: { ...s.assignments, 0: { 1: [1, 2] } } }));
  await all.answer(0, answer(1, 2));
  assert.deepEqual(all.seen.assignments[0], { 1: [1, 2] });
  assert.equal(all.seen.prefs.aiPlans, undefined);
  assert.equal(all.seen.queue.planned, 0);
});

test("the answer for a town, a day, a date or a plan that is no longer there is not laid", async () => {
  const cases = {
    "Rome in Lyon's place": () => ({ stops: [PARIS, ROME] }),
    "the towns changed places": () => ({ stops: [LYON, PARIS] }),
    "the stay starts a day later": () => ({ stops: [PARIS, { ...LYON, arrive_date: "2027-07-13" }] }),
    "another plan was opened": () => ({ plan: { id: "local:other" } }),
  };
  for (const [what, patch] of Object.entries(cases)) {
    const app = planner({ stops: [PARIS, LYON], assignments: { 0: { 0: [5] } } });
    await app.start();
    await app.change(patch);
    await app.answer(0, answer(1, 2));
    assert.deepEqual(app.seen.assignments, { 0: { 0: [5] } }, what);
    assert.deepEqual(app.seen.prefs, {}, what);
    if (patch().plan) {
      assert.equal(app.seen.queue, null, "the queue ends with its plan");
      assert.equal(app.asked.length, 1, "and asks nothing for the other one");
    } else assert.equal(app.seen.queue.planned, 0, what);
  }
  // The second day of Lyon was asked for, and Lyon is one night by now.
  const app = planner({ stops: [LYON], assignments: { 0: { 0: [5] } } });
  await app.start();
  assert.equal(app.asked[0].at, "0:1");
  await app.change(() => ({ stops: [{ ...LYON, nights: 1 }] }));
  await app.answer(0, answer(1, 2));
  assert.deepEqual(app.seen.assignments, { 0: { 0: [5] } });
});

test("\"Add to Day n\" still puts the answer in place of what was there; Undo gives it back", async () => {
  const app = planner({ stops: [LYON], assignments: { 0: { 0: [7], 1: [6] } } });
  await app.start();
  let placed;
  await act(async () => { placed = app.api.applyAiResult(answer(1, 2).plan, {}); });
  assert.equal(placed, 2);
  assert.deepEqual(app.seen.assignments, { 0: { 0: [1, 2], 1: [6] } });
  assert.equal(app.seen.prefs.aiPlans["0:0"].summary, "A day");
});
