// D10, D13 (owner 2026-12-24): the sweep that asks the most useful question first, its caps, its stop rule
// and its daily accuracy number, on a real SQLite with a fake source. Nothing here touches the network.
// Run: node --test tests/fareSweepValue.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../workers/flight-sweep/src/index.mjs";
import { CFG, askLater, draw, holds, kindOf, mayAsk, leadWeights, mergeQueue, passengersAt, picksOf, questions, settle, spend, takeJobs } from "../workers/flight-sweep/src/queue.mjs";
import { addCheck, addDrift, healthReport, interval } from "../workers/flight-sweep/src/accuracy.mjs";
import { stillShown, valueMinute, writeHealth, HEALTH_KEY } from "../workers/flight-sweep/src/value.mjs";
import { afterAnswer, gapFor, isStopped } from "../workers/shared/stopRule.mjs";
import { askAll, aviasalesCache } from "../workers/shared/fareSource.mjs";
import { priceHistory } from "../workers/shared/flightSearch.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOON = Date.parse("2027-01-12T12:00:00Z");
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(read("../workers/flight-sweep/schema.sql"));
  const prepare = (sql) => {
    let args = [];
    const run = (m) => db.prepare(sql)[m](...args);
    const s = {
      bind: (...a) => { args = a; return s; },
      first: async (col) => { const r = run("get"); return r == null ? null : col ? r[col] : r; },
      all: async () => ({ results: run("all") }),
      run: async () => run("run"),
      exec: () => run("run"),
    };
    return s;
  };
  return { db, DB: { prepare, batch: async (list) => list.forEach((s) => s.exec()) } };
}
const ROUTES = {
  routes: { BRU: { BCN: 4095, NCL: 4095 }, LUX: { FAO: 4095 } }, airports: {}, rank: ["BRUBCN"],
};
const LIST = [["BRU", "BCN", 4095], ["BRU", "NCL", 4095], ["LUX", "FAO", 4095]];
const routes = { data: ROUTES, list: LIST, dormant: new Set() };
const env = (DB, more = {}) => ({ DB, SWEEP_PLAN: "value", INGEST_TOKEN: "t", DATA: { files: {}, async put(k, v) { this.files[k] = JSON.parse(v); }, get: async () => ({ json: async () => ROUTES }) }, ...more });
const stateOf = (db) => Object.fromEntries(db.prepare("SELECT k, v FROM state").all().map((r) => [r.k, JSON.parse(r.v)]));
const write = (DB) => (j, r, at) => [DB.prepare(`INSERT OR REPLACE INTO fares (origin, dest, date, price, flight_no, checked) VALUES (?, ?, ?, ?, ?, ?)`)
  .bind(j.o, j.d, j.date, r.flights[0]?.price ?? null, r.flights.length ? "SN1" : "NONE", at)];

/** A source that follows a script; it keeps every question it got, with the clock. */
function fake(answer = () => ({ ok: true, flights: [{ price: 100, airline: "SN", stops: 0 }] })) {
  const t = { now: NOON };
  const seen = [];
  return {
    seen, t,
    source: { id: "fake", measures: true, async ask(j) { t.now += 500; seen.push({ ...j, at: t.now }); return answer(j, seen.length, t); } },
    timing: { clock: () => t.now, sleep: async (ms) => { t.now += ms; }, random: () => 0.5 },
  };
}
async function minutes(DB, f, from, n, every = MIN) {
  for (let i = 0; i < n; i++) {
    f.t.now = Math.max(f.t.now, from + i * every);
    await valueMinute(env(DB), from + i * every, routes, write(DB), { source: f.source, ...f.timing });
  }
}

test("the kinds follow each other without a hole and a fare holds less the older it is", () => {
  for (let l = 1; l <= 314; l++) assert.ok(kindOf(l), `day ${l}`);
  assert.equal(kindOf(0), null);
  assert.equal(kindOf(315), null);
  for (const k of CFG.kinds.list) {
    let last = 1;
    for (let a = 0; a <= 40; a++) { const h = holds(k, a); assert.ok(h <= last && h > 0, `${k.id} at ${a}`); last = h; }
    assert.ok(k.again_days < k.show_days);
  }
  assert.ok(Math.abs(CFG.demand.lead.reduce((s, [, , w]) => s + w, 0) - 1) < 1e-9);
});

test("busy routes weigh more and passengers fall with the rank", () => {
  let last = Infinity;
  for (const r of [0, 1, 50, 399, 400, 999, 1999, 2000, null]) { const p = passengersAt(r); assert.ok(p <= last); last = p; }
  assert.equal(passengersAt(null), CFG.demand.unranked_passengers);
});

test("the list: the busy route first, a young fare is left alone, an older one is worth more", () => {
  const at = (l, ageDays) => ({ dest: "BCN", date: iso(NOON + l * DAY), price: 90, flight_no: "SN1", checked: (NOON - ageDays * DAY) / 1000 });
  // Every day from 31 to 60 was asked yesterday, but for one of 5 days ago and one that is past its limit.
  const rows = [];
  for (let l = 31; l <= 60; l++) rows.push(at(l, l === 41 ? 5 : l === 48 ? 20 : 1));
  const cfg = { ...CFG, per_route: 314 };
  const q = questions("BRU", [["BCN", 4095, 5], ["NCL", 4095, 0.5]], rows, { now: NOON, held: 1e9, max: 5000, cfg });
  const val = Object.fromEntries(q);
  assert.equal(val[`BRUBCN${iso(NOON + 40 * DAY)}`], undefined); // younger than again_days
  const [mid, old] = [41, 48].map((l) => val[`BRUBCN${iso(NOON + l * DAY)}`]); // the same weekday
  assert.ok(old > mid && mid > 0, `${old} ${mid}`);
  assert.equal(q[0][0].slice(0, 6), "BRUBCN");
  // A month the route does not fly is not asked.
  assert.equal(questions("BRU", [["BCN", 0, 5]], [], { now: NOON }).length, 0);
});

test("a weekday that never has a flight is asked after the others", () => {
  const rows = [];
  for (let l = 32; l <= 60; l++) rows.push({ dest: "BCN", date: iso(NOON + l * DAY), price: new Date(NOON + l * DAY).getUTCDay() === 2 ? null : 80, flight_no: "NONE", checked: (NOON - 20 * DAY) / 1000 });
  const val = Object.fromEntries(questions("BRU", [["BCN", 4095, 1]], rows, { now: NOON, held: 1e9, nones: 1e9 }));
  const of = (dow) => Object.entries(val).filter(([k]) => { const d = new Date(k.slice(6)); return d.getUTCDay() === dow && k.slice(6) >= iso(NOON + 32 * DAY) && k.slice(6) <= iso(NOON + 60 * DAY); }).map(([, v]) => v / CFG.demand.weekday[dow]);
  assert.ok(Math.max(...of(2)) < 0.6 * Math.min(...of(3)));
});

test("a question counts the days around it: the next pick stands where nothing is near", () => {
  const n = 41;
  const all = (v) => new Float64Array(n).fill(v);
  const near = Array.from({ length: n }, () => [1, 0.5, 0.5, 0.5, 0.5]);
  const fresh = { wants: all(1), right: all(0), dist: new Uint8Array(n).fill(99), may: all(1), near };
  const picks = picksOf(fresh, 4).map(([l]) => l).sort((a, b) => a - b);
  for (let i = 1; i < picks.length; i++) assert.ok(picks[i] - picks[i - 1] >= 9, picks.join());
  // Worth: the day itself and half of each of the eight around it. A held fair one takes its own days off.
  assert.equal(picksOf({ wants: all(1), right: all(0), dist: new Uint8Array(n).fill(99), may: all(1), near }, 1)[0][1], 5);
  // Days not to be asked are served by a neighbour, never picked.
  const may = all(0); may[20] = 1;
  assert.deepEqual(picksOf({ wants: all(1), right: all(0), dist: new Uint8Array(n).fill(99), may, near }, 9).map(([l]) => l), [20]);
});

test("the neighbour days in the config are the app's, and every day ahead has a share", () => {
  const spread = JSON.parse(read("../config/pricing.json")).rules["flights.nearest_day_spread"].value;
  for (const k of CFG.kinds.list) {
    assert.equal(k.near.length, spread + 1, k.id);
    assert.equal(k.near[0], 1);
    for (let i = 1; i < k.near.length; i++) assert.ok(k.near[i] <= k.near[i - 1], k.id);
  }
  const w = leadWeights();
  assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(Math.min(...w.slice(1)) >= CFG.demand.every_day / 314 - 1e-12);
});

test("every route and month gets a fare, also the smallest beside the busiest", () => {
  // The busiest route there is beside 24 of the smallest, 40 days, the plan's 1.9 searches a route and day.
  const [most, least] = [0, null].map((rank) => ((1 - CFG.demand.everyone) * passengersAt(rank)) / CFG.demand.mean_passengers + CFG.demand.everyone);
  const w = Array.from({ length: 25 }, (_, i) => [`A${String(i).padStart(2, "0")}`, 4095, i ? least : most]);
  const rows = new Map();
  let now = NOON;
  for (let t = 0; t < 40; t++, now += DAY) {
    for (const [k, r] of rows) if (r.date <= iso(now)) rows.delete(k);
    for (const [key] of questions("BRU", w, [...rows.values()], { now, held: 1e9, nones: 1e9 }).slice(0, 47)) {
      rows.set(key, { dest: key.slice(3, 6), date: key.slice(6), price: 90, flight_no: "SN1", checked: now / 1000 });
    }
  }
  const shown = [...rows.values()].filter((r) => stillShown(r, now));
  for (const [d] of w) {
    const months = new Set(shown.filter((r) => r.dest === d).map((r) => r.date.slice(0, 7)));
    assert.ok(months.size >= 10, `${d} ${[...months].sort().join()}`);
  }
});

test("one airport's questions replace its old ones and past days fall out", () => {
  const q = mergeQueue([["BRUBCN2027-02-01", 5], ["LUXFAO2027-02-01", 4]], "BRU", [["BRUNCL2027-02-01", 6]]);
  assert.deepEqual(q.map(([k]) => k), ["BRUNCL2027-02-01", "LUXFAO2027-02-01"]);
  const { jobs, rest } = takeJobs([["BRUNCL2027-01-12", 9], ...q], 1, NOON);
  assert.deepEqual(jobs.map((j) => j.d), ["NCL"]);
  assert.equal(rest.length, 1);
});

test("a question that fails waits longer each time, an answer clears it", () => {
  const job = [{ o: "BRU", d: "NCL", date: "2027-04-17" }];
  let tried = {};
  const waits = [];
  let now = NOON;
  for (let i = 0; i < 5; i++) {
    tried = askLater(tried, job, now);
    waits.push((tried["BRUNCL2027-04-17"][0] - now / MIN) / 1440);
    now = tried["BRUNCL2027-04-17"][0] * MIN;
  }
  assert.deepEqual(waits, [1, 2, 4, 7, 7]);
  assert.deepEqual(settle(tried, ["BRUNCL2027-04-17"]), {});
});

test("the daily number cannot be passed and starts again at midnight UTC", () => {
  const cap = CFG.budget.worker.per_day;
  const spent = spend(null, "worker", cap - 3, NOON);
  assert.equal(mayAsk(spent, "worker", 14, NOON), 3);
  assert.equal(mayAsk(spend(spent, "worker", 3, NOON), "worker", 14, NOON), 0);
  assert.equal(mayAsk(spent, "worker", 14, NOON + DAY), 14);
});

test("the plan stays 20% under what was planned before, for each source", () => {
  assert.ok(CFG.budget.worker.per_day <= 0.8 * 25503);
  assert.ok(CFG.budget.box.per_day <= 0.8 * 10260);
  // A minute holds its searches at the slowest gap, so the pace is under today's 25 a minute.
  assert.ok(CFG.budget.worker.per_minute * (CFG.budget.worker.gap_ms[1] / 1000 + 0.6) <= 52);
  assert.ok(CFG.budget.box.gap_ms[0] >= 4000);
});

test("a whole day: the cap holds, nothing is asked twice inside its age limit, one at a time", async () => {
  const { db, DB } = d1();
  const f = fake();
  await minutes(DB, f, NOON, 200);
  assert.ok(f.seen.length > 500);
  const last = {};
  for (const j of f.seen) {
    const k = j.o + j.d + j.date;
    if (last[k] && !j.sample) assert.fail(`${k} asked twice`);
    last[k] = j.at;
  }
  for (let i = 1; i < f.seen.length; i++) assert.ok(f.seen[i].at - f.seen[i - 1].at >= CFG.budget.worker.gap_ms[0]);
  const s = stateOf(db);
  assert.equal(s["spent:worker"].worker, f.seen.length);
  assert.ok(s["spent:worker"].worker <= CFG.budget.worker.per_day);
  assert.deepEqual(s.tried, {});
});

test("no search at night; the list is still weighed, for the box", async () => {
  const { db, DB } = d1();
  const f = fake();
  await minutes(DB, f, Date.parse("2027-01-12T23:10:00Z"), 5);
  assert.equal(f.seen.length, 0);
  assert.ok(stateOf(db).queue.length > 100);
});

test("a source that blocks: an hour, then a day, then two; the held fares stay and nothing is stored", async () => {
  const { db, DB } = d1();
  await minutes(DB, fake(), NOON, 4);
  const before = db.prepare("SELECT * FROM fares ORDER BY origin, dest, date").all();
  assert.ok(before.length > 20);
  const f = fake(() => ({ ok: false, blocked: true, reason: "http429" }));
  f.t.now = NOON + 10 * MIN;
  await minutes(DB, f, NOON + 10 * MIN, 3 * 360, 4 * MIN);
  // 22:10 to 04:59 is night. Refused at 12:10; an hour later again: one day; the day after again: two days.
  assert.equal(f.seen.length, 3);
  const gaps = f.seen.slice(1).map((j, i) => (j.at - f.seen[i].at) / HOUR);
  assert.ok(gaps[0] >= 1 && gaps[0] < 1.1, `first ${gaps[0]}`);
  assert.ok(gaps[1] >= 24 && gaps[1] < 24.2, `second ${gaps[1]}`);
  const s = stateOf(db)["stop:worker"];
  assert.ok(s.until - f.seen[2].at >= 2 * DAY - 1000);
  assert.equal(s.reason, "http429");
  assert.deepEqual(db.prepare("SELECT * FROM fares ORDER BY origin, dest, date").all(), before);
});

test("odd and empty pages are never a price or a none, and slow the sweep down", async () => {
  const { db, DB } = d1();
  const f = fake(() => ({ ok: false, blocked: false, reason: "empty-unproven" }));
  await minutes(DB, f, NOON, 3);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM fares").get().n, 0);
  const s = stateOf(db);
  assert.equal(s["stop:worker"].slow, CFG.stop.slow_max);
  assert.ok(Object.keys(s.tried).length >= f.seen.length);
  assert.ok(f.seen.length < 3 * CFG.budget.worker.per_minute);
});

test("the stop rule: slow answers double the gap, calm halves it, a month without refusal forgets", () => {
  const c = CFG.stop;
  let s = afterAnswer(null, { ok: true, ms: c.slow_ms + 1 }, 0, c);
  assert.equal(s.slow, 2);
  assert.equal(gapFor(s, [1000, 2000], 0), 2000);
  for (let i = 0; i < c.calm_after; i++) s = afterAnswer(s, { ok: true, ms: 500 }, 0, c);
  assert.equal(s.slow, 1);
  let now = 0;
  const days = [];
  for (let i = 0; i < 6; i++) { s = afterAnswer(s, { ok: false, blocked: true }, now, c); assert.ok(isStopped(s, now + 1)); days.push((s.until - now) / DAY); now = s.until + MIN; }
  assert.deepEqual(days.map((d) => +d.toFixed(2)), [0.04, 1, 2, 4, 7, 7]);
  now += c.forget_days * DAY + DAY;
  s = afterAnswer(s, { ok: false, blocked: true }, now, c);
  assert.equal((s.until - now) / HOUR, c.first_hours);
});

test("askAll never asks again after a refusal and passes the refusal on", async () => {
  const f = fake((j, n) => (n === 3 ? { ok: false, blocked: true, reason: "captcha" } : { ok: true, flights: [] }));
  const got = [];
  const out = await askAll([1, 2, 3, 4, 5].map((n) => ({ o: "BRU", d: "NCL", date: `2027-03-0${n}` })), { source: f.source, rule: CFG.stop, gap: [1, 2], onAnswer: (j) => got.push(j.date), ...f.timing });
  assert.equal(f.seen.length, 3);
  assert.equal(got.length, 2);
  assert.equal(out.stop.reason, "captcha");
});

test("the sample: even over the held fares, the same all day, counted by kind with its interval", async () => {
  const hits = Array.from({ length: 20000 }, (_, i) => draw(`k${i}2027-01-12`)).filter((x) => x < 0.05).length;
  assert.ok(hits > 850 && hits < 1150, `${hits}`);
  const { db, DB } = d1();
  // A small table: every held fare is in the sample.
  for (let l = 31; l <= 60; l++) db.prepare("INSERT INTO fares (origin, dest, date, price, flight_no, checked) VALUES ('BRU', 'BCN', ?, ?, 'SN1', ?)").run(iso(NOON + l * DAY), l % 2 ? 100 : 60, (NOON - 3 * DAY) / 1000);
  db.prepare("INSERT INTO fares (origin, dest, date, price, flight_no, checked) VALUES ('BRU', 'NCL', ?, NULL, 'NONE', ?)").run(iso(NOON + 40 * DAY), (NOON - 3 * DAY) / 1000);
  const past = [[0, 100], [1, 101], [3, 97], [7, 60], [14, 50]];
  const f = fake((j) => ({ ok: true, flights: [{ price: 100, airline: "SN", stops: 0 }], ...(j.sample ? { past } : {}) }));
  await minutes(DB, f, NOON, 6);
  const s = stateOf(db);
  assert.deepEqual(s.checks["2027-01-12"]["31-60"], [30, 15, 15]);
  assert.deepEqual(s.checks["2027-01-12"].none, [1, 0, 0]);
  assert.deepEqual(s.drift["31-60"][3], [31, 31]);
  assert.deepEqual(s.drift["31-60"][7], [31, 0]);
  const e = env(DB);
  const r = await writeHealth(e, NOON + 10 * MIN);
  assert.equal(e.DATA.files[HEALTH_KEY].fares.n, 30);
  assert.equal(r.fares.right, 0.5);
  assert.ok(r.fares.low < 0.5 && r.fares.high > 0.5);
  assert.equal(r.noFlight.right, 0);
  assert.equal(r.cap.worker, CFG.budget.worker.per_day);
  assert.ok(r.alarm.some((a) => /no flight/.test(a)));
});

test("the alarm: bad fares and a stopped source, silent when all is well", () => {
  let log = {};
  for (let i = 0; i < 100; i++) log = addCheck(log, { date: "2027-02-20", held: 100, found: i < 40 ? 105 : 160, at: NOON });
  assert.match(healthReport(log, { now: NOON }).alarm.join(), /only 40%/);
  assert.match(healthReport({}, { now: NOON, stops: { box: { until: NOON + DAY, reason: "http429" } } }).alarm.join(), /box is stopped/);
  assert.deepEqual(healthReport({}, { now: NOON }).alarm, []);
  // Older than the window does not count, older than keep_days is dropped.
  assert.equal(healthReport(log, { now: NOON + 8 * DAY }).fares.n, 0);
  assert.equal(Object.keys(addCheck(log, { date: "2027-05-20", held: 1, found: 1, at: NOON + 40 * DAY })).length, 1);
  const [lo, hi] = interval(43, 71);
  assert.ok(lo > 0.48 && lo < 0.5 && hi > 0.7 && hi < 0.72);
  assert.deepEqual(addDrift({}, { ahead: 400, past: [], price: 10 }), {});
});

test("a fare past its kind's limit is not published", () => {
  const row = (l, age) => ({ date: iso(NOON + l * DAY), price: 80, checked: (NOON - age * DAY) / 1000 });
  assert.equal(stillShown(row(5, 2), NOON), true);
  assert.equal(stillShown(row(5, 6), NOON), false);
  assert.equal(stillShown(row(200, 20), NOON), true);
  assert.equal(stillShown(row(200, 33), NOON), false);
  assert.equal(stillShown({ ...row(20, 1), price: null, flight_no: null }, NOON), false);
});

test("the box takes from the same list, up to its own number, and hands its answers in", async () => {
  const { db, DB } = d1();
  await minutes(DB, fake(), Date.now() - (Date.now() % DAY) + 23 * HOUR, 3); // night: weighed, not asked
  const e = env(DB);
  const call = (path, init = {}) => worker.fetch(new Request(`https://x${path}`, { ...init, headers: { authorization: "Bearer t" } }), e);
  assert.equal((await worker.fetch(new Request("https://x/next"), e)).status, 401);
  const a = await (await call("/next?n=5")).json();
  const b = await (await call("/next?n=5")).json();
  assert.equal(a.plan, "value");
  const keys = [...a.jobs, ...b.jobs].map((j) => j.o + j.d + j.date);
  assert.equal(new Set(keys).size, 10);
  const j = a.jobs[0];
  const res = await call("/ingest", { method: "POST", body: JSON.stringify({
    rows: [{ ...j, price: 77, airline: "SN" }], answered: [{ key: keys[0], sample: [70, 1], price: 77, past: [[1, 70]] }], stop: { until: 5, slow: 2, reason: "http429" },
  }) });
  assert.equal((await res.json()).stored, 1);
  const s = stateOf(db);
  assert.equal(s.tried[keys[0]], undefined);
  assert.ok(s.tried[keys[1]]);
  assert.equal(s["spent:box"].box, 10);
  assert.equal(s["stop:box"].slow, 2);
  // At its number the box gets nothing more today.
  DB.prepare("UPDATE state SET v = ? WHERE k = 'spent:box'").bind(JSON.stringify(spend(null, "box", CFG.budget.box.per_day, Date.now()))).exec();
  assert.deepEqual((await (await call("/next?n=5")).json()).jobs, []);
  // Not switched on: the box keeps its own cycle. The stop switch: nothing at all.
  const off = await worker.fetch(new Request("https://x/next", { headers: { authorization: "Bearer t" } }), env(DB, { SWEEP_PLAN: "minutes" }));
  assert.deepEqual(await off.json(), { plan: "minutes" });
  const stop = await worker.fetch(new Request("https://x/next", { headers: { authorization: "Bearer t" } }), env(DB, { LADDER_STOP_GOOGLE_FLIGHTS: "1" }));
  assert.deepEqual((await stop.json()).jobs, []);
});

test("a cache of somebody else's fares points and is never stored", async () => {
  const { db, DB } = d1();
  const src = aviasalesCache("tok", async () => new Response(JSON.stringify({ data: [{ price: 41, airline: "FR", transfers: 0 }] })));
  const f = fake();
  await valueMinute(env(DB), NOON, routes, write(DB), { source: src, ...f.timing });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM fares").get().n, 0);
  assert.deepEqual((await aviasalesCache("").ask({})).reason, "no-token");
  assert.equal((await aviasalesCache("t", async () => new Response("", { status: 429 })).ask({ o: "A", d: "B", date: "x" })).blocked, true);
  assert.equal((await aviasalesCache("t", async () => new Response('{"data":[]}')).ask({ o: "A", d: "B", date: "x" })).reason, "not-in-cache");
});

test("the price history on Google's page, as days ago", () => {
  const data = [];
  data[5] = []; data[5][10] = [[[NOON - 3 * DAY, 80], [NOON - DAY, 90.4], [NOON, 95], [null, null]]];
  assert.deepEqual(priceHistory(data, NOON), [[3, 80], [1, 90], [0, 95]]);
  assert.deepEqual(priceHistory(null, NOON), []);
});
