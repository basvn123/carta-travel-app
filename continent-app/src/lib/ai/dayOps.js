/**
 * One change to one planned day (ROADMAP E1): a closed list of edits, applied
 * by code. Whoever reads the traveller's words (the rule parser in
 * dayCommands.js, later maybe a model) may only name an op and refs; this file
 * decides whether it can be done and does it. Pure, no storage.
 *
 *   day    { order: [itemIdx], pins: { [itemIdx]: band } }, as the planner keeps
 *          it (daySchedule.js); other keys are carried along untouched
 *   pool   [{ ref: 'p4', idx, name, kind, lat, lon, score? }]: the places of the
 *          town that may be added. s1..sn are the day's own stops in order
 *   op     { op: 'remove', target }
 *          { op: 'add', ref | want: { kind }, at? }
 *          { op: 'move', target, at | dir: -1 | 1 }
 *          { op: 'swap', target, ref | want }
 *          at is { band }, { after: 's1' } or { pos } (from 1, in the day after
 *          the change). `baseTouchedAt` is planTouchedAt when the day was read
 *
 * Answers { ok: true, day, diff, inverse } or { ok: false, code }. The inverse
 * is itself an op: it puts back the very same day, and only while the day is
 * still the one this op left behind.
 */
import {
  bandIndex, insertStopInBand, moveStopInDay, prunePins,
} from '../../planner/daySchedule.js';
import { foldName } from '../searchIndex.js';

export const OPS = Object.freeze(['remove', 'add', 'move', 'swap']);
/** Every refusal, the parser's and the route's too, so a screen needs one list. */
export const REFUSALS = Object.freeze([
  'unclear', 'unknown_target', 'no_match', 'not_in_catalogue', 'duplicate', 'not_possible', 'needs_plan', 'stale', 'unsafe',
]);
/** The catalogue's kinds, lower case: what a `want` may ask for. */
export const KINDS = Object.freeze(new Set([
  'square', 'church', 'peak', 'nature reserve', 'museum', 'castle', 'monastery', 'tower', 'theatre', 'bridge', 'palace', 'swimming',
  'theme park', 'cathedral', 'skiing', 'sauna & baths', 'climbing', 'water park', 'synagogue', 'activity', 'mosque', 'diving', 'glacier',
  'surfing', 'canyon', 'attraction', 'village', 'ferris wheel', 'river', 'island', 'town', 'geyser', 'lighthouse', 'waterfall', 'lake',
  'national park', 'cliffs', 'beach', 'viewpoint',
]));
/**
 * The catalogue files everything it cannot place under Square: stations,
 * stadiums, statues. A traveller who asks for a square means a square, so there
 * the name has to say so too.
 */
export const SQUARE_NAME = /\b(?:square|plein|plaza|placa|praca|piazza|piazzale|place|largo|campo|rynek|trg)\b|platz\b|plein\b/;
export const isKind = (item, kind) => {
  const k = String(item?.kind || '').toLowerCase();
  return k === kind && (k !== 'square' || SQUARE_NAME.test(foldName(item.name)));
};

const REF = /^([sp])([1-9]\d{0,2})$/;
const isRef = (r, side) => REF.exec(r)?.[1] === side;
const only = (o, keys) => Object.keys(o).every((k) => keys.includes(k));
const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

function readAt(at) {
  if (!plain(at) || Object.keys(at).length !== 1) return null;
  if (at.band !== undefined) return bandIndex(at.band) >= 0 ? { band: at.band } : null;
  if (at.after !== undefined) return isRef(at.after, 's') ? { after: at.after } : null;
  return Number.isInteger(at.pos) && at.pos > 0 ? { pos: at.pos } : null;
}

/** An op from outside, rebuilt from its known fields; null when anything is missing, extra or wrong. */
export function readOp(raw) {
  if (!plain(raw) || !OPS.includes(raw.op)) return null;
  if (!only(raw, ['op', 'target', 'ref', 'want', 'at', 'dir', 'baseTouchedAt'])) return null;
  const out = { op: raw.op };
  if (raw.op === 'add' ? raw.target !== undefined : !isRef(raw.target, 's')) return null;
  if (raw.op !== 'add') out.target = raw.target;
  if (raw.op === 'add' || raw.op === 'swap') {
    if ((raw.ref === undefined) === (raw.want === undefined)) return null;
    if (raw.ref !== undefined) {
      if (!isRef(raw.ref, 'p')) return null;
      out.ref = raw.ref;
    } else {
      if (!plain(raw.want) || !only(raw.want, ['kind']) || !KINDS.has(raw.want.kind)) return null;
      out.want = { kind: raw.want.kind };
    }
  } else if (raw.ref !== undefined || raw.want !== undefined) return null;
  if (raw.at !== undefined) {
    const at = raw.op === 'add' || raw.op === 'move' ? readAt(raw.at) : null;
    if (!at) return null;
    out.at = at;
  }
  if (raw.dir !== undefined) {
    if (raw.op !== 'move' || (raw.dir !== 1 && raw.dir !== -1)) return null;
    out.dir = raw.dir;
  }
  if (raw.op === 'move' && (out.at === undefined) === (out.dir === undefined)) return null;
  if (raw.baseTouchedAt !== undefined) {
    if (!Number.isFinite(raw.baseTouchedAt)) return null;
    out.baseTouchedAt = raw.baseTouchedAt;
  }
  return out;
}

/** The bands when nobody hands over the clock: a stop is in the part of the last pin before it. */
export function pinnedBands(order, pins) {
  let band = 'morning';
  return order.map((id) => {
    if (bandIndex(pins?.[id]) > bandIndex(band)) band = pins[id];
    return band;
  });
}

const kmBetween = (a, b) => {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
};
const placed = (x) => Number.isFinite(x?.lat) && Number.isFinite(x?.lon);

/**
 * The places of a kind, best first: the caller's own score (poiScore), then the
 * shortest way from the day's stops, then the catalogue's order. By code, so the
 * same words always give the same place.
 */
export function rankWanted(kind, { pool, order, items = [], near = null }) {
  const taken = new Set(order);
  const stops = (near != null ? [near] : order).map((id) => items.find((x) => x.idx === id)).filter(placed);
  const away = (p) => (stops.length ? Math.min(...stops.map((s) => kmBetween(s, p))) : 0);
  return pool
    .map((p, i) => ({ p, i, score: Number.isFinite(p.score) ? p.score : 0 }))
    .filter(({ p }) => isKind(p, kind) && placed(p) && !taken.has(p.idx))
    .map((x) => ({ ...x, km: away(x.p) }))
    .sort((a, b) => b.score - a.score || a.km - b.km || a.i - b.i)
    .map((x) => x.p);
}

const no = (code) => ({ ok: false, code });

/** Puts back what an op changed. The day is kept as its JSON, so not even the order of its keys can drift. */
function restore(day, op) {
  if (typeof op.before !== 'string' || typeof op.after !== 'string') return no('unclear');
  if (JSON.stringify(day) !== op.after) return no('stale');
  const back = JSON.parse(op.before);
  return {
    ok: true,
    day: back,
    diff: diffOf(day, back),
    inverse: { op: 'restore', before: op.after, after: op.before },
  };
}

function diffOf(a, b, moved = []) {
  return {
    removed: a.order.filter((id) => !b.order.includes(id)),
    added: b.order.filter((id) => !a.order.includes(id)),
    moved,
  };
}

/** While an earlier place in the day gives the asked part and this one does not, take the earlier place. */
function settle({ order, pins }, id, band, bandsFor) {
  let next = [...order];
  for (let i = next.indexOf(id); i >= 0; i -= 1) {
    if (bandIndex(bandsFor(next, pins)[i]) <= bandIndex(band)) return { order: next, pins };
    if (i === 0) break;
    next = [...next];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
  }
  return { order, pins };
}

/** `id` put into a day that does not hold it. Null when the place does not exist. */
function putIn({ order, pins }, id, at, bandsFor) {
  if (at?.band) return settle(insertStopInBand({ order, pins, id, band: at.band, bands: bandsFor(order, pins) }), id, at.band, bandsFor);
  let i = order.length;
  if (at?.after !== undefined) i = order.indexOf(at.after) + 1;
  else if (at?.pos !== undefined) i = at.pos - 1;
  if (i > order.length || (at?.after !== undefined && i === 0)) return null;
  const next = [...order];
  next.splice(i, 0, id);
  return { order: next, pins };
}

/**
 * Apply one op. `items` are the day's stops with their coordinates (for the
 * distance of a wanted kind), `bandsFor(order, pins)` the planner's clock, and
 * `touchedAt` the plan's planTouchedAt now.
 */
export function applyOp(day, rawOp, pool = [], { bandsFor = pinnedBands, touchedAt = null, items = [] } = {}) {
  if (!Array.isArray(day?.order)) return no('unclear');
  if (rawOp?.op === 'restore') return restore(day, rawOp);
  const op = readOp(rawOp);
  if (!op) return no('unclear');
  // A co-planner, another tab or a drag may have changed the day meanwhile: then s2 is another stop.
  if ((op.baseTouchedAt ?? null) !== (touchedAt ?? null)) return no('stale');

  const { order } = day;
  const pins = prunePins(day.pins, order);
  const stopId = (ref) => order[Number(ref.slice(1)) - 1];
  const target = op.target && stopId(op.target);
  if (op.target && target === undefined) return no('unknown_target');
  let at = op.at || null;
  if (at?.after) {
    const after = stopId(at.after);
    if (after === undefined) return no('unknown_target');
    if (after === target) return no('not_possible');
    at = { after };
  }

  let id = null;
  let choices = [];
  if (op.ref || op.want) {
    const list = op.want
      ? rankWanted(op.want.kind, { pool, order, items, near: op.op === 'swap' ? target : null })
      : pool.filter((p) => p.ref === op.ref);
    if (!list.length) return no(op.want ? 'no_match' : 'not_in_catalogue');
    const [pick] = list;
    if (pick.idx === undefined || !placed(pick)) return no('not_in_catalogue');
    if (order.includes(pick.idx)) return no('duplicate');
    id = pick.idx;
    choices = op.want ? list.slice(0, 3).map((p) => p.ref) : [];
  }

  let next = null;
  if (op.op === 'remove') next = { order: order.filter((x) => x !== target), pins };
  else if (op.op === 'add') next = putIn({ order, pins }, id, at, bandsFor);
  else if (op.op === 'swap') {
    // The new stop takes the place and the part of the day of the old one.
    const { [target]: pin, ...rest } = pins;
    next = { order: order.map((x) => (x === target ? id : x)), pins: pin ? { ...rest, [id]: pin } : rest };
  } else if (op.dir) next = moveStopInDay({ order, pins, i: order.indexOf(target), dir: op.dir, bandsFor });
  else if (at.band && bandsFor(order, pins)[order.indexOf(target)] === at.band) return no('not_possible');
  else {
    const { [target]: _, ...rest } = pins;
    next = putIn({ order: order.filter((x) => x !== target), pins: rest }, target, at, bandsFor);
  }
  if (!next) return no('not_possible');
  const nextPins = prunePins(next.pins, next.order);
  // Already so: say it, instead of a change nobody can see with an Undo beside it.
  if (JSON.stringify([next.order, nextPins]) === JSON.stringify([order, pins])) return no('not_possible');

  const hadPins = day.pins !== undefined || Object.keys(nextPins).length > 0;
  const after = { ...day, order: next.order, ...(hadPins ? { pins: nextPins } : {}) };
  const moved = op.op === 'move' ? [{ id: target, from: order.indexOf(target) + 1, to: next.order.indexOf(target) + 1 }] : [];
  return {
    ok: true,
    day: after,
    diff: diffOf(day, after, moved),
    inverse: { op: 'restore', before: JSON.stringify(day), after: JSON.stringify(after) },
    ...(choices.length ? { choices } : {}),
  };
}
