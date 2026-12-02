/**
 * costs/backends/link.js, a ledger shared by link with people who have no
 * account (K1 reel tabs v2, G15 phase 2, build-plan-costs.md sections A and
 * C). Its database part is migration 079 (closed tables, checked
 * functions), which is written separately and applied only by the owner.
 * Until then this back end answers "not available": it reads nothing,
 * writes nothing, makes no network call, and no screen offers link sharing
 * (`linkAvailable()` is false).
 *
 * The shape is the one every back end returns, so the Costs tab can take it
 * up unchanged once 079 is live (the functions it will call are named in
 * the plan: costs_open, costs_join, costs_put_entry, costs_delete_entry,
 * costs_put_settlement, costs_delete_settlement).
 */
import { ME } from '../../lib/spend/model.js';

/** Whether link ledgers exist: false until migration 079 is applied and this is switched on. */
export const LINK_LEDGERS = false;
export const linkAvailable = () => LINK_LEDGERS;

const unavailable = async () => { throw Object.assign(new Error('link ledgers are not available yet'), { code: 'not_available' }); };

export function linkLedger() {
  return {
    kind: 'link',
    available: false,
    caps: { edit: false, del: () => false, payLinks: false, lock: false, nudge: false, about: false, guests: false },
    people: [{ id: ME, name: '', me: true }],
    rows: [],
    settled: [],
    balances: () => ({}),
    transfers: () => [],
    load: async () => ({ missing: true }),
    putRow: unavailable,
    deleteRow: unavailable,
    markPaid: unavailable,
    unmarkPaid: unavailable,
    subscribe: () => () => {},
  };
}
