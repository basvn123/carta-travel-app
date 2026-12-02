// K1 (reel tabs v2), G15 phase 2: costs shared by link, the client side of
// migration 079 (auth/costLinks.js, costs/backends/link.js). 079 is not
// applied anywhere these tests run: every rpc is a mock, no network.
import test from "node:test";
import assert from "node:assert/strict";
import { makeCostLinks, resetLinkProbe, linksKnownAvailable, tokenFromHash, linkUrl, LINK_ERRORS, CostLinkError } from "../src/auth/costLinks.js";
import { linkLedger, linkAvailable } from "../src/costs/backends/link.js";
import { pickBackend } from "../src/costs/pickBackend.js";
import { ME } from "../src/lib/spend/model.js";

const TOKEN = "ab".repeat(32);
const KEY = "cd".repeat(32);
const YOU = "11111111-1111-1111-1111-111111111111";
const SAM = "22222222-2222-2222-2222-222222222222";

/** PostgREST when 079 is not applied: every function is missing. */
const missingRpc = () => {
  const calls = [];
  const rpc = async (name, args) => { calls.push({ name, args }); return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}(${JSON.stringify(args)})` } }; };
  return { rpc, calls };
};

/** A small 079 in memory: one ledger, two people, its refusals as jsonb answers. */
function fake079({ refuse = null } = {}) {
  const calls = [];
  const db = { rev: 1, people: [{ id: YOU, name: "Bas", claimed: false, active: true }, { id: SAM, name: "Sam", claimed: true, active: true }], entries: [], settlements: [], keys: new Map() };
  let n = 0;
  const snap = (key) => ({
    ok: true, rev: db.rev, ledger: { id: null, title: "Lisbon", starts_on: null, ends_on: null, locked: false, created_at: "" },
    me: { person: db.keys.get(key) || null, owner: false, active: true }, people: db.people, entries: db.entries, settlements: db.settlements,
  });
  const fns = {
    costs_open: ({ p_token, p_key, p_since_rev }) => (p_token !== TOKEN ? { error: "gone" } : p_since_rev === db.rev ? { ok: true, unchanged: true, rev: db.rev } : snap(p_key)),
    costs_join: ({ p_token, p_name }) => { if (p_token !== TOKEN) return { error: "gone" }; db.keys.set(KEY, YOU); db.rev += 1; return { ok: true, person: YOU, key: KEY, rev: db.rev, name: p_name }; },
    costs_put_entry: ({ p_key, p_entry }) => {
      const who = db.keys.get(p_key);
      if (!who) return { error: "join_first" };
      const old = db.entries.find((e) => e.client_id === p_entry.client_id);
      if (old && old.created_by_person !== who) return { error: "not_yours" };
      const entry = { ...p_entry, id: old ? old.id : `e${(n += 1)}`, created_by_person: who };
      db.entries = [...db.entries.filter((e) => e !== old), entry];
      db.rev += 1;
      return { ok: true, rev: db.rev, entry };
    },
    costs_delete_entry: ({ p_key, p_client_id }) => {
      const e = db.entries.find((x) => x.client_id === p_client_id);
      if (!e) return { ok: true, already: true };
      if (e.created_by_person !== db.keys.get(p_key)) return { error: "not_yours" };
      db.entries = db.entries.filter((x) => x !== e); db.rev += 1;
      return { ok: true, rev: db.rev };
    },
    costs_put_settlement: ({ p_key, p_settlement }) => {
      const settlement = { ...p_settlement, id: `s${(n += 1)}`, created_by_person: db.keys.get(p_key) };
      db.settlements = [...db.settlements, settlement]; db.rev += 1;
      return { ok: true, rev: db.rev, settlement };
    },
    costs_delete_settlement: ({ p_client_id }) => { db.settlements = db.settlements.filter((s) => s.client_id !== p_client_id); db.rev += 1; return { ok: true, rev: db.rev }; },
  };
  const rpc = async (name, args) => {
    calls.push({ name, args });
    if (refuse && refuse.fn === name) return { data: { error: refuse.word }, error: null };
    return { data: fns[name](args), error: null };
  };
  return { rpc, calls, db };
}

const row = (o = {}) => ({ id: "1", desc: "Lunch", cat: "food", cents: 6400, amount: 64, currency: "EUR", rate: 1, payer: ME, split: { [ME]: 3200, [SAM]: 3200 }, date: "2027-01-12", ...o });

test("not available while 079 is missing: one probe, kept for the session, no further call", async () => {
  resetLinkProbe();
  const { rpc, calls } = missingRpc();
  const api = makeCostLinks(rpc);
  assert.equal(await api.probe(), false);
  assert.equal(await api.probe(), false);
  assert.equal(calls.length, 1, "the probe asks once");
  assert.equal(linksKnownAvailable(), false);
  assert.equal(linkAvailable(), false);
  assert.equal(pickBackend({ linkId: "x" }), "phone", "no link ledger is picked");
  await assert.rejects(api.open(TOKEN), (e) => e.code === "missing");
  assert.equal(calls.length, 1, "after missing, nothing is called again");
  const l = linkLedger();
  assert.equal(l.available, false);
  assert.deepEqual(l.rows, []);
});

test("available when the probe's answer is gone", async () => {
  resetLinkProbe();
  const { rpc } = fake079();
  const api = makeCostLinks(rpc);
  assert.equal(await api.probe(), true);
  assert.equal(linkAvailable(), true);
  assert.equal(pickBackend({ linkId: "x" }), "link");
  resetLinkProbe();
});

test("offline says nothing about 079: not available now, asked again later", async () => {
  resetLinkProbe();
  let calls = 0;
  const api = makeCostLinks(async () => { calls += 1; throw new Error("fetch failed"); });
  assert.equal(await api.probe(), false);
  assert.equal(await api.probe(), false);
  assert.equal(calls, 2);
  resetLinkProbe();
});

test("open, join, add, edit own, delete own, settle and undo", async () => {
  resetLinkProbe();
  const { rpc, db } = fake079();
  let kept = null;
  const led = linkLedger({ token: TOKEN, api: makeCostLinks(rpc), onKey: (k) => { kept = k; }, now: () => 1700000000000 });
  await led.load();
  assert.equal(led.state.joinFirst, true, "not joined: Who are you?");
  await assert.rejects(led.putRow(row()), (e) => e.code === "join_first");
  await led.join({ name: "Bas" });
  assert.equal(kept, KEY);
  assert.equal(led.state.joinFirst, false);
  assert.deepEqual(led.people.map((p) => p.id), [ME, SAM]);

  const put = await led.putRow(row());
  assert.equal(led.rows.length, 1);
  const r = led.rows[0];
  assert.equal(r.cents, 6400);
  assert.equal(r.payer, ME);
  assert.equal(r.by, ME);
  assert.equal(db.entries[0].paid_by, YOU, "me is written as my person uuid");
  assert.deepEqual(led.balances(), { [ME]: 3200, [SAM]: -3200 });

  assert.equal(led.canEdit(r), true);
  await led.putRow({ ...r, cents: 9000, amount: 90, split: { [ME]: 4500, [SAM]: 4500 } });
  assert.equal(led.rows.length, 1, "the same client id is an edit");
  assert.equal(led.rows[0].cents, 9000);
  assert.equal(put.clientId, led.rows[0].clientId);

  const [tr] = led.transfers();
  assert.deepEqual([tr.from, tr.to, tr.cents], [SAM, ME, 4500]);
  const paid = await led.markPaid(tr);
  assert.ok(paid.id);
  assert.deepEqual(led.balances(), { [ME]: 0, [SAM]: 0 });
  await led.unmarkPaid(paid.id);
  assert.equal(led.settled.length, 0);

  await led.deleteRow(led.rows[0].id);
  assert.equal(led.rows.length, 0);
});

test("someone else's cost: no delete, no edit; a transfer between others is not mine to mark", async () => {
  resetLinkProbe();
  const { rpc, db } = fake079();
  db.entries.push({ id: "x1", client_id: "sam:1", paid_by: SAM, amount_cents: 1000, description: "Taxi", shares: { [SAM]: 500, [YOU]: 500 }, currency: "EUR", category: "transport", created_by_person: SAM });
  const led = linkLedger({ token: TOKEN, key: null, api: makeCostLinks(rpc) });
  await led.join({ name: "Bas" });
  const theirs = led.rows[0];
  assert.equal(led.caps.del(theirs), false);
  assert.equal(led.canEdit(theirs), false);
  await assert.rejects(led.deleteRow(theirs.id), (e) => e.code === "not_yours");
  assert.deepEqual(await led.markPaid({ from: SAM, to: "33333333-3333-3333-3333-333333333333", cents: 100 }), { notYours: true });
});

test("each error word comes back as its code; the screen ones land in state", async () => {
  for (const word of LINK_ERRORS) {
    resetLinkProbe();
    const { rpc } = fake079({ refuse: { fn: "costs_open", word } });
    const led = linkLedger({ token: TOKEN, api: makeCostLinks(rpc) });
    await assert.rejects(led.load(), (e) => e instanceof CostLinkError && e.code === word, word);
  }
  for (const [word, flag] of [["gone", "gone"], ["locked", "locked"], ["too_many", "tooMany"], ["join_first", "joinFirst"]]) {
    const { rpc } = fake079({ refuse: { fn: "costs_open", word } });
    const led = linkLedger({ token: TOKEN, api: makeCostLinks(rpc) });
    await led.load().catch(() => {});
    assert.equal(led.state[flag], true, word);
  }
  const { rpc } = fake079({ refuse: { fn: "costs_open", word: "something_new" } });
  await assert.rejects(linkLedger({ token: TOKEN, api: makeCostLinks(rpc) }).load(), (e) => e.code === "failed");
  const denied = makeCostLinks(async () => ({ data: null, error: { code: "42501", message: "permission denied" } }));
  await assert.rejects(denied.open(TOKEN), (e) => e.code === "denied");
});

test("the token and the key never appear in a thrown message", async () => {
  resetLinkProbe();
  const seen = [];
  const leaky = async (name, args) => ({ data: null, error: { code: "XX000", message: `boom ${JSON.stringify(args)}`, details: TOKEN } });
  const api = makeCostLinks(leaky);
  for (const call of [() => api.open(TOKEN, KEY), () => api.join(TOKEN, { name: "Bas" }), () => api.putEntry(TOKEN, KEY, {}), () => api.deleteEntry(TOKEN, KEY, "a"), () => api.putSettlement(TOKEN, KEY, {}), () => api.deleteSettlement(TOKEN, KEY, "a")]) {
    await call().catch((e) => seen.push(e));
  }
  const { rpc } = fake079({ refuse: { fn: "costs_open", word: "gone" } });
  await linkLedger({ token: TOKEN, key: KEY, api: makeCostLinks(rpc) }).load().catch((e) => seen.push(e));
  await makeCostLinks(async () => { throw new Error(`net ${TOKEN}`); }).open(TOKEN).catch((e) => seen.push(e));
  assert.equal(seen.length, 8);
  for (const e of seen) {
    const all = `${e.message} ${e.stack} ${JSON.stringify(e)} ${String(e.cause || "")}`;
    assert.ok(!all.includes(TOKEN) && !all.includes(KEY), e.message);
  }
  // A token that is not 64 hex is not sent at all.
  let sent = 0;
  await makeCostLinks(async () => { sent += 1; return { data: {}, error: null }; }).open("short").catch(() => {});
  assert.equal(sent, 0);
});

test("the token lives in the fragment, never the query", () => {
  assert.equal(tokenFromHash(`#costs=${TOKEN}`), TOKEN);
  assert.equal(tokenFromHash(`#lang=nl&costs=${TOKEN}`), TOKEN);
  assert.equal(tokenFromHash("#costs=nothex"), null);
  const url = linkUrl("https://example.org/nl/?tab=trips", TOKEN);
  assert.equal(new URL(url).search, "");
  assert.equal(new URL(url).hash, `#costs=${TOKEN}`);
  assert.throws(() => linkUrl("https://example.org/", "short"), (e) => !e.message.includes("short"));
});
