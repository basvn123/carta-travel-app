// ROADMAP G4, judgement 1 of the day plans wave: the PDF and the calendar file say the times the
// day screen says. The real export buttons run (useDayExports, dayPdf, dayPlanIcs); only the
// routers, the paper and the download are stand-ins. The screen's side makes the look-ups and the
// dayTimes call DayPlannerTab.jsx makes; the last test holds the tab to that call.
// Run: node --test tests/dayExports.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";

// The paper: what jsPDF would print, as lines.
const PAPER = `
export const clean = (s) => String(s ?? '');
export const fileSlug = clean;
export async function createPdf() {
  const put = (kind) => (...a) => { globalThis.__printed.push([kind, String(a[0])]); };
  const kit = new Proxy({ C: {} }, { get: (o, k) => (k in o ? o[k] : k === 'then' ? undefined : put(k)) });
  return kit;
}`;
const vite = await createServer({
  server: { middlewareMode: true }, appType: "custom", logLevel: "silent", optimizeDeps: { noDiscovery: true },
  plugins: [{
    name: "paper", enforce: "pre",
    resolveId: (id) => (id.endsWith("/pdfKit.js") ? "\0paper" : null),
    load: (id) => (id === "\0paper" ? PAPER : null),
  }],
});
test.after(() => vite.close());
const load = (f) => vite.ssrLoadModule(`/src/${f}`);
const [F, C, S, D, R, W, P, X, T] = await Promise.all([
  load("lib/flags.js"), load("planner/dayClock.js"), load("planner/daySchedule.js"), load("planner/dayDraft.js"), load("lib/dayRoute.js"),
  load("planner/days/dayTripWay.js"), load("lib/runtime_pricing.js"), load("planner/days/useDayExports.js"), load("planner/days/timedDays.js"),
]);
const { default: React } = await import("react");
const { renderToString } = await import("react-dom/server");

// The two public routers: streets of 1.35 times the straight line, roads of 1.45 at 31 km/h.
let router = "up";
globalThis.fetch = async (url) => {
  if (!String(url).includes("routing.openstreetmap.de") || router === "down") return { ok: false };
  const foot = url.includes("routed-foot");
  const pts = /\/v1\/\w+\/([^?]+)/.exec(url)[1].split(";").map((p) => p.split(",").map(Number));
  const legs = pts.slice(1).map((b, i) => {
    const m = P.haversineKm(pts[i][1], pts[i][0], b[1], b[0]) * 1000 * (foot ? 1.35 : 1.45);
    const s = (m / 1000 / (foot ? 5 : 31)) * 3600;
    return { distance: m, duration: s, steps: [{ mode: foot ? "walking" : "driving", distance: m, duration: s, geometry: { coordinates: [pts[i], b] } }] };
  });
  const sum = (k) => legs.reduce((n, l) => n + l[k], 0);
  return { ok: true, json: async () => ({ routes: [{ geometry: { coordinates: pts }, legs, distance: sum("distance"), duration: sum("duration") }], waypoints: pts.map(() => ({ distance: 5 })) }) };
};

const PARIS = { city: "Paris", country: "France", iso2: "FR", lat: 48.8566, lon: 2.3522 };
const REIMS = { city: "Reims", country: "France", iso2: "FR", lat: 49.2583, lon: 4.0317 };
const sources = { destinations: { paris: PARIS, reims: REIMS }, data: null, countryInsights: null };
const east = (km, of = PARIS) => ({ lat: of.lat, lon: of.lon + km / (111.32 * Math.cos((of.lat * Math.PI) / 180)) });
const ADULTS = { groupSize: 2, stepFree: false, smallChild: false };
const START = 570;

/** The day screen: what DayPlannerTab.jsx and useDayTrip.js look up, and the one call the tab makes. */
async function screen({ plan, stop, si = 0, di = 0, items, order = items.map((_, i) => i), prefs = {}, party = ADULTS, visitFactor = 1 }) {
  const anchor = C.stayAnchorFor(plan.stayPoint, stop.dest);
  const rides = Boolean(C.startsWithRide(anchor, items[0]));
  const from = W.dayTripFromOf(plan, stop, sources.destinations);
  const trip = W.dayTripOf(from, stop, sources);
  const view = W.dayTripViewOf(trip, trip && !trip.local && trip.modes ? await W.driveBetween([from, trip.toDest]) : null, stop);
  const tripMode = W.chosenWay(view, prefs.tripModes?.[si]);
  const pins = items.filter((it) => it.lat != null && it.lon != null).map(({ lat, lon }) => ({ lat, lon }));
  const startsAtStart = Boolean(anchor) && !rides;
  const route = pins.length + (startsAtStart ? 1 : 0) < 2 ? null
    : await R.routeDay(pins, { start: anchor, startsAtStart, pace: prefs.dayPace?.[`${si}-${di}`] || prefs.pace || "balanced", ...party });
  const dayPins = prefs.bandPins?.[`${si}:${di}`] || {};
  return C.dayTimes({
    items, dest: stop.dest, stay: plan.stayPoint, party, route,
    road: rides ? await W.driveBetween([anchor, items[0]]) : null,
    mode: W.doorWay(view, tripMode), dayTripMin: W.dayTripMinutes(view, tripMode),
    dwellMin: (it) => D.itemDwell(it, visitFactor), startMin: prefs.dayStartMin ?? START,
    pinOf: (_, k) => dayPins[order[k]] || null,
  });
}

/** The real hook's buttons, as the day planner gets them. */
function buttons({ plan, stops, lists, assignments, prefs = {}, party = ADULTS, visitFactor = 1, ...more }) {
  let api;
  const said = { t: (k) => k, lang: "en" };
  const full = Object.fromEntries(stops.map((s, i) => [s.destination_id, lists[i]]));
  const Probe = () => {
    api = X.useDayExports({
      ...said, plan, stops, stop: stops[0], assignments, prefs, dayParty: party, visitFactor, tripSources: sources,
      // A town nobody opened yet has names and no coordinates until its full list is fetched.
      ensurePois: async () => full,
      itemsForStop: (s, map) => ({ items: map ? map[s.destination_id] : full[s.destination_id].map((x) => ({ ...x, lat: null, lon: null })) }),
      paywall: { require: () => true }, stopCost: () => null, costs: null, assignedItems: [], gmapsShareParts: [],
      setSaveToast: () => {}, setShareState: () => {}, setDaySaveState: () => {}, setStandalonePlans: () => {}, ...more,
    });
    return null;
  };
  renderToString(React.createElement(Probe));
  return api;
}

/** What the browser is handed as a download while `tap` runs. */
async function downloads(tap) {
  const blobs = [];
  const a = { click() {}, remove() {} };
  const was = [URL.createObjectURL, URL.revokeObjectURL];
  globalThis.document = { createElement: () => a, body: { appendChild() {} } };
  globalThis.window = { setTimeout() {} };
  URL.createObjectURL = (b) => { blobs.push(b); return "blob:x"; };
  URL.revokeObjectURL = () => {};
  try { await tap(); } finally { delete globalThis.document; delete globalThis.window; [URL.createObjectURL, URL.revokeObjectURL] = was; }
  return blobs;
}

/** Taps "PDF" and "calendar". Gives what the paper printed and the file holds. */
async function files(day) {
  const api = buttons(day);
  globalThis.__printed = [];
  await api.downloadPdf();
  const [blob] = await downloads(() => api.downloadIcsFile());
  const events = (await blob.text()).replace(/\r\n /g, "").split("BEGIN:VEVENT").slice(1).map((e) => {
    const [, day, h, m] = /DTSTART:(\d{8})T(\d\d)(\d\d)/.exec(e);
    const [, h2, m2] = /DTEND:\d{8}T(\d\d)(\d\d)/.exec(e);
    return { day, lunch: /-lunch@/.test(e), from: Number(h) * 60 + Number(m), to: Number(h2) * 60 + Number(m2) };
  });
  return { printed: globalThis.__printed, events };
}

const stopIn = (dest, id, extra = {}) => ({ destination_id: id, dest, nights: 1, arrive_date: "2027-07-14", ...extra });
const clampMin = (m) => Math.min(m, 23 * 60 + 59);

/** One planned day on the screen, on paper and in the calendar. */
async function sameTimes(day) {
  const { items, plan, stop = stopIn(PARIS, "paris") } = day;
  const s = await screen({ ...day, stop });
  const { printed, events } = await files({ ...day, plan, stops: [stop], lists: [items], assignments: { 0: { 0: items.map((_, i) => i) } } });
  const rows = s.schedule.rows;
  assert.deepEqual(printed.filter(([k]) => k === "moneyRow").map(([, x]) => x), items.map((it, i) => `${S.fmtClockLoose(rows[i].arriveMin)}   ${it.name}`), "the paper");
  assert.ok(printed.some(([, x]) => x === `${S.fmtClockLoose(s.schedule.endMin)}   dayws.dayDone`), "the paper's Day done");
  const visits = events.filter((e) => !e.lunch);
  assert.deepEqual(visits.map((e) => e.from), rows.map((r) => clampMin(r.arriveMin)), "the calendar");
  assert.deepEqual(visits.map((e) => e.to), rows.map((r) => clampMin(r.departMin)), "the calendar's ends");
  assert.deepEqual(events.filter((e) => e.lunch).map((e) => e.from), s.schedule.lunch ? [s.schedule.lunch.startMin] : [], "lunch");
  return { ...s, at: rows.map((r) => S.fmtClock(r.arriveMin)) };
}

const LOUVRE = { name: "Louvre", kind: "Museum", lat: 48.8606, lon: 2.3376 };
const PANTHEON = { name: "Pantheon", kind: "Monument", lat: 48.8462, lon: 2.3464 };
const ZOO = { name: "Paris Zoo", kind: "Landmark", lat: 48.8326, lon: 2.4165 };
const LOST = { name: "Somewhere", kind: "Museum", lat: null, lon: null };
const planAt = (stayPoint) => ({ standalone: true, stayCityId: "paris", stayPoint, label: "x" });
const NEAR = { lat: PARIS.lat, lon: PARIS.lon, shortLabel: "Hotel" };

for (const E8 of ["old", "new"]) {
  const same = (day) => F.withFlags({ E8 }, () => sameTimes(day));

  test(`E8 ${E8}: a ride from the door takes the looked-up drive on all three`, async () => {
    for (const km of [3, 5, 7.5]) {
      const s = await same({ plan: planAt(east(km)), items: [LOUVRE, PANTHEON] });
      const drive = await W.driveBetween([east(km), LOUVRE]);
      assert.equal(s.stayLeg.min, C.rideMinutes("car", drive.km, drive.min), `${km} km`);
    }
  });

  test(`E8 ${E8}: the way the traveller chose is the way that counts, on all three`, async () => {
    const at = {};
    for (const mode of ["car", "bus", "train"]) {
      at[mode] = (await same({ plan: planAt(east(11)), items: [LOUVRE, PANTHEON], prefs: { tripModes: { 0: mode } } })).at[0];
    }
    assert.ok(at.car < at.bus, JSON.stringify(at));
    // Nothing chosen, and a way that does not go there: the one Viantra recommends.
    const none = (await same({ plan: planAt(east(11)), items: [LOUVRE, PANTHEON] })).at[0];
    assert.equal((await same({ plan: planAt(east(11)), items: [LOUVRE, PANTHEON], prefs: { tripModes: { 0: "boat" } } })).at[0], none);
    // Closer than a day trip there is no way to choose: an old choice for this stop does not count.
    assert.equal((await same({ plan: planAt(east(7.5)), items: [LOUVRE], prefs: { tripModes: { 0: "bus" } } })).stayLeg.mode, "car");
  });

  test(`E8 ${E8}: a stop without a place, wherever it stands`, async () => {
    for (const items of [[LOUVRE, LOST, PANTHEON, ZOO], [LOST, LOUVRE, PANTHEON], [LOUVRE, PANTHEON, LOST], [LOST]]) {
      for (const stay of [null, NEAR, east(6)]) await same({ plan: planAt(stay), items });
    }
  });

  test(`E8 ${E8}: how long a visit takes, the parts of the day, who walks and when it starts`, async () => {
    await same({ plan: planAt(null), items: [ZOO, LOUVRE] });
    await same({ plan: planAt(NEAR), items: [ZOO, LOUVRE, PANTHEON], visitFactor: 1.45 });
    const evening = await same({ plan: planAt(NEAR), items: [LOUVRE, PANTHEON], prefs: { bandPins: { "0:0": { 1: "evening" } } } });
    assert.equal(evening.at[1], "17:00");
    await same({ plan: planAt(NEAR), items: [LOUVRE, PANTHEON], prefs: { dayStartMin: 660, dayPace: { "0-0": "relaxed" } } });
    await same({ plan: planAt(NEAR), items: [LOUVRE, PANTHEON, ZOO], prefs: { dayStartMin: 1290 } });
    await same({ plan: planAt(NEAR), items: [LOUVRE, PANTHEON], party: { groupSize: 6, stepFree: true, smallChild: false } });
    await same({ plan: planAt(NEAR), items: [LOUVRE, PANTHEON], party: { groupSize: 3, stepFree: false, smallChild: true } });
  });

  test(`E8 ${E8}: a day trip to another town`, async () => {
    const items = [{ name: "Cathedral", kind: "Cathedral", lat: 49.2539, lon: 4.0341 }, { name: "Palace", kind: "Palace", lat: 49.2531, lon: 4.0347 }];
    const stop = stopIn(REIMS, "reims");
    const at = {};
    for (const mode of [undefined, "car", "bus", "train"]) {
      at[mode] = (await same({ plan: planAt(null), stop, items, prefs: { tripModes: { 0: mode } } })).at[0];
      await same({ plan: planAt(NEAR), stop, items, prefs: { tripModes: { 0: mode } } });
    }
    if (E8 === "new") assert.ok(["car", "bus", "train"].every((m) => at[m] > "10:30") && new Set(Object.values(at)).size > 2, `the ride out is part of the day, by the way chosen: ${JSON.stringify(at)}`);
    else assert.equal(at.car, "09:30");
  });

  test(`E8 ${E8}: the routers are down: the estimate the screen shows, on all three`, async () => {
    router = "down";
    try {
      const off = (p) => ({ ...p, lat: p.lat + 0.0007 }); // points nobody has looked up yet
      const s = await same({ plan: planAt(east(7.6)), items: [off(LOUVRE), off(PANTHEON), off(ZOO)] });
      assert.equal(s.legs[0].checked, false);
    } finally { router = "up"; }
  });

  test(`E8 ${E8}: 150 days made at random`, async () => {
    let seed = 11;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const town = Array.from({ length: 30 }, (_, i) => ({
      name: `${pick(["Zoo", "Old Museum", "Square", "Park", "Church"])} ${i}`, kind: pick(["Museum", "Landmark", "Square", "Church", "Park", ""]),
      lat: rnd() < 0.1 ? null : PARIS.lat + (rnd() - 0.5) * 0.1, lon: PARIS.lon + (rnd() - 0.5) * 0.15,
    }));
    await F.withFlags({ E8 }, async () => {
      for (let k = 0; k < 150; k += 1) {
        const order = [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => Math.floor(rnd() * 30)))];
        const plan = planAt(pick([null, NEAR, east(2 + rnd() * 10), east(8 + rnd() * 4), { lat: 48.1, lon: 2.9 }]));
        const prefs = {
          tripModes: { 0: pick([undefined, "car", "bus", "train"]) }, pace: pick([undefined, "relaxed", "packed"]),
          dayStartMin: pick([undefined, 540, 660]), bandPins: { "0:1": { [order[order.length - 1]]: pick(["afternoon", "evening"]) } },
        };
        const party = { groupSize: pick([1, 2, 6]), stepFree: rnd() < 0.2, smallChild: rnd() < 0.3 };
        const stop = stopIn(PARIS, "paris", { nights: 2 });
        const visitFactor = pick([0.7, 1, 1.45]);
        const s = await screen({ plan, stop, di: 1, items: order.map((i) => town[i]), order, prefs, party, visitFactor });
        const dayOf = await T.timedDays({
          plan, stops: [stop], assignments: { 0: { 1: order } }, itemsForStop: () => ({ items: town }), prefs, party, visitFactor, startMin: prefs.dayStartMin ?? START, sources,
        });
        assert.equal(dayOf(0, 0), null);
        assert.deepEqual(dayOf(0, 1).schedule, s.schedule, `day ${k}`);
        assert.deepEqual([dayOf(0, 1).legs, dayOf(0, 1).stayLeg], [s.legs, s.stayLeg], `day ${k}`);
      }
    });
  });
}

test("the drive, bus and door cases of the judgement give the screen's old numbers", async () => {
  // E8 old, measured on the screen before this fix: 28 minutes of road is 33 from the door.
  const at = (extra) => S.fmtClock(C.dayTimes({ items: [LOUVRE], dest: PARIS, stay: east(7.5), dwellMin: () => 90, startMin: START, ...extra }).schedule.rows[0].arriveMin);
  assert.equal(at({ road: { km: 13, min: 28 } }), "10:03");
  assert.equal(at({ road: { km: 15, min: 30 }, mode: "bus" }), "10:29");
});

test("a router that never answers costs the files its own wait, once", async () => {
  const stop = stopIn(PARIS, "paris", { nights: 3 });
  const never = () => new Promise(() => {});
  const items = [LOUVRE, PANTHEON, ZOO].map((p) => ({ ...p, lat: p.lat + 0.0013 }));
  let asked = 0;
  const dayOf = await T.timedDays({
    plan: planAt(east(7.7)), stops: [stop], assignments: { 0: { 0: [0, 1], 1: [1, 2], 2: [2, 0] } }, itemsForStop: () => ({ items }), prefs: {}, party: ADULTS,
    visitFactor: 1, startMin: START, sources, drive: never, walk: () => { asked += 1; return never(); }, waitMs: 5, walkWaitMs: 5,
  });
  assert.equal(asked, 1);
  assert.equal(dayOf(0, 2).route.checked, false);
  assert.ok(dayOf(0, 2).schedule.rows[1].arriveMin > START);
});

/** Fourteen days of three stops, at points no other test has looked up. */
const longTrip = (off) => {
  const items = Array.from({ length: 42 }, (_, i) => ({ name: `Stop ${i}`, kind: "Museum", lat: PARIS.lat + off + (i % 9) * 0.003, lon: PARIS.lon + Math.floor(i / 9) * 0.004 }));
  return {
    plan: planAt(NEAR), stops: [stopIn(PARIS, "paris", { nights: 14 })], lists: [items],
    assignments: { 0: Object.fromEntries(Array.from({ length: 14 }, (_, d) => [d, [0, 1, 2].map((k) => d * 3 + k)])) },
  };
};
const visitsIn = async (blob) => (await blob.text()).match(/UID:[^\r\n]*-day-\d+-\d+-\d+@/g).length;

test("the waits count once for the whole file, and every stop stays in it", async () => {
  // Time runs 10 times as fast, for the limits and for the slow router alike (at 50 a busy machine failed it).
  const [clock, up] = [globalThis.setTimeout, globalThis.fetch];
  const wait = (ms) => new Promise((done) => { clock(done, ms / 10); });
  globalThis.setTimeout = (f, ms, ...a) => clock(f, ms / 10, ...a);
  try {
    let asked = 0;
    globalThis.fetch = async (url) => { if (url.includes("routed-foot")) asked += 1; await wait(7200); return up(url); };
    const slow = longTrip(0.0101);
    let t0 = performance.now();
    const [file] = await downloads(() => buttons(slow).downloadIcsFile());
    const s = ((performance.now() - t0) * 10) / 1000;
    assert.ok(s < 14, `90% of the limit a day, 14 days: ${s.toFixed(1)} s`);
    assert.equal(await visitsIn(file), 42);
    assert.ok(asked <= 2, `asked for ${asked} walks`);

    // The lists of places never come: the file goes on with what the screen has.
    globalThis.fetch = up;
    t0 = performance.now();
    const [short] = await downloads(() => buttons({ ...longTrip(0.0102), ensurePois: () => new Promise(() => {}) }).downloadIcsFile());
    assert.equal(await visitsIn(short), 42);
    assert.ok(((performance.now() - t0) * 10) / 1000 < 14);
  } finally { [globalThis.setTimeout, globalThis.fetch] = [clock, up]; }
});

test("a list that never comes does not cost another town its own", async () => {
  const clock = globalThis.setTimeout;
  globalThis.setTimeout = (f, ms, ...a) => clock(f, ms / 50, ...a);
  const seen = [];
  const full = { paris: [LOUVRE, PANTHEON] };
  try {
    await downloads(() => buttons({
      plan: planAt(null), stops: [stopIn(PARIS, "paris"), stopIn(REIMS, "reims")], lists: [[], []], assignments: { 0: { 0: [0, 1] }, 1: { 0: [0] } },
      ensurePois: async (ids) => (ids.includes("reims") ? new Promise(() => {}) : full),
      itemsForStop: (s, map) => { seen.push([s.destination_id, Boolean(map?.[s.destination_id])]); return { items: map?.[s.destination_id] || [LOST] }; },
    }).downloadIcsFile());
  } finally { globalThis.setTimeout = clock; }
  assert.deepEqual(seen, [["paris", true], ["reims", false]]);
});

test("a second tap while the file is being made gives no second file, a tap after it does", async () => {
  const day = longTrip(0.0103);
  let broken = false;
  const items = () => { if (broken) throw new Error("no list"); return { items: day.lists[0] }; };
  const api = buttons({ ...day, itemsForStop: items });
  assert.equal((await downloads(() => Promise.all([api.downloadIcsFile(), api.downloadIcsFile()]))).length, 1);
  assert.equal((await downloads(() => api.downloadIcsFile())).length, 1, "a tap after it");
  broken = true;
  await assert.rejects(downloads(() => api.downloadIcsFile()), /no list/);
  broken = false;
  assert.equal((await downloads(() => api.downloadIcsFile())).length, 1, "a tap after it failed");

  const booklets = () => globalThis.__printed.filter(([, x]) => x.endsWith("Stop 0")).length;
  globalThis.__printed = [];
  await Promise.all([api.downloadPdf(), api.downloadPdf()]);
  const one = booklets();
  assert.ok(one > 0);
  await api.downloadPdf();
  assert.equal(booklets(), 2 * one, "two taps at once print what one tap prints");
});

test("a router that refuses is not asked again for every day of the file", async () => {
  const { plan, stops, lists, assignments } = longTrip(0.0104);
  const run = async (walks) => {
    let asked = 0;
    const dayOf = await T.timedDays({
      plan, stops, assignments, itemsForStop: () => ({ items: lists[0] }), prefs: {}, party: ADULTS, visitFactor: 1, startMin: START, sources,
      drive: async () => null, walk: async () => { asked += 1; return { legs: [{ km: null, min: null, status: walks(asked) ? "ok" : "unrouted" }], offPath: [], checked: walks(asked) }; },
    });
    assert.equal(dayOf(0, 13).schedule.rows.length, 3);
    return asked;
  };
  assert.equal(await run(() => false), 3);
  assert.equal(await run((n) => n % 3 === 0), 14, "a day without paths now and then is no refusal");
});

test("a drive is looked up once a session, and one that failed is asked again", async () => {
  let asked = 0;
  const pair = [{ lat: 1, lon: 1 }, { lat: 1.1, lon: 1 }];
  const fail = async () => { asked += 1; return null; };
  assert.equal(await W.driveBetween(pair, fail), null);
  assert.deepEqual(await W.driveBetween(pair, async () => { asked += 1; return { km: 12, min: 20, legs: [] }; }), { km: 12, min: 20 });
  assert.deepEqual(await W.driveBetween(pair, fail), { km: 12, min: 20 });
  assert.equal(asked, 2);
});

test("the day screen asks the same call, with everything the files give it", () => {
  const tab = readFileSync(new URL("../src/planner/DayPlannerTab.jsx", import.meta.url), "utf8");
  const call = /const timed = dayTimes\(\{([\s\S]*?)\n {2}\}\);/.exec(tab)[1];
  for (const arg of [/items: assignedItems/, /dest: stop\?\.dest/, /stay: plan\?\.stayPoint/, /party: dayParty/, /route: routeOk \? dayRoute : null/, /road: stayRideRoad/,
    /mode: doorWay\(dayTripView, tripMode\)/, /dayTripMin: dayTripMinutes\(dayTripView, tripMode\)/, /itemDwell\(it, visitFactor\)/, /startMin:/, /pinOf:/]) assert.match(call, arg);
  assert.match(tab, /const schedule = assignedItems\.length \? timed\.schedule : null;/);
});
