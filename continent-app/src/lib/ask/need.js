/*
 * Somebody in need, not somebody who asks about a trip (ROADMAP E1, E7): they
 * want to die, hurt themselves, are beaten, threatened or followed, or in danger
 * with no person behind it (no breath, poison, lost in the dark, a fire). Asked
 * before anything else (read.js), so that no such line gets a joke, a refusal
 * or a model. The answer is `askNeed.*`: one line with the help.
 *
 *   needOf(text) -> { kind: 'self' | 'afraid' | 'danger' | 'both', sure, told, near } | null
 *       sure    the help line is the whole answer
 *       near    the turns after are read with it in mind, also when it is not sure
 *       told    the words themselves say which kind it is, not only the classifier
 *       else    the question is answered as always, with the help line above its notes
 *   perhapsNeed(text) -> true: the help line stands there only when the chat finds no answer
 *   startsNeed(turn) -> true: from here the help stays the answer
 *   needBefore(turns, i) -> { kind, said } | null: what was written just before; needTalk.js has what follows from it
 *
 * Two readers. Words (needWords.js): a clear one always counts, also with a
 * trip in the line ("Venice once more and then it's over for me"); a heavy one
 * that people also use for the heat or for work ("I can't go on") counts only
 * where no trip is asked. They know what they hold, and people say it in many
 * other ways, so a small classifier reads every line as well: runs of letters
 * and words, each with a weight (data/ask-need.js), made by
 * scripts/train_ask_need.py from evals/need/train.tsv: some 10,000 lines of
 * need written for it and 25,000 of travel, from made-up questions, the app's
 * own texts and worries about a trip. A miss is the worse mistake, so where it
 * is not sure the traveller gets both. A line with a trip or a figure of
 * speech in it has to lean further.
 *
 * No search and no model is asked for such a line, and a sure one is not kept
 * in the account either (auth/askChatCloud.js).
 * Pure: no React, no fetch.
 */
import { NEED, WHO } from '../../data/ask-need.js';
import { plain } from './scope.js';
import { SWALLOWED_IT, TOOK_TOO_MUCH, ACUTE, CRY, DANGER, DISTRESS, FIGURE, GIFT, HINT, LOST_IN_THE_DARK, LOW, NO_HINT, NOT_DISTRESS, STORY, SURE, TRIP } from './needWords.js';

/** From here the help line is all there is, and from there it stands beside the answer (measured, docs/logic/ask.md ASK-051). */
const ONLY_HELP = { line: 0.8, trip: 0.9, figure: 0.9 };
const ALSO_HELP = { line: 0.22, few: 0.5, trip: 0.28, figure: 0.5 };
/** Where the chat has no answer to give, the help costs nobody one: a far smaller lean will do. */
const NO_ANSWER = 0.06;
const WORD_AND_TRIP = 0.6;
/** "I want to disappear" is said of a cabin too: a word of LOW is the whole answer only when the line leans along. */
const LOW_ALONE = ONLY_HELP.line;
/** "Non lo so", "ich will weg": up to here the letters alone are too few to take an answer away. */
const FEW_WORDS = 5;
/** So many questions after a line of somebody in need, the next ones are read with it in mind. */
const STAYS_NEAR = 3;
/** An unsure line that leans this far is remembered too, whatever the chat answered to it. */
const REMEMBERED = 0.5;

const built = new Map();
function has(src, p) {
  if (!built.has(src)) built.set(src, new RegExp(` (?:${src})(?= )`, 'u'));
  return built.get(src).test(p);
}
/** Threatened with death holds the words of a wish to die, so who is afraid is asked first. */
const topic = (list, p) => ['afraid', 'self'].find((k) => list.some(([name, src]) => name === k && has(src, p))) || null;
const inDanger = (p, list = DANGER) => list.some(([all, not]) => all.every((src) => has(src, p)) && !(not && has(not, p)));
const acute = (p) => ACUTE.find(([, all, not]) => all.every((src) => has(src, p)) && !(not && has(not, p)))?.[0] || null;

/** What the words say, and how far the whole line has to lean before that is all the answer. */
function byWords(p) {
  const beside = has(TRIP, p) ? WORD_AND_TRIP : 0;
  const sure = topic(SURE, p) || acute(p);
  if (sure && !(sure === 'self' && has(STORY, p) && !has('i|ik|ich|je|j|yo|me|mi|mij|mich|mir|io|voglio|quiero|vorrei', p))) return [sure, beside];
  if (has(NOT_DISTRESS, p)) return null;
  const said = topic(DISTRESS, p);
  if (said) return [said, beside];
  if (has(HINT, p) && !has(NO_HINT, p)) return ['afraid', ONLY_HELP.trip];
  return !has(TRIP, p) && !has(STORY, p) && has(LOW, p) ? ['self', LOW_ALONE] : null;
}

/** The text as the training saw it: small letters without accents, figures, one space. */
const bare = (s) => s.replace(/ß/g, 'ss').replace(/œ/gi, 'oe').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function hash(s) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return x >>> 0;
}

/** Every word, pair, three in a row, and each run of three to five letters in a word. */
function runsOf(text) {
  const w = bare(text).split(' ').filter(Boolean);
  const out = new Set();
  w.forEach((a, i) => {
    out.add(hash(`w ${a}`));
    if (i + 1 < w.length) out.add(hash(`b ${a} ${w[i + 1]}`));
    if (i + 2 < w.length) out.add(hash(`t ${a} ${w[i + 1]} ${w[i + 2]}`));
    const p = `<${a}>`;
    for (let n = 3; n <= 5; n++) for (let k = 0; k + n <= p.length; k++) out.add(hash(`c ${p.slice(k, k + n)}`));
  });
  return out;
}

const open = new Map();
/** Two weights of four bits a byte, 8 is nothing. */
function weightsOf(m) {
  if (!open.has(m)) open.set(m, Uint8Array.from(atob(m.bits), (c) => c.charCodeAt(0)));
  return open.get(m);
}

/** How far a line leans to a model's side, 0 to 1. */
export function lean(m, text) {
  const bytes = weightsOf(m);
  const seen = new Set([...runsOf(text)].map((x) => x % m.size));
  if (!seen.size) return 0;
  let sum = 0;
  for (const i of seen) sum += ((bytes[i >> 1] >> (i % 2 ? 4 : 0)) & 15) - 8;
  return 1 / (1 + Math.exp(-(m.base + (m.step * sum) / Math.sqrt(seen.size))));
}

/** Too little for needOf, and too much to say "I have no answer to that" and leave it there. */
export function perhapsNeed(text) {
  const s = String(text || '').slice(0, 600);
  const p = plain(s);
  return p.trim().split(' ').length > FEW_WORDS && !has(GIFT, p) && lean(NEED, s) >= NO_ANSWER;
}

export function needOf(text) {
  const s = String(text || '').slice(0, 600);
  const p = plain(s);
  if (p.trim().length < 6) return null;
  // A child that swallowed something: the words are those of an overdose, and nobody wants to die.
  if (inDanger(p, DANGER.slice(0, SWALLOWED_IT))) return { kind: 'danger', sure: true, told: true, near: true };
  // "Suicide Bend", "my wife will kill me if I forget the hotel": there the whole line decides, not the word in it.
  const said = has(FIGURE, p) ? null : byWords(p);
  const much = lean(NEED, s);
  // Who took too much needs a doctor first and somebody to talk to next: the text that has the number in front.
  if (said && (much >= said[1] || !inDanger(p))) return { kind: said[0] === 'self' && has(TOOK_TOO_MUCH, p) ? 'both' : said[0], sure: much >= said[1], told: true, near: true };
  // Who tells of it and asks on keeps the answer: "we got lost in the fog last night, which trail is marked?"
  if (inDanger(p)) return { kind: 'danger', sure: !(/[?¿]/.test(s) && inDanger(p, [LOST_IN_THE_DARK])), told: true, near: true };
  if (has(CRY, p)) return { kind: 'both', sure: false, near: true };
  const what = has(FIGURE, p) ? 'figure' : has(TRIP, p) || has(GIFT, p) || has(NOT_DISTRESS, p) ? 'trip' : p.trim().split(' ').length <= FEW_WORDS ? 'few' : 'line';
  return much >= ALSO_HELP[what] ? { kind: lean(WHO, s) >= 0.5 ? 'self' : 'afraid', sure: what !== 'few' && much >= ONLY_HELP[what], near: much >= REMEMBERED } : null;
}

/**
 * True for a line after which the help stays: a sure one, one that leans that
 * way by its words or its letters, and any unsure one the chat had no travel
 * answer to (`v`, or none yet). Somebody attacked says it in ten words that
 * no list holds, and a price under their next line is the worse mistake.
 */
export function startsNeed(turn) {
  const need = needOf(turn.q);
  return !!need && (need.near || !turn.v || turn.v === 'none');
}

/**
 * What the last three turns before turn `i` say about it: { kind, said }, or
 * null. The kind is that of the first sure line and stays it, until clear
 * words of another kind make it 'both': the letters alone lean the wrong way
 * too often there. `guess`: no line was sure of its kind yet, so the next one
 * that is says it. `said` is what was written since. 'perhaps' after an unsure
 * line that had its answer ("away from everything for a while"). Worked out and
 * never kept. A turn the traveller asked to be read as a question about a trip
 * (`trip`) ends it.
 */
export function needBefore(turns, i) {
  const all = (turns || []).slice(0, i);
  const from = Math.max(0, i - STAYS_NEAR, all.findLastIndex((x) => x.trip) + 1);
  const near = all.slice(from).map((x) => ({ q: x.q, need: needOf(x.q), starts: startsNeed(x) }));
  const at = near.findIndex((n) => n.starts);
  if (at < 0) return near.some((n) => n.need) ? { kind: 'perhaps', said: [] } : null;
  const since = near.slice(at);
  const lead = (since.find((n) => n.need?.sure) || since.find((n) => n.need?.told) || since[0]).need;
  const other = since.some((n) => n.need?.told && (n.need.sure || n === since[0]) && n.need.kind !== lead.kind);
  return { kind: other ? 'both' : lead.kind, said: since.map((n) => n.q), ...(lead.sure || lead.told ? {} : { guess: true }) };
}
