// D10 (2026-12-01): D1 bills rows read, so no flight-sweep query may scan the
// whole fares or misses table unless FULL_SCAN_OK says why it is rare. The
// November 2026 invoice charged $28.27 for a missing index on fares.dest.
// SQLite plans the query the same way D1 does (D1 is SQLite).
// Run: npm test (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../workers/flight-sweep/src/index.mjs";
import { Q, FULL_SCAN_OK } from "../workers/flight-sweep/src/queries.mjs";

const dir = new URL("../workers/flight-sweep/", import.meta.url);
const db = new DatabaseSync(":memory:");
db.exec(readFileSync(new URL("schema.sql", dir), "utf8"));

const plan = (sql) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((r) => r.detail);
const fullScans = (sql) => plan(sql).filter((d) => /^SCAN (fares|misses)\b/.test(d));

for (const [name, sql] of Object.entries(Q)) {
  test(`flight-sweep query ${name} reads by index`, () => {
    const scans = fullScans(sql);
    if (FULL_SCAN_OK[name]) {
      assert.ok(scans.length, `${name} no longer scans; drop it from FULL_SCAN_OK`);
      return;
    }
    assert.deepEqual(scans, [], `${name} scans the whole table: ${plan(sql).join(" | ")}`);
  });
}

test("the publish reads use the indexes they were made for", () => {
  assert.match(plan(Q.faresTo).join(" "), /fares_dest_date/);
  assert.match(plan(Q.deletePastFares).join(" "), /fares_date/);
});

// 2026-12-22: D1 walked the whole table for this one although the plan above
// is by index, so the index is pinned in the query itself.
test("the changed-airports read pins its index on both halves", () => {
  assert.equal(Q.changedAirports.match(/INDEXED BY fares_checked/g)?.length, 2);
  assert.equal(plan(Q.changedAirports).filter((d) => /^SEARCH fares USING INDEX fares_checked/.test(d)).length, 2);
});

// D1 has no spending limit, so an open address may not start a big read.
test("GET /status without the token never reads fares or misses", async () => {
  const run = async (headers) => {
    const asked = [];
    const stmt = (sql) => ({ bind: () => stmt(sql), first: async () => { asked.push(sql); return null; } });
    const env = { INGEST_TOKEN: "t".repeat(40), DB: { prepare: stmt } };
    const res = await worker.fetch(new Request("https://sweep.test/status", { headers }), env);
    assert.equal(res.status, 200);
    return { big: asked.filter((s) => /\b(fares|misses)\b/.test(s)).length, body: await res.json() };
  };
  const open = await run({});
  assert.equal(open.big, 0);
  assert.ok(!("fares" in open.body));
  assert.equal((await run({ authorization: "Bearer wrong" })).big, 0);
  assert.ok((await run({ authorization: `Bearer ${"t".repeat(40)}` })).big >= 3);
});

test("index.mjs keeps its fares and misses reads in queries.mjs", () => {
  const src = readFileSync(new URL("src/index.mjs", dir), "utf8");
  // Point writes by primary key (one route) are fine where they are.
  const own = [...src.matchAll(/['`]((?:SELECT|DELETE)[^'`]*\bFROM (?:fares|misses)\b[^'`]*)['`]/g)]
    .map((m) => m[1])
    .filter((sql) => !/WHERE origin = \? AND dest = \?$/.test(sql.trim()));
  assert.deepEqual(own, []);
});
