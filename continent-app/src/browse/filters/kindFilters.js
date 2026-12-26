/*
 * Explore's filter, one engine for six kinds (K1, the final round; the comp's
 * filter.js). Pure: no React, no DOM, so the node tests hold the rules.
 *
 *   kind    places | trails | beaches | lakes | mountains | cycling
 *           ('routes' reads as trails)
 *   state   { r: { km: [5, 20], e: [null, 100] }, on: ['loop'], m: 8 | null,
 *             cc: ['IT'], not: false }
 *           a range is [from, to] in the unit it is shown in, both ends
 *           included, null for an open end
 *   ctx     { guided, when, month, saved, fitOf, countries: [{ cc, n }] }, all
 *           optional. `month` is the month a temperature is read in until the
 *           traveller picks one.
 *
 * What a filter is lives in kindDefs.js. Here a kind's rows become one index:
 * a column of numbers per range and one bit per option, so a change is a few
 * loops over typed arrays and 17,000 routes answer inside one frame. The
 * index hangs on the rows array itself (a WeakMap): pass the same array and
 * it is built once.
 *
 * A row that says nothing about a fact stays in the list until that very
 * filter is used, and then it is out: we never claim what we do not know.
 */
import { KIND_DEFS } from './kindDefs.js';
import { countryName } from '../../lib/countryName.js';
import { monthName } from '../../lib/dates.js';
import { formatMoney } from '../../lib/money.js';

export const KINDS = Object.freeze(['places', 'trails', 'beaches', 'lakes', 'mountains', 'cycling']);
export const kindOf = (k) => (k === 'routes' ? 'trails' : KINDS.includes(k) ? k : 'places');

const DEFS = new Map();
/** What one kind can be filtered on: its blocks in the pane's order, and the
 *  same options and ranges by id. */
export function definition(kind) {
  const k = kindOf(kind);
  if (DEFS.has(k)) return DEFS.get(k);
  const src = KIND_DEFS[k];
  const options = new Map();
  const ranges = new Map();
  const any = [];
  const take = (b) => {
    if (b.range) ranges.set(b.range.id, b.range);
    if (!b.options) return;
    // An any-group: one of its options is enough. The same group may stand in
    // two blocks (easy to very hard above, alpine under More).
    for (const o of b.options) {
      const name = o.any || b.any;
      if (name && !any.includes(name)) any.push(name);
      options.set(o.id, { ...o, group: name ? any.indexOf(name) : -1, bit: options.size });
    }
  };
  for (const b of src.blocks) {
    take(b);
    for (const m of b.more || []) take(m);
  }
  const months = src.blocks.find((b) => b.months) || null;
  const def = Object.freeze({
    kind: k, blocks: src.blocks, options, ranges, any,
    // How the months count. 'mask' filters by itself (a peak's season);
    // 'pick' and 'open' only say which month a temperature is read in, and
    // 'open' always stands on one.
    months: months ? months.months : null,
    ccOf: src.ccOf, monthsOf: src.monthsOf || null, facts: src.facts || null,
  });
  DEFS.set(k, def);
  return def;
}

export const emptyState = () => ({ r: {}, on: [], m: null, cc: [], not: false });

/** The month a temperature is read in: the picked one, else (where the pane
 *  opens on a month) the traveller's, else today's. */
export function monthOf(kind, state, ctx = {}) {
  if (state?.m) return state.m;
  if (definition(kind).months !== 'open') return null;
  return ctx?.month || new Date().getMonth() + 1;
}

/** How many filters are on. A month alone is not one, except on a peak. */
export function activeCount(kind, state) {
  if (!state) return 0;
  const month = definition(kind).months === 'mask' && state.m ? 1 : 0;
  return Object.keys(state.r).length + state.on.length + state.cc.length + month;
}
/** Whether there is anything for "Clear" to take off. */
export const isTouched = (kind, state) => activeCount(kind, state) > 0 || !!state?.m;

/* The index ------------------------------------------------------------- */

const NONE = -1;
const indexes = new WeakMap();

const binOf = (edges, v) => {
  let lo = 0;
  let hi = edges.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (v >= edges[mid]) lo = mid; else hi = mid - 1;
  }
  return lo;
};

/** Builds an index in slices: `run(k)` reads k rows more and says whether it
 *  is ready, so a big layer can be read in the browser's spare moments. */
function builder(rows, def, ctx) {
  const n = rows.length;
  const opts = [...def.options.values()].filter((o) => !o.live);
  const words = Math.max(1, Math.ceil(def.options.size / 32));
  const bits = Array.from({ length: words }, () => new Int32Array(n));
  const cols = {};
  for (const [id, r] of def.ranges) {
    const size = r.monthly ? n * 12 : n;
    cols[id] = { v: new Float64Array(size).fill(NaN), b: new Int8Array(size).fill(NONE), edges: r.edges, monthly: !!r.monthly };
  }
  const months = def.monthsOf ? new Int16Array(n) : null;
  const cs = [];
  const at = new Map();
  const cc = new Int16Array(n).fill(NONE);
  const put = (c, i, v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return;
    c.v[i] = v;
    c.b[i] = binOf(c.edges, v);
  };
  const ranges = [...def.ranges];
  const read = (i) => {
    const p = rows[i];
    for (const [id, r] of ranges) {
      const v = r.get(p);
      if (!r.monthly) put(cols[id], i, v);
      else if (Array.isArray(v)) for (let m = 0; m < 12; m += 1) put(cols[id], i * 12 + m, v[m]);
    }
    const bag = def.facts ? def.facts(p) : ctx;
    for (const o of opts) if (o.test(p, bag)) bits[o.bit >> 5][i] |= 1 << (o.bit & 31);
    if (months) for (const m of def.monthsOf(p)) months[i] |= 1 << (m - 1);
    const code = def.ccOf(p);
    if (code) {
      if (!at.has(code)) { at.set(code, cs.length); cs.push(code); }
      cc[i] = at.get(code);
    }
  };
  let next = 0;
  let ix = null;
  const finish = () => {
    const filled = new Set();
    for (const o of opts) {
      const w = bits[o.bit >> 5];
      const mask = 1 << (o.bit & 31);
      for (let i = 0; i < n; i += 1) if (w[i] & mask) { filled.add(o.id); break; }
    }
    return { n, bits, cols, months, cc, cs, at, filled, live: new Map() };
  };
  return {
    run(k) {
      const end = Math.min(n, next + k);
      while (next < end) { read(next); next += 1; }
      if (next === n && !ix) ix = finish();
      return !!ix;
    },
    get ix() { if (!ix) this.run(n); return ix; },
  };
}

/** The kind's index over these rows; built once per array (and per guided
 *  data and When, which some places' options read). */
export const indexOf = (rows, kind, ctx = {}) => started(rows, kind, ctx).ix;

function started(rows, kind, ctx) {
  const def = definition(kind);
  let per = indexes.get(rows);
  if (!per) { per = new Map(); indexes.set(rows, per); }
  const hit = per.get(def.kind);
  if (hit && (def.facts || (hit.guided === ctx.guided && hit.when === ctx.when))) return hit.b;
  const b = builder(rows, def, ctx);
  per.set(def.kind, { b, guided: ctx.guided, when: ctx.when });
  return b;
}

const SLICE = 600;
/**
 * Reads the index in spare moments, so the first opening of the pane does not
 * pay for it (17,455 routes: about 0.1 s on a computer). Returns the stop.
 * `idle(fn)` returns its own cancel; the browser's requestIdleCallback unless
 * a caller brings one.
 */
export function warmIndex(rows, kind, ctx = {}, idle = spare) {
  if (!rows?.length) return () => {};
  const b = started(rows, kind, ctx);
  let stop = () => {};
  const go = () => { stop = idle(() => { if (!b.run(SLICE)) go(); }); };
  go();
  return () => stop();
}
function spare(fn) {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(fn, { timeout: 1000 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(fn, 30);
  return () => clearTimeout(id);
}

/** An option the traveller changes while the list stands (saved, the style
 *  match): its own column, so a new bookmark never rebuilds the index. */
function liveColumn(ix, rows, o, ctx) {
  const source = ctx[o.live];
  const hit = ix.live.get(o.id);
  if (hit && hit.source === source) return hit.col;
  const col = new Uint8Array(ix.n);
  if (source) for (let i = 0; i < ix.n; i += 1) if (o.test(rows[i], ctx)) col[i] = 1;
  ix.live.set(o.id, { source, col });
  return col;
}

/* One pass --------------------------------------------------------------- */

/** Marks every row that fails a filter: `bad` counts how many it fails, `who`
 *  is the last one it failed (read only where bad is 1). */
function pass(rows, def, ix, state, ctx) {
  const { n } = ix;
  const bad = new Uint8Array(n);
  const who = new Uint8Array(n);
  const cons = [];
  const next = (id, drops) => { cons.push({ id, drops }); return cons.length; };
  const month = monthOf(def.kind, state, ctx);

  for (const [id, span] of Object.entries(state.r)) {
    const col = ix.cols[id];
    // A temperature without a month filters nothing: it waits for one.
    if (!col || (col.monthly && !month)) continue;
    const c = next(id, `r:${id}`);
    const lo = span[0] ?? -Infinity;
    const hi = span[1] ?? Infinity;
    const step = col.monthly ? 12 : 1;
    const { v } = col;
    // Written so that an unknown value (NaN) fails.
    for (let i = 0, j = col.monthly ? month - 1 : 0; i < n; i += 1, j += step) {
      if (!(v[j] >= lo && v[j] <= hi)) { bad[i] += 1; who[i] = c; }
    }
  }
  const groups = new Map();
  for (const id of state.on) {
    const o = def.options.get(id);
    if (!o) continue;
    const name = o.group >= 0 ? `any:${o.group}` : id;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(o);
  }
  for (const [name, list] of groups) {
    const c = next(name, list.length === 1 ? `o:${list[0].id}` : null);
    if (list[0].live) {
      const col = liveColumn(ix, rows, list[0], ctx);
      for (let i = 0; i < n; i += 1) if (!col[i]) { bad[i] += 1; who[i] = c; }
      continue;
    }
    const has = new Uint8Array(n);
    ix.bits.forEach((w, word) => {
      const mask = list.reduce((m, o) => (o.bit >> 5 === word ? m | (1 << (o.bit & 31)) : m), 0);
      if (mask) for (let i = 0; i < n; i += 1) if (w[i] & mask) has[i] = 1;
    });
    for (let i = 0; i < n; i += 1) if (!has[i]) { bad[i] += 1; who[i] = c; }
  }
  if (def.months === 'mask' && state.m && ix.months) {
    const c = next('m', 'm');
    const mask = 1 << (state.m - 1);
    for (let i = 0; i < n; i += 1) if (!(ix.months[i] & mask)) { bad[i] += 1; who[i] = c; }
  }
  if (state.cc.length) {
    const c = next('cc', state.cc.length === 1 ? `c:${state.cc[0]}` : null);
    const named = new Uint8Array(ix.cs.length);
    for (const code of state.cc) if (ix.at.has(code)) named[ix.at.get(code)] = 1;
    const want = state.not ? 0 : 1;
    for (let i = 0; i < n; i += 1) {
      const isNamed = ix.cc[i] === NONE ? 0 : named[ix.cc[i]];
      if (isNamed !== want) { bad[i] += 1; who[i] = c; }
    }
  }
  return { bad, who, cons, month };
}

/** The rows that pass, in the order they came. Nothing on: the same array. */
export function applyFilters(rows, kind, state, ctx = {}) {
  if (!rows || !rows.length || !state || !activeCount(kind, state)) return rows || [];
  const { bad, cons } = pass(rows, definition(kind), indexOf(rows, kind, ctx), state, ctx);
  if (!cons.length) return rows;
  const out = [];
  for (let i = 0; i < rows.length; i += 1) if (!bad[i]) out.push(rows[i]);
  return out;
}

/**
 * Everything the pane shows, in one pass:
 *   total     the rows that pass
 *   option    per option, what the list would hold with it on (inside an
 *             any-group: what that option by itself would leave)
 *   bars      per range, the rows in each step, this range's own limits aside
 *   blank     per range that is set, the rows it keeps out for having no value
 *   country   Map(cc -> rows), the countries chosen aside
 *   filled    the options any row at all can answer
 *   only      per filter, the rows it alone keeps out (dropOne reads it)
 */
export function counts(rows, kind, state, ctx = {}) {
  const def = definition(kind);
  const list = rows || [];
  const ix = indexOf(list, kind, ctx);
  const { bad, who, cons, month } = pass(list, def, ix, state, ctx);
  const { n } = ix;
  const size = Math.max(32, def.options.size);
  const conOf = (id) => cons.findIndex((c) => c.id === id) + 1;
  const all = new Int32Array(size);
  const own = def.any.map(() => new Int32Array(size));
  const groupOf = new Int8Array(cons.length + 1).fill(NONE);
  def.any.forEach((_, g) => { const c = conOf(`any:${g}`); if (c) groupOf[c] = g; });
  const only = new Int32Array(cons.length + 1);
  let total = 0;
  const add = (to, i) => {
    for (let w = 0; w < ix.bits.length; w += 1) {
      let m = ix.bits[w][i];
      while (m) {
        to[w * 32 + 31 - Math.clz32(m & -m)] += 1;
        m &= m - 1;
      }
    }
  };
  for (let i = 0; i < n; i += 1) {
    if (bad[i] === 0) { total += 1; add(all, i); } else if (bad[i] === 1) {
      only[who[i]] += 1;
      if (groupOf[who[i]] !== NONE) add(own[groupOf[who[i]]], i);
    }
  }
  const option = {};
  for (const [id, o] of def.options) {
    if (o.live) {
      const col = liveColumn(ix, list, o, ctx);
      let c = 0;
      for (let i = 0; i < n; i += 1) if (col[i] && bad[i] === 0) c += 1;
      option[id] = c;
    } else option[id] = all[o.bit] + (o.group >= 0 ? own[o.group][o.bit] : 0);
  }
  const bars = {};
  const blank = {};
  for (const id of def.ranges.keys()) {
    const col = ix.cols[id];
    const h = new Array(col.edges.length).fill(0);
    bars[id] = h;
    blank[id] = 0;
    if (col.monthly && !month) continue;
    const c = conOf(id);
    const step = col.monthly ? 12 : 1;
    for (let i = 0, j = col.monthly ? month - 1 : 0; i < n; i += 1, j += step) {
      if (col.b[j] !== NONE && (bad[i] === 0 || (c && bad[i] === 1 && who[i] === c))) h[col.b[j]] += 1;
      else if (col.b[j] === NONE && c && bad[i] === 1 && who[i] === c) blank[id] += 1;
    }
  }
  const per = new Int32Array(ix.cs.length);
  const cc = conOf('cc');
  for (let i = 0; i < n; i += 1) {
    if (ix.cc[i] !== NONE && (bad[i] === 0 || (cc && bad[i] === 1 && who[i] === cc))) per[ix.cc[i]] += 1;
  }
  return {
    total, option, bars, blank, month,
    country: new Map(ix.cs.map((code, i) => [code, per[i]])),
    filled: ix.filled,
    only: cons.map((c, i) => ({ drops: c.drops, n: only[i + 1] })),
  };
}

/** The one filter to drop when nothing fits: the one that leaves the most,
 *  { id, total }. Read off the same pass, so it costs nothing extra. */
export function dropOne(rows, kind, state, ctx = {}, have = null) {
  const c = have || counts(rows, kind, state, ctx);
  if (c.total) return null;
  let best = null;
  for (const x of c.only) if (x.drops && x.n && (!best || x.n > best.total)) best = { id: x.drops, total: x.n };
  return best;
}

/* Changes ---------------------------------------------------------------- */

export function setRange(state, id, span) {
  const r = { ...state.r };
  if (!span || (span[0] == null && span[1] == null)) delete r[id]; else r[id] = [span[0] ?? null, span[1] ?? null];
  return { ...state, r };
}
/** A month, or null. Without one a temperature has nothing to be read in, so
 *  its range goes too, unless the pane always stands on a month. */
export function setMonth(kind, state, m) {
  const next = { ...state, m: m || null };
  return !m && definition(kind).months === 'pick' ? setRange(next, 't', null) : next;
}
export function toggleOption(kind, state, id) {
  const def = definition(kind);
  if (!def.options.has(id)) return state;
  const on = new Set(state.on);
  if (!on.delete(id)) on.add(id);
  return { ...state, on: [...def.options.keys()].filter((x) => on.has(x)) };
}
export function toggleCountry(state, cc) {
  const list = state.cc.includes(cc) ? state.cc.filter((x) => x !== cc) : [...state.cc, cc];
  return { ...state, cc: list, not: list.length ? state.not : false };
}
/** The state without one tag's filter ('r:km', 'o:loop', 'm', 'c:IT'). */
export function drop(kind, state, id) {
  const [a, b] = id.split(':');
  if (a === 'm') return setMonth(kind, state, null);
  if (a === 'r') return setRange(state, b, null);
  if (a === 'o') return { ...state, on: state.on.filter((x) => x !== b) };
  return state.cc.includes(b) ? toggleCountry(state, b) : state;
}
/** The two handles' steps for a range: [first, last] of the bars inside it. */
export function spanSteps(edges, span) {
  const last = edges.length - 1;
  if (!span) return [0, last];
  const a = span[0] == null ? 0 : binOf(edges, span[0]);
  if (span[1] == null) return [a, last];
  const z = edges.findIndex((e) => e >= span[1]);
  return [a, Math.max(a, z < 0 ? last : z - 1)];
}
/** The range two handles stand for, null when both stand at the ends. */
export function stepsSpan(edges, a, z) {
  const last = edges.length - 1;
  if (a <= 0 && z >= last) return null;
  return [a <= 0 ? null : edges[a], z >= last ? null : edges[z + 1]];
}

/* Words ------------------------------------------------------------------ */

export const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const figure = (v, lang) => new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(v);

/** One value of a range in its unit: "12 km", "8,5". `factor` turns a
 *  person's day into the price the traveller reads (lib/price/display). */
export function valueWord(range, v, { t, lang, factor = 1 }) {
  if (range.unit === 'money') return formatMoney(v * factor);
  const n = figure(v, lang);
  return range.unit ? t(`kf.u.${range.unit}`, { n }) : n;
}
// The units that hug their figure are said twice in "from a to b".
const HUGS = ['money', 'deg', 'pct'];
/** A range in words: "Alles", "Tot 8 km", "Vanaf 8", "5 tot 12 km". */
export function rangeWord(range, span, w) {
  const [a, b] = span || [null, null];
  if (a == null && b == null) return w.t('kf.all');
  if (b == null) return w.t('kf.from', { v: valueWord(range, a, w) });
  if (a == null) return w.t('kf.to', { v: valueWord(range, b, w) });
  return w.t('kf.between', { a: HUGS.includes(range.unit) ? valueWord(range, a, w) : figure(a, w.lang), b: valueWord(range, b, w) });
}
/** A month as the pane writes it: "okt", without the locale's own full stop. */
export const monthWord = (m, lang) => monthName(m, lang, false).replace(/\.$/, '');

/**
 * What is on, in words: the chips above the list, in the pane's order.
 * `w` is { t, lang, factor, month }. `bare` marks a range that stands without
 * its name ("Tot 100 euro"), which a sentence puts in quotes.
 */
export function tags(kind, state, w) {
  const def = definition(kind);
  const { t, lang } = w;
  const out = [];
  if (def.months === 'mask' && state.m) out.push({ id: 'm', label: monthWord(state.m, lang) });
  const one = (b) => {
    const r = b.range;
    if (r && state.r[r.id]) {
      const said = rangeWord(r, state.r[r.id], w);
      const bare = r.unit === 'money';
      let label = bare ? said : `${t(r.labelKey)} ${lowerFirst(said)}`;
      if (r.monthly) {
        const m = monthOf(kind, state, w);
        label = m ? t('kf.inMonth', { what: label, month: monthWord(m, lang) }) : t('filters.tempWaiting', { band: label });
      }
      out.push({ id: `r:${r.id}`, label, bare });
    }
    for (const o of b.options || []) if (state.on.includes(o.id)) out.push({ id: `o:${o.id}`, label: t(o.labelKey) });
  };
  for (const b of def.blocks) { one(b); for (const m of b.more || []) one(m); }
  for (const cc of state.cc) {
    const name = countryName(cc, cc, lang);
    out.push({ id: `c:${cc}`, label: state.not ? t('settings.countryNot', { country: name }) : name });
  }
  return out;
}

/* The address ------------------------------------------------------------- */

const num = (s) => { const v = Number(s); return s !== '' && s != null && Number.isFinite(v) ? v : null; };
const readSpan = (s) => {
  const m = /^(\d+(?:\.\d+)?)?-(\d+(?:\.\d+)?)?$/.exec(s || '');
  if (!m) return null;
  const a = num(m[1]);
  const b = num(m[2]);
  if ((a == null && b == null) || (a != null && b != null && a >= b)) return null;
  return [a, b];
};
const writeSpan = (span) => `${span[0] ?? ''}-${span[1] ?? ''}`;
const codes = (s) => [...new Set((s || '').split(/[.,]/).map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)))];
const knownOptions = (kind, list) => { const s = new Set(list); return [...definition(kind).options.keys()].filter((id) => s.has(id)); };

/** Old day-high bands as one range: 15 and 20 read "15 to 25". */
export function bandsSpan(bands) {
  const lo = (bands || []).map(Number).filter((b) => [15, 20, 25, 30].includes(b)).sort((a, b) => a - b);
  if (!lo.length) return null;
  const top = lo[lo.length - 1];
  return [lo[0], top === 30 ? null : top + 5];
}

// Places keep the letters their links always had: xb the day's price ("100"
// is an old link's ceiling), xt the day high (old links name five degree
// bands), xq the lowest Score, xk the picks, xp car and crowds, xg and xu the
// gems and UNESCO, xy the style match, xc and xo the countries.
const PLACE_PICKS = ['sea', 'lake', 'hiking', 'oldtown', 'city', 'town', 'village', 'island', 'mountains'];
const PLACE_FLAG = { nocar: 'c', quiet: 'q' };
const PLACE_KEY = { gem: 'xg', unesco: 'xu' };
// "Best rated" is one rating band. A link may name another band in xv; that
// one the pane does not draw, so it stays the list's own.
const TOP = 'excellent';
const isTop = (bands) => bands?.length === 1 && bands[0] === TOP;
const OLD_CHEAP = 70;   // xp=e, "Under 70 a day" (before V3)
const MATCH = 0.7;

function readPlaces(q) {
  const s = emptyState();
  const xb = q.get('xb');
  const day = readSpan(xb) || (num(xb) > 0 ? [null, num(xb)] : q.get('xp')?.includes('e') ? [null, OLD_CHEAP] : null);
  if (day) s.r.e = day;
  const temp = readSpan(q.get('xt')) || bandsSpan((q.get('xt') || '').split(',').filter(Boolean));
  if (temp) s.r.t = temp;
  const score = num(q.get('xq'));
  if (score > 0) s.r.s = [score, null];
  const on = (q.get('xk') || '').split(',').filter((id) => PLACE_PICKS.includes(id));
  for (const [id, c] of Object.entries(PLACE_FLAG)) if (q.get('xp')?.includes(c)) on.push(id);
  for (const [id, k] of Object.entries(PLACE_KEY)) if (q.get(k) === '1') on.push(id);
  if (num(q.get('xy')) > 0) on.push('match');
  if (isTop((q.get('xv') || '').split(','))) on.push('top');
  s.on = knownOptions('places', on);
  s.cc = codes(q.get('xc'));
  s.not = q.get('xo') === '1' && s.cc.length > 0;
  return s;
}

/** The filter a link carries. Saved and the When month are the app's own
 *  keys, so a places link never says them here. */
export function readAddress(kind, search) {
  const q = search instanceof URLSearchParams ? search : new URLSearchParams(search || '');
  const def = definition(kind);
  if (def.kind === 'places') return readPlaces(q);
  const s = emptyState();
  for (const part of (q.get('fr') || '').split('_')) {
    const i = part.indexOf('.');
    const id = part.slice(0, Math.max(0, i));
    const span = i > 0 ? readSpan(part.slice(i + 1)) : null;
    if (span && def.ranges.has(id)) s.r[id] = span;
  }
  s.on = knownOptions(kind, (q.get('fo') || '').split('.'));
  const m = num(q.get('fm'));
  if (def.months && Number.isInteger(m) && m >= 1 && m <= 12) s.m = m;
  // Before this round a layer's link named one country, as dn.
  const fc = q.get('fc') || '';
  s.cc = codes(fc.replace(/^!/, '') || q.get('dn'));
  s.not = fc.startsWith('!') && s.cc.length > 0;
  return s;
}

/** Writes the filter into a URLSearchParams: its own keys only. */
export function writeAddress(kind, state, q) {
  const put = (k, v) => { if (v) q.set(k, v); else q.delete(k); };
  if (kindOf(kind) === 'places') {
    for (const k of ['fr', 'fo', 'fm', 'fc']) q.delete(k);
    const has = (id) => state.on.includes(id);
    const day = state.r.e;
    put('xb', day ? (day[0] == null ? String(day[1]) : writeSpan(day)) : '');
    put('xt', state.r.t ? writeSpan(state.r.t) : '');
    put('xq', state.r.s?.[0] ? String(state.r.s[0]) : '');
    put('xk', PLACE_PICKS.filter(has).join(','));
    put('xp', Object.entries(PLACE_FLAG).map(([id, c]) => (has(id) ? c : '')).join(''));
    for (const [id, k] of Object.entries(PLACE_KEY)) put(k, has(id) ? '1' : '');
    put('xy', has('match') ? String(MATCH * 100) : '');
    if (has('top')) q.set('xv', TOP); else if (q.get('xv') === TOP) q.delete('xv');
    put('xc', state.cc.join(','));
    put('xo', state.not && state.cc.length ? '1' : '');
    return q;
  }
  put('fr', Object.entries(state.r).map(([id, span]) => `${id}.${writeSpan(span)}`).join('_'));
  put('fo', state.on.join('.'));
  put('fm', state.m ? String(state.m) : '');
  put('fc', state.cc.length ? `${state.not ? '!' : ''}${state.cc.join('.')}` : '');
  return q;
}

/* Places: what ExploreTab and App hold today -------------------------------- */

/**
 * ExploreTab's xf and what App holds, as one state, and back. `app` is
 * { gemOnly, unescoOnly, showFavOnly, countryFilter, countryNot, month },
 * month being the traveller's own When. What xf holds and the pane does not
 * draw (a typed vibe, an area, near a place, a rating band) is left alone.
 */
export function xfToState(xf, app = {}) {
  const s = emptyState();
  if (xf.budget || xf.budgetMin) s.r.e = [xf.budgetMin || null, xf.budget || null];
  const temp = xf.tempMin != null || xf.tempMax != null ? [xf.tempMin ?? null, xf.tempMax ?? null] : bandsSpan(xf.temps);
  if (temp) s.r.t = temp;
  if (xf.minScore) s.r.s = [xf.minScore, null];
  s.on = knownOptions('places', [
    ...(xf.picks || []), xf.nocar && 'nocar', xf.quiet && 'quiet', xf.minMatch && 'match', isTop(xf.verdicts) && 'top',
    app.gemOnly && 'gem', app.unescoOnly && 'unesco', app.showFavOnly && 'saved',
  ].filter(Boolean));
  s.m = app.month || null;
  s.cc = [...(app.countryFilter || [])];
  s.not = !!app.countryNot && s.cc.length > 0;
  return s;
}
export function stateToXf(state, xf) {
  const has = (id) => state.on.includes(id);
  const [budgetMin, budget] = state.r.e || [null, null];
  const [tempMin, tempMax] = state.r.t || [null, null];
  return {
    xf: {
      ...xf, budgetMin, budget, tempMin, tempMax, temps: [], minScore: state.r.s?.[0] ?? null,
      picks: PLACE_PICKS.filter(has), nocar: has('nocar'), quiet: has('quiet'),
      minMatch: has('match') ? (xf.minMatch || MATCH) : null,
      verdicts: has('top') ? [TOP] : isTop(xf.verdicts) ? [] : (xf.verdicts || []),
    },
    app: {
      gemOnly: has('gem'), unescoOnly: has('unesco'), showFavOnly: has('saved'),
      countryFilter: [...state.cc], countryNot: !!state.not && state.cc.length > 0, month: state.m,
    },
  };
}
