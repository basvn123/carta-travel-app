/*
 * Whether a word names a thing somebody could look for (ROADMAP E1, E7): "sushi",
 * "falconry", "ligstoel", and not "now", "destination" or "my daughter". The note
 * "can't search for X yet" (compose.js unknownNote) says only a word that does, and no list holds
 * every word, so a small model reads its letters.
 *
 *   thingness(word) -> 0 to 1, how much the letters say so; the word folded as guidedSearch.js words() does
 *   isThing(word)   -> true from where the lists were right (scripts/train_ask_things.py eval)
 *
 * Pure: no React, no fetch.
 */
import { THINGS } from '../../data/ask-things.js';

const SURE = 0.8;

function hash(s) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return (x >>> 0) % THINGS.size;
}

let bytes = null;
/** Two weights of four bits a byte, 8 is nothing. */
function weight(i) {
  bytes ||= Uint8Array.from(atob(THINGS.bits), (c) => c.charCodeAt(0));
  return ((bytes[i >> 1] >> (i % 2 ? 4 : 0)) & 15) - 8;
}

/** The word and its runs of two to six letters, as scripts/train_ask_things.py runs_of() makes them: change both. */
export function thingness(word) {
  const p = `<${word}>`;
  const runs = new Set([hash(`w ${word}`)]);
  for (let n = 2; n <= 6; n++) for (let i = 0; i + n <= p.length; i++) runs.add(hash(`c ${p.slice(i, i + n)}`));
  let sum = 0;
  for (const i of runs) sum += weight(i);
  return 1 / (1 + Math.exp(-(THINGS.base + (THINGS.step * sum) / Math.sqrt(runs.size))));
}

export const isThing = (word) => thingness(word) >= SURE;
