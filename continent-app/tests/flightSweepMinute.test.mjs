// l9 (ROADMAP D10): one whole sweep minute against a real SQLite, with Google played by saved pages.
// Run: node --test tests/flightSweepMinute.test.mjs (continent-app/)
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { sweepMinute } from "../workers/flight-sweep/src/index.mjs";
import { jobsForMinute } from "../workers/flight-sweep/src/plan.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

/** The part of D1 the sweep uses, on SQLite. */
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

const ROUTES = { routes: { BRU: { NCL: 4095 } }, airports: {} };
const env = (DB) => ({ DB, DATA: { get: async () => ({ json: async () => ROUTES }) } });
/** The first minute from now with a near turn of the one route. */
function turn() {
  for (let m = Math.floor(Date.now() / 60000) + 1; ; m += 1) {
    const jobs = jobsForMinute([["BRU", "NCL", 4095]], {}, m * 60000);
    if (jobs.length) return { now: m * 60000, jobs };
  }
}

const real = { fetch: globalThis.fetch, setTimeout: globalThis.setTimeout };
let body = "";
let status = 200;
before(() => {
  globalThis.fetch = async () => Object.defineProperty(new Response(body, { status }), "url", { value: "https://www.google.com/travel/flights" });
  // The polite gap after a search is not what is tested.
  globalThis.setTimeout = (fn, ms, ...a) => real.setTimeout(fn, ms < 1000 ? 0 : ms, ...a);
});
after(() => Object.assign(globalThis, real));

const seed = (db, jobs) => {
  for (const j of jobs) db.prepare("INSERT INTO fares (origin, dest, date, price, airline, checked) VALUES (?, ?, ?, 87, 'SN', 1)").run(j.o, j.d, j.date);
};
const held = (db) => db.prepare("SELECT price, checked FROM fares").all();

test("a page that failed leaves a held fare alone and is no reason to put the route to sleep", async () => {
  const { db, DB } = d1();
  const { now, jobs } = turn();
  seed(db, jobs);
  body = read("./fixtures/gflights-failed-BRU-NCL-2027-04-17.txt");
  const got = await sweepMinute(env(DB), now);
  assert.equal(got.failed, jobs.length);
  assert.ok(held(db).every((r) => r.price === 87 && r.checked === 1));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM misses").get().n, 0);
});

test("the first refusal ends the minute, keeps the fares, pauses the sweep and owes the rest", async () => {
  const { db, DB } = d1();
  const { now, jobs } = turn();
  seed(db, jobs);
  status = 429;
  const got = await sweepMinute(env(DB), now);
  status = 200;
  assert.equal(got.blocked, 1);
  assert.ok(held(db).every((r) => r.price === 87));
  const state = Object.fromEntries(db.prepare("SELECT k, v FROM state").all().map((r) => [r.k, r.v]));
  assert.ok(Number(state.pause_until) > now);
  assert.deepEqual(JSON.parse(state.owed), [[now / 60000, now / 60000, 0]]);
});
