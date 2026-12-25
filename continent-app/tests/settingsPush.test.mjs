// J-10, I5 (migration 089): a device sends only the settings changed on it, merged part by part with what the account
// holds now, so a laptop that was open for a week no longer puts its old settings back over the phone's.
// Run: node --test tests/settingsPush.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { settingsPush } from "../src/auth/settingsPush.js";
import { baseForLink, mergeSetting, same } from "../src/auth/settingsMerge.js";
import { mergeTaste } from "../src/lib/taste.js";
import { mergeStylesForLink, normalizeStyles } from "../src/lib/travelStyles.js";

const HOUR = 3600000;
const DAY = 24 * HOUR;
const copy = (v) => JSON.parse(JSON.stringify(v));

/**
 * One account and the time that passes. With `merges` it answers as merge_user_settings does (the SQL itself is tested
 * in supabase/diagnostics/089_merge_on_server_test.sql), key order shuffled as jsonb does; without it only the blob is there.
 */
function world(settings = {}, { merges = true } = {}) {
  const w = { now: DAY, settings: copy(settings), times: {}, writes: [], delay: 0, down: false, asked: 0 };
  for (const k of Object.keys(settings)) w.times[k] = 0;
  const shuffled = (v) => (v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, shuffled(x)])) : v);
  const online = () => { if (w.down) throw new Error("offline"); };
  const set = (key, value, at) => { w.settings[key] = copy(value); w.times[key] = at; };
  w.phone = (key, value) => set(key, value, w.now); // the other device, in sync
  w.cloud = {
    clock: () => w.now,
    async merge(changes) {
      w.asked += 1;
      if (!merges) throw Object.assign(new Error("no function"), { code: "PGRST202" });
      online();
      if (changes.length) w.writes.push(changes.map((c) => c.key));
      const arrives = w.now + (changes.length ? w.delay : 0);
      await new Promise((r) => { setTimeout(r, changes.length ? w.delay / 100 : 0); });
      w.now = Math.max(w.now, arrives);
      for (const c of changes) {
        const last = w.times[c.key];
        let at = w.now - c.age_ms;
        if (same(w.settings[c.key], c.value)) continue;
        if (last !== undefined && at <= last) {
          if (c.seen_at !== last) continue;
          at = last + 1;
        }
        set(c.key, c.value, at);
      }
      return { settings: shuffled(w.settings), key_times: { ...w.times } };
    },
    async read() { online(); return shuffled(w.settings); },
    async save(_id, s) { online(); w.writes.push("blob"); w.settings = copy(s); },
  };
  w.device = (base = w.settings) => { const p = settingsPush(w.cloud); p.start(copy(base)); return p; };
  return w;
}

const OLD = { choices: { group_size: 2, stay_tier: "home", origin: "BRU", trip_days: 7 }, sortKey: "beauty", lang: "nl", favorites: ["dest:a"], savedLists: { lists: [], meta: {} } };

test("R1: an old tab changes the dates and leaves the phone's party, bed and origin alone", async () => {
  for (const merges of [true, false]) {
    const w = world(OLD, { merges });
    const tab = w.device();
    w.now += 7 * DAY;
    w.phone("choices", { group_size: 4, stay_tier: "hotel4", origin: "AMS", trip_days: 7 });
    w.now += HOUR;
    await tab.push("u", { ...OLD, choices: { ...OLD.choices, trip_days: 5 } });
    assert.deepEqual(w.settings.choices, { group_size: 4, stay_tier: "hotel4", origin: "AMS", trip_days: 5 }, `089: ${merges}`);
    // What it did not change is not a change next time either.
    await tab.push("u", { ...OLD, choices: { ...OLD.choices, trip_days: 3 } });
    assert.deepEqual(w.settings.choices, { group_size: 4, stay_tier: "hotel4", origin: "AMS", trip_days: 3 });
  }
});

test("R1: an old tab stars d, and later drops a: the phone's b and c stay", async () => {
  for (const merges of [true, false]) {
    const w = world(OLD, { merges });
    const tab = w.device();
    w.phone("favorites", ["dest:a", "dest:b", "dest:c"]);
    await tab.push("u", { ...OLD, favorites: ["dest:a", "dest:d"] });
    assert.deepEqual(w.settings.favorites, ["dest:a", "dest:b", "dest:c", "dest:d"]);
    await tab.push("u", { ...OLD, favorites: ["dest:d"] });
    assert.deepEqual(w.settings.favorites, ["dest:b", "dest:c", "dest:d"]);
  }
});

test("R1: without migration 089 a new sort order takes nothing else along, and the function is asked for once", async () => {
  const w = world(OLD, { merges: false });
  const tab = w.device();
  const list = { lists: [{ id: "l1", name: "Coast", keys: ["dest:a"], at: 5 }], meta: {} };
  Object.assign(w.settings, { lang: "fr", savedLists: list, choices: { ...OLD.choices, group_size: 4 }, onlyThere: 1 });
  await tab.push("u", { ...OLD, sortKey: "name" });
  await tab.push("u", { ...OLD, sortKey: "price" });
  assert.deepEqual(w.settings, { ...OLD, lang: "fr", savedLists: list, choices: { ...OLD.choices, group_size: 4 }, onlyThere: 1, sortKey: "price" });
  assert.equal(w.asked, 1);
});

test("R1: opening a shared link changes nothing; what only this device knew of the taste and the styles goes up", async () => {
  const style = (id, name) => normalizeStyles({ list: [{ id, name }], active: id }).list[0];
  const theirs = normalizeStyles({ list: [style("s1", "Slow")], active: "s1" });
  const account = { choices: { group_size: 2, stay_tier: "hotel4", taste: mergeTaste(null, { likes: ["food"] }), travel_styles: theirs }, sortKey: "beauty", passport: { group: "eu", at: 9 } };
  /** The visit as useAccountSync runs it: the link's view first, then the account's answer. */
  const visit = async (w, own, e9) => {
    const opened = { choices: { group_size: 6, stay_tier: "dorm", ...own }, sortKey: "price", passport: null };
    const p = w.device(baseForLink(opened, w.settings, { e9 }));
    const choices = {
      ...opened.choices,
      taste: mergeTaste(opened.choices.taste, w.settings.choices.taste),
      ...mergeStylesForLink(opened.choices, w.settings.choices.travel_styles, { e9 }),
    };
    const here = { ...opened, choices, passport: w.settings.passport };
    await p.push("u", here);
    return { p, here };
  };
  for (const e9 of [true, false]) {
    for (const merges of [true, false]) {
      const w = world(account, { merges });
      const { p, here } = await visit(w, {}, e9);
      assert.deepEqual(w.writes, [], `nothing was changed here (E9 ${e9}, 089 ${merges})`);
      // From here on a change is the traveller's own.
      await p.push("u", { ...here, choices: { ...here.choices, group_size: 3 } });
      assert.deepEqual(w.settings.choices, { ...account.choices, group_size: 3 });

      const w2 = world(account, { merges });
      await visit(w2, { taste: mergeTaste(null, { quiet: "quiet" }), travel_styles: normalizeStyles({ list: [style("s2", "Beach")], active: "s2" }) }, e9);
      assert.equal(w2.settings.choices.taste.quiet, "quiet");
      assert.deepEqual(w2.settings.choices.taste.likes, ["food"]);
      assert.deepEqual(w2.settings.choices.travel_styles.list.map((s) => s.id), ["s1", "s2"]);
      assert.equal(w2.settings.choices.travel_styles.active, "s1", "a link does not change the account's active style");
      assert.equal(w2.settings.choices.group_size, 2);
    }
  }
});

test("R2: two quick changes over a slow line: the account ends on the last one", async () => {
  const w = world(OLD);
  const tab = w.device();
  w.delay = 3000;
  const first = tab.push("u", { ...OLD, sortKey: "name" });
  w.now += 2000;
  const second = tab.push("u", { ...OLD, sortKey: "price" });
  await Promise.all([first, second]);
  assert.equal(w.settings.sortKey, "price");
  assert.equal(await tab.push("u", { ...OLD, sortKey: "price" }), 0, "nothing left to send");
});

test("R2: changed on day 0 without a line, on the phone on day 1, here again on day 2: day 2 stays", async () => {
  const w = world(OLD);
  const tab = w.device();
  w.down = true;
  await assert.rejects(tab.push("u", { ...OLD, sortKey: "name" }));
  w.now += DAY;
  w.phone("sortKey", "rating");
  w.now += DAY;
  w.down = false;
  await tab.push("u", { ...OLD, sortKey: "price" });
  assert.equal(w.settings.sortKey, "price");
});

test("R2: a change from before the phone's own loses, is not called in sync, and can be made again", async () => {
  const w = world(OLD);
  const tab = w.device();
  w.down = true;
  const early = { ...OLD, sortKey: "name", choices: { ...OLD.choices, group_size: 3, trip_days: 5 } };
  await assert.rejects(tab.push("u", early));
  w.now += DAY;
  w.phone("sortKey", "rating");
  w.phone("choices", { ...OLD.choices, group_size: 4 });
  w.now += DAY;
  w.down = false;
  assert.equal(await tab.push("u", early), 1, "the choices are in sync, the sort order is not");
  assert.equal(w.settings.sortKey, "rating");
  assert.deepEqual(w.settings.choices, { ...OLD.choices, group_size: 4, trip_days: 5 }, "the phone's party, and the days nobody else changed");
  // Back to the old value is a new choice, although it is what both sides once had.
  w.now += HOUR;
  await tab.push("u", { ...early, sortKey: "beauty" });
  assert.equal(w.settings.sortKey, "beauty");
});

test("R7: an offline change keeps its own age beside a later one in the same key", async () => {
  const T = (x) => mergeTaste(null, x);
  const styles = (...names) => normalizeStyles({ list: names.map((name, i) => ({ id: `s${i}`, name })), active: "s0" });
  const base = { ...OLD.choices, taste: T({ quiet: "quiet" }), travel_styles: styles("Slow") };
  for (const [what, offline, phone] of [
    ["the party", { group_size: 3 }, { group_size: 4 }],
    ["a taste answer", { taste: T({ quiet: "lively" }) }, { taste: T({ quiet: "mixed" }) }],
    ["a travel style", { travel_styles: styles("Fast") }, { travel_styles: styles("Easy") }],
  ]) {
    const account = { ...OLD, choices: base };
    const w = world(account);
    const laptop = w.device();
    w.down = true;
    await assert.rejects(laptop.push("u", { ...account, choices: { ...base, ...offline } }));
    w.now += HOUR;
    w.phone("choices", { ...base, ...phone });
    w.now += HOUR;
    w.down = false;
    await laptop.push("u", { ...account, choices: { ...base, ...offline, trip_days: 5 } });
    assert.ok(same(w.settings.choices, { ...base, ...phone, trip_days: 5 }), `${what}: ${JSON.stringify(w.settings.choices)}`);
  }
});

test("R7: several failed pushes each keep their time, and what was taken back in between is no change", async () => {
  const w = world(OLD);
  const laptop = w.device();
  const push = (choices, more = {}) => laptop.push("u", { ...OLD, ...more, choices: { ...OLD.choices, ...choices } });
  w.down = true;
  await assert.rejects(push({ group_size: 3 }));
  w.now += HOUR;
  await assert.rejects(push({ group_size: 3, stay_tier: "hotel4" }, { favorites: ["dest:a", "dest:x"] }));
  w.now += HOUR;
  w.phone("choices", { ...OLD.choices, group_size: 4, stay_tier: "dorm", origin: "AMS" });
  w.now += HOUR;
  await assert.rejects(push({ group_size: 3, stay_tier: "hotel4", trip_days: 5 }));
  w.now += HOUR;
  w.down = false;
  // The party is back at 2 by now: taken back, so the phone's 4 stays; the bed is older than the phone's; the days are the newest.
  await push({ stay_tier: "hotel4", trip_days: 5 });
  assert.deepEqual(w.settings.choices, { group_size: 4, stay_tier: "dorm", origin: "AMS", trip_days: 5 });
  assert.deepEqual(w.settings.favorites, ["dest:a"], "starred and taken off again without a line");
  assert.equal(await push({ stay_tier: "hotel4", trip_days: 5 }), 0, "nothing is left waiting");
});

test("R7: a value changed twice without a line counts with its last time", async () => {
  const w = world(OLD);
  const laptop = w.device();
  w.down = true;
  await assert.rejects(laptop.push("u", { ...OLD, choices: { ...OLD.choices, group_size: 3 } }));
  w.now += HOUR;
  w.phone("choices", { ...OLD.choices, group_size: 4 });
  w.now += HOUR;
  await assert.rejects(laptop.push("u", { ...OLD, choices: { ...OLD.choices, group_size: 5 } }));
  w.down = false;
  await laptop.push("u", { ...OLD, sortKey: "name", choices: { ...OLD.choices, group_size: 5 } });
  assert.equal(w.settings.choices.group_size, 5);
  assert.equal(w.settings.sortKey, "name");
});

test("R9, a known limit: one time per key, so the phone's later bed also keeps its older party", async () => {
  const w = world(OLD);
  const tab = w.device();
  w.phone("choices", { ...OLD.choices, group_size: 4 });
  w.now += HOUR;
  w.down = true;
  await assert.rejects(tab.push("u", { ...OLD, choices: { ...OLD.choices, group_size: 5 } }));
  w.down = false;
  w.now += HOUR;
  w.phone("choices", { ...OLD.choices, group_size: 4, stay_tier: "hotel" });
  w.now += HOUR;
  await tab.push("u", { ...OLD, choices: { ...OLD.choices, group_size: 5, trip_days: 5 } });
  // With a time per part this would be 5 (ROADMAP I5). Nothing else is lost.
  assert.deepEqual(w.settings.choices, { ...OLD.choices, group_size: 4, stay_tier: "hotel", trip_days: 5 });
});

test("a push the account refuses for good does not hold up the later ones", async () => {
  const w = world(OLD);
  const tab = settingsPush({ ...w.cloud, merge: async (list, user) => {
    if (list.some((x) => JSON.stringify(x.value).length > 500)) throw Object.assign(new Error("at most 256 KB"), { code: "54000" });
    return w.cloud.merge(list, user);
  } });
  tab.start(OLD);
  await assert.rejects(tab.push("u", { ...OLD, note: "x".repeat(600) }), /256 KB/);
  await tab.push("u", { ...OLD, note: "short", lang: "fr" });
  assert.equal(w.settings.lang, "fr");
  assert.equal(w.settings.note, "short");
});

test("R7: what waits belongs to one sign-in, and a very long wait keeps every change", async () => {
  const w = world(OLD);
  const p = w.device();
  w.down = true;
  for (let i = 1; i <= 30; i += 1) await assert.rejects(p.push("u", { ...OLD, choices: { ...OLD.choices, [`k${i % 25}`]: i } }));
  w.down = false;
  const last = { ...OLD, choices: { ...OLD.choices, k5: 30 } };
  await p.push("u", last);
  assert.deepEqual(w.settings.choices, last.choices);
  w.down = true;
  await assert.rejects(p.push("u", { ...last, sortKey: "name" }));
  w.down = false;
  p.start(last);
  await p.push("v", { ...last, lang: "fr" });
  assert.equal(w.settings.sortKey, "beauty");
});

test("a failed call keeps its change and its age, and one taken back is not sent", async () => {
  const w = world({ sortKey: "beauty", gemOnly: false });
  const p = w.device();
  w.down = true;
  await assert.rejects(p.push("u", { sortKey: "name", gemOnly: true }));
  w.now += 60000;
  w.down = false;
  await p.push("u", { sortKey: "name", gemOnly: false });
  assert.deepEqual(w.writes, [["sortKey"]]);
  assert.equal(w.settings.sortKey, "name");
});

test("another device that writes between the read and the merge is merged with, not written over", async () => {
  const w = world(OLD);
  const merge = w.cloud.merge;
  let once = true;
  const tab = settingsPush({ ...w.cloud, merge: async (c, u) => {
    if (c.length && once) { once = false; w.now += 5; w.phone("choices", { ...OLD.choices, group_size: 4 }); }
    return merge(c, u);
  } });
  tab.start(OLD);
  w.now += HOUR;
  await tab.push("u", { ...OLD, choices: { ...OLD.choices, trip_days: 5 } });
  assert.deepEqual(w.settings.choices, { ...OLD.choices, group_size: 4, trip_days: 5 });
});

test("a new account gets everything; an unset value is not sent; equal values in another key order are no change", async () => {
  const w = world();
  const p = settingsPush(w.cloud);
  p.start(null);
  assert.equal(await p.push("u", { choices: { x: 1, y: { a: 1, b: 2 } }, lang: undefined }), 1);
  assert.deepEqual(w.settings, { choices: { x: 1, y: { a: 1, b: 2 } } });
  const w2 = world(OLD);
  const q = w2.device({ ...OLD, choices: Object.fromEntries(Object.entries(OLD.choices).reverse()) });
  assert.equal(await q.push("u", OLD), 0);
  assert.equal(w2.asked, 0);
});

test("a push of the account before this one writes nothing any more", async () => {
  const w = world(OLD);
  const p = w.device();
  const late = p.push("u", { ...OLD, sortKey: "name" });
  p.start({ ...OLD, sortKey: "rating" });
  assert.equal(await late, 0);
  assert.deepEqual(w.writes, []);
  assert.equal(await p.push("v", { ...OLD, sortKey: "rating" }), 0, "and leaves the new one's base alone");
});

test("lists and styles: a removal, a new name and a new order here hold next to what the phone added", () => {
  const L = (id, name, keys) => ({ id, name, keys, at: 1 });
  const base = { lists: [L("a", "A", ["k1"]), L("b", "B", []), L("c", "C", [])], meta: { k1: { at: 1, eur: 80 } } };
  const mine = { lists: [L("c", "C", []), L("a", "Alps", ["k2"])], meta: { k1: { at: 1, eur: 80, note: "go" }, k2: { at: 5 } } };
  const theirs = { lists: [L("a", "A", ["k1", "k3"]), L("b", "B", []), L("c", "C", []), L("d", "D", [])], meta: { k1: { at: 1, eur: 80 }, k3: { at: 7 } } };
  assert.deepEqual(mergeSetting("savedLists", base, mine, theirs, true), {
    lists: [L("c", "C", []), L("a", "Alps", ["k3", "k2"]), L("d", "D", [])],
    meta: { k1: { at: 1, eur: 80, note: "go" }, k3: { at: 7 }, k2: { at: 5 } },
  });
  const styles = (...ids) => normalizeStyles({ list: ids.map((id) => ({ id, name: id })), active: ids[0] });
  const out = mergeSetting("choices", { travel_styles: styles("s1", "s2") }, { travel_styles: styles("s1") }, { travel_styles: styles("s1", "s2", "s3") }, true);
  assert.deepEqual(out.travel_styles.list.map((s) => s.id), ["s1", "s3"]);
  // A taste answer changed here goes up, next to one given on the phone.
  const t = (x) => ({ taste: mergeTaste(null, x) });
  const taste = mergeSetting("choices", t({ quiet: "quiet" }), t({ quiet: "lively" }), t({ quiet: "quiet", size: "town" }), true).taste;
  assert.deepEqual([taste.quiet, taste.size], ["lively", "town"]);
  // An older passport answer never replaces a later one.
  assert.deepEqual(mergeSetting("passport", null, { group: "uk", at: 5 }, { group: "eu", at: 9 }, true), { group: "eu", at: 9 });
});

test("a pull that answers after sign-out writes nothing, and each call names whose settings they are", () => {
  const hook = readFileSync(new URL("../src/hooks/useAccountSync.js", import.meta.url), "utf8");
  // Both pulls ask first whether their account is still the one signed in, before they touch the device or the push.
  assert.equal(hook.match(/fetchUserSettings\(user\.id\)\.then\(\(settings\) => \{\s*if \(!current\(\)\) return;/g).length, 2);
  assert.equal(hook.match(/\.finally\(hydrated\)/g).length, 2);
  assert.match(hook, /const hydrated = \(\) => \{ if \(current\(\)\) hydratedRef\.current = true; \};/);
  const storage = readFileSync(new URL("../src/auth/tripStorage.js", import.meta.url), "utf8");
  assert.match(storage, /rpc\('merge_user_settings', \{ p_changes: changes, p_user: userId \}\)/);
  const things = readFileSync(new URL("../src/auth/accountThingsCloud.js", import.meta.url), "utf8");
  assert.match(things, /rpc\('merge_account_things', \{ p_changes: changes, p_user: userId \}\)/);
});
