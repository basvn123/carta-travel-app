// K1 (reel tabs v2), G15 phase 2: the three ledger back ends share one shape
// (src/costs/backends/*.js) and useLedger picks one (pickBackend). The phone
// back end writes the stored shapes SpendPage writes today; the group back
// end keeps 058's rules; the link back end is not available until migration
// 079 is applied by the owner.
import test from "node:test";
import assert from "node:assert/strict";
import { phoneLedger } from "../src/costs/backends/phone.js";
import { groupLedger } from "../src/costs/backends/group.js";
import { linkAvailable, linkLedger } from "../src/costs/backends/link.js";
import { pickBackend } from "../src/costs/pickBackend.js";
import { clientIdOf, fromPhone } from "../src/lib/costs/ledger.js";
import { ME, kasPeople, makeSpend } from "../src/lib/spend/model.js";

const KEYS = ["kind", "available", "caps", "people", "rows", "settled", "load", "putRow", "deleteRow", "markPaid", "unmarkPaid", "subscribe"];
const PEOPLE = kasPeople({ people: [{ id: "p0", name: "Sam", userId: null }] }, { groupSize: 2 });

test("every back end has the same shape", () => {
  const p = phoneLedger({ extras: {}, people: PEOPLE, save: () => {} });
  const g = groupLedger({ groupId: "g", me: "u1", api: {} });
  const l = linkLedger();
  for (const b of [p, g, l]) for (const k of KEYS) assert.ok(k in b, `${b.kind}: ${k}`);
});

test("phone: rows and paid transfers keep today's stored shapes", async () => {
  let stored = { expenses: [], kas: { settled: [], nudged: {}, remind: {} } };
  const save = (patch) => { stored = { ...stored, ...patch }; };
  const led = phoneLedger({ extras: stored, people: PEOPLE, save, now: () => 1000 });
  let ticks = 0;
  led.subscribe(() => { ticks += 1; });
  const row = makeSpend({ amount: 40, rate: 1, payer: "p0", mode: "all" }, PEOPLE, { id: "r1" });
  await led.putRow(row);
  assert.deepEqual(stored.expenses, [row], "the row is stored as makeSpend made it");
  assert.equal(led.rows.length, 1);
  assert.equal(led.balances().p0, 2000);
  const entry = await led.markPaid({ from: ME, to: "p0", cents: 2000 });
  assert.deepEqual(entry, { id: "s1000", from: ME, to: "p0", cents: 2000, at: 1000 });
  assert.deepEqual(stored.kas.nudged, {}, "the rest of kas is kept");
  assert.equal(led.balances().p0, 0);
  await led.unmarkPaid("s1000");
  await led.deleteRow("r1");
  assert.deepEqual(stored.expenses, []);
  assert.equal(ticks, 4);
});

const fakeApi = () => {
  const calls = [];
  let db = { missing: false, expenses: [], settlements: [], payLinks: new Map() };
  return {
    calls,
    fetchGroupLedger: async () => db,
    putGroupExpense: async (g, me, payload) => {
      calls.push(["put", payload]);
      if (db.expenses.some((e) => e.clientId === payload.client_id)) return { already: true };
      db = { ...db, expenses: [...db.expenses, { id: `e${db.expenses.length}`, paidBy: payload.paid_by, amountCents: payload.amount_cents, description: payload.description, splitAmong: payload.split_among, shares: payload.shares, clientId: payload.client_id, createdBy: me }] };
      return { already: false };
    },
    deleteGroupExpense: async (id) => { db = { ...db, expenses: db.expenses.filter((e) => e.id !== id) }; },
    markTransferPaid: async (g, me, t) => { calls.push(["paid", t]); db = { ...db, settlements: [...db.settlements, { id: "s0", from: t.from, to: t.to, amountCents: t.amountCents, createdBy: me }] }; },
    deleteSettlement: async () => { db = { ...db, settlements: [] }; },
  };
};

test("group: a phone row goes in once, balances read with your uid as me, 058's rules kept", async () => {
  const api = fakeApi();
  const led = groupLedger({ groupId: "g1", me: "u-me", people: [{ id: "u-me", name: "" }, { id: "u-sam", name: "Sam" }], api });
  await led.load();
  const row = fromPhone(makeSpend({ amount: 30, rate: 1, payer: "me", mode: "all" }, PEOPLE, { id: "r2" }), PEOPLE);
  // The phone's crew id must be mapped to the member's uid before the move.
  assert.deepEqual(await led.putRow({ ...row, clientId: clientIdOf("plan", row.id) }), { unmapped: ["p0"] });
  const mapped = { ...row, split: { [ME]: 1500, "u-sam": 1500 }, clientId: clientIdOf("plan", row.id) };
  assert.deepEqual(await led.putRow(mapped), { already: false });
  assert.deepEqual(await led.putRow(mapped), { already: true }, "a second send adds nothing");
  assert.equal(led.rows.length, 1);
  assert.equal(led.rows[0].by, ME);
  assert.equal(led.balances()[ME], 1500);
  assert.ok(led.caps.del(led.rows[0]), "the writer may delete");
  assert.equal(led.caps.del({ by: "u-sam" }), false, "not another's row unless owner");
  assert.deepEqual(await led.markPaid({ from: "u-sam", to: "u-x", cents: 5 }), { notYours: true });
  await led.markPaid({ from: "u-sam", to: ME, cents: 1500 });
  assert.deepEqual(api.calls.at(-1), ["paid", { from: "u-sam", to: "u-me", amountCents: 1500 }]);
  assert.equal(led.balances()[ME], 0);
});

test("link: not available, reads nothing, refuses writes", async () => {
  assert.equal(linkAvailable(), false);
  const l = linkLedger();
  assert.equal(l.available, false);
  assert.deepEqual(await l.load(), { missing: true });
  await assert.rejects(l.putRow({}), /not available/);
});

test("which ledger a trip reads", () => {
  assert.equal(pickBackend({}), "phone");
  assert.equal(pickBackend({ groupId: "g" }), "phone", "signed out: the phone");
  assert.equal(pickBackend({ groupId: "g", me: "u" }), "group");
  assert.equal(pickBackend({ moved: { backend: "group", id: "g2" }, me: "u" }), "group");
  assert.equal(pickBackend({ linkId: "l1" }), "phone", "no link ledgers before 079");
  assert.equal(pickBackend({ linkId: "l1", links: true }), "link");
  assert.equal(pickBackend({ moved: { backend: "link", id: "l" } }), "phone");
});
