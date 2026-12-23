// K1 (reel tabs v2), G15 phase 2: sharing costs by link, the guest page's
// pure parts, the owner wrappers of auth/costLinks.js and the ?costsmock
// stand-in (costs/backends/linkMemory.js). 079 is not applied anywhere these
// tests run: every rpc is a mock or the stand-in, no network.
import test from "node:test";
import assert from "node:assert/strict";
import { makeCostLinks, resetLinkProbe, holdGuestToken, heldGuestToken, dropGuestToken, guestKeySlot, CostLinkError } from "../src/auth/costLinks.js";
import { memoryCostsRpc } from "../src/costs/backends/linkMemory.js";
import { linkLedger } from "../src/costs/backends/link.js";
import { guestScreen, guestDates, guestNameOk, JOIN_LINES } from "../src/costs/guest.js";
import { ME } from "../src/lib/spend/model.js";

const LEDGER = "33333333-3333-3333-3333-333333333333";
const TOKEN = "ef".repeat(32);

const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test("guestScreen: one gone for every dead end, then too many, offline, loading, who, costs", () => {
  assert.equal(guestScreen({ token: null, available: true }), "gone");
  assert.equal(guestScreen({ token: TOKEN, available: false }), "gone");
  for (const error of ["gone", "missing", "failed", "not_available"]) assert.equal(guestScreen({ token: TOKEN, available: true, error }), "gone");
  assert.equal(guestScreen({ token: TOKEN, available: true, error: "too_many" }), "tooMany");
  assert.equal(guestScreen({ token: TOKEN, available: true, error: "offline" }), "offline");
  assert.equal(guestScreen({ token: TOKEN, available: null }), "offline");
  assert.equal(guestScreen({ token: TOKEN, available: undefined }), "loading");
  assert.equal(guestScreen({ token: TOKEN, available: true, loaded: false }), "loading");
  assert.equal(guestScreen({ token: TOKEN, available: true, loaded: true, joined: false }), "who");
  assert.equal(guestScreen({ token: TOKEN, available: true, loaded: true, joined: true }), "costs");
});

test("guestDates and guestNameOk", () => {
  assert.deepEqual(guestDates("2027-05-12", "2027-05-19", "en"), { from: "May 12", to: "May 19" });
  assert.deepEqual(guestDates("2027-05-30", "2027-06-02", "en"), { from: "May 30", to: "June 2" });
  assert.equal(guestDates(null, "2027-05-19"), null);
  assert.equal(guestDates("12 May", null), null);
  assert.ok(guestNameOk(" Sam "));
  for (const bad of ["", " ", "x".repeat(41), "see http://x", "a‮b", "a\u0007"]) assert.equal(guestNameOk(bad), false, JSON.stringify(bad));
  assert.equal(JOIN_LINES.name_taken, "gc.taken");
});

test("the token is held for the tab only, and the key's slot never contains it", async () => {
  const s = memStore();
  assert.equal(holdGuestToken("nope", s), false);
  assert.equal(heldGuestToken(s), null);
  assert.equal(holdGuestToken(TOKEN, s), true);
  assert.equal(heldGuestToken(s), TOKEN);
  dropGuestToken(s);
  assert.equal(heldGuestToken(s), null);
  const slot = await guestKeySlot(TOKEN);
  assert.match(slot, /^viantra\.costsKey\.[0-9a-f]{12}$/);
  assert.ok(!slot.includes(TOKEN.slice(0, 12)));
});

test("owner wrappers: named args as 079's notes, 42501 is denied, the token never in a message or a log", async () => {
  resetLinkProbe();
  const calls = [];
  const logged = [];
  const orig = { log: console.log, warn: console.warn, error: console.error, info: console.info, debug: console.debug };
  for (const k of Object.keys(orig)) console[k] = (...a) => logged.push(a.map(String).join(" "));
  try {
    const rpc = async (name, args) => {
      calls.push({ name, args });
      if (name === "costs_set_locked") return { data: null, error: { code: "42501", message: `not your ledger ${JSON.stringify(args)}` } };
      if (name === "costs_rotate_link") return { data: { error: "too_many_links" }, error: null };
      if (name === "costs_create_link") return { data: { ok: true, id: "l1", token: TOKEN, created_at: "x", expires_at: null }, error: null };
      if (name === "costs_create_ledger") return { data: null, error: { code: "XX000", message: `boom ${TOKEN}` } };
      return { data: { ok: true, links: [], revoked: 1, title: "T", rev: 2 }, error: null };
    };
    const api = makeCostLinks(rpc);
    assert.equal((await api.createLink(LEDGER)).token, TOKEN);
    await api.listLinks(LEDGER);
    await api.revokeLink(LEDGER);
    await api.revokeLink(LEDGER, "l1");
    await api.renameLedger(LEDGER, `  ${"n".repeat(90)} `);
    await api.memberOpen(LEDGER, 3);
    await api.memberPutEntry(LEDGER, { client_id: "a:1" });
    await api.memberDeleteSettlement(LEDGER, "s:1");
    assert.deepEqual(calls.map((c) => c.name), ["costs_create_link", "costs_list_links", "costs_revoke_link", "costs_revoke_link", "costs_rename_ledger",
      "costs_member_open", "costs_member_put_entry", "costs_member_delete_settlement"]);
    assert.deepEqual(calls[0].args, { p_ledger: LEDGER, p_expires_at: null });
    assert.deepEqual(calls[2].args, { p_ledger: LEDGER, p_link: null });
    assert.deepEqual(calls[3].args, { p_ledger: LEDGER, p_link: "l1" });
    assert.equal(calls[4].args.p_title.length, 80);
    assert.deepEqual(calls[5].args, { p_ledger: LEDGER, p_since_rev: 3 });
    const errs = [];
    for (const fn of [() => api.setLocked(LEDGER, true), () => api.rotateLink(LEDGER, "l1"), () => api.createLedger({ clientRef: "trip-1" }),
      () => api.open(TOKEN.slice(1)), () => api.putEntry(TOKEN.slice(2), TOKEN, {})]) {
      try { await fn(); assert.fail("should refuse"); } catch (e) { assert.ok(e instanceof CostLinkError); errs.push(e); }
    }
    assert.deepEqual(errs.map((e) => e.code), ["denied", "too_many_links", "failed", "gone", "gone"]);
    for (const e of errs) {
      assert.ok(!e.message.includes(TOKEN) && !e.message.includes(TOKEN.slice(4, 40)), e.message);
      assert.ok(!String(e.stack).includes(TOKEN.slice(4, 40)));
    }
  } finally { Object.assign(console, orig); }
  assert.ok(logged.every((l) => !l.includes(TOKEN.slice(4, 40))), "a log call carried the token");
});

test("the ?costsmock stand-in: owner shares, a guest joins and adds, balances move, revoke shuts the guest out", async () => {
  resetLinkProbe();
  const store = memStore();
  const owner = makeCostLinks(memoryCostsRpc({ uid: "u-owner", store }));
  const guestApi = makeCostLinks(memoryCostsRpc({ uid: null, store }));
  assert.equal(await guestApi.probe(), true, "gone on the zero token means 079 answers");
  const made = await owner.createLedger({
    clientRef: "trip-abc", title: "Porto", startsOn: "2027-05-12", endsOn: "2027-05-19", withLink: true,
    people: [{ ref: "me", name: "Bas", me: true }, { ref: "p0", name: "Sam" }],
    entries: [{ client_id: "abc:1", paid_by: "me", amount_cents: 6400, description: "Dinner", shares: { me: 3200, p0: 3200 }, currency: "EUR", category: "food", spent_on: "2027-05-12" }],
  });
  assert.equal(made.created, true);
  assert.match(made.link.token, /^[0-9a-f]{64}$/);
  const again = await owner.createLedger({ clientRef: "trip-abc", people: [{ ref: "me", name: "Bas", me: true }], entries: [], withLink: true });
  assert.equal(again.created, false);
  assert.equal(again.link, null, "a second import makes no second link");
  const listed = await owner.listLinks(made.ledger);
  assert.equal(listed.links.length, 1);
  assert.ok(!JSON.stringify(listed).includes(made.link.token), "the list never carries a token");

  let key = null;
  const g = linkLedger({ token: made.link.token, api: guestApi, onKey: (k) => { key = k; } });
  await g.load();
  assert.equal(g.state.joinFirst, true);
  assert.equal(g.title, "Porto");
  const sam = g.people.find((p) => p.name === "Sam");
  assert.equal(sam.claimed, false);
  await g.join({ person: sam.id });
  assert.match(key, /^[0-9a-f]{64}$/);
  assert.equal(g.state.joinFirst, false);
  assert.equal(g.balances()[ME], -3200, "Sam owes half of dinner");
  await g.putRow({ payer: ME, cents: 2000, split: { [ME]: 1000, [g.people.find((p) => p.name === "Bas").id]: 1000 }, desc: "Taxi", cat: "transport", currency: "EUR", amount: 20, rate: 1, date: "2027-05-13" });
  assert.equal(g.balances()[ME], -2200);
  const dinner = g.rows.find((r) => r.desc === "Dinner");
  await assert.rejects(g.deleteRow(dinner.id), (e) => e.code === "not_yours");
  await assert.rejects(guestApi.join(made.link.token, { name: "Sam" }), (e) => e.code === "name_taken");

  const m = linkLedger({ ledgerId: made.ledger, api: owner });
  await m.load();
  assert.equal(m.rows.length, 2, "the owner reads the guest's cost as a member");
  assert.equal(m.info.owner, true);
  await owner.setLocked(made.ledger, true);
  await g.load();
  assert.equal(g.state.locked, true);
  await assert.rejects(g.putRow({ payer: ME, cents: 100, split: { [ME]: 100 }, desc: "x", cat: "other" }), (e) => e.code === "locked");
  await owner.setLocked(made.ledger, false);

  const rot = await owner.rotateLink(made.ledger, listed.links[0].id);
  await assert.rejects(g.load(), (e) => e.code === "gone");
  assert.equal(g.state.gone, true);
  await owner.revokeLink(made.ledger, null);
  await assert.rejects(guestApi.open(rot.token, key), (e) => e.code === "gone");
  await assert.rejects(makeCostLinks(memoryCostsRpc({ uid: "u-other", store })).setLocked(made.ledger, true), (e) => e.code === "denied");
  assert.equal((await owner.memberOpen(made.ledger)).entries.length, 2, "revoking keeps the costs");
});
