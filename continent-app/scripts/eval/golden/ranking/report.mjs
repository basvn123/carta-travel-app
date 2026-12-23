#!/usr/bin/env node
/*
 * Runs the golden-ranking adapter on the real wire, writes latest/golden-ranking.json with the
 * frame's writer, then writes the full error analysis (every place that drags a persona's nDCG
 * down; the frame's file stops at 50) and evals/golden/ranking/README.md. Every number in both
 * files comes from the run: nothing is typed by hand.
 *
 *   node scripts/eval/golden/ranking/report.mjs [--copy <errors copy.md>] [--no-write]
 *
 * The wire is read from CARTA_PUBLIC (default: the main checkout's continent-app/public), read only.
 * Writes under CARTA_EVAL_OUT (default data/reports/evals), the golden folder's ranking/README.md
 * and the --copy path.
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeGoldenResult } from '../lib/golden-results.mjs';
import { goldenDir } from '../lib/rows.mjs';
import { thirdRater } from './third-rater.mjs';
import { BUCKETS, ECE_RULE, GATE, K, categoryOf, run } from '../adapters/golden-ranking.mjs';

const pct = (x) => (x == null ? 'n/a' : `${(x * 100).toFixed(1)}%`);
const num = (x) => (x == null ? 'n/a' : x.toFixed(3));
const cut = (v, n = 90) => String(typeof v === 'string' ? v : JSON.stringify(v)).replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, n);

const relTable = (rel) => [
  '| match percent | places | mean percent | observed good fit (grade 2 or 3) | gap (observed minus percent) |', '|---|---|---|---|---|',
  ...rel.rows.map((r) => `| ${r.bucket} | ${r.n} | ${r.mean_pct == null ? 'n/a' : `${r.mean_pct.toFixed(1)}%`} | ${pct(r.observed)} | ${r.gap == null ? 'n/a' : `${r.gap >= 0 ? '+' : ''}${(r.gap * 100).toFixed(1)} points`} |`),
  `| all | ${rel.n} | | | ECE ${num(rel.ece)} |`,
];

/** The full error analysis: every place that drags a persona's nDCG down, worst first, with a category. */
export function errorsMarkdown(result) {
  const g = result.golden;
  const k = g.ranking;
  const L = [
    `# ${result.title}: what drags the order down`, '',
    `Surface \`ranking\`, set version ${g.set_version}, run ${g.date}, wire generated ${result.inputs.wire_generated_at ?? 'unknown'}. Every place in the app's top ${K} that is graded 0 or 1 or has no grade, and every place graded 3 that the app does not put in its top ${K} (${k.drags.length} listed, biggest loss first; \`loss\` is the gain lost at that rank, in units of one grade-3 place at rank 1). The \`category\` column names the cause: the most common one is the next thing to look at.`, '',
    '| persona | split | category | place | the app\'s rank | match percent | grade | loss |', '|---|---|---|---|---|---|---|---|',
  ];
  for (const d of k.drags) L.push(`| ${d.persona} | ${d.split} | ${categoryOf(d)} | ${cut(d.city, 30)} (${d.id}) | ${d.rank ?? 'unranked'} | ${d.pct ?? 'n/a'} | ${d.grade ?? 'none'} | ${d.loss.toFixed(2)} |`);
  const cats = {};
  for (const d of k.drags) cats[categoryOf(d)] = (cats[categoryOf(d)] || 0) + 1;
  L.push('', `Categories: ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => `${c} (${v})`).join(', ')}.`);
  L.push('', '## Personas, lowest nDCG first', '', '| persona | kind | split | nDCG@10 | condensed | against the app\'s own 20 | P@10 (grade 2+) | unjudged | top 10 grades (- is unjudged) |', '|---|---|---|---|---|---|---|---|---|');
  for (const p of [...k.personas].sort((a, b) => a.ndcg - b.ndcg)) L.push(`| ${p.persona} | ${p.kind} | ${p.split} | ${num(p.ndcg)} | ${num(p.ndcg_condensed)} | ${num(p.ndcg_pool_ideal)} | ${pct(p.p_at_10)} | ${p.unjudged} | ${p.top_grades} |`);
  return `${L.join('\n')}\n`;
}

/** The findings for the owner, generated from the run. */
export function findings(result) {
  const g = result.golden;
  const k = g.ranking;
  const c = k.calibration;
  const F = [];
  const dev = k.dev;
  const held = k.heldout;
  F.push(`**The order is ${k.proposed_gate.would_pass ? 'above' : 'below'} the proposed gate.** Mean nDCG@${K} is ${num(dev.ndcg)} on the ${dev.personas} dev personas (gate ${GATE.mean_ndcg_min}) and ${num(held.ndcg)} on the ${held.personas} held-out ones. ${k.personas.filter((p) => p.ndcg < GATE.mean_ndcg_min).length} of ${k.personas.length} personas are under the gate. Judged only against the app's own top 20 (the best order of places the app lists) the dev mean is ${num(dev.ndcg_pool_ideal)}: the rest of the gap is grade-3 places a guide names that the app ranks outside its top ${K}.`);
  const low = [...k.personas].sort((a, b) => a.ndcg - b.ndcg).slice(0, 3);
  F.push(`**Lowest personas:** ${low.map((p) => `${p.persona} (${p.kind}, ${num(p.ndcg)})`).join(', ')}.`);
  if (c.over_rule) F.push(`**The match percent is not calibrated.** ECE is ${num(c.pool_places.ece)} on the app's top 20, over the audit's ${ECE_RULE}: rename or re-bucket the percent. ${c.pool_places.rows.filter((r) => r.n).map((r) => `${r.bucket}: observed ${pct(r.observed)} against a mean of ${r.mean_pct.toFixed(0)}%`).join('; ')}. No app code was changed.`);
  else F.push(`**ECE is ${num(c.pool_places.ece)}, not over the audit's ${ECE_RULE}.**`);
  F.push(`How firm that is: ECE on dev personas ${num(c.dev_personas.ece)} (${c.dev_personas.n} places), on rows with normal confidence only ${num(c.normal_confidence.ece)} (${c.normal_confidence.n} places, a small sample), held-out personas ${num(c.heldout_personas.ece)} (${c.heldout_personas.n} places), over all ${c.all_graded.n} graded places including the guide's outside picks ${num(c.all_graded.ece)} (outside picks are chosen because they are good, so they lift the low buckets). Whether ECE is over or under ${ECE_RULE} depends on the population: the top 20 is the honest one for the percent the traveller sees.`);
  const un = dev.unjudged + held.unjudged;
  F.push(un ? `**${un} of the ${(dev.personas + held.personas) * K} top-10 places have no grade** (${k.personas.filter((p) => p.unjudged).map((p) => `${p.persona} ${p.unjudged}`).join(', ')}): the app's order has moved since the grades were drawn. The strict nDCG counts them as 0; the condensed one (${num(dev.ndcg_condensed)} dev) skips them.` : `**No unjudged places.** The app's live top 10 for every persona is inside the graded pool, so the strict and condensed nDCG are the same (${num(dev.ndcg)} dev).`);
  const topAll = k.top10.flatMap((x) => x.top);
  const metroAll = topAll.filter((t) => t.cls === 'metro');
  if (metroAll.length) F.push(`**Metro and airport entries in the top ${K}.** ${metroAll.length} of ${topAll.length} top-${K} places (all personas) are class metro (${[...new Set(metroAll.map((t) => t.city))].join(', ')}), mean grade ${(metroAll.filter((t) => t.grade != null).reduce((s, t) => s + t.grade, 0) / metroAll.filter((t) => t.grade != null).length).toFixed(2)}. They were graded as the city (the FCO note in GUIDE), so a high grade there means "Rome is good", not "the airport town is a good stop".`);
  const third = thirdRater(goldenDir());
  if (third) F.push(`**Draft vs Gemini web, a stand-in until the owner's labels.** On the ${third.n} rows of the blind owner sheet (${third.by}, ${third.date ?? 'undated'}) Cohen's kappa between the draft grade and Gemini's grade is ${num(third.kappa)} (95% interval ${third.ci95 ? `${num(third.ci95[0])} to ${num(third.ci95[1])}` : 'n/a'}, ${third.band ?? 'no band'}); ${third.exact} of ${third.n} grades are equal and ${third.within1} are within one grade (${pct(third.within1_share)}). Gemini graded higher on ${third.gemini_higher} rows and lower on ${third.gemini_lower}. It is a comparison only: it changes no grade, it is not the owner's agreement, and with ${third.n} rows the interval is wide. Details: \`ranking/third-rater.mjs\`.`);
  F.push(`**Every grade is a draft.** ${g.labels.draft} of ${g.n.rows} rows are drafts and none is owner-verified; the numbers above are a first reading until the owner checks 4 personas (the blind sheet).`);
  return F;
}

export function readmeMarkdown(result) {
  const g = result.golden;
  const k = g.ranking;
  const w = k.wire || {};
  const L = [];
  L.push('# Ranking set: how good the For you order and the match percent are', '');
  L.push(`Result of the run on ${g.date} (set version ${g.set_version}, wire generated ${w.generated_at ?? 'unknown'}). The app's For you order is recomputed live for ${k.personas.length} personas and compared with ${g.n.rows} graded places (the app's top 20 for each persona plus 8 to 12 places a guide names). Mean nDCG@${K} is ${num(k.dev.ndcg)} on the dev personas and ${num(k.heldout.ndcg)} on the held-out personas; the proposed gate asks ${GATE.mean_ndcg_min}, so it ${k.proposed_gate.would_pass ? 'would pass' : 'would not pass'}. The set is not gated until the owner has checked 4 personas.`, '');
  L.push('Everything below is generated by `node continent-app/scripts/eval/golden/ranking/report.mjs` from the adapter run (`golden-ranking`); no number is typed by hand. The grades and their sources: `evals/golden/ranking/set.json`. What the grades mean: `GUIDE.md`.', '');
  L.push('## Headline and gate', '');
  L.push(`- Headline (dev personas): mean nDCG@${K}, unjudged places as 0, ${num(k.dev.ndcg)}; condensed (unjudged skipped) ${num(k.dev.ndcg_condensed)}; P@${K} at grade 2 or more ${pct(k.dev.p_at_10)}; unjudged top-10 places ${k.dev.unjudged}.`);
  L.push(`- Held-out personas (never tuned on): nDCG@${K} ${num(k.heldout.ndcg)}, condensed ${num(k.heldout.ndcg_condensed)}, P@${K} ${pct(k.heldout.p_at_10)}, unjudged ${k.heldout.unjudged}.`);
  L.push(`- Proposed gate (audit): mean nDCG@${K} ${GATE.mean_ndcg_min}. Now ${num(k.proposed_gate.mean_ndcg)}. Gated: ${k.gated}.`);
  L.push(`- Verified share: ${pct(g.verified_share)}. Agreement with the owner: ${g.agreement?.status ?? 'none'}.`, '');
  L.push('## Findings for the owner', '');
  for (const f of findings(result)) L.push(`- ${f}`);
  L.push('', '## nDCG per persona', '');
  L.push(`| persona | kind | split | graded places | nDCG@${K} | condensed | against the app's own 20 | P@${K} (grade 2+) | unjudged | top 10 grades (- is unjudged) |`, '|---|---|---|---|---|---|---|---|---|---|');
  for (const p of k.personas) L.push(`| ${p.persona} | ${p.kind} | ${p.split} | ${p.graded} | ${num(p.ndcg)} | ${num(p.ndcg_condensed)} | ${num(p.ndcg_pool_ideal)} | ${pct(p.p_at_10)} | ${p.unjudged} | ${p.top_grades} |`);
  L.push('', `"Against the app's own 20" uses the best order of the app's own top 20 as the ideal, so it shows how well the order ranks what the app lists, apart from guide places the app never lists. Slices with 3 or more personas (kind): ${g.slices.map((s) => `${s.key} ${num(s.score)} (${s.n})`).join(', ') || 'none'}.`, '');
  L.push('## The top 10 by class, dev personas', '', '| class | places in top 10 | unjudged | mean grade | graded 2 or 3 |', '|---|---|---|---|---|');
  for (const [cls, v] of Object.entries(k.class_table_dev)) L.push(`| ${cls} | ${v.n} | ${v.unjudged} | ${v.mean_grade == null ? 'n/a' : v.mean_grade.toFixed(2)} | ${pct(v.good_share)} |`);
  L.push('', '## Match percent: reliability', '');
  L.push(`The percent (\`fit().pct\`) for each graded place of the app's top 20, against whether the place is a good fit (grade 2 or more). ECE ${num(k.calibration.pool_places.ece)}; the audit's rule: over ${ECE_RULE} means rename or re-bucket the percent. Buckets: ${BUCKETS.map((b) => b.key).join(', ')}.`, '');
  L.push(...relTable(k.calibration.pool_places), '');
  L.push('The same table over all graded places, including the guide\'s outside picks:', '', ...relTable(k.calibration.all_graded), '');
  L.push(`Sensitivity (ECE): dev personas ${num(k.calibration.dev_personas.ece)}, held-out personas ${num(k.calibration.heldout_personas.ece)} (n ${k.calibration.heldout_personas.n}), rows with normal confidence only ${num(k.calibration.normal_confidence.ece)} (n ${k.calibration.normal_confidence.n}), outside picks alone ${num(k.calibration.outside_places.ece)}. Places without a percent: ${k.calibration.without_percent.length}.`, '');
  L.push('## What drags the order down', '');
  L.push(`The ${Math.min(10, k.drags.length)} biggest of ${k.drags.length}; the full list with a category: \`data/reports/evals/golden-errors/ranking.md\`.`, '');
  L.push('| persona | category | place | the app\'s rank | match percent | grade |', '|---|---|---|---|---|---|');
  for (const d of k.drags.slice(0, 10)) L.push(`| ${d.persona} | ${categoryOf(d)} | ${cut(d.city, 30)} | ${d.rank ?? 'unranked'} | ${d.pct ?? 'n/a'} | ${d.grade ?? 'none'} |`);
  L.push('', '## Caveats', '');
  L.push(`- **Drafts.** Every grade is a drafted label from an outside source; only the app's top 10 and every outside grade of 3 were checked by a second read, and many of those sources are search summaries. ${g.relevance.hard} rows are the hard kind (a place a guide names that the app did not list).`);
  L.push(`- **Held-out personas** (whole personas, one per kind): ${[...new Set(k.personas.filter((p) => p.split === 'heldout').map((p) => p.persona))].join(', ')}.`);
  L.push('- **The ideal order uses every graded place.** A persona with outside grade-3 picks has a high ceiling; a drifted app order shows up as unjudged places, never hidden.');
  L.push('- **FCO** ("Rome (Fiumicino)") is graded as the city of Rome (GUIDE).');
  L.push('');
  return `${L.join('\n')}\n`;
}

export async function main(argv) {
  const dir = goldenDir();
  const result = await run({ dir });
  const noWrite = argv.includes('--no-write');
  const i = argv.indexOf('--copy');
  const out = {};
  if (!noWrite) {
    const w = writeGoldenResult(result);
    writeFileSync(w.errors, errorsMarkdown(result));
    const readme = join(dir, 'ranking', 'README.md');
    writeFileSync(readme, readmeMarkdown(result));
    Object.assign(out, { file: w.file, errors: w.errors, readme });
    if (i >= 0 && argv[i + 1]) {
      const copy = resolve(argv[i + 1]);
      mkdirSync(dirname(copy), { recursive: true });
      copyFileSync(w.errors, copy);
      out.copy = copy;
    }
  }
  return { result, out };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { result, out } = await main(process.argv.slice(2));
  const g = result.golden;
  console.log(`golden-ranking: mean nDCG@${K} ${num(g.score.value)} (dev), held-out ${num(g.heldout_score)}, ECE ${num(g.ranking.calibration.pool_places.ece)}, ${g.n.rows} rows, wire generated ${result.inputs.wire_generated_at}`);
  for (const [k, v] of Object.entries(out)) console.log(`wrote ${k}: ${v}`);
}
