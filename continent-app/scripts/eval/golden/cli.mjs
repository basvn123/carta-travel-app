#!/usr/bin/env node
/*
 * The golden sets' command line (golden-labels program, wave 1).
 *
 *   node scripts/eval/golden/cli.mjs check [surface]
 *   node scripts/eval/golden/cli.mjs split <surface> [--share 0.2] [--by country,class]
 *   node scripts/eval/golden/cli.mjs pin <surface>
 *   node scripts/eval/golden/cli.mjs sheet <surface> [--n 50] [--mode blind|verify] [--seed s] [--out file] [--sep ;|,] [--heldout] [--relabel]
 *   node scripts/eval/golden/cli.mjs apply <surface> <filled.csv> [--key file]
 *   node scripts/eval/golden/cli.mjs agreement <surface>
 *   node scripts/eval/golden/cli.mjs run <surface> [--write]
 *   node scripts/eval/golden/cli.mjs report <surface>
 *
 *   check      validate every set (or one), the GUIDE, and the held-out pin; exit 1 on an error
 *   split      re-split dev and held-out (stratified, sticky), write both files, re-pin
 *   pin        re-pin heldout.json in pins.json; the version goes up when it changed
 *   sheet      write a CSV for the owner plus its private key file under evals/golden/<surface>/sheets/;
 *              ';' separated by default (Excel in a Dutch or Belgian locale), --sep , for commas; apply reads either
 *   apply      read the filled sheet back: Right verifies, Wrong stores the owner value, Irrelevant removes the row
 *   agreement  draft against owner labels: kappa, tolerance agreement, the decision, self-agreement
 *   run        run the surface's adapter (adapters/golden-<surface>.mjs; "_selftest" is golden-frame)
 *              and print the result; --write writes latest/golden-*.json and golden-errors/ only
 *   report     counts: rows, real share, relevance mix, label mix
 * CARTA_GOLDEN_DIR points at another golden folder; CARTA_EVAL_OUT at another results folder.
 * No eval calls a model and nothing goes over the network.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { agreement, ownerRowsFrom } from './lib/agreement.mjs';
import { writeGoldenResult, validateGolden } from './lib/golden-results.mjs';
import { goldenDir, listSurfaces, loadSurface, surfaceFields, validateSet } from './lib/rows.mjs';
import { applySheet, writeSheet } from './lib/sheet.mjs';
import { checkPin, pinSurface, splitSurface } from './lib/split.mjs';
import { validateResult } from '../lib/results.mjs';

const ABOUT = {
  _selftest: 'Fixture for the golden frame self-test: 12 synthetic rows with a known answer key. Not a product set.',
  ask: 'Ask: retrieval and answers; claims and any-question behaviour, labelled from outside sources.',
  prices: 'Place and stay prices: bed per night and food per day, with a dated real quote and its tier.',
  ranking: 'Recommendation ranking: places graded 0 to 3 per persona.',
  ratings: 'Place appeal ratings: pairs with a winner.',
  booking: 'parse-booking: documents with gold fields.',
  recordings: 'Recorded Gemini answers (plan-day, parse-booking, suggest-city) with pass or fail labels.',
};

const pct = (x) => (x == null ? 'n/a' : `${(x * 100).toFixed(1)}%`);

export function checkSurface(surface, dir = goldenDir()) {
  const s = loadSurface(surface, dir);
  if (!s.set || !s.heldout) return { surface, errors: [`${surface}: set.json or heldout.json missing`], warnings: [], counts: null };
  const v = validateSet(s.set, { surface, heldout: s.heldout, dir });
  const pin = checkPin(surface, dir);
  if (pin) v.errors.push(pin);
  return { surface, ...v };
}

export function reportSurface(surface, dir = goldenDir()) {
  const s = loadSurface(surface, dir);
  const v = validateSet(s.set, { surface, heldout: s.heldout, dir });
  const c = v.counts;
  const p = (k, n) => (c.rows ? pct(k / n) : 'n/a');
  return [
    `${surface}: ${c.rows} rows (${c.dev} dev, ${c.heldout} held-out), set version ${s.set.version}`,
    `  real share ${p(c.provenance.real, c.rows)} (real ${c.provenance.real}, drafted ${c.provenance.drafted}, synthetic ${c.provenance.synthetic})`,
    `  relevance: common ${c.relevance.common}, hard ${c.relevance.hard}, edge ${c.relevance.edge} (target about 60/30/10)`,
    `  labels: ${Object.entries(c.labels).map(([k, n]) => `${k} ${n}`).join(', ')}`,
    `  verified share ${p(c.labels.verified + c.labels.adjudicated, c.rows)}`,
  ].join('\n');
}

async function loadAdapter(surface) {
  const name = surface === '_selftest' ? 'golden-frame' : `golden-${surface}`;
  const file = fileURLToPath(new URL(`./adapters/${name}.mjs`, import.meta.url));
  if (!existsSync(file)) return null;
  return import(pathToFileURL(file).href);
}

export async function main(argv) {
  const flag = (n) => argv.includes(n);
  const arg = (n, d = null) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
  const valued = ['--share', '--by', '--n', '--mode', '--seed', '--out', '--key', '--sep'];
  const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && valued.includes(argv[i - 1])));
  const [cmd, surface, third] = pos;
  const dir = goldenDir();
  const need = () => { if (!surface) { console.error(`${cmd} needs a surface (${listSurfaces(dir).join(', ')})`); process.exit(2); } };

  switch (cmd) {
    case 'check': {
      let bad = 0;
      for (const sf of surface ? [surface] : listSurfaces(dir)) {
        const r = checkSurface(sf, dir);
        bad += r.errors.length;
        console.log(`${r.errors.length ? 'FAIL' : 'ok  '} ${sf.padEnd(11)} ${r.counts ? `${r.counts.rows} rows (${r.counts.dev} dev, ${r.counts.heldout} held-out)` : ''}`);
        for (const e of r.errors.slice(0, 20)) console.log(`     error: ${e}`);
        for (const w of r.warnings) console.log(`     warn:  ${w}`);
      }
      process.exitCode = bad ? 1 : 0;
      return;
    }
    case 'split': {
      need();
      const by = (arg('--by', 'country') || 'country').split(',');
      const r = splitSurface(surface, dir, { share: Number(arg('--share', '0.2')), by, about: ABOUT[surface] });
      console.log(`split ${surface}: ${r.rows} held-out rows, version ${r.version}${r.bumped ? ' (bumped: the held-out set changed)' : ''}, pinned ${r.heldout_sha256.slice(0, 12)}`);
      return;
    }
    case 'pin': {
      need();
      const r = pinSurface(surface, dir);
      console.log(`pinned ${surface}: version ${r.version}${r.bumped ? ' (bumped: the held-out set changed)' : ''}, ${r.rows} held-out rows, sha256 ${r.heldout_sha256.slice(0, 12)}`);
      return;
    }
    case 'sheet': {
      need();
      const r = writeSheet(surface, { n: Number(arg('--n', '50')), mode: arg('--mode', 'blind'), seed: arg('--seed'), out: arg('--out') && resolve(arg('--out')), heldout: flag('--heldout'), relabel: flag('--relabel'), sep: arg('--sep', ';'), dir });
      console.log(`wrote ${r.n} rows to ${r.csvPath}\nkey (private, you never open it): ${r.keyPath}`);
      return;
    }
    case 'apply': {
      need();
      if (!third) { console.error('apply needs the filled sheet: apply <surface> <filled.csv>'); process.exit(2); }
      const csv = resolve(third);
      const keyPath = arg('--key') ? resolve(arg('--key')) : csv.replace(/\.csv$/i, '.key.json');
      if (!existsSync(keyPath)) { console.error(`key file not found: ${keyPath} (pass --key)`); process.exit(2); }
      const r = applySheet(surface, { csvText: readFileSync(csv, 'utf8'), keyPath, dir });
      console.log(`applied ${csv}: right ${r.right}, wrong ${r.wrong}, irrelevant ${r.irrelevant}, skipped (blank) ${r.skipped}${r.unknown_code ? `, unknown codes ${r.unknown_code}` : ''}${r.needs_label ? `, blind rows without an owner_label ${r.needs_label}` : ''}`);
      if (r.repinned) console.log(`the held-out set changed: pin bumped to version ${r.repinned.version} (${r.repinned.rows} rows)`);
      console.log(renderAgreement(r.agreement));
      return;
    }
    case 'agreement': {
      need();
      const s = loadSurface(surface, dir);
      const { drafts, owners } = ownerRowsFrom([...(s.set?.rows || []), ...(s.heldout?.rows || [])]);
      console.log(renderAgreement(agreement(drafts, owners, { fields: surfaceFields(surface, dir).fields })));
      return;
    }
    case 'run': {
      need();
      const mod = await loadAdapter(surface);
      if (!mod) { console.error(`no adapter for ${surface}: golden/adapters/golden-${surface}.mjs does not exist yet`); process.exit(2); }
      const r = await mod.run({ dir });
      const bad = [...validateResult(r), ...validateGolden(r)];
      if (bad.length) { console.error(`invalid result: ${bad.join('; ')}`); process.exit(1); }
      const g = r.golden;
      console.log(`${r.eval}: ${g.score.label} = ${pct(g.score.value)} over ${g.n.scored} dev rows; held-out ${pct(g.heldout_score)}; worst slice ${g.worst_slice ? `${g.worst_slice.key} ${pct(g.worst_slice.score)} (n ${g.worst_slice.n})` : 'none'}`);
      if (flag('--write')) { const w = writeGoldenResult(r); console.log(`wrote ${w.file}\nwrote ${w.errors}`); }
      return;
    }
    case 'report': {
      need();
      console.log(reportSurface(surface, dir));
      return;
    }
    default:
      console.error(`unknown command ${cmd ?? '(none)'}; see the usage block at the top of ${join('scripts', 'eval', 'golden', 'cli.mjs')}`);
      process.exit(2);
  }
}

export function renderAgreement(a) {
  if (a.status !== 'ok') return `agreement: ${a.status} (${a.drafted} drafted rows)`;
  const lines = [`agreement: ${a.matched} matched rows, tolerance agreement ${pct(a.overall.agreement)} [${(a.overall.ci95 || []).map(pct).join(', ')}]${a.kappa != null ? `, kappa ${a.kappa}` : ''}`];
  for (const [p, f] of Object.entries(a.fields)) lines.push(`  ${p} (${f.kind}): ${f.agree}/${f.n}${f.kappa != null ? `, kappa ${f.kappa} ${f.band}` : ''}${f.note ? ` (${f.note})` : ''}`);
  lines.push(`  decision: ${a.decision ?? a.decision_note}`);
  if (a.self_agreement) lines.push(`  owner self-agreement: ${a.self_agreement.n} rows, agreement ${pct(a.self_agreement.agreement)}${a.self_agreement.kappa != null ? `, kappa ${a.self_agreement.kappa}` : ''}${a.self_agreement.note ? ` (${a.self_agreement.note})` : ''}`);
  return lines.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message || e); process.exit(1); });
}
