/*
 * How an AI answer of an Edge Function ended, as plain counts (a7, ROADMAP
 * A15, E4): the feature, the version of its prompt and at most eight words
 * from the closed list of migration 091. Never what was asked or answered.
 * The browser counts Ask itself (src/lib/ai/quality.js).
 *
 * Never throws, never holds the response up, silent without the migration.
 */
import { promptOf } from './aiEvents.mjs';

export function countQuality(service, feature, metrics) {
  try {
    const version = promptOf(feature).version;
    if (version == null || !metrics.length) return;
    const p = Promise.resolve(service.rpc('ai_quality_add', {
      p_feature: feature, p_version: String(version), p_metrics: metrics,
    })).then(() => {}, () => {});
    // Without waitUntil the write may be cut off with the response: then one count is lost.
    globalThis.EdgeRuntime?.waitUntil?.(p);
  } catch { /* a counter never breaks an answer */ }
}

/** The word for a refused answer; none for a refusal that is not about the answer. */
export function endedOf(body) {
  if (body?.code === 'ai_bad_output') return ['bad_output'];
  if (body?.code === 'nothing_found') return ['nothing'];
  return [];
}
