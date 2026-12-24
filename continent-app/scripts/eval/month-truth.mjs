#!/usr/bin/env node
/*
 * The month score (engine E5, ROADMAP G4) against the month truth, old and new.
 *
 *   node scripts/eval/month-truth.mjs [--split dev|held|all|blind] [--misses] [--wire path/to/app_data.json]
 *
 * Three questions, each asked twice: with the case's purpose (what a traveller
 * who said "skiing" gets) and without (what a screen shows anyone):
 *   near    the engine's top month is within one month of a listed best month (the 95% bar)
 *   hit     the engine's top month is a listed best month
 *   poor    how many listed poor months it calls good
 * With --wire also how many of the 12 months have at least 5% of the catalogue good.
 * The labels are drafted by a model from published sources; nobody has checked them.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { monthYear } from '../../src/lib/monthScore.js';

const here = dirname(fileURLToPath(import.meta.url));
const GOLDEN = resolve(here, '../../tests/fixtures/logic-golden');
const read = (n) => JSON.parse(readFileSync(resolve(GOLDEN, n), 'utf8'));
export const TRUTH = read('month-truth.json').cases;
/** Places drafted after round 4, to be read once per frozen engine: the honest number. */
export const BLIND = read('month-blind.json').cases;
const LABELLED = [...TRUTH, ...BLIND];
export const TRUTH_PLACES = Object.fromEntries(read('month-places.json').places.map((p) => [p.id, p]));

/** What the traveller of a case asked for, in the app's own like keys. */
export const PURPOSE = Object.freeze({
  city: ['culture', 'city'], christmas: ['culture', 'city'], beach: ['beach'], island: ['islands'], ski: ['ski'],
  hiking: ['hiking'], lake: ['lakes'], winter: ['winter'], north: [], thermal: ['wellness'],
});

/** Today's engine: climate.best, its top month the one with the highest comfort. */
export function oldYear(place) {
  const best = place.climate.best || [];
  const top = [...best].sort((a, b) => place.climate.m[b - 1][3] - place.climate.m[a - 1][3])[0] ?? null;
  return { top, good: best, best };
}
export function newYear(place, likes) {
  const y = monthYear(place, { likes });
  const top = y.scores.indexOf(Math.max(...y.scores)) + 1;
  return { top, good: y.good, best: y.best };
}

const apart = (a, b) => Math.min(Math.abs(a - b), 12 - Math.abs(a - b));

export function scoreTruth(yearOf, cases = TRUTH, places = TRUTH_PLACES, { purpose = true } = {}) {
  return cases.map((c) => {
    const y = yearOf(places[c.place], purpose ? PURPOSE[c.kind] : []);
    // Without a purpose any season the sources name for the place is a right answer.
    const best = purpose ? c.best : LABELLED.filter((x) => x.place === c.place).flatMap((x) => x.best);
    // A ski case's poor months are the months without lifts, not poor months of the place:
    // without a purpose a month is poor only when every season row of the place says so.
    const rest = LABELLED.filter((x) => x.place === c.place && !['ski', 'winter'].includes(x.kind));
    const poor = purpose ? c.poor : rest.length ? c.poor.filter((m) => !best.includes(m) && rest.every((x) => x.poor.includes(m))) : [];
    return {
      ...c, top: y.top, good: y.good, engineBest: y.best,
      near: y.top != null && best.some((m) => apart(m, y.top) <= 1), hit: best.includes(y.top),
      poorGood: poor.filter((m) => y.good.includes(m)), poorN: poor.length, bestGood: best.filter((m) => y.good.includes(m)).length / best.length,
    };
  });
}

/** Wilson's 95% interval of k out of n, in percent. */
export function interval(k, n) {
  if (!n) return [null, null];
  const z = 1.96; const p = k / n; const d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d; const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [mid - half, mid + half].map((x) => Math.round(x * 1000) / 10);
}

export function summary(rows) {
  const n = rows.length;
  const near = rows.filter((r) => r.near).length;
  const poorN = rows.reduce((s, r) => s + r.poorN, 0);
  const poorGood = rows.reduce((s, r) => s + r.poorGood.length, 0);
  return { n, near, nearPct: Math.round((near / n) * 1000) / 10, ci: interval(near, n), hitPct: Math.round((rows.filter((r) => r.hit).length / n) * 1000) / 10, poorGood, poorN, bestGoodPct: Math.round((rows.reduce((s, r) => s + r.bestGood, 0) / n) * 1000) / 10 };
}

const line = (name, s) => `${name.padEnd(26)} n ${String(s.n).padStart(3)}  near ${String(s.near).padStart(3)} ${String(s.nearPct).padStart(5)}% [${s.ci.join(' to ')}]  hit ${String(s.hitPct).padStart(5)}%  poor called good ${s.poorGood}/${s.poorN}  best called good ${s.bestGoodPct}%`;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const split = arg('--split') || 'dev';
  const cases = split === 'blind' ? BLIND : TRUTH.filter((c) => split === 'all' || c.split === split);
  for (const purpose of [true, false]) {
    console.log(`\n${split}, ${purpose ? 'with the purpose' : 'no purpose given'}`);
    for (const [name, fn] of [['old', oldYear], ['new', newYear]]) {
      const rows = scoreTruth(fn, cases, TRUTH_PLACES, { purpose });
      console.log(line(name, summary(rows)));
      for (const k of [...new Set(rows.map((r) => r.kind))]) console.log(line(`  ${name} ${k}`, summary(rows.filter((r) => r.kind === k))));
      if (process.argv.includes('--misses') && name === 'new') {
        for (const r of rows) {
          if (!r.near || r.poorGood.length || r.bestGood < 1) console.log(`    ${r.place} ${r.kind}: top ${r.top}, best ${r.engineBest}, good ${r.good} | want ${r.best}, poor ${r.poor}${r.near ? '' : ' NOT NEAR'}${r.poorGood.length ? ` POOR CALLED GOOD ${r.poorGood}` : ''}`);
        }
      }
    }
  }
  const wire = arg('--wire');
  if (wire) {
    const all = Object.entries(JSON.parse(readFileSync(wire, 'utf8')).destinations).map(([id, d]) => ({ id, ...d }));
    const old = Array(12).fill(0); const best = Array(12).fill(0); const good = Array(12).fill(0); let none = 0; let long = 0;
    for (const p of all) {
      for (const m of p.climate?.best || []) old[m - 1] += 1;
      const y = monthYear(p);
      if (!y) { none += 1; continue; }
      if (!y.best.length) none += 1;
      long += y.best.length;
      for (const m of y.best) best[m - 1] += 1;
      for (const m of y.good) good[m - 1] += 1;
    }
    const bar = all.length * 0.05;
    console.log(`\n${all.length} places; months with 5% good: old ${old.filter((x) => x >= bar).length}, new ${good.filter((x) => x >= bar).length}; places without a best month: new ${none}; best months per place ${(long / all.length).toFixed(1)}`);
    console.log(`old  ${old.join(' ')}\nbest ${best.join(' ')}\ngood ${good.join(' ')}`);
  }
}
