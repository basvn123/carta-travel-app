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
import { OPENERS } from './names.js';

const MOST = 2;
const set = (s) => new Set(s.split(' '));
// Small words inside a name: "Joan of Arc", "Ludwig van Beethoven", "Isla de la Fantasía".
const INSIDE = set('the de het der den la le les del della di da do dos du des van von ten ter y e af av');
/** "Tour del Mont Blanc" is Tour du Mont Blanc: the small words of a name are no slip. */
export const bareName = (s) => words(s).filter((w) => !INSIDE.has(w)).join(' ');
const LEAD = 'distance of|distance from|steps from|afstand van|entfernt von|pas de|pasos de|passi da|near|nearby|around|beside|close to|next to|in|at|to|from|bij|vlakbij|dichtbij|rond|rondom|naast|naar|vanuit|buurt van|omgeving van|omtrek van|bei|beim|um|rund um|nahe|neben|nach|von|zum|zur|im|'
  + 'autour d[eu]|autour des|près d[eu]|près des|à côté d[eu]|proche d[eu]|vers|dans|à|au|aux|cerca del?|alrededor del?|al lado del?|junto al?|hacia|en|a|al|vicino a|vicino all[ao]?|vicino al|intorno a|intorno al|intorno all[ao]?|accanto a|accanto al|nei dintorni di|dintorni di|verso|nel|nella';
const THE = "(?:(?:the|de|het|der|die|das|dem|den|la|le|les|el|los|las|il|lo|gli|i) |l['’]|d['’]|all['’]|dell['’])?";
const AFTER_LEAD = new RegExp(`(?:^|[^\\p{L}])(?:${LEAD})\\s+${THE}$`, 'iu');
// "Of" is "or" in Dutch alone.
const orOf = (lang) => `(?:or|oder|ou|o|vs|versus${lang === 'nl' ? '|of' : ''})`;
const behindOr = (s, lang) => new RegExp(`(?:^|[^\\p{L}])${orOf(lang)}\\s+${THE}$`, 'iu').test(s);
const beforeOr = (s, lang) => new RegExp(`^\\s*${orOf(lang)}\\s+\\p{Lu}`, 'iu').test(s);
const DE_BARE = /(?:^|[^\p{L}])(?:bei|nach|von|um|in|für|zu|über)\s+$/iu;

/** Words a question is asked with, never what it was missed on: German writes "Tage" and "Reise" like a name. */
export const ASKED = set('monday tuesday wednesday thursday friday saturday sunday exactly whereabouts europe europa europas european want would like without rushing love adore stay sleep sleeping close days nights day night need trip travel holiday where spend looking '
  + 'precies vertellen beetje vlak zonder twijfelen twijfel tussen raad raadt aan kiezen willen wil graag slapen overnachten vlakbij dagen nachten nodig heb hebben gek reis vakantie waar buurt zoeken zoek hoeveel gek '
  + 'genau eigentlich wo ohne wollen mochten mochte ubernachten schlafen nahe tage tagen nachte nachten brauche brauchen reise urlaub liebe viele wohin suche suchen '
  + 'exactement juste ou sans voulons voudrais aimerais aimons dormir sejour jours nuits besoin voyage vacances adore aime cherche combien '
  + 'exactamente oye donde sin queremos quiero quisiera estoy entre harias haria aconsejas recomiendas dormir alojarnos dias noches necesito viaje vacaciones encanta busco cuantos adonde '
  + 'preciso scusa dove senza vogliamo voglio vorrei dormire soggiornare giorni notti servono viaggio vacanza adoro cerco quanti');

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
const DOUBT = /\b(?:torn|undecided|hesitating|choosing|choose|decide|deciding|stuck)\s+between\s|\b(?:twijfel(?:en|t)?|kiezen)\s+(?:nog\s+)?tussen\s|\b(?:schwanken?|schwanke)\s+(?:noch\s+)?zwischen\s|\bh[ée]sit(?:e|es|ons|ez|ent|er)\s+(?:encore\s+)?entre\s|\b(?:estoy|estamos|dudo|dudamos|dudando)\s+(?:dudando\s+)?entre\s|\b(?:indecis[aoie]|incert[aoie])\s+(?:tra|fra)\s|^\s*(?:between|tussen|zwischen|entre|tra|fra)\s(?=.*\b(?:better|which|rather|more sense|beter|welke|liever|besser|welche[rs]?|lieber|mieux|laquelle|lequel|plutôt|plus de sens|mejor|cu[aá]l|más sentido|meglio|quale|pi[uù] senso)\b)/iu;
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

const BETWEEN = new Set(['between', 'tussen', 'zwischen', 'entre', 'tra', 'fra']);
const ANDS = new Set(['and', 'en', 'und', 'et', 'y', 'e', 'ed', 'i']);
/** Every run of capitalised words, with the small words inside it. */
function runsOf(s, list, missed, lang, isPlace = () => false) {
  const runs = [];
  // In Dutch "of" is "or".
  const small = (x) => x.small || (lang !== 'nl' && x.w === 'of');
  // "Moët & Chandon" is one name.
  const joined = (i) => /^(?:[\s-]+|\s*&\s*)$/.test(s.slice(list[i - 1].end, list[i].at));
  for (let i = 0; i < list.length; i++) {
    // "Fra Oulu e Tampere": between the two, and no Fra Angelico.
    if (!list[i].up || (list[i].opens && BETWEEN.has(list[i].f) && list.slice(i + 2, i + 6).some((x) => ANDS.has(x.w.toLowerCase())))) continue;
    let last = i;
    for (let j = i + 1; j < list.length && joined(j) && j - last <= 3; j++) {
      // "Barcelona e Valenzia" are two: beside a town of ours "and" parts names. "Ortega y Gasset" is one.
      if (ANDS.has(list[j].w.toLowerCase()) && list[j + 1]?.up && (isPlace(list.slice(i, j).map((x) => x.f).join(' ')) || isPlace(list[j + 1].f))) break;
      if (list[j].up) last = j;
      else if (!small(list[j])) break;
    }
    // "Visit Gilgamesh": the word that opens the question has its capital from that. "Florence Nightingale" opens with a place.
    const from = list[i].opens && last > i && !missed(list[i]) && !isPlace(list[i].f) && !/&/.test(s.slice(list[i].end, list[i + 1].at)) ? list.findIndex((x, k) => k > i && x.up) : i;
    runs.push({ from, last });
    i = last;
  }
  return runs;
}

export function unreadNames(text, unknown, { lang = 'en', isPlace } = {}) {
  const s = String(text || '').slice(0, 200);
  const left = new Set((unknown || []).flatMap((w) => fold(w).split(' ')));
  if (!left.size) return [];
  const list = tokensOf(s);
  const missed = (x) => !ASKED.has(x.f) && !/^\d+$/.test(x.f) && x.f.split(' ').some((f) => f.length > 2 && left.has(f));
  const out = [];
  for (const { from, last } of runsOf(s, list, missed, lang, isPlace)) {
    let run = list.slice(from, last + 1);
    // "Nähe von Gilgamesch": the word of asking is no part of the name.
    while (run.length > 1 && (ASKED.has(run[0].f) || run[0].small)) run = run.slice(1);
    // "seit Jahren von Monte Rosa"; "Otto von Bismarck" stays whole.
    const von = lang === 'de' ? run.findIndex((x) => x.w === 'von') : -1;
    if (von > 0 && run.slice(von + 1).filter((x) => x.up).length > 1) run = run.slice(von + 1);
    const strange = run.filter((x) => x.up && missed(x));
    if (!strange.length) continue;
    // One word that opens a longer question ("Fietsen bij ...") says nothing.
    if (from === last && list[from].opens && list.length > 2 && !beforeOr(s.slice(run[0].end), lang)) continue;
    const before = s.slice(0, run[0].at);
    const caps = run.filter((x) => x.up).length;
    const end = run.at(-1).end;
    const or = behindOr(before, lang) || beforeOr(s.slice(end), lang);
    out.push({
      said: s.slice(run[0].at, end), at: run[0].at, end,
      sure: lang !== 'de' || caps > 1 || DE_BARE.test(before) || or,
      tied: or || AFTER_LEAD.test(before),
    });
  }
  // Beside a name that is sure, a German noun is no second one.
  return (out.some((x) => x.sure) ? out.filter((x) => x.sure) : out).slice(0, MOST);
}

const cased = (s, lang, missed = () => false, isPlace = undefined) => { const list = tokensOf(s); return { list, runs: runsOf(s, list, missed, lang, isPlace).map(({ from, last }) => ({ from, last, at: list[from].at, end: list[last].end })) }; };

// What a traveller does with a place, typed first ("Visit Lancaster"): no first name.
const VISIT = set('visit visiting explore exploring discover discovering tour touring book booking see seeing reach reaching show hike hiking cycle cycling drive driving fly flying walk walking train bus ferry flight flights hotel hotels hostel camping things '
  + 'bezoek bezoeken ontdek ontdekken verken verkennen boek boeken bekijk toon trein vlucht veerboot wandelen fietsen rijden vliegen '
  + 'besuch besuche besuchen entdecke entdecken erkunde erkunden buche buchen zeige zug flug fahre fahren wandern fliegen '
  + 'visite visiter decouvrir explorer reserver voir montre vol vols balade randonnee '
  + 'visita visitar visitando descubrir explorar reservar ver muestra tren vuelo vuelos ruta excursion '
  + 'visitare visitando scoprire esplorare prenotare vedere mostra treno volo voli gita escursione');

export function wholeName(text, part, { lang = 'en', unknown = [], isPlace } = {}) {
  const s = String(text || '').slice(0, 200);
  const key = ` ${fold(part)} `;
  // "Visit Gilgamesh" opens with a word that was read, "Emma Stone" with one that nothing knew.
  const left = new Set(unknown.map(fold));
  const { runs } = cased(s, lang, (x) => left.has(x.f) && !ASKED.has(x.f) && !VISIT.has(x.f) && !OPENERS.has(x.f) && !(lang === 'en' && x.f.endsWith('ing')), isPlace);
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

const NEAR = new RegExp(`(?:^|[^\\p{L}])(?:near|close to|next to|around|bij|vlakbij|dichtbij|rond|(?:buurt|omgeving) van|bei|nahe|(?:nähe|umgebung) von|rund um|près d[eu]s?|proche d[eu]s?|autour d[eu]s?|à côté d[eu]s?|cerca del?|alrededor del?|vicino (?:al|allo|alla|a)|intorno (?:al|allo|alla|a)|(?:dintorni|zona) d(?:i|el|ella|ello))\\s+${THE}`, 'iu');
/** The half of "A or B" beside a name that holds words nothing read, or null. */
export function orWhat(text, unknown, { lang = 'en' } = {}) {
  const s = String(text || '').slice(0, 200);
  const left = new Set((unknown || []).flatMap((w) => fold(w).split(' ')));
  const odd = (x) => x.f.length > 2 && !ASKED.has(x.f) && x.f.split(' ').some((f) => left.has(f));
  for (const m of s.matchAll(new RegExp(`\\s${orOf(lang)}\\s`, 'giu'))) {
    const before = tokensOf(s.slice(0, m.index).split(/[,.;:!?¿¡]/).at(-1)).slice(-4);
    const from = m.index + m[0].length;
    const after = tokensOf(s.slice(from).split(/[,.;:!?¿¡]/)[0]).slice(0, 4);
    const i = before.findIndex(odd);
    if (i >= 0 && after[0]?.up && !odd(after[0])) return before.slice(i).map((x) => x.w).join(' ');
    if (before.at(-1)?.up && !odd(before.at(-1)) && after[0] && odd(after[0])) { let j = 0; while (j + 1 < after.length && odd(after[j + 1])) j++; return after.slice(0, j + 1).map((x) => x.w).join(' '); }
  }
  return null;
}
/** The missed words the question hangs on, in its own order: those written with a capital, those behind "near", else the first that hold a word with a meaning of its own ("beekeepers in Slovenia where I may look in the hive"). */
export function missedWords(text, unknown, things = false, lang = 'en') {
  // A name kept whole (withUnread) is the answer itself.
  const whole = (unknown || []).find((w) => /\s/.test(w));
  if (whole) return [whole];
  const as = new Map((unknown || []).map((w) => [fold(w), w]));
  const left = new Set([...as.keys()].filter((w) => w.length > 2 && !ASKED.has(w)));
  const capital = new Set(tokensOf(String(text || '')).filter((x) => x.up && !x.opens).flatMap((x) => x.f.split(' ')));
  const runs = [];
  let run = null;
  let lead = '';
  for (const w of words(text)) {
    if (left.has(w)) { if (!run) runs.push(run = { list: [], at: AT.has(lead), led: FOR.has(lead) }); run.list.push(as.get(w)); if (capital.has(w)) run.up = true; }
    else if (!(run && INSIDE.has(w))) { run = null; lead = w; }
  }
  const thing = (x) => x.list.some((w) => fold(w).length > 4 && !SEEK.has(fold(w)));
  if (things) {
    // German writes its things with a capital, so the other words are none, unless nothing was typed with one.
    const typed = new Set(tokensOf(String(text || '')).filter((x) => x.up).flatMap((x) => x.f.split(' ')));
    const noun = (w) => !SEEK.has(fold(w)) && (lang !== 'de' || typed.size < 2 || typed.has(fold(w)));
    return runs.find((x) => x.list.some((w) => fold(w).length > 4 && noun(w)))?.list.filter(noun) || [];
  }
  return (runs.find((x) => x.up) || runs.find((x) => x.at) || runs.find(thing) || runs.find((x) => x.led) || runs.sort((a, b) => b.list.length - a.list.length)[0])?.list || [];
}
const AT = set('near from to in at around bij van naar rond nahe bei von nach cerca vicino');
/** Words that ask for a thing and are not the thing, and words about time, money and company that name none. */
const SEEK = set('stretch bored lunch between before after quickest fastest easiest toughest longest sooner later plenty fortune death already though maybe suits burns whole either rather rammed packed quiet busy warm alone '
  + 'helemaal altijd zeker niet alles nooit alweer steeds bijna gewone beide allebei bestaat staat drukte kinderen mannen vrienden familie zoon dochter volgende laatste eerste zonder '
  + 'alles beides trotzdem immer schon nochmal genauso lieber reicht anfanger freunde kinder familie samstag sonntag stressig aufteilen halbwegs bequem '
  + 'toujours encore bonne bonnes jamais inverse changer entrer feriez dormir enfants copines amis famille vraiment pendant pleut pourquoi '
  + 'siempre nunca nada frente cuenta bajar subir sigue siendo imposible mitad orden estar vivir entero amigos amigas familia ninos gente sobrado '
  + 'sempre parto parte partire quanto sapere figlio figlia amici amiche bimbi ragazzi famiglia prima volevo portare portarmi ancora lungo '
  + 'direct directly normal average cheap cheaply worth enough whole hours minutes really spend spending someone person persons people couple together myself without around every still first eating drink walking driving women '
  + 'persoon personen ongeveer gemiddeld gemiddelde normaal rechtstreeks overstappen duurt genoeg samen lopen zonder uurtje middag ochtend avond straat keer vrouw heeft rijdt zuinig lekker mooie mooiste leuke leuks lekkers '
  + 'dauert unbedingt sparsam direkt umsteigen ungefahr durchschnittlich normal genug zusammen stunden minuten zuhause person personen meinen meiner meinem beim ganzen ganze schone schonste laden restaurant abends morgens lerne '
  + 'courir heures minutes direct normal environ moyenne assez ensemble personne personnes matin soir journee sans boutique garder depenser marcher correspondance belle belles beau beaux jolie jolis '
  + 'hacen falta medio media normal directo directa transbordo horas minutos gasta gastar persona personas juntos bastante algun alguna manana tarde noche andando bonito bonita bonitos bonitas mejores rompieron ponen yendo '
  + 'spesa media medio normale diretto diretta cambiare notturno mangia mangiare troppo fredda freddo caldo abbastanza insieme persona persone mattina sera notte girare piedi bello bella belli belle guarda durante '
  + 'where which would could there exist exists offer offers somewhere someone looking search searching finding rents serves within holiday anyone while '
  + 'zoeken zoekt vinden vindt bestaan bestaat moeten mogen willen kunnen kunt gewoon ergens iemand huren kopen leren kijken bekijken onderweg wanneer waarom echte helpt '
  + 'suche suchen finde finden kaufen bekomme bekommen mochte mochten konnte irgendwo jemand urlaub unterwegs macht lernen anschauen welcher welche welches '
  + 'cherche chercher trouver trouve existe existent acheter louer apprendre quelqu assister reserve reserver quinze sejour peuvent voudrais aimerais pendant lequel '
  + 'busco buscar donde encuentro encontrar encuentran quiero quisiera alguien puedo pueden podemos hacer comprar compran alquilar existe existen aprender organiza celebran alojamiento '
  + 'cerco cercare trovo trovare trovano esistono esiste vorrei qualcuno posso possono comprare vendono noleggia imparare piacerebbe fanno organizza conviene');
const FOR = set('for is voor fur ist pour est para es per di e waar de du a en da');

export function nearWhat(text, unknown) {
  const s = String(text || '').slice(0, 200);
  const left = new Set((unknown || []).flatMap((w) => fold(w).split(' ')));
  const m = NEAR.exec(s);
  if (!m) return null;
  const from = m.index + m[0].length;
  const list = tokensOf(s.slice(from).split(/[,.;:!?¿¡]/)[0]);
  const odd = (x) => x.f.length > 3 && !ASKED.has(x.f) && left.has(x.f);
  let last = -1;
  for (let i = 0; i < Math.min(list.length, 6); i++) { if (odd(list[i])) last = i; else if ((last >= 0 || i > 1) && !list[i].small && list[i].f.length > 3) break; }
  return last < 0 ? null : s.slice(from, from + list[last].end);
}

export function pairIn(text, { lang = 'en' } = {}) {
  const s = String(text || '').slice(0, 200);
  const { runs } = cased(s, lang);
  for (let i = 1; i < runs.length; i++) {
    const mid = s.slice(runs[i - 1].end, runs[i].at);
    if (new RegExp(`^\\s+${orOf(lang)}\\s+${THE}$`, 'iu').test(mid)) return { said: s.slice(runs[i - 1].at, runs[i].end), sides: [s.slice(runs[i - 1].at, runs[i - 1].end), s.slice(runs[i].at, runs[i].end)] };
  }
  return null;
}

/** Whether a name that was read stands beside a strange one, with no small word between ("Carnegie Hall", never "Dom van Frankfurt"). */
export function inLonger(text, said, unknown, { lang = 'en', tied = false } = {}) {
  const s = String(text || '').slice(0, 200);
  const key = fold(said);
  const left = new Set((unknown || []).flatMap((w) => fold(w).split(' ')));
  const list = tokensOf(s);
  const strange = (x) => !!x && x.up && !x.small && x.f.length > 2 && x.f.split(' ').some((f) => left.has(f)) && !(x.opens && list.length > 2 && lang === 'de' && !tied);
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
