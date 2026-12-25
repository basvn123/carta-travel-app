/**
 * How a written Ask answer ended, as plain counts (a7, ROADMAP E4).
 *
 * verify.js and agree.js run in the browser, so the server never learns
 * whether an answer was kept. This module turns one result of writeAnswer into
 * at most eight words from a closed list and sends those, the version of the
 * prompt and nothing else: no question, answer, place, account, device or
 * time of day, so no consent banner (the same shape as funnel.js).
 *
 * FIRE AND FORGET: never throws, never awaited; a missing backend or a
 * database without migration 091 is silent. The list is pinned to the
 * migration by tests/aiQuality.test.mjs, and scripts/eval/ai-quality.mjs makes
 * the weekly shares from it.
 */
import { ask } from '../../../functions/_lib/prompts.js';
import { isOn } from '../flags.js';

/** Every word that can be counted; the check in migration 091 has the same list. */
export const METRICS = Object.freeze([
  'ok', 'partial', 'withdrawn', 'bad_output', 'nothing', 'cap', 'off', 'error',
  'turn', 'declined', 'rules_clean', 'rules_dropped',
  'why_figure', 'why_place', 'why_compare', 'why_estmark', 'why_month', 'why_cite', 'why_order', 'why_other',
  'first_1500', 'first_4000', 'first_8000', 'first_slow',
  'read_same', 'read_other', 'read_none',
]);

const ENDED = { done: 'ok', partial: 'partial', withdrawn: 'withdrawn', cap: 'cap', off: 'off', error: 'error' };
// The checkers write "place:Seville": only the word before the colon is read,
// and only through this table, so what follows it can never be sent.
const WHY = {
  figure: 'why_figure', 'figure-uncited': 'why_figure', 'figure-free': 'why_figure', otherplace: 'why_figure',
  place: 'why_place', 'place-uncited': 'why_place', nocard: 'why_place', 'subject-uncited': 'why_place',
  compare: 'why_compare', estmark: 'why_estmark', month: 'why_month',
  nocite: 'why_cite', badcite: 'why_cite', reordered: 'why_order',
};
const speed = (ms) => (ms < 1500 ? 'first_1500' : ms < 4000 ? 'first_4000' : ms < 8000 ? 'first_8000' : 'first_slow');

/** The words for one result of writeAnswer; none for an answer the traveller left. */
export function metricsOf(r) {
  const ended = ENDED[r?.state];
  if (!ended) return [];
  const why = (r.why || []).map((w) => WHY[String(w).split(':')[0]] || 'why_other');
  // A cached answer is quick for another reason: it says nothing about the model.
  const first = r.cached || r.firstMs == null ? [] : [speed(r.firstMs)];
  return [...new Set([ended, ...first, ...why])].slice(0, 8);
}

function send(metrics, rpc) {
  // Nothing is sent before migration 091 is there and the privacy page names it (docs/owner/ai.md AI-15).
  if (!isOn('ask-counts')) return false;
  const list = metrics.filter((m) => METRICS.includes(m));
  if (!list.length) return false;
  const args = { p_version: String(ask.version), p_metrics: list };
  try {
    const sent = rpc
      ? Promise.resolve(rpc('ai_quality_step', args))
      // Loaded on demand so the module imports cleanly under node.
      : import('../supabaseClient.js')
        .then(({ authConfigured, getSupabase }) => (authConfigured ? getSupabase() : null))
        .then((supabase) => supabase && supabase.rpc('ai_quality_step', args));
    sent.then(() => {}, () => {});
  } catch { /* the traveller carries on regardless */ }
  return true;
}

/** Count how one written answer ended. `rpc` is for tests: (fn, args) => Promise. */
export function countAnswer(result, { rpc = null } = {}) {
  return send(metricsOf(result), rpc);
}

/** Count one second reading of a question (flag ask-read): the same as the rules', another one, or none. */
export function countReading(word, { rpc = null } = {}) {
  return send([word], rpc);
}

const counted = new Set();
/** Count one question, once, and whether Ask said it does not answer that kind. */
export function countTurn(id, { declined = false, rpc = null } = {}) {
  if (counted.has(id)) return false;
  counted.add(id);
  return send(declined ? ['turn', 'declined'] : ['turn'], rpc);
}
