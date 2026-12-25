/**
 * accountSync.js, accounts that keep your work (T1104, ROADMAP I5, HANDBOOK
 * "Accounts that keep your work").
 *
 * Four things a traveller makes live in this browser first, so they work
 * signed out: the trips kept from the trip finder (carta.keptTrips.v1),
 * Viantra's trips they bookmarked (carta.savedJourneys.v1), the trips in
 * progress on the Plan home (carta.trips.v1) and the one trip kept without an
 * account (carta.deviceTrip.v1). Signed in, this module mirrors them into the
 * account (table account_things, migration 065), so a second device gets
 * them. Settings, the shortlist, saved lists and visited countries already
 * ride in user_settings (hooks/useAccountSync.js) and day plans in day_plans
 * (planner/dayPlanSync.js); this covers what was left.
 *
 * THE MERGE RULE, per thing (kind + id), run on sign-in and after every
 * local change (debounced):
 *   - on this device only, never synced     -> moved to the account (counted
 *                                              as "moved" for the notice)
 *   - in the account only, never here       -> brought to this device
 *   - on both, the same                     -> nothing
 *   - on both, different                    -> the newer change wins
 *   - removed here since the last sync      -> removed from the account
 *                                              (a tombstone), unless the
 *                                              account copy changed later
 *   - removed in the account (tombstone)    -> removed here, unless this
 *                                              device changed it later
 * Nothing is ever dropped because of a sign-in: a signed-out device's work is
 * added to the account, never replaced by it.
 *
 * WHO SAYS WHAT IS NEWER (J-10). The account does, by its own clock, through
 * merge_account_things (migration 089): this device sends how long ago each
 * change was made and takes the account's answer. On a project without 089
 * the device compares the times itself (mergeKind), so there a wrong clock
 * still wins.
 *
 * ANOTHER ACCOUNT ON THE SAME DEVICE. The sync state remembers which account
 * the device last synced with and which things came from it. Signing in as a
 * different account removes that previous account's things from this device
 * (they are safe in that account) and does NOT copy them into the new one;
 * things made signed out since then move to the new account as usual. Sign-
 * out itself keeps everything (lib/deviceData.js asks whether to clear).
 *
 * Every function takes the storage and the cloud as arguments so the node
 * test (tests/accountSync.test.mjs) runs two simulated devices against one
 * stubbed account. The binder at the bottom wires it to the browser.
 */

import { KEPT_KEY, MAX_KEPT } from '../lib/recommend/keptStore.js';
import { SAVES_KEY } from '../lib/journeySaves.js';
import {
  TRIPS_KEY, readKeys, hasContent, ensure as ensureTrips, deleteTrip as deleteTripEntry,
} from '../planner/tripsStore.js';
import { DEVICE_TRIP_KEY, loadDeviceTrip } from '../planner/deviceTripStore.js';
import { syncKeys } from '../lib/stateKeys.js';
import { THINGS_CHANGED } from '../lib/thingsChanged.js';
import { applySyncedPlaces, placesForSync, placesTime } from '../planner/flow/flowMemory.js';
import { carryMarks } from './settledMarks.js';

export const SYNC_KEY = 'carta.accountSync.v1';
export const KINDS = ['kept', 'journey', 'trip', 'device_trip'];
const MAX_JOURNEYS = 200;
const ID_OK = /^[^\p{Cc}]{1,120}$/u;
const MAX_BODY_CHARS = 250000; // under the table's 256 KB check

/* ---- small helpers ---- */

function readJson(storage, key) {
  try { return JSON.parse(storage?.getItem(key) ?? 'null'); } catch { return null; }
}
function writeRaw(storage, key, raw) {
  try {
    if (storage?.getItem(key) === raw) return false;
    storage?.setItem(key, raw);
    return true;
  } catch { return false; }
}
const toMs = (v) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const n = Date.parse(v || '');
  return Number.isFinite(n) ? n : 0;
};

/** A stable hash of a body: key order does not matter. */
export function hashBody(body) {
  const canon = (v) => {
    if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
    if (v && typeof v === 'object') {
      return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
    }
    return JSON.stringify(v ?? null);
  };
  const s = canon(body);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${s.length.toString(36)}.${h.toString(36)}`;
}

/* ---- the sync state: which account, and what was last in sync ---- */

export function readSyncState(storage) {
  const st = readJson(storage, SYNC_KEY);
  if (!st || st.v !== 1 || typeof st.seen !== 'object' || !st.seen) return { v: 1, owner: null, seen: {} };
  return st;
}
function writeSyncState(storage, st) {
  try { storage?.setItem(SYNC_KEY, JSON.stringify(st)); } catch { /* full or blocked */ }
}

/* ---- one adapter per kind: read the device's things, write them back ---- */
// read(storage) -> Map(id -> { body, stamp }) where stamp is the thing's own
// last-change time in ms, or null when it has none (a bookmark).
// locked(storage) -> Set of ids this device must not overwrite or remove now.
// write(storage, next: Map) -> Set of ids that are on the device afterwards.

const keptAdapter = {
  kind: 'kept',
  key: KEPT_KEY,
  read(storage) {
    const list = readJson(storage, KEPT_KEY);
    const out = new Map();
    for (const r of Array.isArray(list) ? list : []) {
      if (r && typeof r.id === 'string' && !out.has(r.id)) out.set(r.id, { body: r, stamp: toMs(r.keptAt) || null });
    }
    return out;
  },
  locked: () => new Set(),
  write(storage, next) {
    const list = [...next.values()]
      .sort((a, b) => (b.stamp || 0) - (a.stamp || 0))
      .slice(0, MAX_KEPT)
      .map((x) => x.body);
    const changed = writeRaw(storage, KEPT_KEY, JSON.stringify(list));
    return { placed: new Set(list.map((r) => r.id)), changed };
  },
};

const journeyAdapter = {
  kind: 'journey',
  key: SAVES_KEY,
  read(storage) {
    const list = readJson(storage, SAVES_KEY);
    const out = new Map();
    for (const id of Array.isArray(list) ? list : []) {
      if (typeof id === 'string' && !out.has(id)) out.set(id, { body: {}, stamp: null });
    }
    return out;
  },
  locked: () => new Set(),
  write(storage, next, before) {
    // Keep this device's order (newest bookmark first) and put the ones
    // brought from the account in front of it, newest first.
    const kept = [...before.keys()].filter((id) => next.has(id));
    const added = [...next.entries()].filter(([id]) => !before.has(id))
      .sort((a, b) => (b[1].stamp || 0) - (a[1].stamp || 0)).map(([id]) => id);
    const list = [...added, ...kept].slice(0, MAX_JOURNEYS);
    const changed = writeRaw(storage, SAVES_KEY, JSON.stringify(list));
    return { placed: new Set(list), changed };
  },
};

function tripsRec(storage) {
  const rec = readJson(storage, TRIPS_KEY);
  return rec && rec.v === 1 && Array.isArray(rec.trips) ? rec : null;
}

const tripAdapter = {
  kind: 'trip',
  key: TRIPS_KEY,
  read(storage) {
    const out = new Map();
    const rec = tripsRec(storage);
    if (!rec) return out;
    for (const e of rec.trips) {
      if (!e || typeof e.id !== 'string') continue;
      // The open trip's entry can lag its live keys (tripsStore snapshots it
      // on the next list); what syncs is what the traveller sees.
      let body = e;
      if (e.id === rec.activeId) {
        const live = readKeys(storage);
        if (hasContent(live)) body = { ...e, keys: live };
      }
      // K1 Plan round 2 (d03): the step the draft stands on rides along, so
      // another device resumes there; a newer step is a newer copy.
      const { place: _old, ...rest } = body;
      const place = placesForSync(e.id, storage);
      body = place ? { ...rest, place } : rest;
      const stamp = Math.max(toMs(e.updatedAt) || 0, placesTime(place)) || null;
      out.set(e.id, { body, stamp });
    }
    return out;
  },
  // The open trip is the planner's: its keys are being edited right now.
  locked(storage) {
    const rec = tripsRec(storage);
    return new Set(rec?.activeId ? [rec.activeId] : []);
  },
  write(storage, next) {
    if (!next.size && !tripsRec(storage)) return { placed: new Set(), changed: false };
    const rec = tripsRec(storage) || ensureTrips(storage);
    const byId = new Map(rec.trips.map((e) => [e.id, e]));
    const trips = [];
    for (const [id, x] of next) {
      // The step lives in the place memory (flowMemory), not in the entry;
      // the newer step wins there, the open trip's included.
      const { place, ...body } = x.body || {};
      if (place) applySyncedPlaces(id, place, storage);
      if (id === rec.activeId && byId.has(id)) trips.push(byId.get(id));
      else trips.push({ ...body, id });
    }
    const out = { ...rec, trips };
    const changed = writeRaw(storage, TRIPS_KEY, JSON.stringify(out));
    return { placed: new Set(trips.map((e) => e.id)), changed };
  },
};

const deviceTripAdapter = {
  kind: 'device_trip',
  key: DEVICE_TRIP_KEY,
  read(storage) {
    const d = loadDeviceTrip(storage);
    return d ? new Map([[d.key, { body: d, stamp: toMs(d.savedAt) || null }]]) : new Map();
  },
  locked: () => new Set(),
  // One slot. The trip already in it stays its own (updated when the account
  // holds a newer copy of the same trip); an empty slot takes the account's
  // newest. A device trip that does not fit stays in the account.
  write(storage, next) {
    const here = loadDeviceTrip(storage);
    let pick = here && next.has(here.key) ? next.get(here.key) : null;
    if (!pick && !here) {
      pick = [...next.values()].sort((a, b) => (b.stamp || 0) - (a.stamp || 0))[0] || null;
    }
    if (pick) {
      const changed = writeRaw(storage, DEVICE_TRIP_KEY, JSON.stringify(pick.body));
      return { placed: new Set([pick.body.key]), changed };
    }
    if (here && !next.has(here.key)) {
      try { storage.removeItem(DEVICE_TRIP_KEY); } catch { /* blocked */ }
      return { placed: new Set(), changed: true };
    }
    return { placed: new Set(here ? [here.key] : []), changed: false };
  },
};

export const ADAPTERS = [keptAdapter, journeyAdapter, tripAdapter, deviceTripAdapter];

/* ---- the merge, one kind at a time (pure) ---- */

/**
 * local: Map(id -> { body, stamp }), remote: Map(id -> { body, stamp, deleted }),
 * seen: { id: { s, h } } from the last sync, locked: Set, now: ms.
 * Returns the device's next things, the rows to push and what happened.
 */
export function mergeKind({ local, remote, seen = {}, locked = new Set(), now }) {
  const next = new Map();
  const push = [];
  const stats = { moved: 0, pulled: 0, pushed: 0, removed: 0, tombstoned: 0 };
  const ids = new Set([...local.keys(), ...remote.keys()]);
  for (const id of ids) {
    const l = local.get(id);
    const r = remote.get(id);
    const s = seen[id];
    const hl = l ? hashBody(l.body) : null;
    // This device's time for its copy: its own stamp when that moved on since
    // the last sync; "now" when the content changed without one; else the
    // stamp it had.
    let ls = null;
    if (l) {
      const own = l.stamp || 0;
      if (s && own > s.s) ls = own;
      else if (s && hl !== s.h) ls = Math.max(now, own);
      else ls = own || (s ? s.s : now);
    }
    const dirty = Boolean(l && (!s || hl !== s.h));
    if (l && !r) {
      next.set(id, { body: l.body, stamp: ls });
      push.push({ id, body: l.body, stamp: ls });
      stats.pushed += 1;
      if (!s) stats.moved += 1;
    } else if (!l && r && !r.deleted) {
      if (s && r.stamp <= s.s) {
        // Removed here after the last sync, and nobody changed it since.
        push.push({ id, deleted: true, stamp: Math.max(now, r.stamp + 1) });
        stats.tombstoned += 1;
      } else {
        next.set(id, { body: r.body, stamp: r.stamp });
        stats.pulled += 1;
      }
    } else if (!l && r && r.deleted) {
      // Gone everywhere.
    } else if (l && r.deleted) {
      if (locked.has(id) || (dirty && ls > r.stamp)) {
        next.set(id, { body: l.body, stamp: Math.max(ls, r.stamp + 1) });
        push.push({ id, body: l.body, stamp: Math.max(ls, r.stamp + 1) });
        stats.pushed += 1;
      } else {
        stats.removed += 1;
      }
    } else if (hl === hashBody(r.body)) {
      next.set(id, { body: l.body, stamp: Math.max(ls || 0, r.stamp) });
    } else if (ls > r.stamp) {
      next.set(id, { body: l.body, stamp: ls });
      push.push({ id, body: l.body, stamp: ls });
      stats.pushed += 1;
    } else if (locked.has(id)) {
      // The account has a newer copy of the trip open in the planner: leave
      // the planner alone; the newer one arrives once another trip is open.
      next.set(id, { body: l.body, stamp: ls, hold: true });
    } else {
      next.set(id, { body: r.body, stamp: r.stamp });
      stats.pulled += 1;
    }
  }
  return { next, push, stats };
}

function remoteByKind(rows) {
  const out = Object.fromEntries(KINDS.map((k) => [k, new Map()]));
  for (const row of rows || []) {
    if (!out[row.kind] || typeof row.item_id !== 'string') continue;
    out[row.kind].set(row.item_id, {
      body: row.body && typeof row.body === 'object' ? row.body : {},
      stamp: toMs(row.updated_at),
      deleted: Boolean(row.deleted_at),
    });
  }
  return out;
}

const shippable = (id, body) => ID_OK.test(id) && JSON.stringify(body ?? {}).length <= MAX_BODY_CHARS;

/* ---- the account decides (J-10, migration 089) ---- */

const NO_FUNCTION = ['PGRST202', '42883'];
// What one call carries; 089 refuses more than 200 changes or 8 MB.
const CALL_CHANGES = 100;
const CALL_CHARS = 1000000;
// cloud -> can this account merge? Learned once per page load.
const accountMerges = new WeakMap();

/** The account's row still is the copy this device last had in sync. */
function unmoved(r, s) {
  if (!r || !s) return false;
  // A mark made on the device (no `o`) can lie past the row's own time.
  return r.stamp === s.s || (!('o' in s) && r.stamp <= s.s);
}

/**
 * What this device changed since the last sync, as the account takes it.
 * It never sends a time of its own: `age_ms` is how long ago by this device's
 * clock, which is right even when that clock is not, because both ends of the
 * sum are off by the same amount. `seen_at` names the account's copy the
 * change was made on. Returns { changes, stuck }; stuck are the ids the
 * account cannot hold.
 */
function changesOf({ kind, local, remote, seen, now }) {
  const changes = [];
  const stuck = new Set();
  const base = (r, s) => (unmoved(r, s) ? new Date(r.stamp).toISOString() : null);
  for (const [id, l] of local) {
    const r = remote.get(id);
    const s = seen[id];
    const h = hashBody(l.body);
    const dirty = !s || h !== s.h;
    if (r && (!dirty || (!r.deleted && h === hashBody(r.body)))) continue;
    if (!shippable(id, l.body)) { stuck.add(id); continue; }
    // The thing's own time, unless its content changed without it (the open
    // trip): that counts as now.
    const timed = l.stamp && (!s || !dirty || ('o' in s ? l.stamp !== s.o : l.stamp > s.s));
    changes.push({
      kind,
      item_id: id,
      body: l.body,
      deleted: false,
      age_ms: timed ? Math.max(0, now - l.stamp) : 0,
      seen_at: base(r, s),
    });
  }
  for (const [id, s] of Object.entries(seen)) {
    const r = remote.get(id);
    if (local.has(id) || !r || r.deleted || !unmoved(r, s)) continue;
    // Removed here, nobody knows when, so only the copy seen here goes.
    changes.push({ kind, item_id: id, body: {}, deleted: true, age_ms: null, seen_at: base(r, s) });
  }
  return { changes, stuck };
}

function inCalls(changes) {
  const calls = [[]];
  let chars = 0;
  for (const c of changes) {
    const size = JSON.stringify(c).length;
    const last = calls[calls.length - 1];
    if (last.length && (last.length >= CALL_CHANGES || chars + size > CALL_CHARS)) {
      calls.push([c]);
      chars = size;
    } else {
      last.push(c);
      chars += size;
    }
  }
  return calls;
}

/** The account's answers, one per change, or null when it cannot merge. */
async function askAccount(cloud, changes, userId) {
  if (!cloud.merge || accountMerges.get(cloud) === false) return null;
  // Nothing changed here still goes out the first time: merging on the device
  // instead could push an old copy over a newer one because of its clock.
  if (!changes.length && accountMerges.get(cloud)) return [];
  try {
    const answers = [];
    for (const part of inCalls(changes)) answers.push(...await cloud.merge(part, userId));
    accountMerges.set(cloud, true);
    return answers;
  } catch (err) {
    if (!NO_FUNCTION.includes(err?.code)) throw err;
    accountMerges.set(cloud, false);
    return null;
  }
}

/** One kind of the account as it stands after its answers. */
function afterAnswers(remote, changes, answers) {
  const account = new Map(remote);
  const refused = new Set();
  const landed = new Set(); // the account holds what was sent
  let applied = 0;
  const byId = new Map(answers.map((a) => [a.item_id, a]));
  for (const c of changes) {
    const a = byId.get(c.item_id);
    if (!a || a.result === 'refused') { refused.add(c.item_id); continue; }
    if (a.result === 'gone') { account.delete(c.item_id); continue; }
    if (a.result === 'applied') applied += 1;
    if (a.result !== 'kept') landed.add(c.item_id);
    account.set(c.item_id, { body: a.body ?? c.body, stamp: toMs(a.updated_at), deleted: Boolean(a.deleted_at) });
  }
  return { account, refused, landed, applied };
}

/**
 * Bring one kind on this device in line with the account. `before` is what
 * was here when the account was asked, `local` what is here now: a change the
 * traveller made in between stays, and the next sync sends it. A mark with
 * `fresh` is a copy both sides now have; any other mark is carried over.
 */
function takeAnswers({ local, before, account, landed, stuck, seen, locked, now }) {
  const next = new Map();
  const marks = {};
  const stats = { pulled: 0, removed: 0 };
  const hash = (x) => (x ? hashBody(x.body) : null);
  const keepOwn = (id, l) => {
    if (l) next.set(id, { body: l.body, stamp: l.stamp || now });
    if (seen[id]) marks[id] = seen[id];
  };
  for (const id of new Set([...local.keys(), ...before.keys(), ...account.keys()])) {
    const l = local.get(id);
    const was = before.get(id);
    const r = account.get(id);
    if (hash(l) !== hash(was)) {
      keepOwn(id, l);
      if (was && landed.has(id) && !r.deleted) marks[id] = { s: r.stamp, o: was.stamp, h: hash(was) };
    } else if (l && (stuck.has(id) || !r)) {
      keepOwn(id, l);
    } else if (r?.deleted) {
      if (l && locked.has(id)) keepOwn(id, l);
      else if (l) stats.removed += 1;
    } else if (l && locked.has(id) && hash(l) !== hashBody(r.body)) {
      // The trip open in the planner: the account's copy arrives once another
      // trip is open.
      keepOwn(id, l);
    } else if (r) {
      const h = hashBody(r.body);
      next.set(id, { body: r.body, stamp: r.stamp });
      marks[id] = { s: r.stamp, h, fresh: true };
      if (hash(l) !== h) stats.pulled += 1;
    }
  }
  return { next, marks, stats };
}

/** One sync where the account decides. Null when it cannot (no 089). */
async function syncByAccount({ userId, storage, cloud, now, state, remote, changedKeys, dropped }) {
  const sent = {};
  for (const a of ADAPTERS) {
    const before = a.read(storage);
    const seen = state.seen[a.kind] || {};
    sent[a.kind] = { before, seen, ...changesOf({ kind: a.kind, local: before, remote: remote[a.kind], seen, now }) };
  }
  const answers = await askAccount(cloud, ADAPTERS.flatMap((a) => sent[a.kind].changes), userId);
  if (!answers) return null;

  const result = { moved: 0, movedByKind: {}, pulled: 0, pushed: 0, removed: 0, dropped, changedKeys: [] };
  const nextSeen = {};
  for (const a of ADAPTERS) {
    const { before, seen, changes, stuck } = sent[a.kind];
    const { account, refused, landed, applied } = afterAnswers(
      remote[a.kind], changes, answers.filter((x) => x.kind === a.kind),
    );
    const local = a.read(storage);
    const { next, marks, stats } = takeAnswers({
      local, before, account, landed, stuck: new Set([...stuck, ...refused]), seen, locked: a.locked(storage), now,
    });
    const { placed, changed } = a.write(storage, next, local);
    if (changed) changedKeys.add(a.key);
    const here = a.read(storage);
    const seenKind = {};
    for (const [id, { fresh, ...mark }] of Object.entries(marks)) {
      // Not on the device because the list is full: without a mark, or the
      // next sync would read it as removed here.
      if (!placed.has(id) && (fresh || local.has(id))) continue;
      // `o`: the thing's own time as it stands here; another one is a change.
      seenKind[id] = fresh ? { ...mark, o: here.get(id)?.stamp ?? null } : mark;
    }
    nextSeen[a.kind] = seenKind;
    const moved = changes.filter((c) => !c.deleted && landed.has(c.item_id)
      && !seen[c.item_id] && !remote[a.kind].has(c.item_id)).length;
    result.movedByKind[a.kind] = moved;
    result.moved += moved;
    result.pushed += applied;
    result.pulled += stats.pulled;
    result.removed += stats.removed;
  }
  writeSyncState(storage, { v: 1, owner: userId, seen: nextSeen, at: now });
  result.changedKeys = [...changedKeys];
  return result;
}

/* ---- one full sync ---- */

/**
 * Sync this device with the account once: read the account, merge per the
 * rule above (by the account when it can), write the device, push the
 * difference, remember what is in sync. Returns { moved, movedByKind, pulled, pushed, removed, dropped,
 * changedKeys } (changedKeys: the storage keys this wrote, for the stores
 * to read again). Throws when the account cannot be read or written; the
 * device is then left as it was before the push.
 */
export async function syncAccountThings({ userId, storage, cloud, now = Date.now() }) {
  if (!userId || !storage || !cloud) throw new Error('syncAccountThings: userId, storage and cloud are required');
  const state = carryMarks(storage, readSyncState(storage), { adapters: ADAPTERS, hash: hashBody, syncKey: SYNC_KEY });
  const changedKeys = new Set();
  let dropped = 0;

  // Another account synced here last: its things leave this device and are
  // not copied into this account.
  if (state.owner && state.owner !== userId) {
    for (const a of ADAPTERS) {
      const seen = state.seen[a.kind] || {};
      if (a.kind === 'trip') {
        // tripsStore's own delete, so the open trip's planner keys go too and
        // cannot come back as this account's work on the next snapshot.
        for (const id of Object.keys(seen)) {
          if (a.read(storage).has(id)) { deleteTripEntry(id, storage, now); dropped += 1; changedKeys.add(a.key); }
        }
        continue;
      }
      const local = a.read(storage);
      const before = new Map(local);
      for (const id of Object.keys(seen)) if (local.delete(id)) dropped += 1;
      if (local.size !== before.size) {
        const { changed } = a.write(storage, local, before);
        if (changed) changedKeys.add(a.key);
      }
    }
    state.seen = {};
  }

  const remote = remoteByKind(await cloud.fetch(userId));
  const byAccount = await syncByAccount({ userId, storage, cloud, now, state, remote, changedKeys, dropped });
  if (byAccount) return byAccount;

  // Without migration 089 this device compares the times itself.
  const rows = [];
  const result = { moved: 0, movedByKind: {}, pulled: 0, pushed: 0, removed: 0, dropped, changedKeys: [] };
  const nextSeen = {};

  for (const a of ADAPTERS) {
    const local = a.read(storage);
    const { next, push, stats } = mergeKind({
      local, remote: remote[a.kind], seen: state.seen[a.kind] || {}, locked: a.locked(storage), now,
    });
    const { placed, changed } = a.write(storage, next, local);
    if (changed) changedKeys.add(a.key);
    const seenKind = {};
    for (const id of placed) {
      const x = next.get(id);
      // A held copy (the open trip) keeps its old mark, so the newer account
      // copy is still seen as newer next time.
      if (x?.hold) { if (state.seen[a.kind]?.[id]) seenKind[id] = state.seen[a.kind][id]; continue; }
      if (x) seenKind[id] = { s: x.stamp || now, h: hashBody(x.body) };
    }
    nextSeen[a.kind] = seenKind;
    let movedHere = 0;
    for (const p of push) {
      if (!shippable(p.id, p.body)) continue;
      // A thing the device could not keep (a full list) is not pushed as new.
      if (!p.deleted && !placed.has(p.id)) continue;
      if (!p.deleted && !(state.seen[a.kind] || {})[p.id] && !remote[a.kind].has(p.id)) movedHere += 1;
      rows.push({
        user_id: userId,
        kind: a.kind,
        item_id: p.id,
        body: p.deleted ? {} : p.body,
        updated_at: new Date(p.stamp || now).toISOString(),
        deleted_at: p.deleted ? new Date(now).toISOString() : null,
      });
    }
    result.movedByKind[a.kind] = movedHere;
    result.moved += movedHere;
    result.pulled += stats.pulled;
    result.removed += stats.removed;
  }

  await cloud.upsert(rows);
  result.pushed = rows.length;
  writeSyncState(storage, { v: 1, owner: userId, seen: nextSeen, at: now });
  result.changedKeys = [...changedKeys];
  return result;
}

/* ---- the browser binding ---- */

const DEBOUNCE_MS = 2000;
const MAX_FAILURES = 3;
let bound = null; // { userId, cloud, timer, running, again, failures, off }

function browserStorage() {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

/** Tell the stores that read these keys to read again (their storage listeners). */
function announce(keys) {
  if (typeof window === 'undefined' || !keys.length) return;
  for (const key of keys) {
    try { window.dispatchEvent(new StorageEvent('storage', { key })); } catch { /* old browser */ }
  }
  window.dispatchEvent(new Event('carta:kept'));
}

async function runBound() {
  const b = bound;
  if (!b || b.off) return;
  if (b.running) { b.again = true; return; }
  b.running = true;
  try {
    const res = await syncAccountThings({ userId: b.userId, storage: browserStorage(), cloud: b.cloud });
    if (bound !== b) return;
    b.failures = 0;
    b.applying = true;
    announce(res.changedKeys);
    b.applying = false;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('carta:account-sync', { detail: res }));
    }
  } catch (err) {
    b.failures += 1;
    const missing = ['PGRST205', '42P01', 'PGRST202'].includes(err?.code);
    if (missing || b.failures >= MAX_FAILURES) {
      b.off = true;
      console.warn('[account sync] unavailable, staying on this device:', err?.message || err);
    }
  } finally {
    b.running = false;
    if (b.again && !b.off && bound === b) { b.again = false; schedule(); }
  }
}

function schedule() {
  const b = bound;
  if (!b || b.off || b.applying) return;
  if (b.timer) clearTimeout(b.timer);
  b.timer = setTimeout(() => { b.timer = null; runBound(); }, DEBOUNCE_MS);
}

// The keys the table marks `sync: 'things'` (lib/stateKeys.js); tests/stateKeys.test.mjs
// proves they are the six stores this sync reads.
const WATCHED = new Set(syncKeys());
function onStorage(e) { if (!e.key || WATCHED.has(e.key)) schedule(); }
function onVisible() { if (typeof document !== 'undefined' && document.visibilityState === 'visible') schedule(); }

/**
 * Start syncing for a signed-in account: one sync now, then again after
 * local changes (debounced) and whenever the tab comes back into view. A
 * second call for the same account does nothing; for another account it
 * rebinds. Returns the unbind function.
 */
export function bindAccountSync(userId, cloud) {
  if (!userId || !cloud) return unbindAccountSync;
  if (bound?.userId === userId) return unbindAccountSync;
  unbindAccountSync();
  bound = { userId, cloud, timer: null, running: false, again: false, failures: 0, off: false, applying: false };
  if (typeof window !== 'undefined') {
    window.addEventListener('carta:kept', schedule);
    window.addEventListener('carta:journey-saves', schedule);
    // J-11: a trip edited in this tab (the `storage` event reaches only the others).
    window.addEventListener(THINGS_CHANGED, schedule);
    window.addEventListener('storage', onStorage);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
  }
  runBound();
  return unbindAccountSync;
}

export function unbindAccountSync() {
  if (!bound) return;
  if (bound.timer) clearTimeout(bound.timer);
  bound.off = true;
  bound = null;
  if (typeof window !== 'undefined') {
    window.removeEventListener('carta:kept', schedule);
    window.removeEventListener('carta:journey-saves', schedule);
    window.removeEventListener(THINGS_CHANGED, schedule);
    window.removeEventListener('storage', onStorage);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
  }
}
