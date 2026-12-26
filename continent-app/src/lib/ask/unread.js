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
import { isVerb, whoTheyAre, wishIn } from './wish.js';
import { isThing } from './things.js';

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

/** Whether a German name stands where a place does: "bei Gilgamesch", "Rom oder Gilgamesch". */
export const placeBefore = (said, text) => { const at = String(text).indexOf(said); return at > 0 && (DE_BARE.test(text.slice(0, at)) || behindOr(text.slice(0, at), 'de')) || (at >= 0 && beforeOr(text.slice(at + said.length), 'de')); };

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
/** A name as the chat says it back: "Heeft Ahrenshoop" and "wordt het dan Terceira" lose the words before the name; "Could I" is none. */
export function nameSaid(name, text) {
  const list = String(name).split(/\s+/);
  const opens = String(text || '').trim().startsWith(list[0]);
  while (list.length && (SEEK.has(fold(list[0])) || ASKED.has(fold(list[0])) || (INSIDE.has(list[0]) && list.length < name.split(/\s+/).length)) && (opens || !/^\p{Lu}/u.test(list[0]))) list.shift();
  return list.length === 1 && /^.$/u.test(list[0]) ? '' : list.join(' ');
}

/** The half of "A or B" beside a name that holds words nothing read, or null. */
export function orWhat(text, unknown, { lang = 'en' } = {}) {
  const s = String(text || '').slice(0, 200);
  const left = new Set((unknown || []).flatMap((w) => fold(w).split(' ')));
  const odd = (x) => x.f.length > 2 && !ASKED.has(x.f) && (x.up || !SEEK.has(x.f)) && x.f.split(' ').some((f) => left.has(f));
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
  const as = new Map((unknown || []).map((w) => [fold(w), w]));
  const who = new Set(whoTheyAre(text));
  const left = new Set([...as.keys()].filter((w) => w.length > 2 && !ASKED.has(w) && !who.has(w) && !isVerb(w, lang)));
  // Of a story only the part that asks: who travels and what happened before is no wish.
  const asked = wishIn(text);
  // A name kept whole (withUnread) is the answer itself.
  const whole = (unknown || []).find((w) => /\s/.test(w));
  if (whole) return !text || asked.includes(whole) ? [whole] : [];
  const typed = tokensOf(asked);
  const capital = new Set(typed.filter((x) => x.up && !x.opens).flatMap((x) => x.f.split(' ')));
  // A word that names no thing ("sorry meant not", "dann irgendwas") is no wish that was missed, unless it is part of a name ("The Big Lebowski").
  const named = (w) => lang !== 'de' && capital.has(w);
  const noun = (w) => (named(fold(w)) ? fold(w).length > 2 : says(fold(w)));
  const runs = [];
  let run = null;
  let lead = '';
  // A run of words ends with its sentence.
  for (const w of asked.split(/[.,;:!?]+/).flatMap((c) => [...words(c), ''])) {
    if (left.has(w) && noun(as.get(w))) { if (!run) runs.push(run = { list: [], at: AT.has(lead), led: FOR.has(lead) }); run.list.push(as.get(w)); if (capital.has(w)) run.up = true; }
    else if (!(run && INSIDE.has(w))) { run = null; lead = w; }
  }
  // "Samstag" with a capital is still no wish: a filler counts only inside a longer name.
  const real = runs.filter((x) => x.list.some((w) => says(fold(w)) || (named(fold(w)) && !SEEK.has(fold(w)))));
  if (things) {
    // German writes its things with a capital, so the other words are none, unless nothing was typed with one.
    const upper = new Set(typed.filter((x) => x.up).flatMap((x) => x.f.split(' ')));
    const thing = (w) => (says(fold(w)) || (named(fold(w)) && !SEEK.has(fold(w)))) && (lang !== 'de' || upper.size < 2 || upper.has(fold(w)));
    return real.find((x) => x.list.some((w) => fold(w).length > 4 && thing(w)))?.list.filter(thing) || [];
  }
  return (real.find((x) => x.up) || real.find((x) => x.at) || real.find((x) => x.list.some((w) => fold(w).length > 4)) || real.find((x) => x.led) || real.sort((a, b) => b.list.length - a.list.length)[0])?.list || [];
}
const AT = set('near from to in at around bij van naar rond nahe bei von nach cerca vicino');
/** Words that ask for a thing and are not the thing, and words about time, money and company that name none. */
/** A word the note may say: its letters name a thing (things.js), and it is on no list of words that ask. */
const says = (w) => !SEEK.has(w) && isThing(w);
export const SEEK = set('aan aankomen aankomst aanraden aanrader abajo abbastanza abbiamo abend abends aber abierta abierto about above abre abren abrir abroad absolument absolut absolutely absoluut abuela abuelo abuelos aburrido aca acaba '
  + 'acabar accanto achete acheter acht achtzig aconsejas actually additional ademas adesso ado adolescente adolescentes adolescenti adonde adore ados adult adulte adultes adulto adultos adults after again against ahead ahi '
  + 'ahnlich ahnliches ahora ailleurs aime aimer aimerais aimerait ait algemeen algo alguien algun alguna algunas algunos all alla alle allebei allein alleine allemaal allen aller alles allez allgemein alli allons allora '
  + 'allowed almost alojamiento alone alors alquilar already als also alt alta alte alten alter alternativas altijd alto altra altre altri altro always alweer amazing american ami amica amiche amici amico amie amies amiga '
  + 'amigas amigo amigos amis anche ancien ancient ancora and andando andare andato ander andere anderen anderer anderes anders andiamo anfanger angry angst angsthasen angucken ankommen annee annees anni anno annoiato ano '
  + 'anos ans anschauen answer answered antes antwoord antworten any anyone anything anywhere anziani anziano apart apenas aperta aperte aperti aperto apetece appelle appena apprendre approx apre aprender apres aprire aquel '
  + 'aquella aqui are argent arm around arrabbiato arrete arreter arriba arriva arrivare arrive arrived arrivent arriver arrivera arriviamo arriving arrivo arrosto ascoltare asi aside ask asked asking aspetta aspettare '
  + 'asseoir assez assister ate aub auch aucun aucune auf aufteilen aujourd aun aunque aunt aurais aurait aus ausflug ausgenommen ausser aussi auswahlen autentica autentico authentic authentiek authentique authentisch autour '
  + 'autre autres aux avais avait avant avec average avere avete aveva avevo avez avoid avoiding avoir avond avons avuto away awesome ayer baby badly bah baja bajar bajo balen balles bara barata barato baratos barely bas '
  + 'bassa basse basso basta bastante beau beaucoup beautiful beaux bebe bebes because bedankt been beetje before began begin beginnen beginners beginnt begins begint begon behalve bei beide beides beim being bekijken '
  + 'bekomme bekommen belangrijk beliebt bella belle belles belli bello below ben bene bent bepaald bequem bereikbare beroemd beruhmt besides besoin besser best bestaan bestaat beste besten bestimmt besuch besuche besuchen '
  + 'betaal betaald betaalt betalen betekent beter better between beweeg bezahle bezahlen bezahlt bezoek bezoeken bien bientot big bigger biggest bij bijna billig billige billiger bimba bimbi bimbo bin binnen bis bist bit '
  + 'bitte bleef bleibe bleiben bleibt blieb blij blijf blijft blijven bloke bluht boah boek boeken boh boire bon bonheur bonita bonitas bonito bonitos bonjour bonne bonnes bons booked booking boos boots bored boring bose '
  + 'both bouge bouger boutique boven boyfriend brauch brauche brauchen braucht bref bright brilliant bring bringing british broer broke broken brother brought bruder brutto buchen bucht budgt buen buena buenas bueno buenos '
  + 'buiten buitenlands buona buone buoni buono buren burning burns burnt busca buscar busco busier busy but buy buying byle cada cae caer calda caldo calm calme calor caluroso cama cambiare came can cannot cansado cansados '
  + 'cara carina carini carino caro caros casi ceci cela celebran celebre celle celui cent cento cents cerca cercana cercando cercano cercare cerco cerrada cerrado cerrar certain certaine certo ces cet cette ceux change '
  + 'changer chaque chaud chaude che cheap cheaper cheapest cheaply check checked checking cheers cher cherche chercher chere cheres chers chez chi chiaro chicas chicos chiudere chiusa chiusi chiuso choisir choisis choisit '
  + 'choose chose choses ciao cien cierra cierran cierto cifra cinco cincuenta cinq cinquanta cinquante cinque circular clair clairement claro clean clear clever close closed closer closest coin coins col cold colder '
  + 'colleague collega collegas collegue colombiano combien come comfortabel comfortable comiendo comincia cominciare comincio comme commence commencent commencer comment common como comoda comodo compleet completamente '
  + 'completely completement compran comprar comprare compresa comprese compreso compris comunque con conducir conduire conduis conduzco confortable connais connaissez connait conoce conocer conozco conseille conseiller '
  + 'conseilles conseillez consigli consiglio contar content contenta contente contento contra contre contro conviene cool cooler copain copains copine copines coppia coppie correct correre correspondance corta corto cosa '
  + 'cosas cosi cost costa costano costing costs cosy could couldn couple courir court courte cousin coute coutent couter cozy crazy credo creer creo crios croire crois crowded cruzar crying cual cuales cualquier cualquiera '
  + 'cuando cuanta cuantas cuanto cuantos cuarenta cuatro cuenta cuentame cuento cui cute daar daaruit dabei dacht dachte dad dag dagen dagje dagli daheim dahin dai dal dalla damit dan danach dangereuse dangereux dangerous '
  + 'dank danke dann dans darf dark darum das dass dat dauert daughter davor davvero dazu deal death debe deben deberia debil debo debole debut decent decentito decir deed degli dei dein deine deja dejan dejar dejo del dell '
  + 'della delle dello delusional dem demain demande demasiado den denk denke denken denkt denn dentro depart departing depenser depuis der derde derecha dernier derniere derrites dertig des desconocido desde despues det '
  + 'detto deux deve devez devo devoir devono deze dezelfde dia dias dice dicen dich dicho dicht dichtbij dichterbij dico dicono did die dieci dienstag diez diferente diferentes different differente differents difficile '
  + 'dificil digas digno digo dimanche dimenticare dinero ding dinge dingen dinsdag dir dire direct directa directamente directly directo direkt diretta direttamente diretto dirty dis discuter distinta distinto dit dites '
  + 'divers diversa diverse diversi diverso divorce dix doable dobbiamo doce doch dochter dochtertje doctor dodici doe doen does doet doing dois doit dolce dollars domani domenica domingo domingos donc donde donderdag done '
  + 'donker donne donner donnerstag dont door dopo dopodomani dorme dormi dormiamo dormir dormire dormo dors dorst dort dorthin dos douze dove dovrei down dozen draaien draait drehen drei dreissig drie drin drink drinken '
  + 'dritte drive driving droog drove druk drukte due duerme duermo duidelijk duizend dunkel dura durano durante durch durchschnittlich dure durfen durfte during durmiendo durst dus duurder duurt each earlier early easier '
  + 'easiest eastern easy eat eating eats eben eccetto echt echte economico ecouter een eens eerste eher eigen eigene eigenem eigenen eigenlijk eigentlich eight ein eindelijk eindigen eindigt eine einem einen einer eines '
  + 'einfach einfacher einheimisch eins either elderly elegir eleven elf elijo ella ellas elle elles ellos else eltern embarazada emmene emmener empezando empezar empfehlen empfehlung empieza empty encanta encanto enceinte '
  + 'encontrar encore encuentran encuentro end enden endet endlich endroit endroits enfadado enfant enfants enfermo enfin english enjoy enleve enlever ennuyeux enough ensemble ensuite entendu entera entero entier entiere '
  + 'entire entonces entre entrer entscheiden envie environ enzo era eran erano erbij eres erg ergens err erst erste ersten erster eruit erwachsene erzahlen esa esas esattamente escapada escondida escondido escuchar ese '
  + 'esiste esistono eso esos especial especially espera esperar essen essere essi est esta estaba estamos estan estar estas este esto estos estoy etaient etait ete eten etes etranger etrangere etre etwa etwas euch euer eure '
  + 'euro european euros eux even ever every everybody everyone everything everywhere evitar evitare eviter exactamente exactement exactly except excepte excepto exciting excluded exclusief exist existe existen existent '
  + 'exists extra extranjero facciamo faccio fache facil facile faciles facili fahr fahre fahren fahrt fai faible faim faire fais faisait fait faites falls falta fame famiglia familia familie famille famosa famoso famous '
  + 'fand fange fangen fanno fantastic fantastica fantastico far fare farsi farther fast faster fastest father fatigue fatigues fatto faudrait faut favor feel feeling feels felice feliz felt femme fera ferait ferien feriez '
  + 'ferma fermarmi fermarsi ferme ferment fermes fermo festeggiano few fidanzata fidanzato fifty figli figlia figlio fijn fijne fill fille fils fin final finalement finally finalmente find finde finden findet finding finir '
  + 'finire finisce finish finished finit first fit five fliege fliegen fliegt flying fois folgen folks follia follow followed fondi font for foreign forget forgot forse fort forte fortune forty fosse found four fra frage '
  + 'fraiche frais fratello frau fredda freddo free freezing freitag frente frere fresca fresco freund freunde freundin friend friendly friends frieren frio froid froide from fruh fruher fruhling fue fuera fueron fuerte fui '
  + 'full fully fun funciona funcionan funf funfzig funziona funzionano fuori fur further fussed gaaf gaan gaat gab gaf ganas ganz ganze ganzen gar garder gast gasta gastar gasten gave gebe geben gebeurt geblieben geboekt '
  + 'gebraucht gedaan gedacht geef geeft geen gefahren gefahrlich gefallen gefallt geflogen gefunden gegaan gegangen gegeben gegen gegeten gehabt gehe gehen gehoord gehort geht gek gekauft gekomen gekommen geld gelesen '
  + 'gelezen gelten gelukt gemaakt gemacht gemiddeld gemiddelde genau genauso general generale genial geniale genitori genoeg genommen genre gens gente genug gepland geplant gereisd gern gerne gesagt geschlossen gesehen '
  + 'gesloten gesprochen gesproken gestern gesucht gesund get gets getting gevaarlijk geven gevonden gewaaid geweldig gewesen gewone gewoon geworden gezegd gezellig gezellige gezien gezocht gezond gia gibt gibts gilt ging '
  + 'giornata giorni giorno giovedi gira girar girare girlfriend gisteren gita gite give gives glaube glauben glucklich goed goede goedkoopst goedkoper goes going gone gonna good gorgeous got graag gracias graden gran grand '
  + 'grande grandes grandi grandma grandpa grands gratis grazie great grim groot grootst grootste gros gross grosse grossen grosser grosste grosster grote groter gruselig gruseligen gruwelijk guarda guess guidare guido '
  + 'gunstig gunstige gunstigen gunstiger gunstiges gusta gustan gustaria gut gute guten guter gutes guys hab habe haben haber habia hablado hablar hace hacen hacer hacia had hadden haga hago hai hak halber halbwegs half '
  + 'hallo halt halten hambre handig handiger hanno happen happened happens happy hard harder hardly has hast hasta hat hate hates hatte hatten hauptsache haut haute have haven having hay haya healthy hear heard hears heavy '
  + 'heb hebben hebt hecho heeft heel heen hein heiss heissen heisst hele helemaal hellen hello help helpt hen her herbst here hermana hermano hermosa hermoso herrlich hesite het heter hetzelfde heure heures heureuse heureux '
  + 'heute hey hidden hield hier high higher highest hij hija hijas hijo hijos hilfe him hin hinter his hmm hoch hoe hoeveel hoewel hoger hoher hola holiday honderd honger hoogst hoor hoort hope hoping hora horas hore horen '
  + 'hormis hort hose hostelish hot hotter hou houd houden houdt hour hours how however hoy hubo huge huit humedo humide hun hundert hundred hunger hungry huren husband iba ich ici idea ideas idee ideen idees iedereen iemand '
  + 'ieri iets ihnen ihr ihre ihrem ihren ihrer ill ils ilusion immediately immer imparare important importante imposible impossibile impossible impresionante incinta incl included including incluida incluido inclus '
  + 'inclusief incluso inconnu iniziare inlaws insane inside insieme instead inte intendevo intendo intera interested intero into invece inverse invivibile irait irgendein irgendeine irgendwann irgendwas irgendwie irgendwo '
  + 'isn isst ist its izquierda jaar jahr jahre jahren jahriger jaja jamais jamas jaren jede jeden jeder jedes jefe jemand jeudi jeune jeunes joke joli jolie jolies jolis jong jonge jongens jour journee jours jouw jubilado '
  + 'jubilados jueves jugendliche jullie jung junge jungen juntos just kalm kalt kalter kam kamen kan kann kannst kans kansen kaputt kaufen kaum keep keeps keer kein keine keinem keinen keiner kid kiddo kies kiest kiezen '
  + 'kijken kind kinder kinderen kindern kinds klaar klappt klar klein kleine kleinen kleiner kleines kleinkind kleinkinder kleinst kleuter kleuters klopt klug knie knoop know known koeler kom komen komisch komm komme kommen '
  + 'kommt komplett komt kon konden konnen konnte konnten koop koopt koos kopen kort korte korter kortere kost kosten kostet kouder krank kuhler kun kunnen kunt kurz kurze kurzen kurzer kwam laagst laat laatste laden lads '
  + 'lag lager laisse laisser land lang lange langen langer langs langsamer langweilig langzamer laquelle larga larger largest largo las lascia lasciar lasciare lass lassen lasst last late lately laten later laut lazy least '
  + 'leave leaving leeg leek leer lees left legal lei leise leisten lejos lekker lekkere lekkers lent lente lento lequel leren lerne lernen les lese lesen lesquels less let letzte letzten letzter letztes leuk leuke leuks '
  + 'leur leurs leute lezen libre libres licht liebe lieber liebsten liefst liege liegen liegt liet lieu lieux lieve liever lig liggen ligt lijken lijkt like liked limpio lindo listen listening listo literally litigiosi '
  + 'little live lives llega llegamos llegan llegar llego llena lleno lleva llevan llevar llevo llueve locale locales locali locals lohnen lohnt loin lokaal long longer longest longue lontano look looking looks loop loopt '
  + 'lopen loro los lot lots louer lourd lourde love lovely loves low lower lowest luego lugar lugares lui luister lukken lukt lunch lundi lunedi lunes lunga lungo luoghi luogo lustig maak maakt maand maandag maanden maar '
  + 'mache machen macht mad made madre mag magari magnifique magnifiques mai main mainly mais major make maken makes making makkelijk makkelijke makkelijker makkelijkst mal mala malade malato male malo mama maman mamie mamma '
  + 'man manana manchmal manger mangia mangiar mangiare mangio mann mannen many maravillosa maravilloso marce marcher mardi mari marido marito martedi martes mas mate mates matin matinee matti mattina mattinata max maximum '
  + 'may maybe mean means meant mec media medio mee meer meerdere meest meeste meglio mehr mehrere meilleur meilleure meilleurs mein meine meinem meinen meiner meines meist meisten mejor mejores meme memes meno menos mentre '
  + 'meravigliosa meraviglioso merci mercoledi mercredi mere merece merita merite merken merveilleux mes mese meses mesi met meta meteen mets mette mettere metto mettre mia mich mid middag middle mie miei mientras miercoles '
  + 'mietwagenlos mieux might mij mijn mijzelf mil mila mille million min mind minder mine minimum minor minst minste minute minuten minutes minuti minutos mio mir mira mirando mirar mis misma mismo mismos misschien mit '
  + 'mitad mittag mittwoch mmm mochte mochten modern moderne moderno moe moeder moeilijk moest moet moeten mogelijk mogen moglich moglichst moglie moi moins mois molta molte molti molto mom moment mon mona monat monate monde '
  + 'mono montag mooi mooie mooiste more morgen morgens most mostly mother move moved mover moving moyenne much mucha muchas mucho muchos mude mujer mum muovere muoversi muss mussen musst musste must mutter muy myself naar '
  + 'naartoe nach nachmittag nachste nachsten nachstes nacht nada nadie nah nahe nahen naher nahm nam nascosta nascosti nascosto nass nat naturlich nauwelijks near nearby nearer nearest nearly neben necesita necesitar '
  + 'necesito nee need needed needs neem neemt negen negentig negli nehme nehmen nei nein neither nel nell nella nelle nemen nen neonato nergens nero nervous nervts nessun nessuna nessuno netjes nett nette netten nettes neu '
  + 'neue neuen neuer neuf neun neunzig neutro never new next nice nicer nicest nicht nichts nie niemals niemand niente niet niets nieuw nieuwe nimmt nine ningun ninguna ninos niveau nobody noch noche noches nochmal nodig '
  + 'nog noi noioso noir noleggia non none nonna nonno nooit noord nor nord normaal normal normale normalement northern nos nosotros nostra nostre nostri nostro not nothing notre notte notti notturno nous nouveau nouveaux '
  + 'nouvelle novanta nove noventa novia novio now nowhere nuestra nuestro nuestros nueva nueve nuevo nuit nuits nulla nun nunca nuova nuovo nur obligatoire obvious obviously obwohl och ochenta ocho ochtend odd oder off '
  + 'offen offer offers offnen oft often ofzo oggi ogni ohne oido oiga oir okay old oltre olvidar olvide oma omdat omver onbekend once oncle onder onderweg one ongeveer onkel onlangs only ons ont onthouden onto onze ook oost '
  + 'opa open opened openen opening opent ora orden ore organiza organizar organizza oscuro other others otra otras otro otros ottanta otto ouais oublie oublier oud oude ouders ouest oui our ours out outside ouvert ouverte '
  + 'ouverts ouvre ouvrir over overal overmorgen overnachten overstappen ovunque own oye packed padre padres paese pagado pagar pagare pagato pago paid paie pair panico papa papi par para parcheggia parece parecen parecido '
  + 'parents parfois parla parlare parlato parle parler parlez parliamo pars part partager parte partiamo particular partir partire partly partner parto partons pas pasa pasamos pasan pasando pasar paso passa passare passe '
  + 'passen passer passes passiamo passiert passo passt past pauvre pavos pay paye payer paying pays peaceful peggio peligrosa peligroso pendant pensar pensare pense penser pensionati pensionato pensioner pensioners penso '
  + 'people peor pequena pequenas pequeno pequenos per perche pere perfect perhaps pericolosa pericoloso pero persa perso person persona personas persone personen personne personnes persons persoon pesado pesante petit '
  + 'petite petites petits peu peut peuter peuters peutetre peuvent peux piace piacerebbe pianificare piccola piccole piccoli piccolo pick picked picking piedi piena pieno pienso pire piu plaatsen plan plane planeado planear '
  + 'planen planes planifier planned plannen planning plat pleasant please plein pleine plek plekken plenty pleurer pleut pls plug plus plusieurs plutot pobre poca pocas poche pochi poco pocos podemos poder podria poi '
  + 'pomeriggio pone ponen poner pongo poor popolare populair populaire popular por porque portare portarmi posible possiamo possibile possible posso possono posti posto potere potrei pounds pour pourquoi pourrais pourrait '
  + 'pouvez pouvoir povero praat prachtig prachtige praten precies preciosa precioso prefer preferred prefiere prefiero pregnant premier premiere prend prende prendere prendo prendre prends prenez prenotare prenotato prenoto '
  + 'pres presque presto prettig prettige pretty prevoir prevu pricey prikkelarm prima primera primero primo pris prix probably prochain prochaine proche proches pronto proper properly propre proprio prossima prossimo '
  + 'proxima proximo puber pubers pueda puede pueden puedes puedo pues puh puis pulita pulito puo puoi purche pure put qua qualche qualcosa qualcuno quale quali qualsiasi quand quando quanta quante quanti quanto quaranta '
  + 'quarante quasi quatre quattro que queda quedan quedar quedarme quedo quel quella quelle quelles quelli quello quelqu quelque quelques quels queremos querer queria questa queste questi question questo qui quick quickest '
  + 'quickly quid quien quienes quiere quieren quieres quiero quiet quieter quince quindici quinze quisiera quite quizas quoi rad radin ragazza ragazzi ragazzo rammed random range rapide rapido rappeler rare raro rather rato '
  + 'raus reach read ready real realistic really recently rechtstreeks recien recomendar recomiendas recommandez recommend recommended recordar recuerdo rede reden reed reeds reellement refaire regnet regnets regresar '
  + 'regular reich reichen reicht rein reis reise reisen reiseziel reist reizen relaxed relaxing remember rentre rentrer rents repondre reprendre reservado reservant reservar reserve reserver reservo responder ressemble '
  + 'resta restando restare restaurant reste rester restera retired retourner retraite retraites return returning reve revenir rever rica ricco rich riche richtig richting rico ricordare rien right rij rijd rijden rijdt rijk '
  + 'rimane rimanere rischio risky rispondere risque ritornare romantic romantica romantico romantique romantisch romantische romantisches rompieron rond rondom roughly rouler round rude ruhe ruhig ruhige ruhigen ruhiges '
  + 'ruimte runter rustig rustige rustigs saai sabado sabato sabe saber sachant sache sachen sad safe sag sage sagen sagt sagte sah sai said sain sais saison sait salen salga salgo salir salire salut salvaje salve salvo same '
  + 'samedi samen samstag sanno sano sans sapere sauber sauf sauvage savez savoir saw say says scared scegliere scelgo scendere schaffen schafft schitterend schitterende schlafe schlafen schlaft schlecht schlechte schliesst '
  + 'schmutzig schneller schon schone schonen schoner schonste schoon schoonmoeder schoonvader schulkindern schwach schwanger schwer schwester sconosciuto scuro search searching sechs sechzig seco second sed seduto see seen '
  + 'seguir seguire segun segura seguro sehe sehen sehr sei seid sein seine seinem seinen seiner seis seit sejour selbst selfies selten selvaggia selvaggio semaine semaines semana semanas sembra sembrano semplice sempre '
  + 'sencillo senior senioren seniors sens senso sent sentarse sente sentir sentire sento senza sept ser sera serait serata seriously serve serves servono ses sesenta sessanta set sete setenta settanta sette settimana '
  + 'settimane seul seule seuls seven several shall shame she short shorter shortest should show shows shut sia siamo siano sicher sick sicura sicuro sido sie sieben siebzig sieht siempre siendo siente siento siete sigo '
  + 'sigue silly similaire similar simile simili simpel simple simplement simply sin since sind sinds single sinon sister sit sitio sitios sitting sitzen six slaap slaapt slapen slecht sleep sleeping slept sliep slim slower '
  + 'sluit small smaller smallest smaltire smart sneller sobrado sobre sobrino soeur sofort sohn soif soir soiree soixante sola solas soldi soll sollen sollte sollten solo solos soltanto sombre some somehow someone something '
  + 'sometimes somewhere sommer sommes somos soms son sondern sonntag sono sont soon sooner soonest soort sopra sorella sorry sort sorte sortez sotto soudain sound sounds sous southern souvent soy sparsam spat spater speak '
  + 'speaking speciaal special specific spend spendendo spendere spending spendo spent spesa splendida splendido split spoke sporco sprak sprechen sta staan staat stagione stanca stanchi stanco stand standing stando stanno '
  + 'stap stare stark start starting starts stata stati stato stay staying steeds steep stehe stehen steht sterk stessa stesso stiamo stil still sto stond stop stopover stopp straat straight straks straniero stressig stretch '
  + 'strong stuck stuk stunde stunden stunning stupenda stupendo stupid sua subir succede such suche suchen sucht sucio sud sue suegros suggest sui suis suit suits suivre sul sull sulla sulle sun suo suocera suoceri suoi '
  + 'super superbe superbes supertof supposed sur sure surtout sus suyo svp sweet swimmable sympa sympas tachtig tag tage tagen take takes taking talk talked talking tambien tampoco tanta tante tanti tanto tappe tard tarde '
  + 'tardi tausend teenager teenagers tegen teilen teilt tell tellement tema tempo temprano temps ten tenemos tener tenere tenga tengo tenia tenir tenzij terminar terms terug terugkomen terwijl tes teuer teure teurer than '
  + 'thanks that the their them thema then there these they thing things think thinking third thirsty thirty this tho those though thought thousand three through tiefer tiempo tien tiene tienen tiener tieners tienes tient '
  + 'tijd till time times tipo tipp tipps tira tirada tired toca tocar toch tochter toda todas todavia toddler toddlers todo todos toen tof toffe together toi toll tolle tollen tolles ton too took top torna tornando tornare '
  + 'torno tot totaal total totalement totally totalmente toughest toujours tour tourne tourner tours tous tout toute toutes toward tra tradicional traditional traditioneel traditionell traditionnel traditionnelle '
  + 'tradizionale tranne tranquila tranquilla tranquille tranquillo tranquilo tranquilos transbordo tras traurig travel traveling travelled travelling tre treinta trenta trente tres tried triest trip trips triste trocken '
  + 'trois trop troppa troppo trotz trotzdem trouve trouver trouvez trova trovano trovare trovo truc trucs true trust try trying tshirt tua tuffa tuo turn turned turns tus tussen tutta tutte tutti tutto tuyo twaalf twee '
  + 'tweede tweeen twelve twenty twice twijfel twijfelen twintig two typical uber uberhaupt ubermorgen ubernachten uberzeugt uffa ugly uhm uit uitgestorven uitgezonderd uitje ultima ultimo umido umsteigen una unas unbedingt '
  + 'unbekannt uncle und under underrated une ungefahr unknown unless unlike uno unos uns unser unsere unseren unter unternehmen unterwegs until unusual upon uren urlaub use used useful uses usted ustedes usual usually uur '
  + 'uurtje vaak vacaciones vacances vacanza vacanze vacia vader vado vai vais vale valen vamos van vandaag vanno var vari varias varie varios various vas vater vaut vaya vecchia vecchio vede vedere vedo veel veertig veilig '
  + 'veinte veloce vendono vendredi venerdi venez vengo venir venire venti veo ver verborgen verbringen verdad verder verdrietig vergeet vergelijkbaar vergessen vergeten vermeiden vermijd vermijden verruckt vers verschieden '
  + 'verschiedene verschillend verso versteckt versteckte vertrek vertrekken verveeld very verzin verzinnen vet veulent veut veux via viaggi viaggiare viaggio viajar viaje viajes viajo vicino vida vide vie vieille vieja '
  + 'viejo viel viele vielen vieler vielleicht viene vienen viens vient vier viernes vierzig vieux vijf vijfhonderd vijftig vind vinden vindt vingt visit visita visitar visitare visite visiter visiting visto vita vite viva '
  + 'vivir vlieg vliegen vliegt vloog voelen voelt voglia vogliamo voglio vogliono voi voir vois voit vol volar volare volendo volent voler volere volevo volg volgend volgende volgt voll volledig voller volo volver '
  + 'volwassene volwassenen vom vond vont voor vooral vor vorhanden vorig vorige vorrei vorremmo vos votre voudrais voudrait voulait voulez vouloir vous voy voyage voyager voyages voyez vraag vraagt vragen vraiment vriend '
  + 'vrienden vriendin vriendinnen vrij vrijdag vroeg vroeger vrouw vuelta vuelve vuelvo vuestro vuil vuoi vuole vuota vuoto waar waarom waeren wahlen wahrend wait wake waking wakker walkable walking wann wanneer want wanted '
  + 'wants ware waren warm warmer warmes warmish warte warum was wat way weak wear wearing weather week weekend weet weg wegen weil weinig weinige weird weiss weit weiter weitere weken wel welche welchen welcher welches '
  + 'welcome welk welke well wem wen wenig wenige weniger wenn wenns went wer werd werde werden were werken werkt wert weshalb western wet weten what whatever when where whether which while who whole wholly whom whose why '
  + 'wichtig wie wieder wieso wieviel wife wil wild wilde will willen willst winter wir wird wirds wirklich wise wish wisse wissen wist with within without woche wochen woensdag woher wohin wollen wollte women won wonder '
  + 'wondering worden wordt work worked works worn worry worse worst worth wou would wouldn wrong wunderbar wunderschon wunderschone wurde wurden wusste year years yendo yes yet you young your yours yourself zag zahlen zahlt '
  + 'zal zat zaterdag zeg zeggen zegt zehn zei zeigt zeikt zeit zeker zeldzaam zelf zelfde zero zes zestig zeven zeventig zie ziek zielig ziemlich zien ziet zij zijn zin zio zit zitten zodat zoek zoeken zoekt zoiets zona '
  + 'zondag zonder zoon zoontje zou zouden zuhause zuid zuinig zuletzt zullen zum zur zuruck zus zusammen zwaar zwak zwanger zwanzig zwart zwei zweite zwischen zwolf');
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
