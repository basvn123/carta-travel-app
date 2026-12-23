/**
 * costs/move.js, "Share these costs with your group": the phone ledger's
 * costs into a Friends group ledger (K1 reel tabs v2, G15 phase 2,
 * build-plan-costs.md section B). Pure apart from the `put` it is handed, so
 * node tests it with a back end that fails half way.
 *
 * The rules:
 *   - additive: rows are inserted, nothing on the phone is deleted; the
 *     phone keeps its rows and `extras.kas.moved` says where they went;
 *   - idempotent: each row carries clientIdOf(planKey, row.id), and the
 *     group table refuses a second row with the same client id, so a second
 *     tap or a resumed move adds nothing;
 *   - a failure half way leaves `moved` with `done: false` and the rows sent
 *     so far; the Costs tab keeps reading the phone until a run finishes;
 *   - private ("Only me") rows, rows with no payer and memory rows stay on
 *     the phone; transfers marked paid stay on the phone too (058 lets only
 *     one of a transfer's two people write it);
 *   - undo while the group holds only what the move wrote and nobody has
 *     marked a payment there.
 */
import { ME } from '../spend/model.js';
import { clientIdOf, fromPhone } from './ledger.js';

/** The people a row names: its payer and everyone in its split. */
const idsOf = (row) => [...new Set([row.payer, ...Object.keys(row.split || {})].filter(Boolean))];

/**
 * What a move would send.
 *   extras   the trip's extras (expenses, kas)
 *   people   kasPeople()
 *   toEur    lib/currency toEur
 *   planKey  the trip's plan key
 * -> { send [{ row, clientId }], kept { priv, legacy }, settledKept, needs [personId] }
 *    `needs` are the people (not you) the sent rows name: each must be matched to a member.
 */
export function planMove({ extras, people, toEur, planKey }) {
  const send = [];
  const kept = { priv: 0, legacy: 0 };
  const needs = new Set();
  for (const raw of extras?.expenses || []) {
    if (raw?.mirror) continue;
    const row = fromPhone(raw, people, toEur);
    if (!row) continue;
    if (row.priv) { kept.priv += 1; continue; }
    if (row.legacy || !row.payer) { kept.legacy += 1; continue; }
    send.push({ row, clientId: clientIdOf(planKey, row.id) });
    idsOf(row).forEach((id) => { if (id !== ME) needs.add(id); });
  }
  return { send, kept, settledKept: (extras?.kas?.settled || []).length, needs: [...needs] };
}

/**
 * A member suggested for a person on the phone: the one whose first name is
 * the person's name (case and accents ignored), else null. Only a suggestion;
 * nobody is matched without a tap.
 */
export function suggestMember(name, members) {
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  const n = norm(name).split(/\s+/)[0];
  if (!n) return null;
  return members.find((m) => norm(m.name).split(/\s+/)[0] === n) || null;
}

/**
 * Sends the rows, one at a time, in order. `put(row, clientId)` resolves on
 * success (an "already there" answer is a success). After each `batch` rows,
 * and at the end or on a failure, `onBatch(sentRowIds)` is called with every
 * row id sent so far, so the caller can write the marker.
 * -> { sent [rowId], failed: error | null }
 */
export async function runMove({ send, put, onBatch = () => {}, batch = 5, already = [] }) {
  const sent = [...already];
  const skip = new Set(already.map(String));
  let since = 0;
  for (const { row, clientId } of send) {
    if (skip.has(String(row.id))) continue;
    try {
      await put(row, clientId);
    } catch (failed) {
      await onBatch([...sent], false);
      return { sent, failed };
    }
    sent.push(String(row.id));
    since += 1;
    if (since >= batch) { since = 0; await onBatch([...sent], false); }
  }
  await onBatch([...sent], true);
  return { sent, failed: null };
}

/** The marker the phone keeps: where the costs went and which rows. */
export function movedMarker({ groupId, sent, map, done, at = Date.now(), planKey }) {
  return {
    backend: 'group', id: groupId, at, done: Boolean(done), ids: [...sent],
    cids: sent.map((id) => clientIdOf(planKey, id)), map: { ...map },
  };
}

/**
 * Undo is offered while the group ledger holds only rows this move wrote
 * (by their client id) and no payment has been marked there.
 *   rows     the group ledger's canonical rows
 *   settled  its settlements
 */
export function canUndoMove(moved, rows, settled) {
  if (!moved?.cids?.length) return false;
  const mine = new Set(moved.cids);
  return (settled || []).length === 0 && (rows || []).every((r) => r.clientId && mine.has(r.clientId) && r.by === ME);
}
