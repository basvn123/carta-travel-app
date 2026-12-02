// K1 (reel tabs v2), G15 phase 2: one row shape for the phone, group and link
// ledgers (src/lib/costs/ledger.js). Round trips keep every cent, client ids
// are stable, shares add up exactly (the leftover cent to the largest share),
// and a mirror row never enters a balance.
import test from "node:test";
import assert from "node:assert/strict";
import {
  ABOUT, cleanAbout, clientIdOf, planTag, fitShares, equalShares, fromPhone, fromGroup, fromLink, toPhone, toGroup, toLink,
} from "../src/lib/costs/ledger.js";
import { ME, kasBalances, kasPeople, makeSpend, splitSum } from "../src/lib/spend/model.js";
import { splitCents } from "../src/together/settle.js";

const PEOPLE = kasPeople({ people: [{ id: "p0", name: "Sam", userId: null }, { id: "p1", name: "Jo", userId: null }] }, { groupSize: 3 });
const ME_UID = "00000000-0000-4000-8000-000000000001";
const SAM_UID = "00000000-0000-4000-8000-000000000002";
const JO_UID = "00000000-0000-4000-8000-000000000003";
const UID = { me: ME_UID, p0: SAM_UID, p1: JO_UID };

test("about keys: three kinds, anything else is dropped", () => {
  assert.equal(ABOUT.travel, "travel");
  assert.equal(ABOUT.stay("lis"), "stay:lis");
  assert.equal(ABOUT.leg("lis", "opo"), "leg:lis-opo");
  assert.equal(cleanAbout("stay:lis"), "stay:lis");
  assert.equal(cleanAbout("food"), null);
  assert.equal(cleanAbout("stay:<b>"), null);
  assert.equal(cleanAbout(42), null);
});

test("client ids are stable and short", () => {
  assert.equal(planTag("plan-1"), planTag("plan-1"));
  assert.notEqual(planTag("plan-1"), planTag("plan-2"));
  assert.match(planTag("x"), /^[0-9a-f]{8}$/);
  assert.equal(clientIdOf("plan-1", "1733000000000"), `${planTag("plan-1")}:1733000000000`);
  assert.ok(clientIdOf("p", "x".repeat(100)).length <= 64);
});

test("shares add up exactly; the leftover cent goes to the largest share", () => {
  assert.deepEqual(fitShares({ a: 333.4, b: 333.4, c: 333.6 }, 1001), { a: 333, b: 333, c: 335 });
  assert.equal(splitSum(fitShares({ a: 10, b: 20 }, 31)), 31);
  assert.deepEqual(fitShares({}, 100), {});
  assert.deepEqual(equalShares(1001, ["b", "a", "c"]), { b: 334, a: 334, c: 333 });
});

test("phone to group to phone keeps every cent and the shares", () => {
  const raw = makeSpend({ amount: 90, currency: "EUR", rate: 1, cat: "food", desc: "Dinner", payer: "p0", mode: "all", date: "2027-05-14", about: "stay:lis" }, PEOPLE, { id: "1733" });
  assert.equal(raw.about, "stay:lis", "makeSpend keeps a valid about");
  const row = fromPhone(raw, PEOPLE);
  assert.equal(row.about, "stay:lis");
  assert.equal(row.by, ME);
  const cid = clientIdOf("plan-1", row.id);
  const { payload } = toGroup(row, { clientId: cid, uidOf: (id) => UID[id] || null });
  assert.equal(payload.amount_cents, 9000);
  assert.equal(payload.paid_by, SAM_UID);
  assert.equal(splitSum(payload.shares), 9000);
  assert.deepEqual([...payload.split_among].sort(), [ME_UID, SAM_UID, JO_UID].sort());
  assert.equal(payload.client_id, cid);
  assert.equal(payload.spent_on, "2027-05-14");
  // Read back as the group ledger returns it.
  const back = fromGroup({ id: "g1", paidBy: payload.paid_by, amountCents: payload.amount_cents, description: payload.description, splitAmong: payload.split_among, shares: payload.shares, currency: "EUR", category: "food", spentOn: payload.spent_on, about: payload.about, createdBy: ME_UID, clientId: cid }, { me: ME_UID });
  assert.equal(back.cents, 9000);
  assert.equal(back.mine, row.mine);
  assert.equal(back.by, ME);
  assert.equal(back.about, "stay:lis");
  const mirror = toPhone(back);
  assert.equal(mirror.mirror, true);
  assert.equal(mirror.mineCents, row.mine);
  assert.equal(fromPhone(mirror, PEOPLE).mirror, true);
});

test("a person with no account stops the move to a group", () => {
  const row = fromPhone(makeSpend({ amount: 30, rate: 1, payer: "me", mode: "all" }, PEOPLE, { id: "2" }), PEOPLE);
  const r = toGroup(row, { clientId: "x:2", uidOf: (id) => (id === "p1" ? null : UID[id]) });
  assert.deepEqual(r.unmapped, ["p1"]);
});

test("a 058 row with no shares splits as Settle up always did", () => {
  const e = { id: "g2", paidBy: SAM_UID, amountCents: 1001, splitAmong: [SAM_UID, ME_UID, JO_UID], createdBy: SAM_UID };
  const row = fromGroup(e, { me: ME_UID });
  const old = splitCents(1001, e.splitAmong);
  assert.equal(row.split[ME], old.get(ME_UID));
  assert.equal(row.split[SAM_UID], old.get(SAM_UID));
  assert.equal(splitSum(row.split), 1001);
  assert.equal(row.payer, SAM_UID);
});

test("phone to link and back", () => {
  const row = fromPhone(makeSpend({ amount: 12.5, currency: "EUR", rate: 1, payer: "me", mode: "all" }, PEOPLE, { id: "3" }), PEOPLE);
  const e = toLink(row, { clientId: "c:3", meId: "person-me" });
  assert.equal(e.paid_by, "person-me");
  assert.equal(splitSum(e.shares), 1250);
  const back = fromLink({ id: "l1", ...e, created_by_person: "person-me" }, { me: "person-me" });
  assert.equal(back.cents, 1250);
  assert.equal(back.payer, ME);
  assert.equal(back.mine, row.mine);
  assert.equal(fromLink({ id: "bad", amount_cents: 100, shares: { a: 50 } }), null, "shares that do not add up are refused");
});

test("mirror rows never enter the balances", () => {
  const a = fromPhone(makeSpend({ amount: 30, rate: 1, payer: "p0", mode: "all" }, PEOPLE, { id: "4" }), PEOPLE);
  const m = fromPhone(toPhone({ ...a, id: "g4" }), PEOPLE);
  const net = kasBalances([a, m], [], PEOPLE);
  assert.equal(net.p0, 2000, "only the live row counts");
  assert.equal(Object.values(net).reduce((n, v) => n + v, 0), 0);
});

test("a stored row with no about keeps its shape (no new field written)", () => {
  const raw = makeSpend({ amount: 5, rate: 1, payer: "me", mode: "me" }, PEOPLE, { id: "5" });
  assert.equal("about" in raw, false);
  assert.equal("mirror" in raw, false);
});
