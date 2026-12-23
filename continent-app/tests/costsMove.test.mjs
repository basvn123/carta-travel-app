// costsMove.test.mjs (K1 reel tabs v2, G15 phase 2, build-plan-costs.md
// commit 4): the move of the phone ledger into a Friends group ledger.
// Runs against costs/backends/groupMemory.js, a back end in memory; no
// database is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kasPeople, makeSpend, ME } from '../src/lib/spend/model.js';
import { toGroup, clientIdOf } from '../src/lib/costs/ledger.js';
import { planMove, runMove, movedMarker, canUndoMove, suggestMember } from '../src/lib/costs/move.js';
import { memoryGroupApi } from '../src/costs/backends/groupMemory.js';
import { groupLedger } from '../src/costs/backends/group.js';
import { pickBackend, groupOfPlan } from '../src/costs/pickBackend.js';

const PLAN = 'plan-1';
const people = kasPeople({ people: [{ name: 'Sam', userId: null }, { name: 'Jo', userId: null }] });
const toEur = (a) => a;
const row = (id, o) => makeSpend({ currency: 'EUR', rate: 1, src: 'hand', ...o }, people, { id, date: '2026-05-12' });
const extras = () => ({
  people: [{ name: 'Sam', userId: null }, { name: 'Jo', userId: null }],
  expenses: [
    row('1', { amount: 30, cat: 'food', desc: 'Lunch', payer: 'me', mode: 'all' }),
    row('2', { amount: 12, cat: 'transport', desc: 'Tram', payer: 'p0', mode: 'all' }),
    row('3', { amount: 45, cat: 'food', desc: 'Dinner', payer: 'p1', mode: 'all' }),
    row('4', { amount: 20, cat: 'activities', desc: 'Museum', payer: 'me', mode: 'all' }),
    row('5', { amount: 8.5, cat: 'other', desc: 'Sun cream', payer: 'me', mode: 'me' }),
  ],
  kas: { settled: [{ id: 'k1', from: 'p0', to: 'p1', cents: 500 }], nudged: {}, remind: {} },
});
const MAP = { p0: 'u-sam', p1: 'u-jo' };
const uidOf = (id) => ({ ...MAP, [ME]: 'u-me' })[id] || null;
const putWith = (api) => async (r, clientId) => {
  const o = toGroup(r, { clientId, uidOf });
  if (o.unmapped) throw new Error('unmapped');
  await api.putGroupExpense('g1', 'u-me', o.payload);
};

test('planMove: shared rows go, private stays, people to match', () => {
  const p = planMove({ extras: extras(), people, toEur, planKey: PLAN });
  assert.equal(p.send.length, 4);
  assert.equal(p.kept.priv, 1);
  assert.equal(p.settledKept, 1);
  assert.deepEqual(p.needs.sort(), ['p0', 'p1']);
  assert.equal(p.send[0].clientId, clientIdOf(PLAN, p.send[0].row.id));
});

test('a failure on the third row leaves no doubled and no lost cost; a second run finishes', async () => {
  const api = memoryGroupApi({ failOn: 3 });
  const p = planMove({ extras: extras(), people, toEur, planKey: PLAN });
  const marks = [];
  const first = await runMove({ send: p.send, put: putWith(api), onBatch: (sent, done) => marks.push({ sent, done }), batch: 1 });
  assert.ok(first.failed);
  assert.equal(first.sent.length, 2);
  assert.equal(api.db.expenses.length, 2);
  assert.equal(marks.at(-1).done, false);
  // The marker of a stopped move keeps the phone ledger live.
  const half = movedMarker({ groupId: 'g1', sent: first.sent, map: MAP, done: false, planKey: PLAN });
  assert.equal(pickBackend({ moved: half, me: 'u-me' }), 'phone');
  // Resume with what was sent; then a full rerun from scratch adds nothing.
  const second = await runMove({ send: p.send, put: putWith(api), already: first.sent });
  assert.equal(second.failed, null);
  assert.equal(api.db.expenses.length, 4);
  const third = await runMove({ send: p.send, put: putWith(api) });
  assert.equal(third.failed, null);
  assert.equal(api.db.expenses.length, 4);
  const total = api.db.expenses.reduce((a, e) => a + e.amountCents, 0);
  assert.equal(total, 3000 + 1200 + 4500 + 2000);
  // Every row's shares add up to its cost.
  api.db.expenses.forEach((e) => assert.equal(Object.values(e.shares).reduce((a, b) => a + b, 0), e.amountCents));
  const done = movedMarker({ groupId: 'g1', sent: third.sent, map: MAP, done: true, planKey: PLAN });
  assert.equal(pickBackend({ moved: done, me: 'u-me' }), 'group');
});

test('after the move the group ledger works: balances sum to zero, mark as paid, remove by the writer', async () => {
  const api = memoryGroupApi();
  const p = planMove({ extras: extras(), people, toEur, planKey: PLAN });
  await runMove({ send: p.send, put: putWith(api) });
  const members = [{ id: 'u-me', name: 'Bas' }, { id: 'u-sam', name: 'Sam' }, { id: 'u-jo', name: 'Jo' }];
  const g = groupLedger({ groupId: 'g1', me: 'u-me', people: members, api });
  await g.load();
  assert.equal(g.rows.length, 4);
  const net = g.balances();
  assert.equal(Object.values(net).reduce((a, b) => a + b, 0), 0);
  const moved = movedMarker({ groupId: 'g1', sent: p.send.map((s) => String(s.row.id)), map: MAP, done: true, planKey: PLAN });
  assert.equal(canUndoMove(moved, g.rows, g.settled), true);
  const tr = g.transfers().find((x) => x.from === ME || x.to === ME);
  if (tr) {
    await g.markPaid(tr);
    assert.equal(g.settled.length, 1);
    assert.equal(canUndoMove(moved, g.rows, g.settled), false);
  }
  const mine = g.rows.find((r) => r.by === ME);
  assert.equal(g.caps.del(mine), true);
  await g.deleteRow(mine.id);
  assert.equal(g.rows.length, 3);
});

test('undo is refused once someone else added a cost', async () => {
  const api = memoryGroupApi();
  const p = planMove({ extras: extras(), people, toEur, planKey: PLAN });
  await runMove({ send: p.send, put: putWith(api) });
  await api.putGroupExpense('g1', 'u-sam', { paid_by: 'u-sam', amount_cents: 900, description: 'Coffee', split_among: ['u-sam', 'u-me'], shares: { 'u-sam': 450, 'u-me': 450 }, client_id: 'x:1' });
  const g = groupLedger({ groupId: 'g1', me: 'u-me', people: [], api });
  await g.load();
  const moved = movedMarker({ groupId: 'g1', sent: p.send.map((s) => String(s.row.id)), map: MAP, done: true, planKey: PLAN });
  assert.equal(canUndoMove(moved, g.rows, g.settled), false);
});

test('suggestMember and groupOfPlan', () => {
  const members = [{ userId: 'u-sam', name: 'Sam de Vries' }, { userId: 'u-lea', name: 'Léa Dubois' }];
  assert.equal(suggestMember('sam', members)?.userId, 'u-sam');
  assert.equal(suggestMember('Lea', members)?.userId, 'u-lea');
  assert.equal(suggestMember('Jo', members), null);
  const groups = [{ id: 'g1', bookedPlanId: 'p1', myStatus: 'joined' }, { id: 'g2', bookedPlanId: 'p2', myStatus: 'invited' }];
  assert.equal(groupOfPlan('p1', groups)?.id, 'g1');
  assert.equal(groupOfPlan('p2', groups), null);
  assert.equal(groupOfPlan(null, groups), null);
});
