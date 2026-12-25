// ROADMAP G4: while the PDF or the calendar file is made, its own button says it is busy, and no
// longer than that. The real hook runs in React; the paper is a stand-in that waits for the test.
// Run: node --test tests/dayFileBusy.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { createServer } from "vite";

const vite = await createServer({
  server: { middlewareMode: true }, appType: "custom", logLevel: "silent", optimizeDeps: { noDiscovery: true },
  plugins: [{
    name: "paper", enforce: "pre",
    resolveId: (id) => (id.endsWith("/dayPdf.js") ? "\0paper" : null),
    load: (id) => (id === "\0paper" ? "export const downloadDayPdf = () => new Promise((done, fail) => { globalThis.__paper = { done, fail }; });" : null),
  }],
});
test.after(() => vite.close());
const { useDayExports } = await vite.ssrLoadModule("/src/planner/days/useDayExports.js");
const { DayExports } = await vite.ssrLoadModule("/src/planner/DayOverview.jsx");
const { DayShareRows } = await vite.ssrLoadModule("/src/planner/days/DayHead.jsx");
const { tapShareRow } = await vite.ssrLoadModule("/src/planner/days/tapShareRow.js");
const { I18nProvider } = await vite.ssrLoadModule("/src/i18n/index.jsx");
const { renderToString } = await import("react-dom/server");

// Just enough of a page for React to run a component that draws nothing (as in dayAiApply).
const { createRoot } = await import("react-dom/client");
const { act } = React;
globalThis.window = globalThis;
globalThis.HTMLIFrameElement = class {};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const page = { nodeType: 9, addEventListener() {}, removeEventListener() {} };
globalThis.document = page;
const newBox = () => ({ nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: page, addEventListener() {}, removeEventListener() {}, textContent: "" });

const PARIS = { destination_id: "paris", dest: { city: "Paris", country: "France", iso2: "FR", lat: 48.8566, lon: 2.3522 }, nights: 1, arrive_date: "2027-07-14" };

/** The day planner around the hook, opened on a plan; `pass` false is a traveller without the pass. */
async function planner({ pass = true } = {}) {
  const app = {};
  const Tab = () => {
    const [id, setId] = React.useState("one");
    app.open = (next) => act(async () => setId(next));
    app.api = useDayExports({
      t: (k) => k, lang: "en", plan: { id, stayPoint: null }, stops: [PARIS], stop: PARIS, assignments: { 0: { 0: [] } }, prefs: {},
      dayParty: { groupSize: 2 }, visitFactor: 1, tripSources: { destinations: {}, data: null, countryInsights: null },
      ensurePois: async () => ({ paris: [] }), itemsForStop: () => ({ items: [] }), paywall: { require: (gate) => { app.asked = gate; return pass; } },
      stopCost: () => null, costs: null, assignedItems: [], gmapsShareParts: [],
      setSaveToast() {}, setShareState() {}, setDaySaveState() {}, setStandalonePlans() {},
    });
    return null;
  };
  const root = createRoot(newBox());
  await act(async () => { root.render(React.createElement(Tab)); });
  return app;
}
const paperAsked = async () => { for (let i = 0; i < 200 && !globalThis.__paper; i += 1) await act(() => new Promise((r) => { setTimeout(r, 10); })); return globalThis.__paper; };

test("the PDF button is busy from the tap to the file, and only that button", async () => {
  const app = await planner();
  assert.deepEqual(app.api.fileBusy, { pdf: false, ics: false });
  globalThis.__paper = null;
  let made;
  await act(async () => { made = app.api.downloadPdf(); });
  const paper = await paperAsked();
  assert.deepEqual(app.api.fileBusy, { pdf: true, ics: false });
  await app.open("two");
  assert.deepEqual(app.api.fileBusy, { pdf: false, ics: false }, "another plan's file is not being made");
  await app.open("one");
  assert.equal(app.api.fileBusy.pdf, true);
  await act(async () => { paper.done(); await made; });
  assert.deepEqual(app.api.fileBusy, { pdf: false, ics: false });
});

test("a file that fails, or a tap without the pass, leaves no busy button", async () => {
  const app = await planner();
  globalThis.__paper = null;
  let made;
  await act(async () => { made = app.api.downloadPdf(); made.catch(() => {}); });
  (await paperAsked()).fail(new Error("no paper"));
  await act(async () => { await assert.rejects(made, /no paper/); });
  assert.equal(app.api.fileBusy.pdf, false);
  const guest = await planner({ pass: false });
  // At once, not a promise: the Share sheet closes in the tap that opens the pass dialog.
  await act(async () => { assert.equal(guest.api.downloadPdf(), null); });
  assert.equal(guest.asked, "export");
  await act(async () => { assert.equal(guest.api.downloadIcsFile(), null); });
  assert.equal(guest.asked, "exportCal");
  assert.deepEqual(guest.api.fileBusy, { pdf: false, ics: false });
});

test("the busy button keeps its words, says so to a screen reader, and the others stay as they are", () => {
  const html = (busy) => renderToString(React.createElement(I18nProvider, null, React.createElement(DayExports, { onPdf() {}, onShareLink() {}, busy })));
  const [idle, busy] = [html({ pdf: false, ics: false }), html({ pdf: true, ics: false })];
  assert.equal((idle.match(/btn-spinner|aria-busy="true"/g) || []).length, 0);
  assert.equal((busy.match(/btn-spinner/g) || []).length, 1);
  assert.equal((busy.match(/aria-busy="true"/g) || []).length, 1);
  const words = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  assert.equal(words(busy), words(idle));
});

test("the Share sheet waits for a file, closes at once for the rest, and an old tap leaves a new sheet alone", async () => {
  let closed = 0;
  const close = () => { closed += 1; };
  let done;
  const file = new Promise((r) => { done = r; });
  const tap = tapShareRow({ file: true, onClick: () => file }, () => true, close);
  await new Promise((r) => { setTimeout(r, 5); });
  assert.equal(closed, 0, "the file is not there yet");
  done(); await tap;
  assert.equal(closed, 1, "the file is there");

  await tapShareRow({ file: true, onClick: () => file }, () => false, close);
  assert.equal(closed, 1, "that sheet was closed by hand");

  tapShareRow({ file: true, onClick: () => null }, () => true, close);
  assert.equal(closed, 2, "no pass: in the same moment");
  tapShareRow({ onClick: () => new Promise(() => {}) }, () => true, close);
  assert.equal(closed, 3, "a row that makes no file does not wait");
  tapShareRow({ keep: true, onClick: () => null }, () => true, close);
  let tapped = 0;
  tapShareRow({ file: true, busy: true, onClick: () => { tapped += 1; } }, () => true, close);
  assert.deepEqual([closed, tapped], [3, 0], "the link stays open; a busy row does nothing");
});

test("the row of the file being made is the busy one, and the day planner tells the sheet and the block", () => {
  const share = { onLink() {}, onPdf() {}, onIcs() {}, onKml() {} };
  const html = (busy) => renderToString(React.createElement(I18nProvider, null, React.createElement(DayShareRows, { share: { ...share, busy }, dayNumber: 1, onClose() {} })));
  const rows = (h) => h.split(/(?=<button)/).filter((x) => x.includes("dayh-share-"));
  assert.equal(rows(html({ pdf: false, ics: false })).filter((x) => /aria-busy|btn-spinner/.test(x)).length, 0);
  for (const file of ["pdf", "ics"]) {
    const on = rows(html({ [file]: true })).filter((x) => x.includes('aria-busy="true"') && x.includes("btn-spinner"));
    assert.deepEqual(on.map((x) => /dayh-share-(\w+)/.exec(x)[1]), [file]);
  }
  const src = (f) => readFileSync(new URL(`../src/planner/${f}`, import.meta.url), "utf8");
  assert.match(src("DayPlannerTab.jsx"), /onIcs: downloadIcsFile, onKml: downloadKmlFile, busy: fileBusy,/, "the sheet");
  assert.match(src("DayPlannerTab.jsx"), /fileBusy=\{fileBusy\}/, "the block, by way of DayBody");
  assert.match(src("days/DayBody.jsx"), /busy=\{fileBusy\}/, "the block");
});
