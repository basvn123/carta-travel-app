/**
 * costs/backends/groupMemory.js, a group ledger kept in memory with the same
 * calls as auth/groupExpenses.js (K1 reel tabs v2, G15 phase 2). Two users:
 * the node tests (a back end that fails on a chosen insert), and the
 * ?friendsmock seam, where no database is reached. It keeps 077's rule that
 * matters for the move: a second insert of the same client id answers
 * "already there" (23505) and adds nothing.
 *
 *   memoryGroupApi({ expenses, settlements, payLinks, failOn })
 *     failOn   the n-th insert (1-based) throws, once, as a dropped network would
 */
export function memoryGroupApi({ expenses = [], settlements = [], payLinks = new Map(), failOn = 0 } = {}) {
  const db = { expenses: [...expenses], settlements: [...settlements], payLinks };
  let inserts = 0;
  let seq = 0;
  const nextId = (p) => { seq += 1; return `${p}-${Date.now().toString(36)}-${seq}`; };
  return {
    db,
    async fetchGroupLedger() {
      return { missing: false, expenses: db.expenses.map((e) => ({ ...e })), settlements: db.settlements.map((s) => ({ ...s })), payLinks: db.payLinks };
    },
    async putGroupExpense(groupId, userId, p) {
      inserts += 1;
      if (failOn && inserts === failOn) throw new Error('network');
      if (p.client_id && db.expenses.some((e) => e.clientId === p.client_id)) return { already: true };
      db.expenses.unshift({
        id: nextId('e'), paidBy: p.paid_by, amountCents: p.amount_cents, description: p.description, splitAmong: p.split_among,
        createdBy: userId, createdAt: new Date().toISOString(), shares: p.shares || null, currency: p.currency || 'EUR',
        amountOrig: p.amount_orig ?? null, rate: p.rate ?? null, category: p.category || null, clientId: p.client_id || null,
        spentOn: p.spent_on || null, about: null, updatedAt: null,
      });
      return { already: false };
    },
    async updateGroupExpense(groupId, clientId, p) {
      const e = db.expenses.find((x) => x.clientId === clientId);
      if (!e) return;
      Object.assign(e, {
        amountCents: p.amount_cents ?? e.amountCents, description: p.description ?? e.description, splitAmong: p.split_among ?? e.splitAmong,
        shares: p.shares ?? e.shares, currency: p.currency ?? e.currency, amountOrig: p.amount_orig ?? e.amountOrig, rate: p.rate ?? e.rate,
        category: p.category ?? e.category, spentOn: p.spent_on ?? e.spentOn, updatedAt: new Date().toISOString(),
      });
    },
    async deleteGroupExpense(id) { db.expenses = db.expenses.filter((e) => e.id !== id); },
    async markTransferPaid(groupId, userId, { from, to, amountCents }) {
      db.settlements.unshift({ id: nextId('st'), from, to, amountCents, createdBy: userId, createdAt: new Date().toISOString() });
    },
    async deleteSettlement(id) { db.settlements = db.settlements.filter((s) => s.id !== id); },
  };
}

/* One shared in-memory ledger a group for the seam, so a reload of the tab
   inside one page visit reads what the move wrote. */
const seamApis = new Map();
export function seamGroupApi(groupId) {
  if (!seamApis.has(groupId)) seamApis.set(groupId, memoryGroupApi());
  return seamApis.get(groupId);
}
