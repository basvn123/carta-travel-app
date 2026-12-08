/**
 * undoText.js, the words of the trip page's undo line (T835; K1, reel tabs
 * v2, checkpoint D2+D3: "Pinhão removed, €180 less"). Pure, so a node test
 * holds it; money goes through formatMoney.
 */
import { formatMoney } from '../../lib/money.js';

const KEY = {
  stopRemoved: 'tp.undo.removed', stopAdded: 'tp.undo.added', stopsMoved: 'tp.undo.moved',
  stopSwapped: 'tp.undo.swapped', nights: 'tp.undo.nights', balanced: 'tp.undo.dates', dates: 'tp.undo.dates',
  people: 'tp.undo.people', from: 'tp.undo.from', other: 'tp.undo.other',
};

/** What just changed, in words, or '' for a change that needs none (the name). */
export function changeText(t, change, cityOf) {
  if (!change || !KEY[change.kind]) return '';
  return t(KEY[change.kind], { city: change.id ? cityOf(change.id) : '' });
}

/**
 * What changed and what it did to the total ("Pinhão removed, €180 less").
 * The difference is said only like for like: both totals known, neither
 * leaving a line out, and at least half a euro apart; otherwise the change
 * alone.
 *   opts: { cityOf, before, after (the engine's totals), partial (either
 *           total leaves a line out), lang }
 */
export function undoText(t, change, { cityOf = () => '', before = null, after = null, partial = false, lang = 'en' } = {}) {
  const what = changeText(t, change, cityOf);
  if (!what) return '';
  if (partial || !Number.isFinite(before) || !Number.isFinite(after)) return what;
  const diff = after - before;
  if (Math.abs(diff) < 0.5) return what;
  const eur = formatMoney(Math.abs(diff), { locale: lang });
  return t(diff < 0 ? 'tp.undo.less' : 'tp.undo.more', { what, eur });
}
