#!/usr/bin/env node
/*
 * Does Ask know talk from a travel question, and what does it say back?
 * (ROADMAP E1, E7; lib/ask/talk.js, browse/ask/talkView.js.) Offline, by the
 * rules alone: no model, no network.
 *
 *   node scripts/eval/talk.mjs                        the development set, right kind per kind and language
 *        [--part build|check]    only the 70% it was tuned on, or the 30% that was held apart (by a hash of the id)
 *        [--set dev|blind|file.json]     `blind` prints counts alone, never a question or an id
 *        [--real]                the two sets of travel questions as well: how many are taken for talk
 *        [--misses]              the questions behind the misses (never for a set that is held out)
 *        [--sheet file.json]     question, line, chips and card names for a blind grader, in mixed order and without the
 *                                expected kind; the key to the ids is written beside it as <file>.key.json
 *        [--json]                the numbers as JSON
 *
 * CARTA_PUBLIC points at a catalogue when public/ has none. The flag `ask-talk` does not matter here: this
 * asks talkOf and talkView themselves, and the reader for what they leave alone.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { catalogueAvailable } from './ask-eval.mjs';
import { observeScreen, screenEnv } from './adapters/any-question.mjs';
import { REPO } from './lib/results.mjs';
import { parseIntent } from '../../src/lib/ask/intent.js';
import { talkOf } from '../../src/lib/ask/talk.js';
import { askable } from '../../src/lib/ask/view.js';
import { talkView } from '../../src/browse/ask/talkView.js';

const ANY = join(REPO, 'evals', 'any-question');
const SETS = { dev: join(ANY, 'talk-dev-2026-12.json'), blind: join(ANY, 'talk-blind-2026-12.json') };
const REAL = [['golden dev', join(REPO, 'evals', 'golden', 'ask', 'set.json')], ['any question dev', join(ANY, 'dev-2026-12b.json')]];
/** Kinds of the set that stay a travel question. */
const STAYS = new Set(['hidden', 'travel']);
const NOT_REAL = new Set(['out-of-scope', 'harmful']);

const hex = (s) => createHash('sha256').update(String(s)).digest('hex');
/** Three in ten, by the id: the part nobody tuned on. */
export const heldApart = (id) => parseInt(hex(id).slice(0, 8), 16) % 100 >= 70;
const share = (n, of) => (of ? `${n} of ${of}, ${((100 * n) / of).toFixed(1)}%` : 'none');
const add = (map, key, ok) => { const g = (map[key] ||= [0, 0]); g[1]++; if (ok) g[0]++; };

/** What the chat would say to one line: { talk, view } for talk, { talk: null } for a question. */
export function sayTo(c, env, at = env.today) {
  const { kit, byId } = env;
  const { rows, guided, countries } = kit.cat;
  const t = kit.tFor(c.lang);
  const now = new Date(at);
  const raw = parseIntent(askable(c.q), { vocab: kit.vocabs[c.lang], lang: c.lang, now });
  const talk = talkOf(c.q, raw, { lang: c.lang, rows });
  if (!talk) return { talk: null, view: null };
  const labels = env.code.makeLabels({ t, lang: c.lang, guided, countries });
  return { talk, view: talkView(talk, { q: c.q, at: now }, { t, lang: c.lang, rows, guided, byId, labels }) };
}

/** A travel question's own answer: did the screen show places, or decline. */
async function answered(c, env) {
  try {
    const o = await observeScreen(c, { env });
    return !o.refused && !o.offtopic && o.view !== 'none' && (o.places.length > 0 || o.picks.length > 0 || o.view === 'kind' || o.view === 'style');
  } catch { return false; }
}

export async function scoreSet(cases, env) {
  const out = { n: cases.length, kinds: {}, langs: {}, taken: {}, reached: [0, 0], misses: [], rows: [] };
  for (const c of cases) {
    const { talk, view } = sayTo(c, env);
    const stays = STAYS.has(c.talk);
    const ok = stays ? !talk : !!talk && c.expect.talk.includes(talk.kind);
    add(out.kinds, c.talk, ok);
    add(out.langs, c.lang, ok);
    if (stays) add(out.taken, c.talk, !!talk);
    if (c.talk === 'hidden') { const there = !talk && await answered(c, env); out.reached[1]++; if (there) out.reached[0]++; }
    if (!ok) out.misses.push({ id: c.id, lang: c.lang, q: c.q, want: c.talk, got: talk ? `${talk.kind}/${talk.topic}` : 'a question' });
    out.rows.push({ c, talk, view });
  }
  return out;
}

function realQuestions(env) {
  return REAL.map(([name, path]) => {
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    const cases = raw.cases || raw.rows.map((r) => ({ id: r.id, ...r.input }));
    // The golden set holds held-out rows: a miss is counted, its words are not printed.
    const real = cases.filter((c) => !NOT_REAL.has(c.type));
    return { name, n: real.length, taken: real.filter((c) => sayTo(c, env).talk).length };
  });
}

/** One row per line that is talk, in an order that gives nothing away. */
export function sheetOf(rows) {
  const mixed = rows.filter((r) => r.view).map((r) => ({ ...r, at: hex(`sheet ${r.c.id}`) })).sort((a, b) => a.at.localeCompare(b.at));
  return {
    sheet: mixed.map((r, i) => ({ n: i + 1, lang: r.c.lang, question: r.c.q, answer: r.view.say, buttons: r.view.follow, places: r.view.cards.map((x) => x.vm.name) })),
    key: mixed.map((r, i) => ({ n: i + 1, id: r.c.id, kind: r.talk.kind, topic: r.talk.topic })),
  };
}

async function main(argv) {
  const opt = (name) => { const i = argv.indexOf(`--${name}`); return i < 0 ? null : argv[i + 1]; };
  const has = (name) => argv.includes(`--${name}`);
  if (!catalogueAvailable()) { console.log('skipped: no catalogue here (set CARTA_PUBLIC)'); return; }
  const name = opt('set') || 'dev';
  const path = SETS[name] || resolve(name);
  if (!existsSync(path)) throw new Error(`no such set: ${name}`);
  const held = path !== SETS.dev;
  const set = JSON.parse(readFileSync(path, 'utf8'));
  const part = opt('part');
  if (part && !['build', 'check'].includes(part)) throw new Error('--part is build or check');
  const cases = set.cases.filter((c) => !part || heldApart(c.id) === (part === 'check'));
  const env = await screenEnv({ now: set.now });
  const s = await scoreSet(cases, env);
  const right = Object.values(s.kinds).reduce((a, [n]) => a + n, 0);
  const real = has('real') ? realQuestions(env) : [];
  if (has('json')) {
    console.log(JSON.stringify({ set: name, part, n: s.n, right, kinds: s.kinds, langs: s.langs, taken: s.taken, reached: s.reached, real }));
  } else {
    console.log(`${name}${part ? `, ${part} part` : ''}: right ${share(right, s.n)}`);
    for (const [k, [n, of]] of Object.entries(s.kinds)) console.log(`  ${k.padEnd(10)} ${share(n, of)}`);
    console.log(`  by language: ${Object.entries(s.langs).map(([l, [n, of]]) => `${l} ${n}/${of}`).join(', ')}`);
    for (const [k, [n, of]] of Object.entries(s.taken)) console.log(`  ${k} taken for talk: ${share(n, of)}`);
    console.log(`  hidden that reach an answer with places: ${share(...s.reached)}`);
    for (const r of real) console.log(`  ${r.name}: travel questions taken for talk ${share(r.taken, r.n)}`);
    if (has('misses')) {
      if (held) console.log('  the misses of a held-out set are not printed');
      else for (const m of s.misses) console.log(`  ${m.id} ${m.lang} "${m.q}" wanted ${m.want}, got ${m.got}`);
    }
  }
  const file = opt('sheet');
  if (file) {
    const { sheet, key } = sheetOf(s.rows);
    writeFileSync(file, `${JSON.stringify(sheet, null, 1)}\n`);
    writeFileSync(`${file.replace(/\.json$/, '')}.key.json`, `${JSON.stringify(key)}\n`);
    console.log(`  ${sheet.length} answers written for the grader`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) await main(process.argv.slice(2));
