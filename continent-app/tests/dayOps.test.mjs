// A11 (ROADMAP E1): one closed edit of one day, and an undo that gives back the same bytes.
// Run: node --test tests/dayOps.test.mjs (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, REFUSALS, applyOp, pinnedBands, readOp, saysOther } from '../src/lib/ai/dayOps.js';
import { buildDaySchedule, rowBands } from '../src/planner/daySchedule.js';

const { trips } = JSON.parse(readFileSync(new URL('../../evals/trip/fixtures.json', import.meta.url), 'utf8'));
const dayOf = (trip, n) => trips[trip].days.find((d) => d.n === n);
const itemsOf = (trip, d) => { const id = d.destinationId; return { ...Object.fromEntries(trips[trip].pools[id].map((x) => [x.idx, x])), ...trips[trip].items[id] }; };
const setup = (trip, n) => {
  const d = dayOf(trip, n);
  const items = itemsOf(trip, d);
  // The planner's clock with an hour a stop: enough for the parts of a day to be real.
  const bandsFor = (order, pins) => rowBands(buildDaySchedule({ items: order.map((i) => ({ idx: i })), legMin: () => 10, dwellMin: () => 60, startMin: 540, pinOf: (it) => pins?.[it.idx] || null }));
  return { day: { order: [...d.order], pins: { ...d.pins } }, pool: d.pool.map((p) => ({ ...items[p.idx], ref: p.ref })), opts: { bandsFor, items: Object.values(items) }, items };
};

test('remove, add, move and swap change the day and say what changed', () => {
  const { day, pool, opts } = setup('iberia', 2); // 6, 11, 21, 5, 2 (evening)
  const [first] = pool;
  const run = (op) => { const r = applyOp(day, op, pool, opts); assert.ok(r.ok, `${JSON.stringify(op)} ${r.code}`); return r; };
  assert.deepEqual(run({ op: 'remove', target: 's2' }).day.order, [6, 21, 5, 2]);
  assert.deepEqual(run({ op: 'remove', target: 's2' }).diff, { removed: [11], added: [], moved: [] });
  assert.deepEqual(run({ op: 'remove', target: 's5' }).day.pins, {}, 'the pin goes with its stop');
  assert.deepEqual(run({ op: 'add', ref: 'p1', at: { after: 's1' } }).day.order, [6, first.idx, 11, 21, 5, 2]);
  assert.deepEqual(run({ op: 'add', ref: 'p1', at: { pos: 6 } }).day.order, [6, 11, 21, 5, 2, first.idx]);
  assert.deepEqual(run({ op: 'add', ref: 'p1' }).diff, { removed: [], added: [first.idx], moved: [] });
  assert.deepEqual(run({ op: 'move', target: 's4', at: { pos: 1 } }).day.order, [5, 6, 11, 21, 2]);
  assert.deepEqual(run({ op: 'move', target: 's1', at: { after: 's3' } }).day.order, [11, 21, 6, 5, 2]);
  assert.deepEqual(run({ op: 'move', target: 's1', at: { after: 's3' } }).diff.moved, [{ id: 6, from: 1, to: 3 }]);
  const evening = run({ op: 'move', target: 's1', at: { band: 'evening' } });
  assert.equal(opts.bandsFor(evening.day.order, evening.day.pins)[evening.day.order.indexOf(6)], 'evening');
  assert.deepEqual(run({ op: 'move', target: 's2', dir: -1 }).day.order, [11, 6, 21, 5, 2]);
  const swapped = run({ op: 'swap', target: 's5', ref: 'p1' });
  assert.deepEqual([swapped.day.order, swapped.day.pins], [[6, 11, 21, 5, first.idx], { [first.idx]: 'evening' }], 'the new stop takes the place and the part of the day');
});

test('a wanted kind is picked by code: the nearest, never one of the day, and the other choices come along', () => {
  const { day, pool, opts } = setup('iberia', 2);
  const r = applyOp(day, { op: 'add', want: { kind: 'church' } }, pool, opts);
  assert.ok(r.ok);
  assert.equal(pool.find((p) => p.idx === r.diff.added[0]).kind, 'Church');
  assert.ok(r.choices.length > 1 && r.choices.length <= 3);
  assert.equal(applyOp(day, { op: 'add', want: { kind: 'church' } }, [...pool], opts).diff.added[0], r.diff.added[0]);
  const scored = pool.map((p) => ({ ...p, score: p.ref === r.choices[1] ? 9 : 1 }));
  assert.equal(scored.find((p) => p.idx === applyOp(day, { op: 'add', want: { kind: 'church' } }, scored, opts).diff.added[0]).ref, r.choices[1], 'a score of the caller goes first');
  assert.equal(applyOp(day, { op: 'add', want: { kind: 'mosque' } }, pool, opts).code, 'no_match');
});

test('a wanted square is a square, not the stadium the catalogue files there', () => {
  const { day, pool, opts } = setup('iberia', 2);
  const r = applyOp(day, { op: 'add', want: { kind: 'square' } }, pool, opts);
  assert.match(pool.find((p) => p.idx === r.diff.added[0]).name, /Square|Largo|Praça/);
});

test('a wanted kind is what its name says, not what the catalogue filed beside it (judgement 3, wave 4)', () => {
  const added = (trip, n, kind) => {
    const { day, pool, opts, items } = setup(trip, n);
    const r = applyOp(day, { op: 'add', want: { kind } }, pool, opts);
    return r.ok ? items[r.diff.added[0]].name : r.code;
  };
  assert.equal(added('alps', 7, 'bridge'), 'Ponte Vecchio', 'not the restaurants called after it');
  assert.equal(added('alps', 6, 'bridge'), 'no_match', 'the one bridge is in the day already');
  const { day, pool, opts } = setup('alps', 6);
  assert.equal(applyOp(day, { op: 'swap', target: 's2', want: { kind: 'bridge' } }, pool, opts).code, 'no_match');
  const scored = pool.map((p) => ({ ...p, score: /rattoria|Amici|Vicolo/.test(p.name) ? 9 : 0 }));
  assert.equal(applyOp(day, { op: 'add', want: { kind: 'bridge' } }, scored, opts).code, 'no_match', 'also with a high score');
  const wrong = /Tiergarten|Zoo|Boboli|Restaurante|Trattoria|\bBar\b|Tour\b|Largo|Miradouro|statue|Treasure|toros/;
  for (const [trip, t] of Object.entries(trips)) {
    for (const d of t.days) for (const kind of ['museum', 'church', 'castle', 'palace', 'tower', 'theatre', 'monastery', 'cathedral']) assert.doesNotMatch(added(trip, d.n, kind), wrong, `${trip} ${d.n} ${kind}`);
  }
});

test('a name against its kind: strict when counting, wider for a museum in a palace', () => {
  const at = (name, kind) => ({ name, kind });
  for (const [name, kind] of [['Tiergarten Schönbrunn', 'museum'], ['Boboli Gardens', 'museum'], ['Trattoria ponte vecchio', 'bridge'], ['Markthalle Markt', 'museum'], ['Schloss Leopoldskron', 'church']]) assert.equal(saysOther(at(name, kind), kind, true), true, name);
  for (const [name, kind] of [['Schloss Mirabell', 'castle'], ['Schonbrunn Palace', 'castle'], ["Galleria dell'Accademia", 'museum'], ['Museo Naval Torre del Oro', 'museum'], ['Albertina', 'museum']]) assert.equal(saysOther(at(name, kind), kind), false, name);
  assert.deepEqual([false, true].map((loose) => saysOther(at('Palazzo del Bargello', 'museum'), 'museum', loose)), [true, false]);
});

test('every refusal has its code', () => {
  const { day, pool, opts } = setup('iberia', 2);
  const code = (op, o = {}) => { const r = applyOp(day, op, pool, { ...opts, ...o }); assert.equal(r.ok, false); assert.ok(REFUSALS.includes(r.code)); return r.code; };
  assert.equal(code({ op: 'remove', target: 's6' }), 'unknown_target');
  assert.equal(code({ op: 'move', target: 's1', at: { after: 's9' } }), 'unknown_target');
  assert.equal(code({ op: 'move', target: 's1', at: { after: 's1' } }), 'not_possible');
  assert.equal(code({ op: 'add', ref: 'p99' }), 'not_in_catalogue');
  assert.equal(code({ op: 'add', ref: 'p1', at: { pos: 9 } }), 'not_possible');
  assert.equal(code({ op: 'move', target: 's1', at: { pos: 1 } }), 'not_possible', 'already there');
  assert.equal(code({ op: 'move', target: 's5', at: { band: 'evening' } }), 'not_possible', 'already in the evening');
  assert.equal(code({ op: 'move', target: 's1', dir: -1 }), 'not_possible');
  const twin = [...pool, { ...pool[0], ref: 'p90', idx: day.order[0] }];
  assert.equal(applyOp(day, { op: 'add', ref: 'p90' }, twin, opts).code, 'duplicate');
  assert.equal(applyOp(day, { op: 'add', ref: 'p1' }, pool.map((p) => ({ ...p, lat: undefined })), opts).code, 'not_in_catalogue', 'a place without a position cannot be walked to');
  assert.equal(code({ op: 'remove', target: 's1', baseTouchedAt: 5 }, { touchedAt: 6 }), 'stale');
  assert.equal(code({ op: 'remove', target: 's1' }, { touchedAt: 6 }), 'stale', 'an op that does not say when it read the day');
  assert.ok(applyOp(day, { op: 'remove', target: 's1', baseTouchedAt: 6 }, pool, { ...opts, touchedAt: 6 }).ok);
  assert.equal(applyOp(null, { op: 'remove', target: 's1' }).code, 'unclear');
});

test('the list of ops is closed: a missing, extra or wrong field is no op', () => {
  for (const bad of [null, [], {}, { op: 'clear' }, { op: 'remove' }, { op: 'remove', target: 'p1' }, { op: 'remove', target: 's0' }, { op: 'remove', target: 's1', note: 'x' }, { op: 'add' },
    { op: 'add', ref: 'p1', want: { kind: 'museum' } }, { op: 'add', want: { kind: 'casino' } }, { op: 'add', want: { kind: 'museum', near: 'x' } }, { op: 'add', ref: 's1' }, { op: 'add', ref: 'p1', target: 's1' },
    { op: 'move', target: 's1' }, { op: 'move', target: 's1', dir: 2 }, { op: 'move', target: 's1', dir: 1, at: { pos: 1 } }, { op: 'move', target: 's1', at: { pos: 0 } }, { op: 'move', target: 's1', at: { band: 'night' } },
    { op: 'move', target: 's1', at: { pos: 1, band: 'evening' } }, { op: 'swap', target: 's1' }, { op: 'swap', target: 's1', ref: 'p1', at: { pos: 1 } }, { op: 'remove', target: 's1', baseTouchedAt: '5' }]) {
    assert.equal(readOp(bad), null, JSON.stringify(bad));
    assert.equal(applyOp({ order: [1], pins: {} }, bad).ok, false);
  }
  assert.equal(KINDS.has('museum') && KINDS.has('nature reserve'), true);
});

test('undo only undoes its own change: a day changed since is left alone', () => {
  const { day, pool, opts } = setup('iberia', 2);
  const r = applyOp(day, { op: 'remove', target: 's2' }, pool, opts);
  const moved = { ...r.day, order: [...r.day.order].reverse() };
  assert.equal(applyOp(moved, r.inverse, pool, opts).code, 'stale');
  const back = applyOp(r.day, r.inverse, pool, { ...opts, touchedAt: 99 });
  assert.equal(JSON.stringify(back.day), JSON.stringify(day), 'the undo does not mind that the op itself moved the clock');
  assert.equal(JSON.stringify(applyOp(back.day, back.inverse, pool, opts).day), JSON.stringify(r.day), 'and redo works the same way');
  assert.equal(applyOp(day, { op: 'restore' }).code, 'unclear');
});

test('other keys of the day, a day without pins and stale pins survive an undo', () => {
  const { pool, opts, day } = setup('iberia', 2);
  for (const odd of [{ order: day.order }, { startMin: 540, order: day.order, pins: { 999: 'evening', 2: 'evening' }, z: [1, { b: 1, a: 2 }] }, { pins: {}, order: day.order }]) {
    const was = JSON.stringify(odd);
    const r = applyOp(odd, { op: 'move', target: 's1', at: { pos: 3 } }, pool, opts);
    assert.ok(r.ok);
    assert.equal(JSON.stringify(odd), was, 'the day handed in is not touched');
    assert.equal(JSON.stringify(applyOp(r.day, r.inverse).day), was);
  }
});

test('2,000 random ops: no double stop, no unknown stop, undo gives back the same bytes', () => {
  let seed = 20261224;
  const rnd = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); };
  const pick = (list) => list[rnd(list.length)];
  const scenes = Object.keys(trips).flatMap((t) => trips[t].days.filter((d) => d.order.length).map((d) => [t, d.n])).map(([t, n]) => setup(t, n));
  const kinds = [...KINDS];
  const count = { ok: 0, refused: 0 };
  const perOp = new Set();
  let scene = null;
  let day = null;
  for (let i = 0; i < 2000; i += 1) {
    // A walk of twenty ops on one day, so later ops meet days no fixture has.
    if (i % 20 === 0) { scene = pick(scenes); day = scene.day; }
    const { pool, opts, items } = scene;
    const at = () => pick([{ band: pick(['morning', 'afternoon', 'evening']) }, { after: `s${1 + rnd(9)}` }, { pos: 1 + rnd(9) }]);
    const what = () => (rnd(3) ? { ref: `p${1 + rnd(40)}` } : { want: { kind: pick(kinds) } });
    const target = `s${1 + rnd(8)}`;
    const op = pick([
      () => ({ op: 'remove', target }), () => ({ op: 'add', ...what(), ...(rnd(2) ? { at: at() } : {}) }),
      () => ({ op: 'move', target, ...(rnd(2) ? { at: at() } : { dir: pick([1, -1]) }) }), () => ({ op: 'swap', target, ...what() }),
    ])();
    const was = JSON.stringify(day);
    const r = applyOp(day, op, pool, rnd(4) ? opts : { items: opts.items, bandsFor: pinnedBands });
    assert.equal(JSON.stringify(day), was, 'the day handed in is not touched');
    if (!r.ok) { count.refused += 1; assert.ok(REFUSALS.includes(r.code), r.code); continue; }
    count.ok += 1;
    perOp.add(op.op);
    assert.equal(new Set(r.day.order).size, r.day.order.length, `a double stop after ${JSON.stringify(op)}`);
    for (const id of r.day.order) assert.ok(items[id], `unknown stop ${id}`);
    for (const id of Object.keys(r.day.pins || {})) assert.ok(r.day.order.includes(Number(id)), 'a pin without its stop');
    const grew = r.day.order.length - day.order.length;
    assert.equal(grew, { remove: -1, add: 1, move: 0, swap: 0 }[op.op]);
    assert.notEqual(JSON.stringify(r.day), was);
    assert.equal(JSON.stringify(applyOp(r.day, r.inverse, pool, opts).day), was, `undo of ${JSON.stringify(op)}`);
    if (r.day.order.length) day = r.day;
  }
  assert.equal(count.ok + count.refused, 2000);
  assert.ok(count.ok > 600, `${count.ok} ops were done`);
  assert.equal(perOp.size, 4);
});
