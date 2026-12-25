// D10 (2026-12-25): the box's sweep as it really runs, with Google and the Worker played by a stub.
// Run: node --test tests/lateSweepRefusal.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RUN = fileURLToPath(new URL("../workers/late-sweep/run.mjs", import.meta.url));
const NORMAL = fileURLToPath(new URL("./fixtures/gflights-failed-BRU-NCL-2027-04-17.txt", import.meta.url));
const HOUR = 3600000;
const read = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };

/**
 * Loaded before run.mjs: no request leaves the machine, and neither the polite
 * gaps nor a look at the pause every ten minutes take time. STUB_PLAN is what
 * Google gives, one mark a search, the last one for ever: 0 a page without
 * data, 1 a normal page, 4 a refusal that is said.
 */
const STUB = `
import { appendFileSync, readFileSync } from "node:fs";
const CODES = "AMS ATH BCN BER BRU BUD CDG CPH DUB FCO HEL LHR LIS MAD MUC MXP OSL PRG VCE VIE".split(" ");
const routes = Object.fromEntries(CODES.map((o) => [o, Object.fromEntries(CODES.filter((d) => d !== o).map((d) => [d, 4095]))]));
const say = (line) => appendFileSync(process.env.STUB_LOG, JSON.stringify(line) + "\\n");
const plan = process.env.STUB_PLAN;
const normal = readFileSync(process.env.STUB_NORMAL, "utf8");
let at = -1;
let loads = 0;
const mark = () => plan[Math.min(at, plan.length - 1)];
/** A page without data is loaded three times before the search gives up (PAGE_FETCH_ATTEMPTS). */
function google(url) {
  if (loads === 0) { at += 1; loads = mark() === "0" ? 3 : 1; }
  loads -= 1;
  const res = mark() === "4" ? new Response("", { status: 429 }) : new Response(mark() === "1" ? normal : "<html>no data</html>");
  return Object.defineProperty(res, "url", { value: url });
}
globalThis.fetch = async (u, init) => {
  const url = String(u?.url || u);
  if (url.endsWith("/_routes.json")) return Response.json({ routes, airports: {}, rank: [] });
  if (url.includes("/have?")) return Response.json({ routes: [] });
  if (url.endsWith(".csv")) return new Response("id,ident,type,name,scheduled_service,iata_code\\n");
  if (url.endsWith("/extra")) return Response.json({ found: [], dormant: [] });
  if (url.endsWith("/ingest")) { say({ post: JSON.parse(init.body) }); return Response.json({}); }
  if (url.startsWith("https://www.google.com/")) return google(url);
  throw new Error("unexpected " + url);
};
const real = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => real(fn, ms < 15000 ? 0 : ms === 600000 ? 20 : ms, ...a);
`;

/** Runs the sweep, a day behind so there is work, while `look` waits for what it wants to see. `fill` runs the one-time late fill instead. */
async function sweep({ paused = null, plan = "0", fill = false }, look) {
  const dir = mkdtempSync(join(tmpdir(), "late-"));
  const files = { pause: join(dir, "pause.json"), state: join(dir, "state.json"), log: join(dir, "log.jsonl"), stub: join(dir, "stub.mjs") };
  writeFileSync(files.stub, STUB);
  writeFileSync(files.log, "");
  writeFileSync(files.state, JSON.stringify({ minute: Math.floor(Date.now() / 60000) - 1440 }));
  if (paused) writeFileSync(files.pause, JSON.stringify(paused));
  // The two fills before it are done, and nothing says that the late one is.
  const own = join(dir, ".local/state/carta");
  mkdirSync(own, { recursive: true });
  for (const f of ["gap-fill", "far-fill"]) writeFileSync(join(own, `${f}.json`), JSON.stringify({ done: "2026-11-20" }));
  const child = spawn(process.execPath, ["--import", pathToFileURL(files.stub).href, RUN, ...(fill ? ["--fill"] : [])], {
    env: { ...process.env, HOME: dir, USERPROFILE: dir, TZ: "UTC", STUB_LOG: files.log, STUB_PLAN: plan, STUB_NORMAL: NORMAL, CARTA_SWEEP_INGEST_TOKEN: "t",
      CARTA_SWEEP_INGEST_URL: "https://worker.test/ingest", CARTA_ROUTES_URL: "https://data.test/_routes.json",
      CARTA_LATE_STATE: files.state, CARTA_LATE_PAUSE: files.pause, LADDER_STOP_GOOGLE_FLIGHTS: "" },
    stdio: "ignore",
  });
  const ended = () => child.exitCode !== null || child.signalCode !== null;
  const posts = () => readFileSync(files.log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).post);
  const until = async (what, fn) => {
    for (let i = 0; i < 600; i += 1) {
      const got = fn();
      if (got) return got;
      if (ended()) throw new Error(`the sweep ended by itself (${child.exitCode ?? child.signalCode}) before: ${what}`);
      await new Promise((ok) => setTimeout(ok, 200));
    }
    throw new Error(`never: ${what}`);
  };
  const pauses = () => posts().filter((x) => x.pause).map((x) => x.pause);
  /** The pause, once the Worker has it. The file is written before that: reading it any sooner can meet its rename, which Windows then refuses. */
  const stopped = () => until("a pause", () => (pauses().length ? read(files.pause) : null));
  try {
    return await look({ posts, pauses, until, stopped, setPause: (p) => writeFileSync(files.pause, JSON.stringify(p)) });
  } finally {
    // A child that already stopped sends no second "exit".
    const gone = ended() ? null : new Promise((ok) => child.once("exit", ok));
    child.kill();
    await gone;
    rmSync(dir, { recursive: true, force: true });
  }
}
const sum = (posts, k) => posts.reduce((n, p) => n + (p.counts?.[k] || 0), 0);
const hours = (p) => Math.round((p.until - Date.now()) / HOUR);

test("the box stops after 20 pages without data and tells the Worker", () => sweep({}, async (box) => {
  const p = await box.stopped();
  assert.deepEqual([sum(box.posts(), "asked"), sum(box.posts(), "refused")], [20, 20]);
  assert.ok(box.posts().every((x) => x.rows.length === 0), "no fare and no 'no flight' from such a page");
  assert.deepEqual([p.reason, p.level, hours(p)], ["no-normal-pages", 0, 1]);
  const said = box.posts().find((x) => x.pause).pause;
  assert.deepEqual([said.until, said.reason], [p.until, "no-normal-pages"]);
}));

// The fill is still switched on on the box and starts at every boot; only its state file keeps it from asking.
test("the one-time fill, its state lost, stops after 20 pages without data too", () => sweep({ fill: true }, async (box) => {
  const p = await box.stopped();
  assert.deepEqual([p.by, p.reason, p.level, hours(p)], ["late-fill", "no-normal-pages", 0, 1]);
  assert.deepEqual([sum(box.posts(), "asked"), sum(box.posts(), "refused")], [20, 20]);
  assert.ok(box.posts().every((x) => x.rows.length === 0));
}));

test("back within a day the box stops for a day, also when Google then says no", async () => {
  const quiet = { until: Date.now() - 1000, level: 0, reason: "no-normal-pages" };
  for (const plan of ["0", "4"]) {
    await sweep({ paused: quiet, plan }, async (box) => {
      const p = await box.stopped();
      assert.deepEqual([p.reason, p.level, hours(p)], ["no-normal-pages", 1, 24], plan);
    });
  }
});

test("the third doubling of a refusal that was said is not the third step of days", () => (
  sweep({ paused: { until: Date.now() - 1000, level: 3, reason: "http429" } }, async (box) => {
    const p = await box.stopped();
    assert.deepEqual([p.reason, p.level, hours(p)], ["no-normal-pages", 1, 24]);
  })
));

test("after a stop the box is judged afresh: one odd page does not stop it again", () => (
  sweep({ plan: `${"0000000001".repeat(6)}01` }, async (box) => {
    const p = await box.stopped();
    assert.deepEqual([p.reason, sum(box.posts(), "asked")], ["few-normal-pages", 60]);
    const over = { ...p, until: Date.now() - 1000 };
    box.setPause(over);
    await box.until("ten more searches", () => sum(box.posts(), "asked") >= 70 || box.pauses().length > 1);
    assert.equal(box.pauses().length, 1, "no second stop");
    assert.equal(sum(box.posts(), "refused"), 55, "the odd page did come");
  })
));
