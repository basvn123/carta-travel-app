// J-10, I5 (migration 089): a device sends only the settings changed on it, each with its age, so a laptop that was open
// for a week no longer puts its old settings back over the phone's. Run: node --test tests/settingsPush.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { settingsPush } from "../src/auth/settingsPush.js";

/** An account as migration 089 keeps it, without the clock: the last change of a key wins. */
function account(settings = {}) {
  const calls = [];
  return { settings, calls, merge: async (changes) => { calls.push(changes); for (const c of changes) settings[c.key] = c.value; }, save: async () => assert.fail("the blob must not go up whole") };
}

test("an old laptop changes one filter: the phone's newer choices stay", async () => {
  const a = account({ choices: { stay: "home" }, sortKey: "beauty", lang: "nl" });
  const laptop = settingsPush(a);
  laptop.start(structuredClone(a.settings));
  a.settings.choices = { stay: "hotel3" }; // the phone, days later
  a.settings.lang = "fr";
  assert.equal(await laptop.push("u", { choices: { stay: "home" }, sortKey: "name", lang: "nl" }), 1);
  assert.deepEqual(a.settings, { choices: { stay: "hotel3" }, sortKey: "name", lang: "fr" });
  assert.equal(await laptop.push("u", { choices: { stay: "home" }, sortKey: "name", lang: "nl" }), 0, "nothing new: no call");
  assert.equal(a.calls.length, 1);
});

test("a new account gets everything; an unset value is not sent", async () => {
  const a = account();
  const p = settingsPush(a);
  p.start(null);
  assert.equal(await p.push("u", { choices: { x: 1 }, lang: undefined }), 1);
  assert.deepEqual(a.calls[0], [{ key: "choices", value: { x: 1 }, age_ms: 0 }]);
});

test("a change that could not be sent keeps its age, and one taken back is not sent", async () => {
  const a = account({ sortKey: "beauty", gemOnly: false });
  let down = true;
  const p = settingsPush({ ...a, merge: async (c) => { if (down) throw new Error("offline"); return a.merge(c); } });
  p.start(a.settings);
  await assert.rejects(p.push("u", { sortKey: "name", gemOnly: true }, 1000));
  down = false;
  await p.push("u", { sortKey: "name", gemOnly: false }, 61000);
  assert.deepEqual(a.calls, [[{ key: "sortKey", value: "name", age_ms: 60000 }]]);
});

test("without migration 089 the blob goes up whole, and the function is asked for once", async () => {
  const saved = [];
  let asked = 0;
  const p = settingsPush({ merge: async () => { asked += 1; throw Object.assign(new Error("no function"), { code: "PGRST202" }); }, save: async (id, s) => saved.push(s) });
  p.start({ sortKey: "beauty", lang: "nl" });
  await p.push("u", { sortKey: "name", lang: "nl" });
  await p.push("u", { sortKey: "price", lang: "nl" });
  assert.equal(asked, 1);
  assert.deepEqual(saved, [{ sortKey: "name", lang: "nl" }, { sortKey: "price", lang: "nl" }]);
});
