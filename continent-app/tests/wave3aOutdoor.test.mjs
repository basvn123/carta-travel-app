// Logic wave 3a, outdoor row and trail page requests from the data program
// (REQ-data-4, REQ-data-6, REQ-data-7; ROADMAP D7, D24). Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { outdoorRow, outdoorScore, outdoorRating, outdoorGradeKey } from "../src/lib/outdoorRow.js";
import { aroundCategories, AROUND_KINDS } from "../src/lib/destOverview.js";
import { SUITABILITY, tripClimbBand, tripSuitability, tripGrade, tripThemes } from "../src/lib/trailCards.js";
import { KIND_DEFS } from "../src/browse/filters/kindDefs.js";
import { trailRow } from "../src/planner/dayExploreRails.js";
import { trailSpec } from "../scripts/og/specs.mjs";

test("REQ-data-4: outdoorRow reads `o` first and falls back to the legacy keys", () => {
  const stamped = {
    o: { v5: { score: 8.4, band: "excellent", rank: 3 }, g: "hard", d: 3, up_m: 900, km: 31.2, min: 640, rt: "loop" },
    score: 5, difficulty: "easy", km_len: 10, ascent_m: 100, duration_min: 60,
  };
  assert.deepEqual(outdoorRow(stamped), {
    score: 8.4, band: "excellent", rank: 3, grade: "hard", days: 3, upM: 900, km: 31.2, minutes: 640, shape: "loop",
  });
  const legacy = { score: 7.1, difficulty: "moderate", km_len: 12, ascent_m: 300, descent_m: 310, dur: { min: 200 }, f: { rt: "point" } };
  assert.deepEqual(outdoorRow(legacy), {
    score: 7.1, band: null, rank: null, grade: "moderate", days: null, upM: 300, km: 12, minutes: 200, shape: "point",
  });
  // A key absent from `o` is unknown, never 0: a lake has no climb.
  assert.equal(outdoorRow({ o: { v5: { score: 6 } } }).upM, null);
  // A measured 0 stays.
  assert.equal(outdoorRow({ o: { up_m: 0 } }).upM, 0);
  assert.equal(outdoorScore({}), -1);
  assert.equal(outdoorGradeKey({ o: { g: "alpine" } }), "trails.gradeAlpine");
  assert.equal(outdoorGradeKey({ o: { g: "easy", d: 5 } }), "trails.gradeLong");
  assert.equal(outdoorRating({ o: { v5: { score: 8.4 } } }).score, 8.4);
  assert.equal(outdoorRating({ v5: { score: 6.2 } }).score, 6.2);
});

test("REQ-data-4: Around sorts on o.v5.score and no longer reads nearby trails or cycling", () => {
  const cats = aroundCategories({
    around: {
      trails: [
        { id: "a", km: 3, score: 9, o: { v5: { score: 6 } } },
        { id: "b", km: 4, score: 5, o: { v5: { score: 8 } } },
        { id: "c", km: 5 },
      ],
    },
    // join_nearby no longer writes these two; a stray one is not a reading.
    nearby: { trails: [{ id: "z", km: 1, o: { v5: { score: 10 } } }], cycling: [{ id: "y", km: 1 }] },
  });
  assert.deepEqual(cats[0].rows.map((r) => r.id), ["b", "a", "c"]);
  assert.equal(cats[1].count, 0);
  for (const kind of AROUND_KINDS.filter((k) => k.key === "walks" || k.key === "rides")) {
    assert.ok(!kind.from.some(([part]) => part === "nearby"));
  }
});

test("REQ-data-6: the suitability chip is allYear, and a file with only winter still answers it", () => {
  assert.ok(SUITABILITY.some((s) => s.key === "allYear"));
  assert.ok(!SUITABILITY.some((s) => s.key === "winter"));
  assert.ok(tripSuitability({ f: { sd: ["winter", "allYear"] } }).includes("allYear"));
  assert.ok(tripSuitability({ f: { sd: ["winter"] } }).includes("allYear"));
  assert.ok(!tripSuitability({ f: { sd: ["family"] } }).includes("allYear"));
});

test("REQ-data-7: a derived alpine never reads as one (lib/trailCards.js tripGrade)", () => {
  assert.equal(tripGrade({ f: { g: "alpine", gs: "derived" } }), "very_hard");
  assert.equal(tripGrade({ f: { g: "alpine", gs: "tagged" } }), "alpine");
});

test("REQ-data-4: the screens read an outdoor row through outdoorRow.js only", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const f of ["browse/NearPage.jsx", "lib/destOverview.js"]) {
    const src = readFileSync(join(here, "..", "src", f), "utf8");
    assert.ok(/outdoorRow\.js/.test(src), `${f} imports outdoorRow.js`);
    // No legacy sort, time, climb or grade read beside it.
    assert.ok(!/\.duration_min|\.dur\?\.min|\.score \?\?|v5\?\.score|trailClimbUp|gradeLabelKey/.test(src), `${f} reads a legacy key`);
  }
});

test("D-6: a walk drawn from the summit down climbs in the filter, the band and the day rail as on its card", async (ctx) => {
  const korab = { id: "k", name: "Mount Korab", ascent_m: 7, descent_m: 1423, distance_m: 9000 };
  assert.equal(tripClimbBand(korab), "steep");
  assert.ok(tripThemes(korab, null).has("mountains"));
  const up = KIND_DEFS.trails.blocks.map((b) => b.range).find((r) => r?.id === "up");
  assert.equal(up.get(korab), 1423);
  assert.equal(trailRow(korab, { lat: 41.8, lon: 20.5 }, { lat: 41.7, lon: 20.5 }).ascentM, 1423);
  assert.equal(up.get({ ascent_m: 600, descent_m: 650 }), 600);
  assert.equal(up.get({}), null);
  // The saved walk's card, the share picture and the walk's own page say the same.
  // Through Vite, because the layer loaders read the app's build settings.
  const { createServer } = await import("vite");
  const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent", optimizeDeps: { noDiscovery: true } });
  ctx.after(() => vite.close());
  const { trailStats } = await vite.ssrLoadModule("/src/hooks/useFavoriteItems.js");
  assert.equal(trailStats(korab).up, 1423);
  assert.equal(trailStats({ ascent_m: 600, descent_m: 650 }).up, 600);
  assert.equal(trailStats({}), null);
  const picture = trailSpec({ ...korab, country: "AL" });
  assert.equal(picture.panel.rows.find((r) => r.label === "Ascent").value, "1,423 m");
  assert.match(picture.alt, /1,423 m of ascent/);
  assert.equal(trailSpec({ name: "x", distance_m: 9000 }).panel.rows.some((r) => r.label === "Ascent"), false);
  const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../src/browse/TrailPage.jsx"), "utf8");
  assert.match(page, /const \{ up: ascent, down: descentM \} = trailClimb\(/);
});
