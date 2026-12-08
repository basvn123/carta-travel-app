/**
 * costs/backends/group.js, a Friends group's ledger (migrations 058 and
 * 077; K1 reel tabs v2, G15 phase 2, build-plan-costs.md section C). The
 * same object as the phone back end. People are account uids; yours reads
 * as 'me'. Rows written before 077 (no shares) split as Settle up always
 * split them (ledger.js fromGroup). The database's rules decide who may
 * write: a joined member adds, the writer or the group's owner deletes, a
 * transfer is marked paid by one of its two people.
 *
 *   groupLedger({ groupId, me, isOwner, people, api })
 *     me       your account uid
 *     people   [{ id: uid, name }] the group's joined members (yours first)
 *     api      auth/groupExpenses.js (injected, so the tests need no network)
 */
import { fromGroup, toGroup } from '../../lib/costs/ledger.js';
import { ME, kasBalances, kasTransfers } from '../../lib/spend/model.js';

export function groupLedger({ groupId, me, isOwner = false, people = [], api, initial = null }) {
  // `initial`: a ledger already read (Friends' Settle up keeps it in its
  // store), so the first paint has the figures and no load is needed.
  let data = initial || { missing: true, expenses: [], settlements: [], payLinks: new Map() };
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  const pid = (uid) => (uid === me ? ME : uid);
  const uid = (id) => (id === ME ? me : id);
  const members = new Set(people.map((p) => p.id));
  // A person the group knows: you, or a joined member's uid.
  const uidOf = (id) => (id === ME ? me : members.has(id) ? id : null);
  const rows = () => data.expenses.map((e) => fromGroup(e, { me })).filter(Boolean);
  const settled = () => data.settlements.map((s) => ({ id: s.id, from: pid(s.from), to: pid(s.to), cents: s.amountCents, at: s.createdAt, by: pid(s.createdBy) }));
  const kasPeopleOf = () => people.map((p) => ({ id: pid(p.id), name: p.name || '', me: p.id === me }));
  const reload = async () => { data = await api.fetchGroupLedger(groupId); emit(); return { missing: data.missing }; };

  return {
    kind: 'group',
    available: true,
    caps: {
      edit: true,
      del: (row) => isOwner || row.by === ME,
      payLinks: true, lock: false, nudge: false,
      about: false, // the `about` column comes with migration 079, not applied
      guests: false,
    },
    get people() { return kasPeopleOf(); },
    get rows() { return rows(); },
    get settled() { return settled(); },
    get payLinks() { return data.payLinks; },
    get missing() { return data.missing; },
    balances() { return kasBalances(rows(), settled(), kasPeopleOf()); },
    transfers() { return kasTransfers(this.balances()); },
    load: reload,
    /** A canonical row; its clientId keeps a second send from adding it twice. -> { already } or { unmapped } */
    async putRow(row) {
      const out = toGroup(row, { clientId: row.clientId || null, uidOf });
      if (out.unmapped) return { unmapped: out.unmapped };
      const r = await api.putGroupExpense(groupId, me, out.payload);
      await reload();
      return r;
    },
    /** A row written with a client id, changed in place (077's column grant: the payer stays). */
    canEdit(row) { return Boolean(row?.clientId) && (isOwner || row.by === ME); },
    async updateRow(row) {
      const out = toGroup(row, { clientId: row.clientId, uidOf });
      if (out.unmapped) return { unmapped: out.unmapped };
      await api.updateGroupExpense(groupId, row.clientId, out.payload);
      await reload();
      return {};
    },
    async deleteRow(id) { await api.deleteGroupExpense(id); await reload(); },
    /** 058's rule: only one of the transfer's two people may mark it. */
    async markPaid(tr) {
      if (tr.from !== ME && tr.to !== ME) return { notYours: true };
      await api.markTransferPaid(groupId, me, { from: uid(tr.from), to: uid(tr.to), amountCents: tr.cents });
      await reload();
      return {};
    },
    async unmarkPaid(id) { await api.deleteSettlement(id); await reload(); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
