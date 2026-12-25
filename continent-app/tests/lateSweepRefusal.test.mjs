// D10 (2026-12-25): the box's sweep as it really runs, with Google and the Worker played by a stub.
// Run: node --test tests/lateSweepRefusal.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RUN = fileURLToPath(new URL("../workers/late-sweep/run.mjs", import.meta.url));
const read = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };

/** Loaded before run.mjs: no request leaves the machine, and the polite gaps take no time. */
const STUB = `
import { appendFileSync } from "node:fs";
const CODES = "AMS ATH BCN BER BRU BUD CDG CPH DUB FCO HEL LHR LIS MAD MUC MXP OSL PRG VCE VIE".split(" ");
const routes = Object.fromEntries(CODES.map((o) => [o, Object.fromEntries(CODES.filter((d) => d !== o).map((d) => [d, 4095]))]));
const say = (line) => appendFileSync(process.env.STUB_LOG, JSON.stringify(line) + "\\n");
globalThis.fetch = async (u, init) => {
  const url = String(u?.url || u);
  if (url.endsWith("/_routes.json")) return Response.json({ routes, airports: {}, rank: [] });
  if (url.endsWith("/extra")) return Response.json({ found: [], dormant: [] });
  if (url.endsWith("/ingest")) { say({ post: JSON.parse(init.body) }); return Response.json({}); }
  if (url.startsWith("https://www.google.com/")) return Object.defineProperty(new Response("<html>no data</html>"), "url", { value: url });
  throw new Error("unexpected " + url);
};
const real = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => real(fn, ms < 15000 ? 0 : ms, ...a);
`;

/** Starts the sweep an hour behind, so there is work, and stops it once the pause file says so. */
async function untilPaused(dir, paused) {
  const files = { pause: join(dir, "pause.json"), state: join(dir, "state.json"), log: join(dir, "log.jsonl"), stub: join(dir, "stub.mjs") };
  writeFileSync(files.stub, STUB);
  writeFileSync(files.log, "");
  writeFileSync(files.state, JSON.stringify({ minute: Math.floor(Date.now() / 60000) - 1440 }));
  if (paused) writeFileSync(files.pause, JSON.stringify(paused));
  const child = spawn(process.execPath, ["--import", pathToFileURL(files.stub).href, RUN], {
    env: { ...process.env, TZ: "UTC", STUB_LOG: files.log, CARTA_SWEEP_INGEST_TOKEN: "t", CARTA_SWEEP_INGEST_URL: "https://worker.test/ingest",
      CARTA_ROUTES_URL: "https://data.test/_routes.json", CARTA_LATE_STATE: files.state, CARTA_LATE_PAUSE: files.pause, LADDER_STOP_GOOGLE_FLIGHTS: "" },
    stdio: "ignore",
  });
  const posts = () => readFileSync(files.log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).post);
  try {
    for (let i = 0; i < 600; i += 1) {
      const p = read(files.pause);
      if (p && p.until > Date.now() && posts().some((x) => x.pause)) return { pause: p, posts: posts() };
      await new Promise((ok) => setTimeout(ok, 200));
    }
    throw new Error(`no pause; ${existsSync(files.pause)}`);
  } finally {
    const gone = new Promise((ok) => child.once("exit", ok));
    child.kill();
    await gone;
  }
}

test("the box stops after 20 pages without data and tells the Worker; back within a day it stops for a day", async () => {
  const dir = mkdtempSync(join(tmpdir(), "late-"));
  try {
    const now = Date.now();
    const one = await untilPaused(dir, null);
    const asked = one.posts.reduce((n, p) => n + (p.counts?.asked || 0), 0);
    const refused = one.posts.reduce((n, p) => n + (p.counts?.refused || 0), 0);
    assert.deepEqual([asked, refused], [20, 20]);
    assert.ok(one.posts.every((p) => p.rows.length === 0), "no fare and no 'no flight' from such a page");
    assert.equal(one.pause.reason, "no-normal-pages");
    const said = one.posts.find((p) => p.pause).pause;
    assert.deepEqual([said.until, said.reason], [one.pause.until, "no-normal-pages"]);
    assert.ok(Math.abs(one.pause.until - now - 3600000) < 180000, "an hour the first time");

    const two = await untilPaused(dir, { ...one.pause, until: Date.now() - 1000 });
    assert.ok(two.pause.until - Date.now() > 23 * 3600000, "a day the second time");
    assert.equal(two.pause.level, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
