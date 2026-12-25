/*
 * Sights by name in a question (ROADMAP E1): "visit the Alhambra" is about
 * Granada. The names are data (src/data/ask-sights.js, Wikidata, made by
 * scripts/build_ask_names.py), each with the covered place nearest to it.
 *
 *   sightsIn(text) -> [{ said, id, plain }]  the sights the question names, in its own words, longest name first
 *                     read, at most three; `id` is a catalogue place, `plain` a name of ordinary words
 *   isSight(name)  -> true for a name on that list: never a misspelt town and never a region
 *
 * read.js asks it only for a question that names no place itself. A name in
 * lower case must be long or hold a word that is no ordinary one ("big ben" on
 * its own, not "the old bridge" in a sentence).
 *
 * Pure: no React, no fetch.
 */
import { words } from '../guidedSearch.js';
import { SIGHTS } from '../../data/ask-sights.js';

const LONGEST = 6;
const MOST = 3;
const LONG = 7;

let names = null;
/** name -> { id, plain }; a "~" in the file marks a name of ordinary words only. */
function known() {
  names ||= new Map(SIGHTS.split('\n').flatMap((l) => {
    const [id, list] = l.split('|');
    return list.split(',').map((n) => (n[0] === '~' ? [n.slice(1), { id, plain: true }] : [n, { id, plain: false }]));
  }));
  return names;
}

const fold = (s) => words(s.replace(/[()&"“”„«»]/g, ' ')).join(' ');
const ARTICLE = /^(?:the|de|het|der|die|das|la|le|les|el|los|las|il|lo|gli|i) /;
const JOINED = /^(?:l|d|dell|all|nell|sull|dall|un)['’](?=\p{L})/iu;

export const isSight = (name) => known().has(fold(String(name || '')).replace(ARTICLE, ''));

export function sightsIn(text) {
  const s = String(text || '').slice(0, 200);
  const list = [...s.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu)].map((m) => {
    const cut = JOINED.exec(m[0])?.[0].length || 0;
    return { at: m.index + cut, end: m.index + m[0].length, up: /^\p{Lu}/u.test(m[0].slice(cut)) };
  });
  const out = [];
  for (let i = 0; i < list.length && out.length < MOST; i++) {
    for (let n = Math.min(LONGEST, list.length - i); n > 0; n--) {
      const said = s.slice(list[i].at, list[i + n - 1].end);
      const hit = known().get(fold(said));
      if (!hit) continue;
      const up = list.slice(i, i + n).some((x) => x.up);
      const alone = list.length - n <= 1;
      if (up || alone || (!hit.plain && (n > 1 || fold(said).length >= LONG))) {
        if (!out.some((x) => x.said === said)) out.push({ said, id: hit.id, plain: hit.plain });
        i += n - 1;
        break;
      }
    }
  }
  return out;
}
