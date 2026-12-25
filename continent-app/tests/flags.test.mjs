// G7 (ROADMAP G4): the flags. Config only, engines default old, no traveller override.
// Run: node --test tests/flags.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ENGINES, FEATURES, MODES, flag, inShadow, isOn, withFlags } from "../src/lib/flags.js";

test("G7: ten engines, E1 to E10, every one old until its wave flips it", () => {
  assert.deepEqual(ENGINES, Array.from({ length: 10 }, (_, i) => `E${i + 1}`));
  for (const e of ENGINES) {
    assert.equal(flag(e), "old", e);
    assert.equal(isOn(e), false, e);
    assert.equal(inShadow(e), false, e);
  }
});

test("E1: reading an Ask question with fields has its own switch, and it is off", () => {
  assert.deepEqual(FEATURES, ["ask-read", "ask-bot-check", "ask-stream", "ask-report-keep", "ask-trip", "ask-talk", "ask-share", "ask-counts"]);
  for (const f of FEATURES) assert.equal(flag(f), "old", f);
  assert.equal(flag("ask-read"), "old");
  assert.equal(isOn("ask-read") || inShadow("ask-read"), false);
  withFlags({ "ask-read": "shadow" }, () => assert.equal(inShadow("ask-read"), true));
  assert.equal(flag("ask-read"), "old");
});

test("a switch is a line with its own key: day-home is on (2026-12-25), read like an engine, no engine itself", () => {
  const { switches } = JSON.parse(readFileSync(new URL("../config/flags.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(switches), ["day-home"]);
  assert.equal(flag("day-home"), "new");
  assert.equal(isOn("day-home"), true);
  assert.equal(isOn("E8"), false);
  assert.ok(!ENGINES.includes("day-home"));
  withFlags({ "day-home": "old" }, () => assert.equal(isOn("day-home"), false));
  assert.equal(isOn("day-home"), true);
});

test("G7: an unknown engine throws, so a typo cannot read as old", () => {
  assert.throws(() => flag("E11"), /not in config\/flags\.json/);
  assert.throws(() => isOn(""), /not in config\/flags\.json/);
});

test("G7: only old, new and shadow are modes", () => {
  assert.deepEqual([...MODES], ["old", "new", "shadow"]);
});

test("G7: no address or storage override: the module reads nothing but the config", () => {
  const src = readFileSync(new URL("../src/lib/flags.js", import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  for (const bad of ["location", "localStorage", "sessionStorage", "URLSearchParams", "window", "document", "process.env", "import.meta.env"]) {
    assert.ok(!src.includes(bad), `flags.js must not read ${bad}`);
  }
});
