/**
 * The trip's costs for the trip page (K1 reel tabs v2, G15 phase 2,
 * build-plan-costs.md commits 3 and 4): the ledger (costs/useLedger.js picks
 * the phone, or the Friends group the costs were moved to), its rows with
 * their day, and the one "Paid so far" (lib/costs/paidSoFar.js) that the
 * Costs tab, the pinned bar and the cost card all print. The phone ledger
 * reads and writes the trip's extras under the plan key, so it works offline.
 *
 * The move to a group (lib/costs/move.js) is here too: `share(group, map)`
 * sends the phone's shared costs to the group, writing `extras.kas.moved`
 * after each batch; `unshare()` takes them back while only the move's rows
 * are there. Under ?friendsmock the group ledger is kept in memory
 * (costs/backends/groupMemory.js) and no database is called.
 *
 * Sharing by link (migration 079, applied only by the owner): `shareLink()`
 * imports the phone's costs into a link ledger with its first link and marks
 * the move (`kas.moved.backend 'link'`); the tab then reads that ledger as
 * its member. All of it waits for `links`, the one probe's yes
 * (costs/linkApi.js); under ?costsmock the stand-in answers instead.
 *
 *   planKey    the trip's plan id, or the draft's
 *   head       the party size
 *   priced     quoteTrip()'s result
 *   per        'group' | 'person', the page's one unit choice
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTripDayStore } from '../useTripDayStore.js';
import { useLedger } from '../../../costs/useLedger.js';
import { groupOfPlan } from '../../../costs/pickBackend.js';
import * as groupApi from '../../../auth/groupExpenses.js';
import { seamGroupApi } from '../../../costs/backends/groupMemory.js';
import { kasPeople, kasBalances, kasTransfers, ME } from '../../../lib/spend/model.js';
import { toEur } from '../../../lib/currency.js';
import { expenseDay } from '../../../lib/myTrips.js';
import { paidSoFar } from '../../../lib/costs/paidSoFar.js';
import { toGroup, toLink, planTag, clientIdOf } from '../../../lib/costs/ledger.js';
import { costLinksApi, useLinksAvailable, IS_COSTS_MOCK, COSTS_MOCK_OWNER } from '../../../costs/linkApi.js';
import { planMove, runMove, movedMarker, canUndoMove } from '../../../lib/costs/move.js';
import { useOptionalAuth } from '../../../auth/AuthContext.jsx';
import { useTogether } from '../../../together/useTogether.js';
import { IS_FRIENDS_MOCK } from '../../../together/friendsMock.js';

/**
 * Who owes whom, from useTripCosts()'s result: the Costs tab and My trips'
 * money block read this one hook, so they never show two balances.
 * -> { net: { personId: cents }, transfers: [{ from, to, cents }], myNet, orphanPays }
 */
export function useBalances(costs) {
  const { ledger, rows, people } = costs;
  const settled = ledger.settled || [];
  // A payment marked for costs that were deleted since is not a debt: with
  // no shared cost left, balances come from the costs alone and the payment
  // shows under Payments made with its own Undo (no "You owe" on an empty tab).
  const orphanPays = rows.filter((r) => !r.priv && !r.legacy && !r.mirror).length === 0 && settled.length > 0;
  const net = useMemo(() => (orphanPays ? kasBalances(rows, [], people) : ledger.balances()), [ledger, rows, orphanPays, people]);
  const transfers = useMemo(() => kasTransfers(net), [net]);
  return { net, transfers, myNet: net[ME] || 0, orphanPays };
}

const joinedOf = (g) => (g?.members || []).filter((m) => m.status === 'joined' || m.userId === g?.ownerId)
  .map((m) => ({ id: m.userId, name: m.name || '' }));

export function useTripCosts({ planKey, head = 1, priced = null, per = 'group' }) {
  const store = useTripDayStore(planKey);
  const { extras, saveExtras } = store;
  const auth = useOptionalAuth();
  const together = useTogether();
  const me = auth?.user?.id || (IS_FRIENDS_MOCK ? together.userId : null) || null;
  // Link sharing needs an account (its owner); under ?costsmock a stand-in one.
  const linkUid = auth?.user?.id || (IS_COSTS_MOCK ? COSTS_MOCK_OWNER : null);
  const links = useLinksAvailable(Boolean(linkUid), linkUid);
  const linkApi = useMemo(() => (links && linkUid ? costLinksApi(linkUid) : null), [links, linkUid]);
  const groups = useMemo(() => (together.groups || []).filter((g) => g.myStatus === 'joined'), [together.groups]);
  const phonePeople = useMemo(() => kasPeople(extras, { groupSize: head }), [extras, head]);
  // The latest extras, so a patch written after an earlier one keeps it.
  const extrasRef = useRef(extras);
  extrasRef.current = extras;
  // The ref moves on at once, so patches written in one tick (the move) chain.
  const save = useCallback((patch) => {
    const next = { ...extrasRef.current, ...patch };
    extrasRef.current = next;
    return saveExtras(next);
  }, [saveExtras]);

  // Which group: where the costs were moved, else the group whose trip this
  // is, but only while the phone holds no costs of its own (they would be
  // hidden behind the group's until shared).
  const moved = extras?.kas?.moved || null;
  const linked = groupOfPlan(planKey, groups);
  const phoneHasRows = (extras?.expenses || []).some((r) => r && !r.mirror && !r.memory);
  const groupId = moved?.backend === 'group' ? moved.id : linked && !phoneHasRows ? linked.id : null;
  const group = groups.find((g) => g.id === groupId) || null;
  const members = useMemo(() => joinedOf(group), [group]);
  const api = useMemo(() => (IS_FRIENDS_MOCK && groupId ? seamGroupApi(groupId) : groupApi), [groupId]);
  const { ledger, kind, version, loading } = useLedger({
    extras, people: phonePeople, toEur, save, me, groupId, members, api, isOwner: Boolean(group && group.ownerId === me), links, linkApi,
  });
  const people = ledger.people || phonePeople;
  const rows = useMemo(
    () => (ledger.rows || []).map((r) => ({ ...r, day: r.date || expenseDay(r) }))
      .sort((a, b) => (String(b.day || '') + b.id).localeCompare(String(a.day || '') + a.id, undefined, { numeric: true })),
    [ledger, version], // eslint-disable-line react-hooks/exhaustive-deps -- version marks a ledger write
  );
  const psf = useMemo(
    () => paidSoFar(priced, rows, { unit: per === 'person' ? 'person' : 'group', head: Math.max(1, head) }),
    [priced, rows, per, head],
  );

  /* ── The move ── */
  const [moving, setMoving] = useState(null); // { done, n } while it runs
  const movePlan = useMemo(() => planMove({ extras, people: phonePeople, toEur, planKey }), [extras, phonePeople, planKey]);
  /**
   * Sends the phone's shared costs to `g`. `map` is { personId: uid } for
   * every person in `movePlan.needs`, each confirmed by a tap.
   * -> { ok } or { failed, sent }
   */
  const share = useCallback(async (g, map) => {
    if (!g || !me) return { failed: true, sent: [] };
    const gApi = IS_FRIENDS_MOCK ? seamGroupApi(g.id) : groupApi;
    const full = { ...map, [ME]: me };
    const uidOf = (id) => full[id] || null;
    const prev = extrasRef.current?.kas?.moved;
    const already = prev?.backend === 'group' && prev.id === g.id ? prev.ids || [] : [];
    // Each crew slot keeps the account it was matched to (tripCrew.js reserves userId for it).
    const crew = (extrasRef.current.people || []).map((p, i) => (full[`p${i}`] ? { ...p, userId: full[`p${i}`] } : p));
    save({ people: crew });
    setMoving({ done: already.length, n: movePlan.send.length });
    const out = await runMove({
      send: movePlan.send,
      already,
      put: async (row, clientId) => {
        const o = toGroup(row, { clientId, uidOf });
        if (o.unmapped) throw new Error('unmapped');
        await gApi.putGroupExpense(g.id, me, o.payload);
      },
      onBatch: (sent, done) => {
        const kas = extrasRef.current.kas || { settled: [], nudged: {}, remind: {} };
        save({ kas: { ...kas, moved: movedMarker({ groupId: g.id, sent, map, done, planKey }) } });
        setMoving({ done: sent.length, n: movePlan.send.length });
      },
    });
    setMoving(null);
    return out.failed ? { failed: true, sent: out.sent } : { ok: true, sent: out.sent };
  }, [me, movePlan, save, planKey]);

  const undoable = kind === 'group' && Boolean(moved) && canUndoMove(moved, ledger.rows, ledger.settled);
  /** Deletes the rows the move wrote and makes the phone ledger live again. */
  const unshare = useCallback(async () => {
    if (!undoable) return { refused: true };
    for (const r of [...ledger.rows]) await ledger.deleteRow(r.id);
    const kas = { ...(extrasRef.current.kas || {}) };
    delete kas.moved;
    save({ kas });
    return { ok: true };
  }, [undoable, ledger, save]);

  /**
   * Shares the phone's costs by link: one import (079's costs_create_ledger,
   * idempotent on the plan's ref, so a second tap adds nothing) that also
   * makes the first link. `nameOf(person)` names each person for the
   * guests' "Who are you?"; `meName` is yours.
   * -> { ok, ledger, link: { id, token } | null } or { failed, code }
   */
  const shareLink = useCallback(async ({ meName, nameOf, title = '', startsOn = null, endsOn = null }) => {
    if (!linkApi || !linkUid) return { failed: true, code: 'missing' };
    const kas = extrasRef.current?.kas || { settled: [], nudged: {}, remind: {} };
    const ppl = phonePeople.slice(0, 30).map((p) => ({ ref: p.id, name: String(p.me ? meName : nameOf(p)).trim().slice(0, 40), ...(p.me ? { me: true } : {}) }));
    const safe = (v) => String(v).replace(/[^A-Za-z0-9_.:-]/g, '');
    try {
      const out = await linkApi.createLedger({
        clientRef: `trip-${planTag(planKey)}`, title, startsOn, endsOn, withLink: true, people: ppl,
        entries: movePlan.send.map(({ row, clientId }) => toLink(row, { clientId, meId: ME })),
        settlements: (kas.settled || []).map((x, i) => ({
          client_id: clientIdOf(planKey, `s${safe(x.id ?? i)}`), from_person: x.from, to_person: x.to, amount_cents: x.cents,
        })),
      });
      const ids = movePlan.send.map(({ row }) => String(row.id));
      save({ kas: { ...kas, moved: { backend: 'link', id: out.ledger, at: Date.now(), done: true, ids, cids: movePlan.send.map((x) => x.clientId), map: {} } } });
      return { ok: true, ledger: out.ledger, link: out.link ? { id: out.link.id, token: out.link.token, created_at: out.link.created_at } : null };
    } catch (e) {
      return { failed: true, code: e?.code || 'failed' };
    }
  }, [linkApi, linkUid, phonePeople, movePlan, planKey, save]);

  return {
    extras, save, store, ledger, kind, loading, version, people, rows, psf, me,
    groups, group, moved, movePlan, share, unshare, undoable, moving, signedIn: Boolean(me),
    links: Boolean(linkApi), linkApi, linkUid, shareLink,
  };
}
