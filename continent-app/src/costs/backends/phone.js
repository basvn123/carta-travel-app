/**
 * costs/backends/phone.js, the trip's ledger on this phone (K1 reel tabs v2,
 * G15 phase 2, build-plan-costs.md section C). It reads and writes
 * `extras.expenses` and `extras.kas.settled` exactly as SpendPage does
 * today: stored rows keep their shape (lib/spend/model.js makeSpend), a
 * transfer marked paid is `{ id, from, to, cents, at }`. Every back end
 * returns the same object, so the Costs tab draws one ledger.
 *
 *   phoneLedger({ extras, people, toEur, save })
 *     extras   the trip's extras (dayPlanStore loadTripExtras)
 *     people   kasPeople(extras, { groupSize })
 *     toEur    lib/currency toEur, for an old row with no cents
 *     save     (patch) => void, merges into the extras and persists them
 */
import { fromPhone } from '../../lib/costs/ledger.js';
import { kasBalances, kasTransfers } from '../../lib/spend/model.js';

export function phoneLedger({ extras, people, toEur, save, now = () => Date.now() }) {
  let current = extras || {};
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  const write = (patch) => {
    current = { ...current, ...patch };
    save(patch);
    emit();
  };
  const kas = () => current.kas || { settled: [], nudged: {}, remind: {} };
  const rows = () => (current.expenses || []).map((r) => fromPhone(r, people, toEur)).filter(Boolean);

  return {
    kind: 'phone',
    available: true,
    caps: { edit: true, del: () => true, payLinks: false, lock: false, nudge: true, about: true, guests: false },
    people,
    get rows() { return rows(); },
    get settled() { return kas().settled || []; },
    balances() { return kasBalances(rows(), kas().settled, people); },
    transfers() { return kasTransfers(this.balances()); },
    async load() { return { missing: false }; },
    /** A stored row (makeSpend's shape): added, or replaced when its id is there. */
    async putRow(stored) {
      const list = current.expenses || [];
      const at = list.findIndex((x) => String(x.id) === String(stored.id));
      write({ expenses: at < 0 ? [...list, stored] : list.map((x, i) => (i === at ? stored : x)) });
    },
    canEdit() { return true; },
    async updateRow(stored) { return this.putRow(stored); },
    async deleteRow(id) {
      write({ expenses: (current.expenses || []).filter((x) => String(x.id) !== String(id)) });
    },
    async markPaid(tr) {
      const before = kas();
      const entry = { id: `s${now()}`, from: tr.from, to: tr.to, cents: tr.cents, at: now() };
      write({ kas: { ...before, settled: [...(before.settled || []), entry] } });
      return entry;
    },
    async unmarkPaid(id) {
      const before = kas();
      write({ kas: { ...before, settled: (before.settled || []).filter((s) => s.id !== id) } });
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
