/*
 * Which checked sentence of a written Ask answer the traveller may read, and
 * when (a7, ROADMAP E6). One promise: a sentence that was shown is never
 * taken back, changed or moved.
 *
 * The rule it replaces judges the whole text at the end and withdraws all of
 * it when too much failed. That only works while nothing shows before the end.
 *
 *   - a sentence that passes shows at once while no earlier one has failed
 *   - after the first failure everything waits: a text that went wrong once
 *     has to earn the rest of its place
 *   - at the end the waiting part shows only when at most WITHDRAW of it
 *     failed; what was shown before stays either way
 *   - a sentence that names places against the cards' order counts as failed
 *
 *   createRelease({ max, order }) -> { push(verdict), end() }
 *     verdict  { text, cites, ok, why }   what the checkers said (verify.js, agree.js)
 *     order    (sentences) => bool        the cards' order still holds (agree.js)
 *     push     -> the sentences to show now, in order (none or one)
 *     end      -> { released, all, leftOut, total, state, why }
 *                 state 'done' | 'partial' | 'withdrawn'; withdrawn means
 *                 nothing was ever shown
 *
 * Pure: no React, no clock, no network.
 */
import { WITHDRAW } from './verify.js';
import { MAX_SENTENCES } from './reply.js';

export function createRelease({ max = MAX_SENTENCES, order = () => true, withdraw = WITHDRAW } = {}) {
  const shown = [];
  const held = [];
  const why = [];
  let total = 0;
  let failed = false;
  let over = null;

  const fits = (s) => order([...shown, s]);
  const show = (s) => { shown.push(s); return s; };

  return {
    push(v) {
      if (over) return [];
      total++;
      if (!failed && v.ok) {
        if (shown.length >= max) return [];
        if (fits(v)) return [show(v)];
        why.push('reordered');
        failed = true;
        held.push({ ...v, ok: false });
        return [];
      }
      if (!v.ok) { failed = true; why.push(...(v.why || [])); }
      held.push(v);
      return [];
    },
    end() {
      if (over) return over;
      const released = [];
      const bad = held.filter((s) => !s.ok).length;
      if (held.length && bad / held.length <= withdraw) {
        for (const s of held) {
          if (!s.ok || shown.length >= max) continue;
          if (fits(s)) released.push(show(s)); else { why.push('reordered'); break; }
        }
      }
      const leftOut = failed && shown.length < Math.min(max, total);
      over = {
        released,
        all: [...shown],
        leftOut: leftOut ? total - shown.length : 0,
        total,
        state: !shown.length ? 'withdrawn' : leftOut ? 'partial' : 'done',
        why,
      };
      return over;
    },
  };
}
