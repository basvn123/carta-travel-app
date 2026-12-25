/*
 * Names in a question that nothing could read (ROADMAP E1, E7). "Cycling near
 * Gilgamesh" once got Europe's best rides, and "Rome or Gilgamesh?" only Rome,
 * with no word about the name: a wrong answer that looks right.
 *
 *   unreadNames(text, unknown, { lang }) -> [{ said, at, end, sure, tied }]
 *       the runs of capitalised words that hold a word nothing knew, in the
 *       question's own words, at most two. `sure`: a name and no ordinary noun.
 *       `tied`: the question is about what lies at it ("near X", "X or Y").
 *   inLonger(text, said, unknown, { lang }) -> true when `said` is only a part of such a name
 *       ("Hall" in "Carnegie Hall")
 *
 *   wholeName(text, part, { lang }) -> the longer name `part` stands in ("Rosa" in "Monte Rosa"), or null
 *   nearWhat(text, unknown) -> what the question wants something near and nothing read ("near the persistence of memory"), or null
 *   pairIn(text, { lang }) -> { said, sides: [a, b] } the two names a question sets side by side, or null
 *   doubted(text)          -> "torn between A and B" as "A or B": there the two are compared, not joined
 *
 * German writes every noun with a capital, so there one word alone is a name
 * only behind a bare word for a place ("bei Gilgamesch"). A name typed in
 * lower case is not seen: compose.js then says the words that were missed.
 *
 * Pure: no React, no fetch.
 */
import { words } from '../guidedSearch.js';

const MOST = 2;
const set = (s) => new Set(s.split(' '));
// Small words inside a name: "Joan of Arc", "Ludwig van Beethoven", "Isla de la Fantasía".
const INSIDE = set('the de het der den la le les del della di da do dos du des van von ten ter y e af av');
/** "Tour del Mont Blanc" is Tour du Mont Blanc: the small words of a name are no slip. */
export const bareName = (s) => words(s).filter((w) => !INSIDE.has(w)).join(' ');
const LEAD = 'near|nearby|around|beside|close to|next to|in|at|to|from|bij|vlakbij|dichtbij|rond|rondom|naast|naar|vanuit|buurt van|omgeving van|omtrek van|bei|beim|um|rund um|nahe|neben|nach|von|zum|zur|im|'
  + 'autour d[eu]|autour des|près d[eu]|près des|à côté d[eu]|proche d[eu]|vers|dans|à|au|aux|cerca del?|alrededor del?|al lado del?|junto al?|hacia|en|a|al|vicino a|vicino all[ao]?|vicino al|intorno a|intorno al|intorno all[ao]?|accanto a|accanto al|nei dintorni di|dintorni di|verso|nel|nella';
const THE = "(?:(?:the|de|het|der|die|das|dem|den|la|le|les|el|los|las|il|lo|gli|i) |l['’]|d['’]|all['’]|dell['’])?";
const AFTER_LEAD = new RegExp(`(?:^|[^\\p{L}])(?:${LEAD})\\s+${THE}$`, 'iu');
const OR = new RegExp(`(?:^|[^\\p{L}])(?:or|of|oder|ou|o|vs|versus)\\s+${THE}$`, 'iu');
const OR_NEXT = /^\s*(?:or|of|oder|ou|o|vs|versus)\s+\p{Lu}/iu;
const DE_BARE = /(?:^|[^\p{L}])(?:bei|nach|von|um|in|für)\s+$/iu;

/** Words a question is asked with, never what it was missed on: German writes "Tage" and "Reise" like a name. */
export const ASKED = set('europe europa europas european want would like love adore stay sleep sleeping close days nights day night need trip travel holiday where spend looking '
  + 'twijfelen twijfel tussen raad raadt aan kiezen willen wil graag slapen overnachten vlakbij dagen nachten nodig heb hebben gek reis vakantie waar buurt zoeken zoek hoeveel gek '
  + 'wollen mochten mochte ubernachten schlafen nahe tage tagen nachte nachten brauche brauchen reise urlaub liebe viele wohin suche suchen '
  + 'voulons voudrais aimerais aimons dormir sejour jours nuits besoin voyage vacances adore aime cherche combien '
  + 'queremos quiero quisiera estoy entre harias haria aconsejas recomiendas dormir alojarnos dias noches necesito viaje vacaciones encanta busco cuantos adonde '
  + 'vogliamo voglio vorrei dormire soggiornare giorni notti servono viaggio vacanza adoro cerco quanti');

const fold = (s) => words(s).join(' ');
const JOINED = /^(?:l|d|dell|all|nell|sull|dall|un|qu)['’](?=\p{L})/iu;

function tokensOf(s) {
  return [...s.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu)].map((m) => {
    const cut = JOINED.exec(m[0])?.[0].length || 0;
    const w = m[0].slice(cut);
    return { w, f: fold(w), at: m.index + cut, end: m.index + m[0].length, up: /^\p{Lu}/u.test(w), opens: !m.index || /[.!?…:]\s*["'“„«¿¡(]*$/u.test(s.slice(0, m.index)), small: INSIDE.has(w.toLowerCase()) };
  });
}

// Where the choice is between two names, six languages.
const DOUBT = /\b(?:torn|undecided|hesitating|choosing|choose|decide|deciding|stuck)\s+between\s|\b(?:twijfel(?:en|t)?|kiezen)\s+(?:nog\s+)?tussen\s|\b(?:schwanken?|schwanke)\s+(?:noch\s+)?zwischen\s|\bh[ée]sit(?:e|es|ons|ez|ent|er)\s+(?:encore\s+)?entre\s|\b(?:estoy|estamos|dudo|dudamos|dudando)\s+(?:dudando\s+)?entre\s|\b(?:indecis[aoie]|incert[aoie])\s+(?:tra|fra)\s/iu;
const AND = /\s(and|en|und|et|y|e|ed)\s/iu;
const OR_OF = { and: 'or', en: 'of', und: 'oder', et: 'ou', y: 'o', e: 'o', ed: 'o' };

export function doubted(text) {
  const s = String(text || '');
  const m = DOUBT.exec(s);
  if (!m) return s;
  const from = m.index + m[0].length;
  const and = AND.exec(s.slice(from));
  return and ? `${s.slice(0, from + and.index)} ${OR_OF[and[1].toLowerCase()]} ${s.slice(from + and.index + and[0].length)}`.replace(m[0], ' ').trim() : s;
}

/** Every run of capitalised words, with the small words inside it. */
function runsOf(s, list, missed, lang) {
  const runs = [];
  // In Dutch "of" is "or".
  const small = (x) => x.small || (lang !== 'nl' && x.w === 'of');
  const joined = (i) => /^[\s-]+$/.test(s.slice(list[i - 1].end, list[i].at));
  for (let i = 0; i < list.length; i++) {
    if (!list[i].up) continue;
    let last = i;
    for (let j = i + 1; j < list.length && joined(j) && j - last <= 3; j++) {
      if (list[j].up) last = j;
      else if (!small(list[j])) break;
    }
    // "Visit Gilgamesh": the word that opens the question has its capital from that.
    const from = list[i].opens && last > i && !missed(list[i]) ? list.findIndex((x, k) => k > i && x.up) : i;
    runs.push({ from, last });
    i = last;
  }
  return runs;
}

export function unreadNames(text, unknown, { lang = 'en' } = {}) {
  const s = String(text || '').slice(0, 200);
  const left = new Set((unknown || []).flatMap((w) => fold(w).split(' ')));
  if (!left.size) return [];
  const list = tokensOf(s);
  const missed = (x) => !ASKED.has(x.f) && !/^\d+$/.test(x.f) && x.f.split(' ').some((f) => f.length > 2 && left.has(f));
  const out = [];
  for (const { from, last } of runsOf(s, list, missed, lang)) {
    let run = list.slice(from, last + 1);
    // "Nähe von Gilgamesch": the word of asking is no part of the name.
    while (run.length > 1 && (ASKED.has(run[0].f) || run[0].small)) run = run.slice(1);
    // "seit Jahren von Monte Rosa"; "Otto von Bismarck" stays whole.
    const von = lang === 'de' ? run.findIndex((x) => x.w === 'von') : -1;
    if (von > 0 && run.slice(von + 1).filter((x) => x.up).length > 1) run = run.slice(von + 1);
    const strange = run.filter((x) => x.up && missed(x));
    if (!strange.length) continue;
    // One word that opens a longer question ("Fietsen bij ...") says nothing.
    if (from === last && list[from].opens && list.length > 2 && !OR_NEXT.test(s.slice(run[0].end))) continue;
    const before = s.slice(0, run[0].at);
    const caps = run.filter((x) => x.up).length;
    const end = run.at(-1).end;
    const or = OR.test(before) || OR_NEXT.test(s.slice(end));
    out.push({
      said: s.slice(run[0].at, end), at: run[0].at, end,
      sure: lang !== 'de' || caps > 1 || DE_BARE.test(before) || or,
      tied: or || AFTER_LEAD.test(before),
    });
  }
  // Beside a name that is sure, a German noun is no second one.
  return (out.some((x) => x.sure) ? out.filter((x) => x.sure) : out).slice(0, MOST);
}

const cased = (s, lang) => { const list = tokensOf(s); return { list, runs: runsOf(s, list, () => false, lang).map(({ from, last }) => ({ from, last, at: list[from].at, end: list[last].end })) }; };

export function wholeName(text, part, { lang = 'en' } = {}) {
  const s = String(text || '').slice(0, 200);
  const key = ` ${fold(part)} `;
  const { runs } = cased(s, lang);
  for (const { from, last, at: start, end } of runs) {
    // "redet seit Jahren von Monte Rosa": the noun before "von" is no part of the name.
    const at = start + (lang === 'de' ? /^.*\svon\s+(?=\p{Lu})/u.exec(s.slice(start, end))?.[0].length || 0 : 0);
    const said = s.slice(at, end);
    if (last === from || !/\s/.test(said) || !` ${fold(said)} `.includes(key) || fold(said) === key.trim()) continue;
    // "Urlaub Husum": there a noun beside a name is no part of it, but behind "bei" the two are one.
    if (lang === 'de' && !DE_BARE.test(s.slice(0, at))) continue;
    return said;
  }
  return null;
}

const NEAR = new RegExp(`(?:^|[^\\p{L}])(?:near|close to|next to|around|bij|vlakbij|dichtbij|rond|(?:buurt|omgeving) van|bei|nahe|(?:nähe|umgebung) von|rund um|près d[eu]s?|proche d[eu]s?|autour d[eu]s?|cerca del?|alrededor del?|vicino (?:al|allo|alla|a)|intorno (?:al|allo|alla|a)|(?:dintorni|zona) d(?:i|el|ella|ello))\\s+${THE}`, 'iu');
export function nearWhat(text, unknown) {
  const s = String(text || '').slice(0, 200);
  const left = new Set((unknown || []).flatMap((w) => fold(w).split(' ')));
  const m = NEAR.exec(s);
  if (!m) return null;
  const from = m.index + m[0].length;
  const list = tokensOf(s.slice(from).split(/[,.;:!?¿¡]/)[0]);
  const odd = (x) => x.f.length > 3 && !ASKED.has(x.f) && left.has(x.f);
  let last = -1;
  for (let i = 0; i < Math.min(list.length, 6); i++) { if (odd(list[i])) last = i; else if (!list[i].small && list[i].f.length > 3) break; }
  return last < 0 ? null : s.slice(from, from + list[last].end);
}

export function pairIn(text, { lang = 'en' } = {}) {
  const s = String(text || '').slice(0, 200);
  const { runs } = cased(s, lang);
  for (let i = 1; i < runs.length; i++) {
    const mid = s.slice(runs[i - 1].end, runs[i].at);
    if (new RegExp(`^\\s+(?:or|of|oder|ou|o|vs|versus)\\s+${THE}$`, 'iu').test(mid)) return { said: s.slice(runs[i - 1].at, runs[i].end), sides: [s.slice(runs[i - 1].at, runs[i - 1].end), s.slice(runs[i].at, runs[i].end)] };
  }
  return null;
}

/** Whether a name that was read stands beside a strange one, with no small word between ("Carnegie Hall", never "Dom van Frankfurt"). */
export function inLonger(text, said, unknown, { lang = 'en' } = {}) {
  const s = String(text || '').slice(0, 200);
  const key = fold(said);
  const left = new Set((unknown || []).flatMap((w) => fold(w).split(' ')));
  const list = tokensOf(s);
  const strange = (x) => !!x && x.up && !x.small && x.f.length > 2 && x.f.split(' ').some((f) => left.has(f)) && !(x.opens && list.length > 2 && lang === 'de');
  // "Paul" in "Jean-Paul".
  if (list.some((x) => x.f !== key && x.up && ` ${x.f} `.includes(` ${key} `) && x.f.split(' ').some((f) => left.has(f)))) return true;
  for (let i = 0; i < list.length; i++) {
    for (let j = i; j < Math.min(list.length, i + 6); j++) {
      if (list.slice(i, j + 1).map((x) => x.f).join(' ') !== key) continue;
      if (strange(list[i - 1]) && /^\s+$/.test(s.slice(list[i - 1].end, list[i].at))) return true;
      if (strange(list[j + 1]) && /^\s+$/.test(s.slice(list[j].end, list[j + 1].at))) return true;
    }
  }
  return false;
}
