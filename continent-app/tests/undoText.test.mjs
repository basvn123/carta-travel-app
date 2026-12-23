// K1 (reel tabs v2, checkpoint D2+D3): the undo line's words
// (src/planner/trip/undoText.js): what changed and, like for like, what it
// did to the total, money through formatMoney.
import test from "node:test";
import assert from "node:assert/strict";
import { undoText } from "../src/planner/trip/undoText.js";

const t = (k, v = {}) => `${k}${Object.keys(v).length ? JSON.stringify(v) : ""}`;
const cityOf = () => "Pinhão";
const removed = { kind: "stopRemoved", id: "p" };

test("a change with the total's difference", () => {
  assert.equal(undoText(t, removed, { cityOf, before: 1420, after: 1240 }), 'tp.undo.less{"what":"tp.undo.removed{\\"city\\":\\"Pinhão\\"}","eur":"€180"}');
  assert.equal(undoText(t, removed, { cityOf, before: 1240, after: 1420 }).startsWith("tp.undo.more"), true);
});

test("no difference when it is not like for like or too small", () => {
  const plain = 'tp.undo.removed{"city":"Pinhão"}';
  assert.equal(undoText(t, removed, { cityOf, before: 1420, after: 1240, partial: true }), plain, "a total that leaves a line out names no difference");
  assert.equal(undoText(t, removed, { cityOf, before: null, after: 1240 }), plain);
  assert.equal(undoText(t, removed, { cityOf, before: 1240, after: 1240.2 }), plain);
  assert.equal(undoText(t, { kind: "name" }, { cityOf, before: 1, after: 2 }), "", "a change that needs no words");
});
