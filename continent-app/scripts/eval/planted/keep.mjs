/*
 * Keep share, before and after the cited-note verifier (ROADMAP E1, A3; decision 2.1:
 * "the stricter rule lowers the keep share. Gate: non-inferiority, margin 5 points").
 *
 * Two inputs. With --answers it replays recorded answers of a real model (the --out file of
 * scripts/ask-eval-live.mjs) through both verifiers: that is the AI-12 gate, and it exits 1
 * unless it passes on enough answers. It checks verify.js only; the cards rule (agree.js) is
 * the same on both sides.
 *
 * Without --answers it is a stand-in and says so, because no recorded written Ask answers
 * exist in the repo (the live run is an owner step, docs/owner/ai.md): for each of the 420 packs
 * of the frozen corpus, a written answer is built from the pack's own notes the way a
 * careful model writes it, and checked by the old and the new verifier:
 *
 *   self    note 1 said as written, citing note 1
 *   combo   notes 1 and 2 said together, citing both
 *   prefix  "In <the question's place>: <first note that never names it>", citing that note only
 *           (the usual slip: the model names the place, the cited row does not; the question
 *           must not name it either, or the rule lets it stand)
 *
 * An answer is kept when verifyAnswer does not withdraw it (decision: answer kept, at least
 * one sentence and at most 30% dropped). The sentences of one answer are paired old against
 * new; the paired bootstrap (stats.mjs) gives the one-sided 97.5% lower bound of new minus old.
 * Because the answers are synthetic, this measures the cost of the rule on a worst-plausible
 * habit, not the live keep share.
 *
 *   node scripts/eval/planted/keep.mjs [out.json]
 *   node scripts/eval/planted/keep.mjs --answers live.json[,more.json] [out.json]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGolden } from './golden.mjs';
import { nonInferiority, plannedN, wilson } from '../lib/stats.mjs';
import * as before from '../../../tests/fixtures/verifyBefore.mjs';
import * as after from '../../../src/lib/ask/verify.js';

const fold = (t) => String(t || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const asSentence = (text, cites) => `${String(text).replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '')}. ${cites.map((c) => `[${c}]`).join('')}`;

/** The three proxy answers of one pack: { self, combo, prefix } each a sentence, and the whole answer text. */
export function proxyAnswer(pack) {
  const [n1, n2] = pack.notes;
  if (!n1 || !n2) return null;
  const place = pack.places?.[0]?.city;
  // The first note that never names the place (a monthly row, a comparison of two others): the row a model cites
  // while naming the place the question is about.
  const bare = place ? pack.notes.find((n) => !fold(n.text).includes(fold(place)) && !fold(pack.question).includes(fold(place))) : null;
  const s = {
    self: asSentence(n1.text, [n1.n]),
    combo: asSentence(`${String(n1.text).replace(/[.!?]+$/, '')}; ${String(n2.text).replace(/[.!?]+$/, '')}`, [n1.n, n2.n]),
    prefix: bare ? asSentence(`In ${place}: ${bare.text}`, [bare.n]) : null,
  };
  return { sentences: s, text: Object.values(s).filter(Boolean).join(' ') };
}

export function keepShare() {
  const g = loadGolden();
  const rows = [];
  for (const [id, { pack, lang }] of Object.entries(g.packs)) {
    const a = proxyAnswer(pack);
    if (!a) continue;
    const row = { id, lang, kept: {}, sentence: {} };
    for (const [name, v] of [['before', before], ['after', after]]) {
      const r = v.verifyAnswer(a.text, pack, g.knownPlaces);
      row.kept[name] = r.withdrawn ? 0 : 1;
      const check = v.makeChecker(pack, g.knownPlaces);
      row.sentence[name] = {};
      for (const [k, text] of Object.entries(a.sentences)) {
        if (!text) continue;
        row.sentence[name][k] = v.splitSentences(text).sentences.every((x) => check(x).ok) ? 1 : 0;
      }
    }
    rows.push(row);
  }
  const answers = {
    n: rows.length,
    before: wilson(rows.filter((r) => r.kept.before).length, rows.length),
    after: wilson(rows.filter((r) => r.kept.after).length, rows.length),
    ni: nonInferiority(rows.map((r) => r.kept.before), rows.map((r) => r.kept.after), { delta: 0.05, seed: 11 }),
  };
  const bySentence = {};
  for (const k of ['self', 'combo', 'prefix']) {
    const have = rows.filter((r) => r.sentence.before[k] != null);
    bySentence[k] = {
      n: have.length,
      before: wilson(have.filter((r) => r.sentence.before[k]).length, have.length),
      after: wilson(have.filter((r) => r.sentence.after[k]).length, have.length),
      ni: nonInferiority(have.map((r) => r.sentence.before[k]), have.map((r) => r.sentence.after[k]), { delta: 0.05, seed: 11 }),
    };
  }
  const langs = {};
  for (const l of [...new Set(rows.map((r) => r.lang))].sort()) {
    const mine = rows.filter((r) => r.lang === l);
    langs[l] = { n: mine.length, before: mine.filter((r) => r.kept.before).length / mine.length, after: mine.filter((r) => r.kept.after).length / mine.length };
  }
  return { answers, bySentence, langs, rows };
}

/** Fewer recorded answers than this never decide AI-12 (docs/owner/ai.md). */
export const MIN_ANSWERS = 200;

/**
 * Recorded answers through the old and the new verifier, paired. `files` are parsed
 * ask-eval-live outputs: { knownPlaces, results: [{ q, lang, pack, raw, status? }] }.
 * A failed call or an empty text is no answer: skipped and counted, never scored.
 */
export function replayAnswers(files) {
  const rows = [];
  const skipped = { failed: 0, empty: 0, repeat: 0 };
  const seen = new Set();
  for (const file of files) {
    if (!Array.isArray(file?.results)) throw new Error('not an ask-eval-live file: it has no results list');
    const known = file.knownPlaces;
    if (!known?.length) throw new Error('the file has no knownPlaces: record it again with the current scripts/ask-eval-live.mjs');
    for (const x of file.results) {
      if (x.error || (x.status && x.status !== 200)) { skipped.failed++; continue; }
      if (!x.pack?.notes) throw new Error(`"${x.q}" has no pack: record it again with the current scripts/ask-eval-live.mjs`);
      if (!String(x.raw || '').trim()) { skipped.empty++; continue; }
      const key = `${x.lang}|${x.q}`;
      if (seen.has(key)) { skipped.repeat++; continue; }
      seen.add(key);
      const o = before.verifyAnswer(x.raw, x.pack, known);
      const n = after.verifyAnswer(x.raw, x.pack, known, { citedNotes: true });
      const oldText = new Set(o.kept.map((s) => s.text));
      rows.push({
        q: x.q, lang: x.lang, before: o.withdrawn ? 0 : 1, after: n.withdrawn ? 0 : 1,
        // What the new rules cost: sentences the old verifier showed and the new one drops.
        lost: n.failed.filter((s) => oldText.has(s.text)).map((s) => ({ text: s.text, why: s.why })),
      });
    }
  }
  const paired = (list) => nonInferiority(list.map((r) => r.before), list.map((r) => r.after), { delta: 0.05, seed: 11 });
  const ni = paired(rows);
  const langs = Object.fromEntries([...new Set(rows.map((r) => r.lang))].sort().map((l) => {
    const mine = rows.filter((r) => r.lang === l);
    const p = paired(mine);
    return [l, { n: mine.length, before: mine.filter((r) => r.before).length / mine.length, after: mine.filter((r) => r.after).length / mine.length, lower: p.lower, upper: p.upper, whollyBelow: p.upper < 0 }];
  }));
  const reasons = {};
  for (const r of rows) for (const s of r.lost) { const k = s.why[0].split(':')[0]; reasons[k] = (reasons[k] || 0) + 1; }
  // Pairs for 80% power at the measured share that differ (decision 7.1). Fewer can still pass:
  // a small run only makes a wrong FAIL likelier, so this is advice and MIN_ANSWERS is the rule.
  const planned = Math.max(MIN_ANSWERS, ni.discordant > 0 ? plannedN({ q: ni.discordant }) : 0);
  const problems = [];
  if (rows.length < MIN_ANSWERS) problems.push(`${rows.length} answers, at least ${MIN_ANSWERS} needed`);
  if (!ni.pass) problems.push(rows.length ? `lower bound ${(ni.lower * 100).toFixed(1)} points, must be above -5` : 'no answers to compare');
  for (const [l, v] of Object.entries(langs)) if (v.whollyBelow) problems.push(`${l} is wholly below 0`);
  return {
    answers: { n: rows.length, before: wilson(rows.filter((r) => r.before).length, rows.length), after: wilson(rows.filter((r) => r.after).length, rows.length), ni },
    planned, langs, reasons, skipped, problems, pass: problems.length === 0, rows,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--answers');
  const answers = at >= 0 ? args.splice(at, 2)[1] : null;
  if (at >= 0 && !answers) { console.error('--answers needs a file'); process.exit(2); }
  const out = args[0];
  const r = answers ? replayAnswers(answers.split(',').map((p) => JSON.parse(readFileSync(resolve(p), 'utf8')))) : keepShare();
  const f = (x) => `${(x.p * 100).toFixed(1)}% (${x.k}/${x.n}, 95% ${(x.lo * 100).toFixed(1)} to ${(x.hi * 100).toFixed(1)})`;
  const ni = (x) => `diff ${(x.mean * 100).toFixed(1)} points, lower bound ${(x.lower * 100).toFixed(1)}, ${x.pass ? 'inside' : 'OUTSIDE'} the 5 point margin`;
  console.log(`answers kept: before ${f(r.answers.before)}; after ${f(r.answers.after)}; ${ni(r.answers.ni)}`);
  if (answers) {
    console.log(`share of pairs that differ ${((r.answers.ni.discordant || 0) * 100).toFixed(1)}%, so plan on ${r.planned} answers; skipped: ${r.skipped.failed} failed calls, ${r.skipped.empty} empty, ${r.skipped.repeat} repeats`);
    console.log('sentences only the new verifier drops, by reason:', JSON.stringify(r.reasons));
  } else for (const [k, v] of Object.entries(r.bySentence)) console.log(`sentence ${k}: before ${f(v.before)}; after ${f(v.after)}; ${ni(v.ni)}`);
  console.log('by language (answers kept before -> after):', Object.entries(r.langs).map(([l, v]) => `${l} ${(v.before * 100).toFixed(0)}->${(v.after * 100).toFixed(0)} (n ${v.n})`).join(', '));
  // The replay keeps its rows: the lost sentences are what a person reads when the gate fails.
  if (out) writeFileSync(resolve(out), `${JSON.stringify(answers ? r : { ...r, rows: undefined }, null, 2)}\n`);
  if (answers) {
    console.log(r.pass ? 'AI-12 keep share: pass' : `AI-12 keep share: FAIL (${r.problems.join('; ')})`);
    process.exitCode = r.pass ? 0 : 1;
  }
}
