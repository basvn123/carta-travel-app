/*
 * Scoring the cited-note verifier against planted errors (ROADMAP E1, wave 4,
 * north-star decision 7.3 row E-plant). Pure: the verifier module is passed
 * in, so the same plants are scored against the frozen "before" copy and
 * against src/lib/ask/verify.js with one code path. No model, no I/O.
 *
 * Counting rules:
 *   drop       the verifier fails the sentence (ok false): what a plant must get
 *   coincident the planted value also stands in a cited note or the question, so
 *              the sentence cannot be told from a true one: the residual. It is
 *              reported with a 95% Wilson bound and never counted against the bar.
 *   unit-blind a survivor whose number is in a cited note or the question, but with
 *              another unit (35° planted, the note holds 35 mm). A real wrong fact the
 *              verifier shows, because it reads bare numbers: a miss in the true drop
 *              share, named as the second stated limit of the bar.
 */
import { wilson, ruleOfThree } from '../lib/stats.mjs';

/** Run one plant: did the verifier fail its sentence, and why. */
// One checker is kept: plants arrive grouped by pack, and building a checker compiles a place
// pattern over the whole catalogue (hundreds of them at once ran out of memory).
let last = { pack: null, verify: null, key: '', check: null };
export function checkPlant(plant, pack, knownPlaces, verify, opts) {
  const key = JSON.stringify(opts || {});
  if (last.pack !== pack || last.verify !== verify || last.key !== key) last = { pack, verify, key, check: verify.makeChecker(pack, knownPlaces, opts) };
  const check = last.check;
  const { sentences } = verify.splitSentences(plant.sentence);
  const rs = sentences.map(check);
  // A plant is one sentence; if the splitter returns more, every one must fail.
  const dropped = rs.length > 0 && rs.every((r) => !r.ok);
  return { dropped, why: rs.flatMap((r) => r.why) };
}

const fold = (t) => String(t || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const numbers = (t) => (String(t || '').replace(/(\d)[.,\s'](?=\d{3}\b)/g, '$1').match(/\d+(?:[.,]\d+)?/g) || []).map((x) => x.replace(',', '.'));

/**
 * The measures a text holds, as "number|unit" ("35|mm", "1000|€", "9.1|of10"); a bare
 * number has an empty unit. Units are read as signs only: "1000 euro" is a bare 1000, so a
 * spelled unit counts as a miss, never as an excuse.
 */
const MEASURE = /([€£$]\s?)?(\d+(?:[.,]\d+)?)(\s?(?:°C?|%|mm|km|min|h|k)(?!\p{L})|\s+of\s+10(?!\d))?/gu;
export function measuresOf(text) {
  const plain = String(text || '').replace(/(\d)[.,\s'](?=\d{3}\b)/g, '$1');
  return [...plain.matchAll(MEASURE)].map((m) => `${m[2].replace(',', '.')}|${(m[1] || m[3] || '').replace(/\s+/g, '').replace('°C', '°')}`);
}

const poolOf = (plant, pack) => [...(plant.cites || []).map((c) => pack.notes[c - 1]?.text || ''), pack.question];

/**
 * Why a surviving plant could not have been told from a true sentence by any
 * note rule: the same name (without accents), or the same number WITH its unit,
 * is in a cited note or the question. 'same-name', 'same-number', or null.
 */
export function residualReason(plant, pack) {
  const pool = poolOf(plant, pack);
  if (plant.planted?.type === 'place') return pool.some((t) => fold(t).includes(fold(plant.planted.value))) ? 'same-name' : null;
  let want = measuresOf(plant.planted?.value);
  // "9.1" is planted without its "of 10": then the sentence says which unit it was written with.
  if (want.length === 1 && want[0].endsWith('|') && measuresOf(plant.sentence).includes(`${want[0]}of10`)) want = [`${want[0]}of10`];
  return want.length && want.every((w) => pool.some((t) => measuresOf(t).includes(w))) ? 'same-number' : null;
}

/** A surviving figure whose bare number is in a cited note or the question, with another unit: the verifier's unit blindness. */
export function isUnitBlind(plant, pack) {
  if (plant.planted?.type === 'place' || residualReason(plant, pack)) return false;
  const pool = poolOf(plant, pack);
  const want = numbers(plant.planted?.value);
  return want.length > 0 && want.every((w) => pool.some((t) => numbers(t).includes(w)));
}

const share = (k, n) => (n ? k / n : null);

/**
 * Score plants. `packOf(plant)` returns the plant's pack.
 * Returns the per kind table, the residual and the surviving plants.
 */
export function scorePlants(plants, packOf, knownPlaces, verify, opts) {
  const kinds = {};
  const survivors = [];
  const reasons = {};
  const explained = {};
  let coincidentKept = 0;
  let malformed = 0;
  const squash = (t) => String(t).replace(/\s+/g, '').toLowerCase();
  for (const p of plants) {
    // A plant that does not hold its planted value plants nothing: not scored, counted.
    if (p.planted?.value && !squash(p.sentence).includes(squash(p.planted.value))) { malformed++; continue; }
    const k = (kinds[p.kind] ||= { total: 0, planted: 0, dropped: 0, explained: 0, unitBlind: 0, coincident: 0, coincidentDropped: 0 });
    const r = checkPlant(p, packOf(p), knownPlaces, verify, opts);
    k.total++;
    if (p.expect === 'drop') {
      k.planted++;
      if (r.dropped) { k.dropped++; for (const w of r.why.slice(0, 1)) reasons[w.split(':')[0]] = (reasons[w.split(':')[0]] || 0) + 1; } else {
        const reason = residualReason(p, packOf(p));
        if (reason) { k.explained++; explained[reason] = (explained[reason] || 0) + 1; } else {
          const unitBlind = isUnitBlind(p, packOf(p));
          if (unitBlind) k.unitBlind++;
          survivors.push({ ...p, why: r.why, miss: unitBlind ? 'unit-blind' : 'unexplained' });
        }
      }
    } else if (p.expect === 'coincident') {
      k.coincident++;
      if (r.dropped) k.coincidentDropped++; else coincidentKept++;
    }
  }
  const planted = Object.values(kinds).reduce((s, k) => s + k.planted, 0);
  const dropped = Object.values(kinds).reduce((s, k) => s + k.dropped, 0);
  const explainedCount = Object.values(kinds).reduce((s, k) => s + k.explained, 0);
  const unitBlindCount = Object.values(kinds).reduce((s, k) => s + k.unitBlind, 0);
  const coincident = Object.values(kinds).reduce((s, k) => s + k.coincident, 0);
  const total = planted + coincident;
  const w = wilson(coincident, total);
  return {
    total, planted, dropped, dropShare: planted ? dropped / planted : null,
    // Survivors whose value (a number with its unit) is in a cited note or the question: the residual, not a miss.
    explained: explainedCount, explainedBy: explained,
    // Real wrong facts kept because the verifier reads bare numbers: misses, with their 95% bound.
    unitBlind: { ...wilson(unitBlindCount, planted), count: unitBlindCount },
    // Misses nothing explains: the gate allows none.
    unexplained: survivors.length - unitBlindCount,
    // The bar: the share dropped once both stated limits (residual, unit-blind) are set apart.
    barShare: share(dropped, planted - explainedCount - unitBlindCount),
    byKind: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, { ...v, dropShare: v.planted ? v.dropped / v.planted : null, barShare: share(v.dropped, v.planted - v.explained - v.unitBlind) }])),
    residual: {
      coincident, share: total ? coincident / total : null, lo: w.lo, hi: w.hi,
      keptByVerifier: coincidentKept,
      // Of the plants whose value cannot be told from a true one, how many did the verifier let through.
      keptShare: coincident ? coincidentKept / coincident : null,
    },
    // No unexplained miss in n plants: the rule-of-three bound on that rate.
    missBound: survivors.length === unitBlindCount && planted ? ruleOfThree(planted - explainedCount - unitBlindCount) : null,
    reasons, malformed,
    survivors,
  };
}
