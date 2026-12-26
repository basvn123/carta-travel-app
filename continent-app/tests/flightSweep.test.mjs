// T514: the sweep's job planner and the file it publishes.
// Run: npm test (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  flattenRoutes, jobsForMinute, nextPause, routesInMinute, routesForMinute, slotsAt, SLOTS_PER_DAY, NIGHT_UTC, NEAR_CYCLE, FAR_CYCLE, FIND_CYCLE, NEAR_DAYS, FAR_WEEKS, km,
  PAUSE_BASE_MS, PAUSE_MAX_MS, lateJobsForMinute, lateJobsForRoute, lateFillOrder, LATE_CYCLE, LATE_WEEKS, farJobsInWindow,
  denseRoutes, farDays, farTurn, boxRoutes, boxJobsForMinute, DENSE_ROUTES, DENSE_NEAR, DENSE_UNTIL, FAST_UNTIL, SLOW_AFTER,
  SLOW_CYCLE, BOX_DENSE_ROUTES, countsAsMiss, oweMinutes, owedJobs, settleOwed, MINUTE_CAP, OWED_DAYS, DORMANT_AFTER, isoDay,
} from "../workers/flight-sweep/src/plan.mjs";
import { buildFile, buildIndex, nextBatch, priceOk, routeMoves, tierOf, NONE_FLIGHT } from "../workers/flight-sweep/src/publish.mjs";
import { ingestFound, ingestRows, tokenOk, MAX_ROWS } from "../workers/flight-sweep/src/ingest.mjs";
import { airportCountries, gapPairs } from "../workers/late-sweep/gaps.mjs";

const ALL_YEAR = 4095;
const routes = {
  BRU: { BCN: ALL_YEAR, LIS: ALL_YEAR, FAO: 0b000001111000 }, // FAO: April to July only
  BCN: { BRU: ALL_YEAR },
  LIS: { BRU: ALL_YEAR },
};
const airports = { BRU: [50.9, 4.48], CRL: [50.46, 4.45], BCN: [41.3, 2.08], LIS: [38.77, -9.13], FAO: [37.01, -7.97] };
const NOW = Date.UTC(2026, 9, 21, 12, 0); // 21 October 2026, noon

test("routes flatten sorted, discovered routes join as all-year", () => {
  const list = flattenRoutes(routes, [["BRU", "FAO"], ["CRL", "LIS"]]);
  assert.deepEqual(list.map(([o, d]) => o + d), ["BCNBRU", "BRUBCN", "BRUFAO", "BRULIS", "LISBRU", "CRLLIS"]);
  assert.equal(list.at(-1)[2], ALL_YEAR);
});

test("over a near cycle every route gets its near days once (T780)", () => {
  const list = flattenRoutes(routes);
  const near = new Map();
  for (let m = 0; m < NEAR_CYCLE; m++) {
    for (const j of jobsForMinute(list, {}, NOW + m * 60000)) {
      if (j.tier === "near") near.set(j.o + j.d, (near.get(j.o + j.d) || 0) + 1);
    }
  }
  assert.equal(near.get("BRUBCN"), NEAR_DAYS.length);
  assert.equal(near.get("LISBRU"), NEAR_DAYS.length);
  // FAO flies April to July: nothing to search in late October.
  assert.equal(near.get("BRUFAO"), undefined);
});

test("over two far cycles every route gets its far weeks to day 104 twice and the weeks after once (D10)", () => {
  const list = flattenRoutes(routes);
  const DAY = 86400000;
  const near = [];
  const slow = [];
  for (let m = 0; m < SLOW_CYCLE; m++) {
    const at = NOW + m * 60000;
    for (const j of jobsForMinute(list, {}, at)) {
      if (j.tier !== "far" || j.o + j.d !== "BRUBCN") continue;
      const ahead = (Date.parse(j.date) - Math.floor(at / DAY) * DAY) / DAY;
      (ahead <= FAST_UNTIL ? near : slow).push(ahead);
    }
  }
  // Weeks 3 to 26: about 13 weeks to day 104 on both turns, the other 11 once.
  assert.equal(near.length + 2 * slow.length, 2 * FAR_WEEKS);
  assert.ok(slow.length >= 10 && slow.length <= 12, `${slow.length} slow weeks`);
  assert.ok([...near, ...slow].every((k) => k >= 14 && k < 14 + 7 * FAR_WEEKS));
  const days = [];
  for (let m = 0; m < FAR_CYCLE; m++) {
    for (const j of jobsForMinute(list, {}, NOW + m * 60000)) {
      if (j.tier === "far" && j.o + j.d === "BRUBCN") days.push(j.date);
    }
  }
  assert.ok(days.every((d) => d >= "2026-11-04" && d <= "2027-04-30"));
  // FAO's far days fall only in its April to July season.
  const fao = [];
  for (let m = 0; m < FAR_CYCLE; m++) {
    for (const j of jobsForMinute(list, {}, NOW + m * 60000)) if (j.o + j.d === "BRUFAO") fao.push(j.date);
  }
  assert.ok(fao.length > 0 && fao.every((d) => ["04", "05", "06", "07"].includes(d.slice(5, 7))));
});

test("dormant routes are left to the find tier", () => {
  const list = flattenRoutes(routes);
  const dormant = new Set(["BRUBCN"]);
  let near = 0;
  let found = 0;
  for (let m = 0; m < FIND_CYCLE; m += 1) {
    for (const j of jobsForMinute(list, airports, NOW + m * 60000, dormant)) {
      if (j.o + j.d !== "BRUBCN") continue;
      if (j.tier === "find") found++; else near++;
    }
  }
  assert.equal(near, 0);
  assert.equal(found, 1);
});

test("the find tier skips pairs closer than 150 km and known routes", () => {
  const list = flattenRoutes(routes);
  const finds = [];
  for (let m = 0; m < FIND_CYCLE; m++) {
    for (const j of jobsForMinute(list, airports, NOW + m * 60000)) if (j.tier === "find") finds.push(j.o + j.d);
  }
  assert.ok(km(airports.BRU, airports.CRL) < 150);
  assert.ok(!finds.includes("BRUCRL") && !finds.includes("CRLBRU"));
  assert.ok(!finds.includes("BRUBCN"));
  // Faro to Lisbon is about 220 km: far enough to look for a flight.
  assert.ok(finds.includes("CRLBCN") && finds.includes("FAOLIS"));
});

test("the published file keeps the cheapest flight per day and marks empty days", () => {
  const rows = [
    { dest: "BCN", date: "2026-11-18", price: 87, airline: "VY", dep: "21:55", arr: "23:59", stops: 0, checked: 1792616400 },
    { dest: "BCN", date: "2026-11-20", price: null, flight_no: NONE_FLIGHT, airline: null, dep: null, arr: null, stops: null, checked: 1792616400 },
    { dest: "BCN", date: "2026-11-21", price: null, flight_no: null, airline: null, dep: null, arr: null, stops: null, checked: 1792616400 },
  ];
  const back = [
    { origin: "BCN", date: "2026-11-25", price: 64, airline: "FR", dep: "06:30", arr: "08:40", stops: 0, checked: 1792616400 },
  ];
  const file = buildFile("BRU", rows, "2026-10-21T21:07:00Z", back);
  assert.equal(file.v, 1);
  assert.equal(file.from, "BRU");
  assert.deepEqual(file.to.BCN["2026-11-18"], [87, "VY", "21:55", "23:59", 0, 29876940, "f"]);
  assert.deepEqual(file.none, { to: { BCN: { "2026-11-20": [29876940, "f"] } }, back: {} }, "a proven none, and nothing for the unproven day");
  assert.deepEqual(Object.keys(file.to.BCN), ["2026-11-18"], "an old reader never meets a day without a price");
  assert.deepEqual(file.back.BCN["2026-11-25"], [64, "FR", "06:30", "08:40", 0, 29876940, "f"]);
});

test("the index names every airline and says which have a logo", () => {
  const idx = buildIndex({ BRU: 40 }, [
    { code: "VY", name: "Vueling", logo: 1 },
    { code: "FR", name: "Ryanair", logo: 0 },
  ], "2026-10-21T21:07:00Z");
  assert.deepEqual(Object.keys(idx.airlines), ["FR", "VY"]);
  assert.deepEqual(idx.airlines.VY, { name: "Vueling", logo: true });
  assert.equal(idx.airlines.FR.logo, false);
  assert.equal(idx.origins.BRU, 40);
});

// T645: the publish gate leaves out implausible prices and reports big moves.
test("priceOk: zero, negative and above the distance ceiling are out", () => {
  assert.equal(priceOk(0, 500), false);
  assert.equal(priceOk(-5, 500), false);
  assert.equal(priceOk(87, 1300), true);
  assert.equal(priceOk(8700, 1300), false);           // cents read as euros
  assert.equal(priceOk(1200, null), true);
  assert.equal(priceOk(2000, null), false);
});

test("buildFile leaves rejected days out and counts them", () => {
  const airports = { BRU: [50.9, 4.48], BCN: [41.3, 2.08] };
  const stats = {};
  const file = buildFile("BRU", [
    { dest: "BCN", date: "2026-11-18", price: 87, airline: "VY", dep: "21:55", arr: "23:59", stops: 0, checked: 1 },
    { dest: "BCN", date: "2026-11-19", price: 8700, airline: "VY", dep: "21:55", arr: "23:59", stops: 0, checked: 1 },
    { dest: "BCN", date: "2026-11-20", price: null, checked: 1 }, // stored before the proof existed
  ], "2026-10-23T20:00:00Z", [], airports, stats);
  assert.deepEqual(Object.keys(file.to.BCN), ["2026-11-18"]);
  assert.deepEqual(file.none, { to: {}, back: {} });
  assert.equal(stats.rejected, 1);
});

test("routeMoves reports a route median that moved over 40%", () => {
  const f = (p) => ({ to: { BCN: { a: [p], b: [p + 2] }, LIS: { a: [60] } } });
  assert.deepEqual(routeMoves(f(50), f(52)), []);
  assert.deepEqual(routeMoves(f(50), f(150)).map((m) => m.dest), ["BCN"]);
});

// T739: publish works through a queue so one run stays under 1,000 calls.
test("nextBatch starts a queue, carries the rest and keeps its start time", () => {
  const codes = Array.from({ length: 150 }, (_, i) => `A${String(i).padStart(3, "0")}`);
  const first = nextBatch(null, [...codes, "A000"], 1000, 60);
  assert.equal(first.batch.length, 60);
  assert.equal(first.rest.length, 90);
  assert.equal(first.started, 1000);
  const second = nextBatch({ queue: first.rest, started: first.started }, ["NEW"], 2000, 60);
  assert.equal(second.batch[0], "A060");
  assert.equal(second.started, 1000);           // the queue's start, not this run's
  const last = nextBatch({ queue: second.rest, started: 1000 }, [], 3000, 60);
  assert.equal(last.rest.length, 0);
  assert.equal(nextBatch({ queue: [], started: 1 }, ["X"], 4000).started, 4000);
});

test("a refusal pauses an hour, a refusal soon after doubles it, up to a day (T780)", () => {
  const H = 3600000;
  assert.deepEqual(nextPause(NOW), { until: NOW + PAUSE_BASE_MS, level: 0 });
  // Blocked again 10 minutes after the last pause ended: two hours.
  assert.deepEqual(nextPause(NOW, NOW - 10 * 60000, 0), { until: NOW + 2 * H, level: 1 });
  assert.equal(nextPause(NOW, NOW - 60000, 9).until, NOW + PAUSE_MAX_MS);
  // Quiet for 3 hours since the last pause: back to one hour.
  assert.deepEqual(nextPause(NOW, NOW - 3 * H, 4), { until: NOW + H, level: 0 });
});

test("the near cycle stays inside the app's near fare age (T780)", () => {
  const age = JSON.parse(readFileSync(new URL("../config/pricing.json", import.meta.url)))
    .rules["flights.max_age_days"].value;
  assert.ok(NEAR_CYCLE * 60000 < age.near * 86400000);
  assert.ok(FAR_CYCLE * 60000 < age.far * 86400000);
});

test("each route has exactly one minute a cycle, spread evenly when there are fewer routes (T780)", () => {
  for (const [cycle, n] of [[10, 25], [20, 7], [20160, 10094]]) {
    const seen = new Array(n).fill(0);
    let most = 0;
    for (let m = 0; m < cycle; m++) {
      const rs = routesInMinute(m, cycle, n);
      most = Math.max(most, rs.length);
      rs.forEach((r) => seen[r]++);
    }
    assert.ok(seen.every((c) => c === 1), `cycle ${cycle}, ${n} routes`);
    assert.ok(most <= Math.ceil(n / cycle), `cycle ${cycle}: at most ${Math.ceil(n / cycle)} a minute`);
  }
});

test("the late tier picks up where the far tier stops, after week 26, each route once in 4 weeks (T798)", () => {
  const list = flattenRoutes(routes);
  const DAY = 86400000;
  const aheadOf = (j, at) => (Date.parse(j.date) - Math.floor(at / DAY) * DAY) / DAY;
  let farMost = 0;
  let lateLeast = Infinity;
  const lateDays = new Map();
  for (let m = 0; m < LATE_CYCLE; m++) {
    const at = NOW + m * 60000;
    if (m < FAR_CYCLE) {
      for (const j of jobsForMinute(list, airports, at)) if (j.tier === "far") farMost = Math.max(farMost, aheadOf(j, at));
    }
    for (const j of lateJobsForMinute(list, at)) {
      const key = j.o + j.d;
      lateDays.set(key, (lateDays.get(key) || 0) + 1);
      const ahead = aheadOf(j, at);
      lateLeast = Math.min(lateLeast, ahead);
      assert.ok(ahead < 14 + 7 * (FAR_WEEKS + LATE_WEEKS), `${j.date} is ${ahead} days out`);
    }
  }
  // On any day, the far tier's last date comes before the late tier's first.
  assert.ok(farMost < lateLeast, `far up to ${farMost}, late from ${lateLeast}`);
  assert.equal(lateLeast, 14 + 7 * FAR_WEEKS);
  // All-year routes get every one of their LATE_WEEKS days once; FAO flies April to July only.
  assert.equal(lateDays.get("BRUBCN"), LATE_WEEKS);
  assert.ok(lateDays.get("BRUFAO") > 0 && lateDays.get("BRUFAO") < LATE_WEEKS);
});

test("the far and late tiers cover every week to day 300 and past, under the booking horizon (T805)", () => {
  const list = flattenRoutes(routes);
  const DAY = 86400000;
  const start = Date.UTC(2026, 9, 28, 0, 0);
  const weeks = new Set();
  let last = "";
  let most = 0;
  for (let m = 0; m < LATE_CYCLE; m++) {
    const at = start + m * 60000;
    const jobs = lateJobsForMinute(list, at);
    if (m < SLOW_CYCLE) jobs.push(...jobsForMinute(list, airports, at).filter((j) => j.tier === "far"));
    for (const j of jobs) {
      if (j.o + j.d !== "BRUBCN") continue;
      const ahead = (Date.parse(j.date) - Math.floor(at / DAY) * DAY) / DAY;
      weeks.add(Math.floor((ahead - 14) / 7));
      most = Math.max(most, ahead);
      if (j.date > last) last = j.date;
    }
  }
  // An all-year route: one day in each of weeks 3 to 45, none missing.
  assert.deepEqual([...weeks].sort((a, b) => a - b), Array.from({ length: FAR_WEEKS + LATE_WEEKS }, (_, w) => w));
  assert.ok(most >= 300, `the last date is ${most} days out`);
  assert.ok(most < 330, `${most} days is past Google Flights' booking horizon`);
  // From late October on, the window passes the end of next August.
  assert.ok(last > "2027-08-31", `last date ${last}`);
});

test("the late and slow cycles stay inside the app's late fare age, which starts where the slow far weeks come down to (T798, D10)", () => {
  const age = JSON.parse(readFileSync(new URL("../config/pricing.json", import.meta.url)))
    .rules["flights.max_age_days"].value;
  assert.ok(LATE_CYCLE * 60000 < age.late * 86400000);
  assert.ok(SLOW_CYCLE * 60000 < age.late * 86400000);
  assert.equal(age.late_after_days, SLOW_AFTER);
  // A slow week searched past day 104 is under day 90 only after the 2-week
  // far cycle, which searches to day 104, has had its turn at it.
  assert.ok(FAST_UNTIL - SLOW_AFTER >= FAR_CYCLE / 1440);
});

test("ingest keeps fares that look like fares and drops the rest (T798)", () => {
  const now = Date.UTC(2026, 9, 28, 12);
  const good = { o: "BRU", d: "BCN", date: "2027-06-15", price: 41, airline: "VY", airlineName: "Vueling",
    flightNo: "VY8481", dep: "07:00", arr: "09:05", stops: 0 };
  const { rows, dropped } = ingestRows({ rows: [
    good,
    { o: "BRU", d: "BCN", date: "2027-06-22", price: null, none: true },
    { o: "BRU", d: "BCN", date: "2027-06-23", price: null }, // a box from before the proof
    { ...good, o: "bru" },
    { ...good, d: "BRU" },
    { ...good, date: "2026-10-01" },
    { ...good, date: "2029-01-01" },
    { ...good, price: 41.5 },
    { ...good, price: "41" },
  ] }, now);
  assert.equal(rows.length, 2);
  assert.equal(dropped, 7);
  assert.deepEqual(rows[0], good);
  assert.equal(rows[1].airline, null, "no flight: no airline");
  assert.equal(rows[1].flightNo, NONE_FLIGHT);
  assert.throws(() => ingestRows({}, now));
  assert.throws(() => ingestRows({ rows: new Array(MAX_ROWS + 1).fill(good) }, now));
});

test("ingest needs the exact bearer token (T798)", async () => {
  assert.equal(await tokenOk("Bearer s3cret", "s3cret"), true);
  assert.equal(await tokenOk("Bearer s3cre", "s3cret"), false);
  assert.equal(await tokenOk("s3cret", "s3cret"), false);
  assert.equal(await tokenOk("Bearer ", ""), false, "no secret set: nobody gets in");
  assert.equal(await tokenOk(null, "s3cret"), false);
});

test("the fill takes exactly the routes the late cycle does not reach in its span, and each still gets its turn within a cycle (T819)", () => {
  for (const [n, span] of [[10094, 7 * 1440], [10094, 3 * 1440], [7, 7 * 1440]]) {
    for (const at of [NOW, NOW + 12345 * 60000, NOW + 39000 * 60000]) {
      const fill = new Set(lateFillOrder(n, at, span));
      const cycle = new Set();
      const m0 = Math.floor(at / 60000);
      for (let m = m0; m < m0 + span; m++) for (const r of routesInMinute(m, LATE_CYCLE, n)) cycle.add(r);
      for (let r = 0; r < n; r++) assert.ok(fill.has(r) !== cycle.has(r), `n ${n}: route ${r} in exactly one`);
    }
  }
  // Every route's next turn after the fill window comes within one cycle.
  assert.equal(lateFillOrder(10094, NOW, LATE_CYCLE).length, 0, "a span of a whole cycle leaves nothing to fill");
});

test("a route's late jobs are the ones its minute would give (T819)", () => {
  const list = flattenRoutes(routes);
  for (let m = 0; m < LATE_CYCLE; m++) {
    const rs = routesInMinute(Math.floor(NOW / 60000) + m, LATE_CYCLE, list.length);
    if (!rs.length) continue;
    const at = NOW + m * 60000;
    assert.deepEqual(lateJobsForMinute(list, at), rs.flatMap((r) => lateJobsForRoute(list, r, at)));
  }
});

test("ingest takes found routes alone or beside fares, and drops what is not a pair of codes (T915)", () => {
  assert.deepEqual(ingestFound({ found: [["LHR", "PRG"], ["PRG", "LHR"], ["LHR", "PRG"], ["LHR", "LHR"], ["lhr", "PRG"], "LHRPRG"] }),
    [["LHR", "PRG"], ["PRG", "LHR"]]);
  assert.deepEqual(ingestFound({ rows: [] }), []);
  assert.deepEqual(ingestRows({ found: [["LHR", "PRG"]] }).rows, [], "a found-only body is not a bad body");
  assert.throws(() => ingestFound({ found: "LHRPRG" }));
  assert.throws(() => ingestFound({ found: new Array(MAX_ROWS + 1).fill(["LHR", "PRG"]) }));
});

test("the far fill asks a route for the far tier's own days inside its window (T917)", () => {
  const list = flattenRoutes(routes);
  const from = "2027-01-01";
  const to = "2027-02-28";
  for (let r = 0; r < list.length; r++) {
    // The minute the Worker's far tier runs route r today.
    let m = Math.floor(NOW / 60000);
    while (!routesForMinute(m, FAR_CYCLE, list.length).includes(r)) m++;
    const want = jobsForMinute(list, airports, m * 60000)
      .filter((j) => j.tier === "far" && j.o === list[r][0] && j.d === list[r][1] && j.date >= from && j.date <= to);
    const got = farJobsInWindow(list, r, m * 60000, from, to).map((j) => j.date);
    // D10: the fill takes the Worker's days on this turn and the slow weeks
    // it leaves to the next turn, on the same weekdays.
    assert.ok(want.every((j) => got.includes(j.date)), `route ${r}`);
    assert.equal(new Set(got).size, got.length, `route ${r}: one day a week`);
  }
  const fao = list.findIndex(([o, d]) => o === "BRU" && d === "FAO");
  assert.deepEqual(farJobsInWindow(list, fao, NOW, from, to), [], "FAO flies April to July only");
});

test("the gap search takes pairs between countries that do not report, far enough apart, with no route yet (T915)", () => {
  const csv = [
    "id,ident,type,name,iso_country,iata_code",
    '1,EGLL,large,"London Heathrow, UK",GB,LHR', "2,EGKK,large,Gatwick,GB,LGW", "3,EGPH,large,Edinburgh,GB,EDI",
    '4,LKPR,large,"Prague ""Vaclav Havel""",CZ,PRG', "5,EBBR,large,Brussels,BE,BRU", "6,LGAV,large,Athens,GR,ATH",
  ].join("\n");
  const countries = airportCountries(csv);
  assert.deepEqual(countries, { LHR: "GB", LGW: "GB", EDI: "GB", PRG: "CZ", BRU: "BE", ATH: "GR" });
  const json = {
    reporters: ["be", "el"],
    airports: { LHR: [51.47, -0.45], LGW: [51.15, -0.19], EDI: [55.95, -3.37], PRG: [50.1, 14.26], BRU: [50.9, 4.48], ATH: [37.94, 23.94] },
    routes: { BRU: { LHR: 4095, PRG: 4095 } },
  };
  const list = flattenRoutes(json.routes, [["EDI", "PRG"]]);
  // LHR-LGW is under 150 km; EDI-PRG is a found route already; BRU and ATH report.
  assert.deepEqual(gapPairs(json, countries, list), [["EDI", "LGW"], ["EDI", "LHR"], ["LGW", "PRG"], ["LHR", "PRG"]]);
});

test("a night minute (22:00 to 05:00 UTC) has no slot, a day minute two, and a day always the same count (T1043, N6)", () => {
  const day = Math.floor(NOW / 86400000) * 1440;
  assert.equal(slotsAt(day + 1440) - slotsAt(day), SLOTS_PER_DAY);
  assert.equal(SLOTS_PER_DAY, 2 * 1440 - 2 * (24 - NIGHT_UTC[0] + NIGHT_UTC[1]) * 60);
  assert.equal(slotsAt(day + 3 * 60 + 1) - slotsAt(day + 3 * 60), 0, "03:00 is night");
  assert.equal(slotsAt(day + 23 * 60 + 1) - slotsAt(day + 23 * 60), 0, "23:00 is night");
  assert.equal(slotsAt(day + 22 * 60 + 1) - slotsAt(day + 22 * 60), 0, "22:00 is night");
  assert.equal(slotsAt(day + 5 * 60 + 1) - slotsAt(day + 5 * 60), 2, "05:00 is day");
  assert.equal(slotsAt(day + 12 * 60 + 1) - slotsAt(day + 12 * 60), 2, "noon is day");
  for (let m = day; m < day + 1440; m++) assert.ok(slotsAt(m + 1) >= slotsAt(m));
});

test("over each cycle every route has its turn exactly once, and a night hour searches nothing (T1043, N6)", () => {
  const n = 10285;
  const m0 = Math.floor(NOW / 60000);
  for (const cycle of [NEAR_CYCLE, FAR_CYCLE]) {
    const seen = new Array(n).fill(0);
    for (let m = m0; m < m0 + cycle; m++) for (const r of routesForMinute(m, cycle, n)) seen[r]++;
    assert.ok(seen.every((c) => c === 1), `cycle ${cycle}`);
  }
  const hour = (h) => {
    const start = Math.floor(NOW / 86400000) * 1440 + h * 60;
    let k = 0;
    for (let m = start; m < start + 60; m++) k += routesForMinute(m, NEAR_CYCLE, n).length;
    return k;
  };
  assert.equal(hour(2), 0, "02:00 searches nothing");
  assert.equal(hour(23), 0, "23:00 searches nothing");
  assert.ok(hour(14) > 0, "14:00 searches");
});

// D10: the denser sweep. The numbers of the plan before (2026-11-26, the
// committed data/flights/_routes.json, 10,094 routes): 24,256 searches a day
// besides the find tier, a day minute 40 at most and 23.8 on average.
const BEFORE = { perDay: 24256, minuteMax: 40, minuteMean: 23.8 };
const realRoutes = JSON.parse(readFileSync(new URL("../../data/flights/_routes.json", import.meta.url), "utf8"));

test("the dense tier takes the busiest routes in rank order, skipping dormant and unknown ones, none without a rank (D10)", () => {
  const list = flattenRoutes(routes);
  const at = (k) => list.findIndex(([o, d]) => o + d === k);
  assert.deepEqual([...denseRoutes(list, ["LISBRU", "XXXYYY", "BRUBCN", "BCNBRU"], new Set(["BRUBCN"]), 2)], [at("LISBRU"), at("BCNBRU")]);
  assert.equal(denseRoutes(list, undefined).size, 0);
  assert.ok(realRoutes.rank.length >= 2000, "5,000 from the next monthly route list on");
  assert.ok(realRoutes.rank.every((k) => realRoutes.routes[k.slice(0, 3)]?.[k.slice(3)] !== undefined), "every ranked route is a route");
});

test("a dense route has every day 1 to 14 each near cycle and 15 to 104 each far cycle, and no weekly days there (D10)", () => {
  const list = flattenRoutes(routes);
  const dense = denseRoutes(list, ["BRUBCN"]);
  const DAY = 86400000;
  const seen = { dense: [], near: 0, farLow: 0 };
  for (let m = 0; m < FAR_CYCLE; m++) {
    const at = NOW + m * 60000;
    for (const j of jobsForMinute(list, {}, at, new Set(), dense)) {
      if (j.o + j.d !== "BRUBCN") continue;
      const ahead = (Date.parse(j.date) - Math.floor(at / DAY) * DAY) / DAY;
      if (j.tier === "dense") seen.dense.push([m < NEAR_CYCLE, ahead]);
      if (j.tier === "near") seen.near++;
      if (j.tier === "far" && ahead <= DENSE_UNTIL) seen.farLow++;
    }
  }
  const nearDays = seen.dense.filter(([first, k]) => first && k <= DENSE_NEAR).map(([, k]) => k).sort((a, b) => a - b);
  assert.deepEqual(nearDays, Array.from({ length: DENSE_NEAR }, (_, k) => k + 1));
  const farDaysSeen = seen.dense.filter(([, k]) => k > DENSE_NEAR).map(([, k]) => k).sort((a, b) => a - b);
  assert.deepEqual(farDaysSeen, Array.from({ length: DENSE_UNTIL - DENSE_NEAR }, (_, k) => k + DENSE_NEAR + 1));
  assert.equal(seen.near, 0);
  assert.equal(seen.farLow, 0);
});

test("the denser plan searches no more a day than before and a day minute about as many (D10)", () => {
  const list = flattenRoutes(realRoutes.routes);
  const dense = denseRoutes(list, realRoutes.rank);
  assert.equal(dense.size, DENSE_ROUTES);
  const start = Date.UTC(2026, 10, 26) / 60000;
  let total = 0;
  let most = 0;
  let dayMinutes = 0;
  let dayJobs = 0;
  for (let m = start; m < start + 2 * 1440; m++) {
    const n = jobsForMinute(list, {}, m * 60000, new Set(), dense).length;
    total += n;
    const h = Math.floor((m % 1440) / 60);
    if (h >= 5 && h < 22) { most = Math.max(most, n); dayMinutes++; dayJobs += n; }
    else assert.equal(n, 0, "no search at night");
  }
  assert.ok(total / 2 <= BEFORE.perDay, `${total / 2} a day, was ${BEFORE.perDay}`);
  assert.ok(dayJobs / dayMinutes <= BEFORE.minuteMean, `${(dayJobs / dayMinutes).toFixed(1)} a minute, was ${BEFORE.minuteMean}`);
  // A minute past the Worker's 50 s budget only leaves jobs for the next
  // turn; Google never sees more than one search at a time either way.
  assert.ok(most <= BEFORE.minuteMax + 1, `${most} in the busiest minute, was ${BEFORE.minuteMax}`);
});

test("a far week offset takes every weekday over 14 far turns, and the slow weeks alternate between turns (D10)", () => {
  for (const r of [0, 3, 6]) {
    for (const w of [0, 12, 23]) {
      const days = new Set(Array.from({ length: 14 }, (_, t) => farDays(r, t)[w] % 7));
      assert.equal(days.size, 7, `route ${r}, week ${w}`);
    }
  }
  // The same calendar week: w on turn t is w - 2 on turn t + 1.
  const list = flattenRoutes(routes);
  const r = list.findIndex(([o, d]) => o + d === "BRUBCN");
  let m = Math.floor(NOW / 60000);
  while (!routesForMinute(m, FAR_CYCLE, list.length).includes(r)) m++;
  const t = farTurn(m);
  // Weeks counted from the first turn's day: w on that turn.
  const day0 = Math.floor((m * 60000) / 86400000) * 86400000;
  const calendar = (minute) => new Set(jobsForMinute(list, {}, minute * 60000)
    .filter((j) => j.tier === "far" && j.o + j.d === "BRUBCN")
    .map((j) => Math.floor(((Date.parse(j.date) - day0) / 86400000 - 14) / 7)));
  const a = calendar(m);
  let m2 = m + 1;
  while (!(routesForMinute(m2, FAR_CYCLE, list.length).includes(r) && farTurn(m2) === t + 1)) m2++;
  const b = calendar(m2);
  assert.equal((Math.floor((m2 * 60000) / 86400000) * 86400000 - day0) / 86400000, 14, "the next turn is two weeks on");
  // A week past day 104 on both turns is searched on exactly one of them.
  for (let w = Math.ceil(FAST_UNTIL / 7); w < FAR_WEEKS; w++) assert.equal(Number(a.has(w)) + Number(b.has(w)), 1, `week ${w}`);
});

test("the box takes the routes ranked after the Worker's dense ones, the near days the near tier leaves out, each every 3 days (D10)", () => {
  const list = flattenRoutes(realRoutes.routes);
  const box = boxRoutes(list, realRoutes.rank);
  assert.equal(box.length, BOX_DENSE_ROUTES);
  const dense = denseRoutes(list, realRoutes.rank);
  assert.ok(box.every((r) => !dense.has(r)));
  const DAY = 86400000;
  const per = new Map();
  const start = Math.floor(NOW / 60000);
  for (let m = start; m < start + NEAR_CYCLE; m++) {
    for (const j of boxJobsForMinute(list, box, m * 60000)) {
      const ahead = (Date.parse(j.date) - Math.floor((m * 60000) / DAY) * DAY) / DAY;
      assert.ok(ahead >= 1 && ahead <= DENSE_NEAR && !NEAR_DAYS.includes(ahead), `day ${ahead}`);
      per.set(j.o + j.d, (per.get(j.o + j.d) || 0) + 1);
    }
  }
  const [o, d] = list[box[0]];
  assert.equal(per.get(o + d), DENSE_NEAR - NEAR_DAYS.length);
  // A few seasonal routes have no near day in season.
  assert.ok(per.size <= box.length && per.size >= box.length - 10, `${per.size} routes`);
});

test("the tier of a check is how far ahead the day was then (E4d)", () => {
  const at = Date.UTC(2026, 11, 1) / 1000;
  assert.equal(tierOf("2026-12-10", at), "n");
  assert.equal(tierOf("2027-02-01", at), "f");
  assert.equal(tierOf("2027-06-01", at), "l");
});

test("only a far check can count towards putting a route to sleep (l9)", () => {
  assert.deepEqual(["near", "dense", "box", "find", "far"].map(countsAsMiss), [false, false, false, false, true]);
});

test("a paused stretch is owed, night minutes are not, and too old falls off (l9)", () => {
  const noon = Date.UTC(2026, 11, 10, 12) / 60000;
  assert.deepEqual(oweMinutes([], noon - 1, noon), [], "nothing missed");
  assert.deepEqual(oweMinutes([], 0, noon), [], "the first run owes nothing");
  assert.deepEqual(oweMinutes([], noon - 61, noon), [[noon - 60, noon - 1, 0]]);
  const night = oweMinutes([], noon - 24 * 60, noon);
  assert.deepEqual(night, [[noon - 1439, noon - 14 * 60 - 1, 0], [noon - 7 * 60, noon - 1, 0]], "22:00 to 05:00 left out");
  assert.deepEqual(oweMinutes([[noon - OWED_DAYS * 1440 - 50, noon - OWED_DAYS * 1440 - 10, 0]], noon - 1, noon), []);
});

test("after pauses every far search of the plan is still made, never above the cap, never twice (l9)", () => {
  const list = flattenRoutes(realRoutes.routes);
  const dense = denseRoutes(list, realRoutes.rank);
  const memo = new Map();
  const jobsOf = (m) => {
    if (!memo.has(m)) memo.set(m, jobsForMinute(list, {}, m * 60000, new Set(), dense));
    return memo.get(m);
  };
  const start = Date.UTC(2026, 11, 7, 5) / 60000;
  const day = 17 * 60;
  // Three pauses of an hour, two hours and one hour on the first day: 24% of its minutes.
  const paused = (m) => [[90, 150], [400, 520], [700, 760]].some(([a, b]) => m - start >= a && m - start < b);
  const want = new Map();
  for (let m = start; m < start + day; m++) jobsOf(m).forEach((j) => { if (j.tier === "far") want.set(j.o + j.d + j.date, 0); });
  let spans = [];
  let last = start - 1;
  let most = 0;
  let old = 0;
  for (let m = start; m < start + 3 * 1440; m++) {
    if (paused(m)) continue;
    const own = jobsOf(m);
    spans = oweMinutes(spans, last, m);
    last = m;
    const room = slotsAt(m + 1) > slotsAt(m) ? MINUTE_CAP - own.length : 0;
    const extra = owedJobs(spans, jobsOf, m * 60000, room);
    spans = settleOwed(spans, extra.next);
    if (extra.jobs.length) most = Math.max(most, own.length + extra.jobs.length);
    for (const j of own) if (want.has(j.o + j.d + j.date)) { want.set(j.o + j.d + j.date, want.get(j.o + j.d + j.date) + 1); old += 1; }
    for (const { job } of extra.jobs) if (want.has(job.o + job.d + job.date)) want.set(job.o + job.d + job.date, want.get(job.o + job.d + job.date) + 1);
  }
  const n = [...want.values()];
  assert.ok(old < 0.8 * n.length, "the pauses really cost a fifth of the day before this");
  assert.equal(n.filter((c) => c === 0).length, 0, "nothing of the day is lost");
  assert.equal(n.filter((c) => c > 1).length, 0, "nothing is asked twice");
  assert.ok(most <= MINUTE_CAP);
  assert.deepEqual(spans, []);
});

test("a cut minute goes on where it stopped (l9)", () => {
  const today = Date.UTC(2026, 11, 10, 12);
  const m = today / 60000;
  const jobsOf = () => Array.from({ length: 5 }, (_, i) => ({ o: "BRU", d: "BCN", date: isoDay(today + (30 + i) * 86400000), tier: "far" }));
  const spans = oweMinutes([[m - 3, m - 3, 2]], m - 1, m);
  const a = owedJobs(spans, jobsOf, today, 2);
  assert.deepEqual([a.jobs.map((x) => x.index), a.next], [[2, 3], [m - 3, 4]]);
  const left = settleOwed(spans, a.next);
  assert.deepEqual(left, [[m - 3, m - 3, 4]]);
  assert.deepEqual(settleOwed(left, owedJobs(left, jobsOf, today, 9).next), []);
  assert.deepEqual(settleOwed(left, owedJobs(left, jobsOf, today, 0).next), left, "no room, nothing lost");
});
