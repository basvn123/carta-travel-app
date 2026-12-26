// D10 (2026-12-25): known empties and weeks 27 to 45 inside the Worker's own searches.
// Run: node --test tests/lateWeeks.test.mjs (continent-app/)
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { d1 } from "./helpers/d1.mjs";
import worker, { sweepMinute } from "../workers/flight-sweep/src/index.mjs";
import { flattenRoutes, jobsForMinute, slotsAt, FAR_WEEKS, LATE_WEEKS, MINUTE_CAP } from "../workers/flight-sweep/src/plan.mjs";
import {
  lateFill, leftOut, saveUp, teaches, weekdayNo, DAY_BUDGET, DAY_STOP, LATE_DAY_CAP, LATE_TURN_DAYS,
} from "../workers/flight-sweep/src/late.mjs";
import { Q } from "../workers/flight-sweep/src/queries.mjs";
import * as flights from "../functions/api/flights.js";
import { fareRow, keepFound, lessonRow, wakeRow } from "../workers/shared/keepFare.mjs";

const DAY = 86400000;
const TEN = Math.floor(Date.now() / DAY) * DAY + DAY + 10 * 3600000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const GOOD = read("./fixtures/gflights-BRU-BCN-2026-11-18.txt");
const EMPTY = read("./fixtures/gflights-none-CRA-CRL-2027-07-11.txt");
const real = { fetch: globalThis.fetch, setTimeout: globalThis.setTimeout };
let body = GOOD;
before(() => {
  globalThis.fetch = async () => Object.defineProperty(new Response(body), "url", { value: "https://www.google.com/travel/flights" });
  globalThis.setTimeout = (fn, ms, ...a) => real.setTimeout(fn, ms < 15000 ? 0 : ms, ...a);
});
after(() => Object.assign(globalThis, real));

const CODES = "AMS ATH BCN BER BGY BHX BIO BLQ BRU BUD CDG CPH".split(" ");
const ROUTES = { routes: Object.fromEntries(CODES.map((o) => [o, Object.fromEntries(CODES.filter((d) => d !== o).map((d) => [d, 4095]))])), airports: {}, rank: ["BRUBCN", "AMSATH"] };
const env = (DB, more) => ({ DB, DATA: { get: async () => ({ json: async () => ROUTES }) }, SWEEP_STOP: "runs", ...more });
const stateOf = (db) => Object.fromEntries(db.prepare("SELECT k, v FROM state").all().map((r) => [r.k, r.v]));
const job = (date, tier = "near") => ({ o: "BRU", d: "BCN", date, tier });

test("a weekday known as empty is asked on one of its dates in four, each date always the same", () => {
  const days = Array.from({ length: 280 }, (_, i) => iso(TEN + i * DAY)).filter((d) => weekdayNo(d) % 7 === 2);
  const known = new Map([["BRUBCN", (1 << 2) | (1 << 9)]]);
  const asked = days.filter((d) => !leftOut(job(d), known, TEN));
  assert.equal(asked.length, days.length / 4);
  assert.deepEqual(days.filter((d) => !leftOut(job(d), known, TEN + 5 * DAY)), asked);
  assert.ok(days.every((d) => !leftOut(job(d), new Map(), TEN) && !leftOut({ ...job(d), d: "MAD" }, known, TEN) && !leftOut(job(d, "find"), known, TEN)));
  // Known in winter only: the summer dates are all asked.
  assert.ok(days.filter((d) => weekdayNo(d) > 6).every((d) => !leftOut(job(d), new Map([["BRUBCN", 1 << 2]]), TEN)));
});

test("of a busy route's days past 60 one in three is left out, never one before", () => {
  const out = (from, to, tier) => Array.from({ length: to - from + 1 }, (_, i) => leftOut(job(iso(TEN + (from + i) * DAY), tier), new Map(), TEN));
  assert.equal(out(1, 60, "dense").filter(Boolean).length, 0);
  assert.equal(out(61, 102, "dense").filter((x) => x === "thin").length, 14);
  assert.equal(out(61, 102, "far").filter(Boolean).length, 0);
});

test("only a normal page teaches", () => {
  const flights = [{ price: 1 }];
  assert.deepEqual([
    { ok: true, flights, normal: true }, { ok: true, flights: [], none: {}, normal: true }, { ok: false, reason: "empty-unproven", normal: true },
    { ok: false, reason: "empty-unproven", normal: false }, { ok: false, reason: "unfinished", normal: true }, { ok: false, reason: "timeout" }, { ok: false, blocked: true, reason: "http429", normal: false }, undefined,
  ].map(teaches), [1, 0, 0, null, null, null, null, null]);
});

test("three empty answers make a weekday known, one fare ends it at once, and a route that is often empty needs one", async () => {
  const { db, DB } = d1();
  const learn = async () => { await DB.batch([DB.prepare(Q.forgetKnown), DB.prepare(Q.learnKnown)]); return Object.fromEntries(db.prepare(Q.known).all().map((r) => [r.k, r.days])); };
  const teach = (date, fare, o = "BRU") => lessonRow(DB, { ...job(date), o }, fare).run();
  await teach("2027-01-05", 0); await teach("2027-01-12", 0);
  assert.deepEqual(await learn(), {});
  await teach("2027-01-19", 0);
  assert.deepEqual(await learn(), { BRUBCN: 1 << 2 });
  await wakeRow(DB, job("2027-02-02")).run();
  assert.equal(db.prepare(Q.known).all()[0].days, 0, "from the next minute on");
  await teach("2027-02-02", 1);
  assert.deepEqual(await learn(), {}, "and it stays off the list the next day");
  // AMS: four weekdays asked twice or less, all empty: 5 of 5, so each asked weekday is known.
  for (const d of ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]) await teach(d, 0, "AMS");
  assert.deepEqual(await learn(), { AMSBCN: 0b111110 });
  await teach("2027-07-05", 1, "AMS"); await teach("2027-07-06", 1, "AMS");
  assert.deepEqual(await learn(), { AMSBCN: 0b111110 }, "a summer flight says nothing about winter");
});

test("an old fare fades: a weekday empty for a year is known again", async () => {
  const { db, DB } = d1();
  await lessonRow(DB, job("2027-01-05"), 1).run();
  for (let i = 0; i < 40; i += 1) await lessonRow(DB, job("2027-01-05"), 0).run();
  await DB.batch([DB.prepare(Q.learnKnown)]);
  assert.equal(db.prepare(Q.known).all()[0]?.days, 1 << 2);
});

test("what the plan leaves under the budget is saved, also for a pause, for a week at most", () => {
  const share = DAY_BUDGET / 1020;
  const t = TEN / 60000;
  let s = null;
  for (let i = 0; i < 20000; i += 1) s = { ...saveUp(s, t, t - 1, 20), credit: 0 };
  assert.ok(Math.abs(s.left - (share - 20)) < 0.1);
  assert.ok(Math.abs(saveUp(s, t, t - 1, 20).credit - (share - 20)) < 1e-9);
  assert.ok(Math.abs(saveUp(s, t, t - 61, 20).credit - 61 * (share - 20)) < 1, "an hour missed");
  assert.ok(saveUp(s, t, t - 40 * 1440, 20).credit <= 7 * 1020 * (share - 20) + 1);
  assert.ok(saveUp({ credit: 2, left: 0 }, t, t - 1, 41).credit < 0, "a busy minute is paid back");
});

test("the late fill: busiest first, every week once, never over the minute, the credit or the day", () => {
  const list = flattenRoutes(ROUTES.routes);
  const order = [40, 3, 7];
  const none = () => null;
  const all = [];
  let s = { credit: 1e9, at: 0, since: TEN };
  for (let i = 0; i < 20; i += 1) {
    const f = lateFill(list, order, s, TEN, 28, 1000, none);
    assert.ok(f.jobs.length <= MINUTE_CAP - 28);
    all.push(...f.jobs); s = { ...s, at: f.at };
  }
  assert.equal(all.length, 3 * LATE_WEEKS, "each once, then it waits for its next turn");
  assert.deepEqual([...new Set(all.map((x) => x.job.o + x.job.d))], order.map((r) => list[r][0] + list[r][1]));
  const ahead = all.slice(0, LATE_WEEKS).map((x) => Math.floor((Date.parse(x.job.date) - Math.floor(TEN / DAY) * DAY) / DAY / 7) - 2);
  assert.deepEqual(ahead, Array.from({ length: LATE_WEEKS }, (_, w) => FAR_WEEKS + w));
  const n = (credit, used, today) => lateFill(list, order, { credit, at: 0, since: TEN }, TEN, used, today, none).jobs.length;
  assert.deepEqual([n(3.9, 0, 0), n(-1, 0, 0), n(99, 36, 0), n(99, 41, 0), n(99, 0, LATE_DAY_CAP - 2), n(99, 0, LATE_DAY_CAP + 5)], [3, 0, 2, 0, 2, 0]);
  const again = lateFill(list, order, { credit: 5, at: 3 * LATE_WEEKS, since: TEN - LATE_TURN_DAYS * DAY }, TEN, 0, 0, none);
  assert.deepEqual([again.jobs[0].at, again.since], [0, TEN]);
  assert.equal(lateFill(list, order, { credit: 5, at: 0, since: TEN }, TEN, 0, 0, () => "empty").jobs.length, 0);
});

test("switched off the Worker asks exactly its plan, and still learns", async () => {
  const { db, DB } = d1();
  const list = flattenRoutes(ROUTES.routes);
  body = EMPTY;
  let asked = 0; let planned = 0;
  for (let i = 0; i < 40; i += 1) { const t = TEN + i * 60000; asked += (await sweepMinute(env(DB), t)).jobs; planned += jobsForMinute(list, {}, t, new Set(), new Set([list.findIndex(([o, d]) => o + d === "BRUBCN"), list.findIndex(([o, d]) => o + d === "AMSATH")])).length; }
  assert.equal(asked, planned);
  assert.equal(db.prepare("SELECT SUM(asked) AS n FROM weekdays").get().n, planned);
  assert.equal(stateOf(db).late, undefined);
  assert.equal(JSON.parse(stateOf(db).day).n, planned);
});

test("switched on it fills the minute with weeks 27 to 45, goes on where it stopped, and a cut minute loses nothing", async () => {
  const { db, DB } = d1();
  body = GOOD;
  const e = env(DB, { SWEEP_LATE: "on" });
  const late = () => db.prepare("SELECT origin || dest || date AS k FROM fares WHERE date > ?").all(iso(TEN + 184 * DAY)).map((r) => r.k);
  for (let i = 0; i < 6; i += 1) await sweepMinute(e, TEN + i * 60000);
  const held = late();
  assert.ok(held.length > 30 && held.length <= 6 * MINUTE_CAP, `${held.length} late fares`);
  assert.ok(held.every((k) => k.startsWith("BRUBCN") || k.startsWith("AMSATH") || held.length > 2 * LATE_WEEKS));
  assert.equal(JSON.parse(stateOf(db).owed).length, 0);
  // The seventh minute is refused after three searches of the late fill.
  db.prepare("UPDATE state SET v = json_set(v, '$.credit', 30, '$.at', 4) WHERE k = 'late'").run();
  const before7 = JSON.parse(stateOf(db).late); const t = TEN + 6 * 60000;
  const same = globalThis.fetch; let n = 0; const own = jobsForMinute(flattenRoutes(ROUTES.routes), {}, t, new Set()).length;
  globalThis.fetch = async (...a) => (n++ < own + 3 ? same(...a) : Object.defineProperty(new Response("", { status: 429 }), "url", { value: "https://www.google.com/" }));
  try { await sweepMinute(e, t); } finally { globalThis.fetch = same; }
  const after7 = JSON.parse(stateOf(db).late);
  assert.ok(Number(stateOf(db).pause_until) > t);
  const { late: shown, today } = await (await worker.fetch(new Request("https://x/status"), e)).json();
  assert.deepEqual([shown.at, shown.knownTested, today.date], [after7.at, null, iso(TEN)]);
  assert.ok(after7.at > before7.at && after7.at <= before7.at + 12, `${before7.at} to ${after7.at}`);
});

test("the live setting is off, and what known empties got wrong is counted while it is on", async () => {
  assert.match(read("../workers/flight-sweep/wrangler.toml"), /^SWEEP_LATE = "off"\r?$/m);
  const { db, DB } = d1();
  const e = env(DB, { SWEEP_LATE: "on" });
  // Every weekday of every route is known as empty: a minute asks one date in four, and each finds a flight.
  for (const [o, d] of flattenRoutes(ROUTES.routes)) db.prepare("INSERT INTO known (k, days) VALUES (?, ?)").run(o + d, 2 ** 14 - 1);
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?)").run(JSON.stringify({ date: iso(TEN), n: 0 }));
  body = GOOD;
  let asked = 0;
  for (let i = 0; i < 10; i += 1) asked += (await sweepMinute(e, TEN + i * 60000)).jobs;
  const t = JSON.parse(stateOf(db).known_tested);
  assert.ok(t.asked > 0 && t.asked <= asked && t.flew === t.asked, JSON.stringify(t));
  body = EMPTY;
  db.prepare("UPDATE known SET days = ?").run(2 ** 14 - 1);
  for (let i = 10; i < 90; i += 1) await sweepMinute(e, TEN + i * 60000);
  const u = JSON.parse(stateOf(db).known_tested);
  assert.ok(u.asked > t.asked && u.flew === t.flew);
});

test("a known empty that is asked and found empty stays known, and an owed minute leaves out the same dates", async () => {
  const { db, DB } = d1();
  const e = env(DB, { SWEEP_LATE: "on" });
  for (const [o, d] of flattenRoutes(ROUTES.routes)) db.prepare("INSERT INTO known (k, days) VALUES (?, ?)").run(o + d, 2 ** 14 - 1);
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?), ('swept_to', ?), ('late', ?)").run(JSON.stringify({ date: iso(TEN), n: 0 }), String(TEN / 60000 - 290), JSON.stringify({ credit: -500, at: 0, since: TEN }));
  body = EMPTY;
  const asked = [];
  const same = globalThis.fetch;
  globalThis.fetch = async (url) => { const q = Buffer.from(new URL(String(url?.url || url)).searchParams.get("tfs"), "base64").toString("latin1"); const [o, d] = q.match(/[A-Z]{3}/g); asked.push({ o, d, date: /\d{4}-\d\d-\d\d/.exec(q)[0], tier: "far" }); return same(url); };
  try { for (let i = 0; i < 60; i += 1) await sweepMinute(e, TEN + i * 60000); } finally { globalThis.fetch = same; }
  const known = new Map(db.prepare(Q.known).all().map((r) => [r.k, r.days]));
  assert.ok(asked.length > 10 && asked.every((j) => leftOut(j, known, TEN) !== "empty"), `${asked.length} asked`);
  assert.ok([...known.values()].every((x) => x === 2 ** 14 - 1));
});

test("a day has an end, whatever the fault", async () => {
  const { db, DB } = d1();
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?)").run(JSON.stringify({ date: iso(TEN), n: DAY_STOP }));
  assert.deepEqual(await sweepMinute(env(DB), TEN), { full: true });
  assert.ok((await sweepMinute(env(DB), TEN + DAY)).jobs >= 0, "and the next day begins again");
});

test("without the two new tables the fares still come in", async () => {
  const { db, DB } = d1();
  db.exec("DROP TABLE known; DROP TABLE weekdays");
  body = GOOD;
  for (let i = 0; i < 5; i += 1) await sweepMinute(env(DB, { SWEEP_LATE: "on" }), TEN + i * 60000);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM fares WHERE price IS NOT NULL").get().n > 20);
});

test("a traveller's own search puts its fare into the sweep and wakes the weekday, on a followed route only", async () => {
  const { db, DB } = d1();
  const best = { price: 61, airline: "SN", flightNo: "SN1", dep: "10:00", arr: "12:00", stops: 0 };
  await fareRow(DB, { ...job("2027-01-20"), flightNo: "NONE" }, 1).run();
  db.prepare("INSERT INTO known (k, days) VALUES ('BRUBCN', ?)").run((1 << 2) | (1 << 4));
  await keepFound(DB, job("2027-01-19"), best, TEN);
  await keepFound(DB, { o: "XXX", d: "BCN", date: "2027-01-19" }, best, TEN);
  assert.deepEqual(db.prepare("SELECT origin, price, checked FROM fares WHERE date = '2027-01-19'").all().map((r) => ({ ...r })), [{ origin: "BRU", price: 61, checked: Math.floor(TEN / 1000) }]);
  assert.equal(db.prepare(Q.known).all()[0].days, 1 << 4);
});

test("/api/flights hands what it found to the sweep, and never fails over it", async () => {
  const date = iso(TEN + 40 * DAY);
  const ask = async (SWEEP_DB) => {
    const later = [];
    globalThis.caches = { default: { match: async () => null, put: async () => {} } };
    try {
      const res = await flights.onRequestGet({ request: new Request(`https://x/api/flights?o=BRU&d=BCN&date=${date}`), env: { SWEEP_DB }, waitUntil: (p) => later.push(p) });
      await Promise.all(later);
      return res.status === 200 ? (await res.json()).flights : res.status;
    } finally { delete globalThis.caches; }
  };
  const { db, DB } = d1();
  await fareRow(DB, { ...job(date), flightNo: "NONE" }, 1).run();
  db.prepare("INSERT INTO known (k, days) VALUES ('BRUBCN', ?)").run(1 << weekdayNo(date));
  body = EMPTY;
  await ask(DB);
  assert.equal(db.prepare(Q.known).all()[0].days, 1 << weekdayNo(date), "an empty answer changes nothing");
  body = GOOD;
  const [best] = await ask(DB);
  assert.deepEqual({ ...db.prepare("SELECT price, flight_no, stops FROM fares").get() }, { price: best.price, flight_no: best.flightNo, stops: best.stops });
  assert.equal(db.prepare(Q.known).all()[0].days, 0);
  assert.ok((await ask(undefined)).length, "no binding");
  assert.ok((await ask({ prepare: () => { throw new Error("down"); } })).length, "a broken database");
});
