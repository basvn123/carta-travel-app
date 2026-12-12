/**
 * circleLedger.js, a kring's costs over all its trips (K1 Friends round 3,
 * lane 3; comp v6 boards K6, L4, F6; migration 084_circle_purse.sql).
 *
 * A kring's money is not a new table: each trip the kring made has its own
 * group ledger (080's `circle_costs_group`, the 058 tables), and a cost that
 * belongs to no trip goes to the kring's purse, one more group trip marked
 * `is_purse` (084). So every cost keeps settling inside its own ledger, the
 * trip page's Kosten shows that trip's costs, and the kring's page reads
 * them all side by side. A figure over all trips is only ever a sum of real
 * rows; settling stays per ledger (never a made-up net across trips).
 *
 *   useCircleLedger(c) -> {
 *     ready, missing, me,
 *     trips: [{ groupId, planId, name, place, start, end, photo, purse, expenses, settlements }],
 *     totalCents, paidBy: { [userId]: cents }, myBalanceCents,
 *     // lane 3's page reads these too:
 *     ledgers: { [groupId]: groupLedger }, version, reload(), ensurePurse(), addTo(target, row), moveRow(row, from, to)
 *   }
 *   `purse` marks the "Zonder reis" ledger; `missing` means 084 (and so 080)
 *   is not applied and no mock stands in. `expenses` are the raw rows of
 *   auth/groupExpenses.js (amountCents, paidBy, splitAmong, shares...).
 *
 * 084 is written but the owner applies it. Until then this hides itself: one
 * cheap call a session (`circle_ledgers` on the zero id answers [] when it is
 * there, PGRST202 when it is not). Under ?friendsmock the kringen of
 * circleMock.js answer from circleLedgerMock.js, kept in the same in-memory
 * group ledgers the trip page's Kosten reads (groupMemory.js seamGroupApi),
 * so a cost added here shows on that trip too. Nothing is faked outside it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabase } from '../../lib/supabaseClient.js';
import { groupLedger } from '../../costs/backends/group.js';
import { seamGroupApi } from '../../costs/backends/groupMemory.js';
import * as groupApi from '../../auth/groupExpenses.js';
import { ME } from '../../lib/spend/model.js';
import { fromGroup } from '../../lib/costs/ledger.js';
import { useTogether } from '../useTogether.js';
import { firstName } from '../parts.jsx';
import { useOptionalAuth } from '../../auth/AuthContext.jsx';
import { IS_FRIENDS_MOCK, MOCK_ME } from '../friendsMock.js';
import { mockLedgersOf, mockPurseOf } from './circleLedgerMock.js';

const ZERO = '00000000-0000-0000-0000-000000000000';

// One answer a session: null (not asked), a promise (asking), true or false.
let probed = null;

/** -> true (084 is there), false (it is not), null (could not tell). */
export async function circlePurseReady() {
  if (IS_FRIENDS_MOCK) return true;
  if (probed === true || probed === false) return probed;
  if (probed) return probed;
  probed = (async () => {
    const supabase = await getSupabase();
    if (!supabase) return null;
    const { error } = await supabase.rpc('circle_ledgers', { p_circle: ZERO });
    if (!error) return true;
    if (error.code === 'PGRST202' || error.code === '42883') return false;
    return null;
  })().then((v) => { probed = v === null ? null : v; return v; }, () => { probed = null; return null; });
  return probed;
}

/** The kring's ledgers the caller may read (084's `circle_ledgers`). */
async function fetchCircleTrips(circleId) {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('circle_ledgers', { p_circle: circleId });
  if (error) throw error;
  return (data || []).map((r) => ({
    groupId: r.group_id, planId: r.booked_plan_id || null, title: r.title || '', purse: Boolean(r.is_purse),
    place: r.place_id || null, city: r.city || '', start: r.starts_on || null, end: r.ends_on || null, photo: null,
  }));
}

/** The purse's group id, made on the first cost without a trip (084's `circle_purse_group`). */
async function makePurse(circleId) {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('circle_purse_group', { p_circle: circleId });
  if (error) throw error;
  return data?.group || null;
}

const apiOf = (groupId) => (IS_FRIENDS_MOCK ? seamGroupApi(groupId) : groupApi);

/* ── One store a kring, shared by the hub and the costs page ── */
const stores = new Map();

function storeOf(circleId) {
  if (!stores.has(circleId)) {
    stores.set(circleId, { status: 'idle', metas: [], raw: {}, version: 0, listeners: new Set(), loading: null });
  }
  return stores.get(circleId);
}
function emit(s) { s.version += 1; s.listeners.forEach((fn) => fn()); }

/* Every read of a ledger, also the reload after a write, lands in the store,
   so the page and the hub draw the same rows. */
function trackedApi(s, groupId) {
  const base = apiOf(groupId);
  return {
    ...base,
    fetchGroupLedger: async (id) => {
      const d = await base.fetchGroupLedger(id);
      s.raw = { ...s.raw, [id]: d };
      emit(s);
      return d;
    },
  };
}

async function loadStore(circleId, c) {
  const s = storeOf(circleId);
  if (s.loading) return s.loading;
  s.loading = (async () => {
    const ok = await circlePurseReady();
    if (ok !== true) {
      s.status = ok === false ? 'missing' : 'unknown';
      emit(s);
      return;
    }
    let metas = null;
    try {
      metas = IS_FRIENDS_MOCK ? mockLedgersOf(c) : await fetchCircleTrips(circleId);
    } catch { metas = null; }
    if (!metas) { s.status = 'unknown'; emit(s); return; }
    const raw = {};
    await Promise.all(metas.map(async (m) => {
      try { raw[m.groupId] = await apiOf(m.groupId).fetchGroupLedger(m.groupId); } catch { raw[m.groupId] = null; }
    }));
    s.metas = metas;
    s.raw = raw;
    s.status = 'ready';
    emit(s);
  })().finally(() => { s.loading = null; });
  return s.loading;
}

const EMPTY = { missing: false, expenses: [], settlements: [], payLinks: new Map() };
// First names, as a trip's own Kosten says them ("Sam betaalde").
const joinedOf = (g) => (g?.members || []).filter((m) => m.status === 'joined' || m.userId === g?.ownerId)
  .map((m) => ({ id: m.userId, name: firstName(m.name || m.handle || '') }));

export function useCircleLedger(c) {
  const auth = useOptionalAuth();
  const together = useTogether();
  const me = auth?.user?.id || (IS_FRIENDS_MOCK ? MOCK_ME : together.userId) || null;
  const circleId = c?.id || null;
  const [, setTick] = useState(0);
  const s = circleId ? storeOf(circleId) : null;

  useEffect(() => {
    if (!s) return undefined;
    const fn = () => setTick((n) => n + 1);
    s.listeners.add(fn);
    if (s.status === 'idle' || s.status === 'unknown') loadStore(circleId, c);
    return () => { s.listeners.delete(fn); };
  }, [circleId]); // eslint-disable-line react-hooks/exhaustive-deps -- one store a kring

  // Who is in each ledger: the group's joined members (058's rule for who a
  // cost may be split among), else the kring's joined members.
  const circlePeople = useMemo(() => {
    const list = (c?.members || []).filter((m) => m.status === 'joined' || m.userId === c?.ownerId)
      .map((m) => ({ id: m.userId, name: firstName(m.name || m.handle || '') }));
    return [...list.filter((p) => p.id === me), ...list.filter((p) => p.id !== me)];
  }, [c, me]);
  const groups = together.groups;
  const version = s?.version || 0;

  const built = useMemo(() => {
    if (!s || s.status !== 'ready' || !me) return null;
    const ledgers = {};
    const trips = s.metas.map((m) => {
      const g = (groups || []).find((x) => x.id === m.groupId);
      const gp = joinedOf(g);
      const list = gp.length ? gp : circlePeople;
      const people = [...list.filter((p) => p.id === me), ...list.filter((p) => p.id !== me)];
      const data = s.raw[m.groupId] || EMPTY;
      ledgers[m.groupId] = groupLedger({
        groupId: m.groupId, me, isOwner: c?.ownerId === me, people, api: trackedApi(s, m.groupId), initial: data,
      });
      return {
        // 080 names a trip's group after the kring, so a trip is named from its place.
        groupId: m.groupId, planId: m.planId, name: m.purse || m.title === c?.name ? '' : (m.title || ''), place: m.place, city: m.city || '',
        start: m.start, end: m.end, photo: m.photo || null, purse: m.purse,
        expenses: data.expenses || [], settlements: data.settlements || [],
      };
    });
    let totalCents = 0;
    let myBalanceCents = 0;
    const paidBy = {};
    for (const x of trips) {
      for (const e of x.expenses) {
        const cents = Math.round(Number(e.amountCents) || 0);
        totalCents += cents;
        if (e.paidBy) paidBy[e.paidBy] = (paidBy[e.paidBy] || 0) + cents;
      }
      // Your balance is the sum of what each ledger says, each settled on its own.
      const net = ledgers[x.groupId].balances();
      myBalanceCents += Math.round(Number(net[ME]) || 0);
    }
    return { trips, ledgers, totalCents, paidBy, myBalanceCents };
  }, [version, me, groups, circlePeople, c?.ownerId]); // eslint-disable-line react-hooks/exhaustive-deps -- version marks a store change

  const reload = useCallback(() => {
    if (!s) return Promise.resolve();
    s.status = 'idle';
    return loadStore(circleId, c);
  }, [s, circleId, c]);

  /** The purse's group id; made (084) on the first cost without a trip. */
  const ensurePurse = useCallback(async () => {
    if (!s) return null;
    const have = s.metas.find((m) => m.purse);
    if (have) return have.groupId;
    if (IS_FRIENDS_MOCK) {
      const m = mockPurseOf(c);
      s.metas = [...s.metas, m];
      s.raw = { ...s.raw, [m.groupId]: await apiOf(m.groupId).fetchGroupLedger(m.groupId) };
      emit(s);
      return m.groupId;
    }
    const id = await makePurse(circleId);
    s.status = 'idle';
    await loadStore(circleId, c);
    return id;
  }, [s, circleId, c]);

  /** Puts a canonical row in a ledger: a group id, or 'purse'. -> putRow's answer, with `groupId`. */
  const addTo = useCallback(async (target, row) => {
    const groupId = target === 'purse' ? await ensurePurse() : target;
    const ledger = groupId && ledgerNow(s, groupId, me, circlePeople, groups, c);
    if (!ledger) throw new Error('no ledger');
    const r = await ledger.putRow(row);
    return { ...(r || {}), groupId };
  }, [s, me, circlePeople, groups, c, ensurePurse]);

  /**
   * Moves a cost to another trip's ledger (or the purse): written there first,
   * then taken out here, so a failure never loses it (a failed take-out takes
   * the copy back). Offered only where you may delete the row (058).
   * -> { ok, undo } or { unmapped } or { failed }
   */
  const moveRow = useCallback(async (row, fromId, target) => {
    const toId = target === 'purse' ? await ensurePurse() : target;
    const from = ledgerNow(s, fromId, me, circlePeople, groups, c);
    const to = toId && ledgerNow(s, toId, me, circlePeople, groups, c);
    if (!from || !to || toId === fromId) return { failed: true };
    const clientId = `mv:${toId.slice(0, 8)}:${Date.now().toString(36)}`;
    const put = await to.putRow({ ...row, clientId });
    if (put?.unmapped) return { unmapped: put.unmapped };
    try { await from.deleteRow(row.id); } catch {
      const copy = to.rows.find((r) => r.clientId === clientId);
      if (copy) await to.deleteRow(copy.id).catch(() => {});
      return { failed: true };
    }
    const undo = async () => {
      const back = await from.putRow({ ...row, clientId: `${clientId}:b` });
      if (back?.unmapped) return false;
      const copy = to.rows.find((r) => r.clientId === clientId);
      if (copy) await to.deleteRow(copy.id);
      return true;
    };
    return { ok: true, toId, clientId, undo };
  }, [s, me, circlePeople, groups, c, ensurePurse]);

  const status = s?.status || 'idle';
  const missing = status === 'missing';
  const ready = status === 'ready' || missing;
  return {
    ready, missing, me,
    trips: built?.trips || [],
    totalCents: built?.totalCents || 0,
    paidBy: built?.paidBy || {},
    myBalanceCents: built?.myBalanceCents || 0,
    ledgers: built?.ledgers || {},
    version, reload, ensurePurse, addTo, moveRow,
  };
}

/* A ledger built on the store as it is now (a write right after ensurePurse
   sees the purse the render has not drawn yet). */
function ledgerNow(s, groupId, me, circlePeople, groups, c) {
  if (!s || !groupId || !me) return null;
  if (!s.metas.some((m) => m.groupId === groupId)) return null;
  const gp = joinedOf((groups || []).find((x) => x.id === groupId));
  const list = gp.length ? gp : circlePeople;
  const people = [...list.filter((p) => p.id === me), ...list.filter((p) => p.id !== me)];
  return groupLedger({ groupId, me, isOwner: c?.ownerId === me, people, api: trackedApi(s, groupId), initial: s.raw[groupId] || EMPTY });
}

/** Canonical rows of a ledger's raw expenses (lib/costs/ledger.js), for a sum by trip. */
/* The hub's "+" opens the Kosten page with the add sheet open: a one-shot ask,
 * taken by CircleCosts once its ledger is read. */
let addOnOpen = false;
export function askAddOnOpen() { addOnOpen = true; }
export function takeAddOnOpen() { const x = addOnOpen; addOnOpen = false; return x; }

export function rowsOfTrip(trip, me) {
  return (trip?.expenses || []).map((e) => fromGroup(e, { me })).filter(Boolean);
}

/** The kring's balances over all its ledgers: each ledger's own, added up. -> { personId: cents } */
export function summedBalances(ledgers) {
  const net = {};
  for (const l of Object.values(ledgers || {})) {
    const b = l.balances();
    for (const [id, v] of Object.entries(b)) net[id] = (net[id] || 0) + v;
  }
  return net;
}

