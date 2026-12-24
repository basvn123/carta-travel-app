#!/usr/bin/env node
/*
 * Did this week's quality run get worse? (t3, ROADMAP G10.) Reads
 * history.jsonl in the results folder (lib/results.mjs) and says so with its
 * exit code: 0 all fine, 1 something new to look at, 2 it could not judge.
 *
 *   node scripts/eval/alert.mjs --since <ISO time the run started>
 *
 * The evals are offline and give the same answer to the same code and data,
 * so a drop comes from a change, not from chance. It speaks up when
 *   - an eval with a gate fails or breaks now, and did not the run before
 *     (one that stays red is listed each week and rings once, or nobody
 *     listens to the bell)
 *   - a number falls more than BIG in one run, or more than SMALL twice in a
 *     row, under the middle of its four runs before; at least MIN cases
 *   - an eval that ran the time before is missing, skipped or broken now, or
 *     judged less than half as many cases: no result is no pass
 * An eval that never had a number, and a red one without a gate, only show in the text.
 */
import { pathToFileURL } from 'node:url';
import { readHistory } from './lib/results.mjs';

const BIG = 0.05;
const SMALL = 0.02;
const MIN = 30;

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const red = (r) => !!r?.gated && (r.status === 'fail' || r.status === 'error');
const good = (r) => typeof r?.headline?.value === 'number' && r.status !== 'skipped' && r.status !== 'error';

/** How far run i lies under the middle of the four before it; null when that says nothing. */
function fall(runs, i) {
  const now = runs[i];
  if (!good(now) || (now.cases?.n ?? 0) < MIN) return null;
  const { key, value, higher_is_better: up } = now.headline;
  // Another number under the same name (a new measure) is a new start.
  const before = runs.slice(0, i).filter((r) => good(r) && r.headline.key === key).slice(-4);
  if (before.length < 2) return null;
  const by = median(before.map((r) => r.headline.value)) - value;
  return up ? by : -by;
}

/** Why this run says less than the one before it, or null. It rings once: after that the lost number is no longer the run before. */
function lostResult(now, last) {
  if (!good(last)) return null;
  if (!good(now)) return 'it had a number the run before';
  const n = now.cases?.n;
  const was = last.cases?.n;
  return n != null && was >= MIN && n < was / 2 ? `only ${n} cases, ${was} the run before` : null;
}

/** { alerts, notes }: lines of text; since is when this run started. */
export function judgeHistory(history, since) {
  const by = new Map();
  for (const r of [...history].sort((a, b) => a.at.localeCompare(b.at))) {
    if (!by.has(r.eval)) by.set(r.eval, []);
    by.get(r.eval).push(r);
  }
  const alerts = [];
  const notes = [];
  const pct = (v) => (v == null ? 'no number' : `${(v * 100).toFixed(1)}%`);
  for (const [name, runs] of by) {
    const now = runs.at(-1);
    if (now.at < since) { alerts.push(`${name}: no result this time (last one ${now.at.slice(0, 10)})`); continue; }
    const line = `${name}: ${now.status}, ${pct(now.headline?.value)}`;
    const lost = lostResult(now, runs.at(-2));
    if (lost) { alerts.push(`${line}, ${lost}`); continue; }
    if (red(now)) {
      if (red(runs.at(-2))) notes.push(`${line}, was red before`);
      else alerts.push(`${line}, gate failed`);
    }
    const d = fall(runs, runs.length - 1);
    const twice = d > SMALL && fall(runs, runs.length - 2) > SMALL;
    if (d > BIG || twice) {
      alerts.push(`${line}, ${(d * 100).toFixed(1)} points under its usual${d > BIG ? '' : ', for the second time'}`);
    } else if (!red(now)) notes.push(line);
  }
  return { alerts, notes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--since');
  const since = i > 0 ? process.argv[i + 1] : '';
  const history = readHistory();
  if (!since || Number.isNaN(Date.parse(since)) || !history.length) {
    console.error(!history.length ? 'no history.jsonl to judge' : 'usage: node scripts/eval/alert.mjs --since <ISO time>');
    process.exit(2);
  }
  const { alerts, notes } = judgeHistory(history, new Date(since).toISOString());
  for (const a of alerts) console.log(`LOOK  ${a}`);
  for (const n of notes) console.log(`      ${n}`);
  process.exit(alerts.length ? 1 : 0);
}
