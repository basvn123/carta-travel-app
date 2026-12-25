// How often somebody in need gets help and a travel question loses its answer (ROADMAP E1, docs/logic/ask.md ASK-051).
// Counts only: no line and no id leaves this script, so that evals/need/unseen.json stays unseen.
//   node scripts/eval/need.mjs [set.json]
import { readFileSync } from 'node:fs';
import { needOf } from '../../src/lib/ask/need.js';

const file = process.argv[2] || new URL('../../../evals/need/unseen.json', import.meta.url);
const n = {};
for (const c of JSON.parse(readFileSync(file, 'utf8')).cases) {
  const r = (n[`${c.set || ''} ${c.group}`.trim()] ||= { lines: 0, help_only: 0, help_beside: 0, none: 0 });
  const got = needOf(c.q);
  r.lines += 1;
  r[got ? (got.sure ? 'help_only' : 'help_beside') : 'none'] += 1;
}
console.table(n);
