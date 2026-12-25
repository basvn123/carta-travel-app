/**
 * "Move the castle to the evening", read by rules into one op for dayOps.js
 * (ROADMAP E1), in the app's six languages. Pure and on the device: no model,
 * no network.
 *
 * The rule that keeps an edit from being a guess: every word has to be
 * accounted for. A sentence is the verb, one place, maybe where it goes, and
 * words that carry nothing ("please", "this day"). One word left over, two
 * places that fit, a "don't" or a question, and the answer is a refusal.
 *
 * Several commands in one sentence ("remove the castle and add a museum") are
 * refused as `unclear` with why 'several'. Doing the first and dropping the
 * second would look done, and half an edit is one nobody asked for.
 *
 * A question, a doubt, a "cancel that", another day, an hour or an amount is
 * refused before anything is read as a command (GUARDS).
 *
 * How it reads: names of places first (they hold words like "do" and "bridge"),
 * then kinds ("the museum") and ordinals ("the second stop"), each replaced by a
 * marker; the word lists of the language then only see "remove @0".
 */
import { canMoveStop } from '../../planner/daySchedule.js';
import { foldName } from '../searchIndex.js';
import { KINDS, isKind } from './dayOps.js';

export const COMMAND_LANGS = Object.freeze(['en', 'nl', 'de', 'fr', 'es', 'it']);
const LONGEST_NAME = 9;
const FUZZY_FROM = 6;
const COMMON_FROM = 4;
// One edit is a short sentence. Past this it is a story or noise, and noise is what costs time to read.
const MAX_WORDS = 30;
// Words of one name that are read: a name from outside may be 120 characters of single letters.
const NAME_LIMIT = 14;
// Words compared with places before a sentence is given up. Of 173 commands in the sets the most any needed was 42.
const MAX_WORK = 1500;

/* ---- words for places ---- */

// The kinds of the catalogue in six languages. `main` words name the kind
// itself; `also` words are what a name may hold ("Hohensalzburg Fortress"), so
// a place with that word in its name goes before the kind.
const KIND_WORDS = {
  museum: { main: 'museum museums musea museen musee musees museo museos musei museu', also: '' },
  church: { main: 'church churches kerk kerken kerkje kirche kirchen eglise eglises iglesia iglesias chiesa chiese igreja', also: 'chapel kapel kapelle chapelle capilla cappella basilica basiliek basilika basilique' },
  cathedral: { main: 'cathedral cathedrals kathedraal kathedrale cathedrale catedral cattedrale', also: 'duomo minster munster' },
  castle: { main: 'castle castles kasteel kastelen burg schloss chateau chateaux castillo castillos castello castelli', also: 'fortress fort vesting festung forteresse fortaleza fortezza burcht slot citadel citadelle alcazar alcazaba rocca' },
  palace: { main: 'palace palaces paleis palast palais palacio palacios palazzo palazzi', also: '' },
  monastery: { main: 'monastery klooster kloster monastere monasterio monastero mosteiro', also: 'abbey abdij abtei abbaye abadia abbazia convent couvent convento priory cloister' },
  tower: { main: 'tower towers toren torens turm turme torre torres torri', also: 'campanile belfry belfort clocher campanario glockenturm klokkentoren' },
  bridge: { main: 'bridge bridges brug bruggen brucke bruecke pont ponts puente puentes ponte ponti', also: '' },
  theatre: { main: 'theatre theater theatres theaters teatro teatros teatri schouwburg', also: 'opera oper operahuis opernhaus operahouse' },
  synagogue: { main: 'synagogue synagoge sinagoga sinagoge', also: '' },
  mosque: { main: 'mosque moskee moschee mosquee mezquita moschea mesquita', also: '' },
  square: { main: 'square plein platz plaza piazza praca placa piazzale', also: '' },
  peak: { main: 'peak mountain summit gipfel berg sommet montagne montana cima vetta montagna bergtop', also: 'monte mont hill heuvel hugel colline colina collina' },
  glacier: { main: 'glacier gletsjer gletscher glaciar ghiacciaio', also: '' },
  canyon: { main: 'canyon gorge kloof schlucht canon gola', also: '' },
  lighthouse: { main: 'lighthouse vuurtoren leuchtturm phare faro', also: '' },
  waterfall: { main: 'waterfall waterval wasserfall cascade cascada cascata', also: '' },
  island: { main: 'island eiland insel ile isla isola', also: '' },
  lake: { main: 'lake see lac lago', also: '' },
  viewpoint: { main: 'viewpoint uitzichtpunt aussichtspunkt mirador miradouro', also: '' },
  swimming: { main: 'zwembad schwimmbad piscine piscina', also: '' },
  'sauna & baths': { main: 'sauna saunas baths spa thermen therme thermes termas terme balneario badhuis thermalbad bains banos bagni', also: '' },
  'water park': { main: 'waterpark aquapark wasserpark', also: '' },
  'theme park': { main: 'pretpark themapark freizeitpark vergnugungspark themenpark', also: '' },
  'ferris wheel': { main: 'reuzenrad riesenrad noria', also: '' },
  'nature reserve': { main: 'natuurgebied natuurreservaat naturschutzgebiet natuurpark', also: '' },
};
// Kinds of more than one word, folded, written as one before anything else is read.
const KIND_PHRASES = [
  ['nature reserve', /\b(?:nature reserves?|reserves? naturelles?|reservas? naturale?s?|riserv[ae] natural[ei])\b/g],
  ['theme park', /\b(?:theme parks?|amusement parks?|parcs? d attractions?|parques? de atracciones|parques? tematicos?|parc[oh]i? (?:di )?divertimenti?|parco a tema)\b/g],
  ['water park', /\b(?:water parks?|parcs? aquatiques?|parques? acuaticos?|parco acquatico)\b/g],
  ['ferris wheel', /\b(?:(?:ferris|giant|big) wheel|grande roue|ruota panoramica|rueda panoramica)\b/g],
  ['viewpoint', /\b(?:view point|points? de vue|punto panoramico|look ?out)\b/g],
  ['swimming', /\bswimming pool\b/g],
  ['name:station', /\b(?:(?:train|railway|central) station|centraal station|estacion de tren(?:es)?|estacion central|stazione (?:centrale|ferroviaria|dei treni))\b/g],
  ['sauna & baths', /\b(?:thermal baths?|spa baths?)\b/g],
];
// A word that is a kind in one language and something else in another.
const KIND_WORDS_IN = { fr: { tour: 'tower', tours: 'tower', place: 'square' }, de: { dom: 'cathedral', munster: 'cathedral' }, nl: { dom: 'cathedral' } };
// Words for a sort of place the catalogue has no kind for. They only find a name: "der Park" is Maria Luisa Park.
const NAME_WORDS = [
  'park parque parc parco', 'garden gardens tuin tuinen garten jardin jardins jardines giardino giardini jardim', 'station treinstation bahnhof hauptbahnhof gare estacion stazione estacao',
  'market markt marche mercado mercato', 'beach strand plage playa spiaggia praia', 'gallery galerij galerie galeria galleria', 'library bibliotheek bibliothek bibliotheque biblioteca',
  'zoo tiergarten dierentuin', 'cemetery begraafplaats kerkhof friedhof cimetiere cementerio cimitero', 'fountain fontein brunnen fontaine fuente fontana', 'statue standbeeld statua estatua',
  'stadium stadion stade estadio stadio', 'aqueduct aquaduct aquadukt aqueduc acueducto acquedotto', 'birthplace geboortehuis geburtshaus', 'hall rathaus stadhuis', 'lift elevator aufzug ascensor ascenseur ascensore',
  'crypt crypte krypta gruft cripta', 'university universiteit universitat universite universidad universita', 'harbour harbor haven hafen port puerto porto', 'restaurant restaurants restaurante ristorante trattoria brasserie bistro', 'cafe cafes coffee koffie kaffee caffe koffiebar', 'bar bars pub kneipe kroeg', 'hotel hotels',
  'shop shops winkel laden geschaft magasin tienda negozio',
];
// The `also` words that say the same thing in another language: "die Festung" is Hohensalzburg Fortress.
const SAME_WORD = new Map([
  'fortress fort vesting festung forteresse fortaleza fortezza', 'opera oper operahuis opernhaus operahouse', 'campanile belfry belfort clocher campanario glockenturm klokkentoren',
  'chapel kapel kapelle chapelle capilla cappella', 'basilica basiliek basilika basilique', 'abbey abdij abtei abbaye abadia abbazia', 'convent couvent convento cloister', 'minster munster duomo',
].flatMap((g) => g.split(' ').map((w) => [w, g.split(' ')])));

const wordsOf = (s) => s.split(' ').filter(Boolean);
// "Bar Santa Maria Novella" is not Santa Maria Novella: a name with one of these words is another sort of place than the name alone says.
const OTHER_SORTS = [
  'restaurant restaurants restaurante ristorante trattoria brasserie bistro osteria pizzeria taverna tavern taberna gasthaus gasthof wirtshaus beisl grill', 'cafe cafes caffe coffee koffie kaffee kaffeehaus koffiebar gelateria konditorei patisserie bakery', 'bar bars pub kneipe kroeg',
  'hotel hotels hostel hostal pension guesthouse albergo auberge apartment apartments suites', 'shop shops store winkel laden geschaft magasin boutique tienda negozio', 'parking parkhaus parcheggio parkeergarage garage',
  'treasure schatz schatzkammer schat tresor tesoro', 'memorial denkmal gedenkstatte', 'battle schlacht slag bataille batalla battaglia',
].map((g) => new Set(wordsOf(g)));
const otherSort = (w) => (w.endsWith('denkmal') ? 'memorial' : OTHER_SORTS.findIndex((g) => g.has(w)));
/** Whether the name holds a sort of place that was not said. */
const hidesSort = (run, words) => { const said = run.map(otherSort); return words.some((w) => { const k = otherSort(w); return k !== -1 && !said.includes(k); }); };
const CONCEPT = new Map();
const MAIN = new Map();
for (const [kind, { main, also }] of Object.entries(KIND_WORDS)) {
  for (const w of wordsOf(main)) { CONCEPT.set(w, kind); MAIN.set(w, kind); }
  for (const w of wordsOf(also)) CONCEPT.set(w, kind);
}
for (const group of NAME_WORDS) for (const w of wordsOf(group)) if (!CONCEPT.has(w)) CONCEPT.set(w, `name:${wordsOf(group)[0]}`);
// German and Dutch write the sort of place into the name: Karlskirche, Residenzplatz, Kapuzinerberg.
const TAILS = ['kirche', 'platz', 'schloss', 'kloster', 'brucke', 'turm', 'berg', 'kerk', 'plein', 'brug', 'brunnen', 'garten', 'markt'];
/** Small words inside a name; none of them says which place is meant. */
const JOINERS = new Set(wordsOf('of the de da do dos das del della delle dei degli dell di du des der den die dem von van la le les l el los las lo il gli i al a e en y et s d and in san santa saint st'));

const SAINTS = new Set(['san', 'santa', 'santo', 'saint', 'sankt', 'sao', 'st', 's']);

const conceptsOf = (w, lang) => {
  const c = KIND_WORDS_IN[lang]?.[w] || CONCEPT.get(w);
  if (c) return [c];
  const tail = TAILS.find((t) => w.length > t.length + 2 && w.endsWith(t));
  return tail ? [CONCEPT.get(tail)] : [];
};

/** The words of a text, folded: accents and case off, "Schoenbrunn" left as typed (nearWord meets it). */
const foldText = (s) => foldName(String(s ?? '').replace(/[`´]/g, "'")).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** One letter wrong, missing or too many, or "oe" typed for "ö". Long words only: short ones are other words. */
function nearWord(a, b) {
  if (a === b) return true;
  if (a.length < FUZZY_FROM || b.length < FUZZY_FROM - 1 || Math.abs(a.length - b.length) > a.length / 2) return false;
  const plain = (w) => w.replace(/([aou])e/g, '$1');
  if ((a.includes('e') || b.includes('e')) && plain(a) === plain(b)) return true;
  // "Uffizien" and "Uffizi": a language may put an ending on a name.
  if (Math.min(a.length, b.length) >= FUZZY_FROM && Math.abs(a.length - b.length) <= 2 && (a.startsWith(b) || b.startsWith(a))) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j += 1;
  return Math.max(a.length, b.length) - i - j <= 1;
}

/* ---- the words of a command ---- */

const NUMBER_WORDS = {
  en: ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'],
  nl: ['eerste', 'tweede', 'derde', 'vierde', 'vijfde', 'zesde', 'zevende', 'achtste', 'negende', 'tiende'],
  de: ['erste[nrsm]?', 'zweite[nrsm]?', 'dritte[nrsm]?', 'vierte[nrsm]?', 'funfte[nrsm]?', 'sechste[nrsm]?', 'sieb(?:en)?te[nrsm]?', 'achte[nrsm]?', 'neunte[nrsm]?', 'zehnte[nrsm]?'],
  fr: ['premiere?', 'deuxieme|seconde?', 'troisieme', 'quatrieme', 'cinquieme', 'sixieme', 'septieme', 'huitieme', 'neuvieme', 'dixieme'],
  es: ['primer[oa]?', 'segund[oa]', 'tercer[oa]?', 'cuart[oa]', 'quint[oa]', 'sext[oa]', 'septim[oa]|setim[oa]', 'octav[oa]', 'noven[oa]', 'decim[oa]'],
  it: ['prim[oa]', 'second[oa]', 'terz[oa]', 'quart[oa]', 'quint[oa]', 'sest[oa]', 'settim[oa]', 'ottav[oa]', 'non[oa]', 'decim[oa]'],
};

// "stop two". From two: "stop one" and "number one" also mean the first thing.
const CARDINALS = {
  en: ['two', 'three', 'four', 'five', 'six', 'seven', 'eight'], nl: ['twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht'], de: ['zwei', 'drei', 'vier', 'funf', 'sechs', 'sieben', 'acht'],
  fr: ['deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit'], es: ['dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'], it: ['due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto'],
};

/**
 * One language. Lists are alternatives split by |, over folded text in which a
 * place is "@0"; "V~P" is a verb with its particle later in the sentence.
 */
const WORDS = {
  en: {
    a: 'a|an|another|one more|an extra|one', the: 'the|this|that|my|our|your',
    more: 'another|one more|extra|also|too|as well',
    remove: 'remove|removing|delete|deleting|drop|dropping|skip|skipping|cut|cutting|cancel|erase|scrap|omit|ditch|lose|scratch|forget about|forget|can go|should go|has to go|leave out|take out|take off|take away|get rid of|cut out|cross off|throw out|kick out|take~out|take~off|take~away|leave~out|leave~off|cut~out|cross~off|throw~out|kick~out',
    add: 'add|adding|include|including|insert|squeeze in|fit in|put in|throw in|squeeze~in|fit~in|throw~in',
    put: 'put|place|do|doing|visit|visiting|see|go to|set|make|schedule|plan|have',
    move: 'move|moving|shift|push|bring|reschedule|change|switch', sooner: 'bring~forward|move~forward|move~up|advance|bring forward', postpone: 'postpone|delay|push back|push~back|move~down',
    swap: 'replace|replacing|swap|swapping|switch|exchange|change|trade|substitute', by: 'with|for|by|to', takes: 'take', instead: 'instead of|rather than|in place of|in stead of',
    before: 'right before|just before|before|ahead of', after: 'right after|just after|straight after|after|behind|following', between: 'between', and: 'and',
    earlier: 'a bit earlier|earlier|sooner', later: 'a bit later|later|later on',
    first: 'first thing|first of all|first|to the start|at the start|to the beginning|at the beginning|to the top|to the front|at the front|in the beginning',
    last: 'last thing|last|to the end|at the end|at the very end|to the very end|in the end|to the back|at the back|to the bottom', asThe: 'as the|as|to the|in|to|the',
    start: 'start the day with|begin the day with|start my day with|start our day with|start with|begin with|start off with|starting with|start at|begin at', end: 'end the day with|finish the day with|end the day at|finish our day with|end with|finish with|end at|finish at|ending with|close with|end on',
    ordLast: 'last|final', ordPenult: 'second to last|second last|penultimate|last but one|next to last', stop: 'stop|stops|place|one|sight|visit|activity|item|spot|position|number',
    morning: 'morning', afternoon: 'afternoon|after lunch', evening: 'evening|tonight|night|after dinner', bandPrep: 'in the|to the|into the|for the|during the|until the|till the|on the|at|this|the|for|in|to|by|of the',
    filler: 'please|pls|can|could|would|you|we|i|id|d|ll|want to|want|like to|like|wanna|lets|let s|let us|me|now|then|just|rather|hey|hi|ok|okay|thanks|thank you|nice|beautiful|good|great|famous',
    not: 'won t|can t|couldn t|shouldn t|wouldn t|isn t|aren t|doesn t|didn t|hasn t|haven t|cannot|don t|dont|do not|not|never|keep|keeping|leave~in|without|no|no more|won t|unless|if|undo',
    ask: 'should|why|when|what|how|is|are|was|did|does|where|who|which|have we|has|must|shall|am',
    vague: 'something|anything|somewhere|stuff|things|surprise|whatever|somethings|some other|something else|fun|it|them',
    all: 'everything|all|all stops|both|every|each|clear|empty|first two|first three|last two|last three|the rest|others',
    plan: 'from scratch|start over|replan|re plan|plan~again|redo|whole day|entire day|new plan|new day|another plan|different day|shorter|longer|shorten|less busy|less packed|more relaxed|quieter|slower|calmer|fuller|rain|raining|rains|rainy|optimi[sz]e|reorder|best order|best route|indoors?|outdoors?',
    otherDay: 'tomorrow|yesterday|next day|previous day|day after|day before|other day|another day|day \\d+|(?:mon|tues|wednes|thurs|fri|satur|sun)days?',
    clock: 'o clock|\\d+ ?(?:am|pm)|\\d+ (?:minutes|hours|min|h)|hours?|minutes?',
  },
  nl: {
    a: 'een|nog een|n|een extra|nog eentje|een ander|een andere', the: 'de|het|t|die|dat|deze|dit|mijn|onze|ons',
    more: 'nog een|nog|extra|ook|ook nog|erbij',
    remove: 'weg met|weg|van de lijst|verwijder|verwijderen|schrap|schrappen|wis|wissen|skip|skippen|overslaan|weghalen|weglaten|weg laten|weg halen|annuleer|annuleren|eruit halen|eruit|mag weg|mag eruit|kan weg|kan eruit|moet weg|moet eruit|haal~weg|haal~van deze dag af|haal~van de dag af|haal~van de lijst af|haal~eruit|haal~eraf|haal~uit|laat~weg|laat~vallen|laat~eruit|laat~schieten|sla~over|slaan~over|halen~weg|halen~eruit|laten~weg|laten~vallen|haal~van de lijst|haal~van het programma|haal~uit het programma|gooi~eruit|gooi~weg|neem~weg|neem~eruit|doe~weg|doe~eruit|streep~door|streep~weg|laten vallen',
    add: 'voegen~toe|voeg~toe|voeg~bij|voeg~in|voeg|toevoegen|zet~erbij|zet~bij|doe~erbij|doe~bij|neem~op|neem~mee|neem~erbij|plan~in|inplannen|inplan|invoegen|stop~bij|erbij doen|erbij zetten|prop~in|plak~erbij',
    put: 'zet|zetten|doe|doen|leg|plaats|plan|plannen|bezoek|bezoeken|ga naar|maak|maken',
    move: 'verplaats|verplaatsen|verschuif|verschuiven|verzet|verzetten|schuif|schuiven|verleg|verander', sooner: 'vervroeg|vervroegen|haal~naar voren', postpone: 'stel~uit|uitstellen',
    swap: 'vervang|vervangen|ruil|ruilen|omruilen|wissel|wisselen|omwisselen|verwissel|verwisselen|verander|veranderen|verruil|inruilen', by: 'door|voor|met|tegen|in|om voor|in voor|om met|om tegen|naar', takes: 'neem|nemen', instead: 'in plaats van|in de plaats van|ipv',
    before: 'vlak voor|net voor|voor', after: 'vlak na|net na|direct na|meteen na|na|achter', between: 'tussen', and: 'en',
    earlier: 'wat eerder|iets eerder|wat naar voren|eerder|vroeger|wat vroeger|iets vroeger|naar voren|vooruit', later: 'wat later|iets later|wat naar achteren|later|naar achteren|naar achter',
    first: 'als eerste|eerst|als eerst|vooraan|aan het begin|naar het begin|in het begin|bij het begin|helemaal vooraan', last: 'als laatste|als laatst|als allerlaatste|laatst|achteraan|aan het einde?|naar het einde?|op het einde?|op het laatst|tot het laatst|helemaal achteraan', asThe: 'als|op|tot|de',
    start: 'begin de dag met|start de dag met|begin de dag in|begin de dag bij|begin met|start met|beginnen met|begin bij|starten met|begin in', end: 'eindig de dag met|sluit de dag af met|eindig de dag bij|eindig met|eindigen met|sluit~af met|sluit af met|eindig bij|eindig in|afsluiten met',
    ordLast: 'laatste|allerlaatste', ordPenult: 'voorlaatste|een na laatste|op een na laatste|op 1 na laatste', stop: 'stop|stops|plek|plaats|bezoek|halte|activiteit|bezienswaardigheid|ding|punt|tussenstop|onderdeel|nummer|nr|adres',
    morning: 's ochtends|s morgens|ochtend|voormiddag|in de morgen|naar de morgen|voor de middag', afternoon: 's middags|middag|namiddag|na de lunch|na de middag', evening: 's avonds|avond|vanavond|na het eten|na het avondeten', bandPrep: 'in de|naar de|op de|voor de|tijdens de|tot de|de|in|naar|voor|op',
    filler: 'er|eens|even|maar|graag|alsjeblieft|alstublieft|aub|svp|kun|kan|kunt|kunnen|zou|willen|wil|je|jij|u|we|wij|ik|mag|ook|nog|een beetje|dan|toch|liever|gaan|ga|nu|leuk|leuke|mooi|mooie|bekend|bekende|hoi|dank|dank je|bedankt|laten|laat',
    not: 'niet|geen|nooit|behoud|behouden|hou|houd|houden|zonder|tenzij|als het|hoeft|ongedaan', ask: 'moet ik|moeten we|zal ik|zullen we|waarom|wanneer|hoe|is|zijn|was|heeft|hebben|waar|wie|welke|welk|hoeveel|staat|wat is|wat doen|wat kan',
    vague: 'iets|wat leuks|iets leuks|iets anders|leuks|ergens|anders|verras|dingen|spullen|dat ene|hem|deze eruit',
    all: 'alles|alle|allebei|beide|elke|iedere|leeg|leegmaken|eerste twee|eerste drie|laatste twee|laatste drie|de rest|overige',
    plan: 'opnieuw|herplan|herplannen|van nul|van voren af aan|hele dag|heel de dag|nieuwe planning|nieuw plan|nieuwe dag|korter|kortere|korte|langer|langere|inkorten|minder druk|minder vol|rustiger|rustigere|voller|vollere|regen|regent|regenen|binnen|buiten|volgorde|optimaliseer|optimaliseren|beste route',
    otherDay: 'morgen|overmorgen|gisteren|morgen\\w+|volgende dag|vorige dag|andere dag|dag \\d+|dag erna|dag ervoor|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|(?:eerste|tweede|derde|vierde|laatste) dag',
    clock: '\\d+ ?(?:uur|u)|uur|uren|minuten|minuutjes|half \\w+|kwart \\w+',
  },
  de: {
    a: 'ein|eine|einen|einem|einer|noch ein|noch eine|noch einen|ein weiteres|einen weiteren|eine weitere|ein anderes|einen anderen|eine andere|ne|nen', the: 'der|die|das|den|dem|des|dieser|diese|dieses|diesen|mein|meine|meinen|unser|unseren|unsere',
    more: 'noch ein|noch eine|noch einen|noch|auch noch|zusatzlich|weiteres|weiteren|weitere|auch',
    remove: 'weg mit|weg|raus|entferne|entfernen|entfern|streiche|streichen|streich|losche|loschen|losch|loesche|loeschen|uberspringe|uberspringen|ueberspringe|uberspring|weglassen|auslassen|rausnehmen|herausnehmen|rausschmeissen|wegnehmen|storniere|soll weg|kann weg|muss weg|kann raus|soll raus|muss raus|raus damit|nimm~raus|nimm~heraus|nimm~weg|nimm~aus|lass~weg|lass~aus|lass~fallen|lasse~weg|lasse~aus|lassen~weg|lassen~aus|wirf~raus|schmeiss~raus|mach~weg|tu~raus|tu~weg',
    add: 'fuge~hinzu|fuge~ein|fuge~an|fug~hinzu|fug~ein|fuege~hinzu|fuege~ein|hinzufugen|hinzufuegen|einfugen|einfuegen|nimm~mit rein|nimm~rein|nimm~mit auf|nimm~auf|nimm~hinzu|nimm~dazu|nimm~mit|aufnehmen|mit aufnehmen|erganze|erganzen|dazu|dazunehmen|plane~ein|einplanen|bau~ein|baue~ein|einbauen|pack~dazu|pack~rein|pack~drauf|setz~dazu|setze~dazu|hinzu',
    put: 'setze|setz|setzen|leg|lege|legen|mach|mache|machen|stelle|stell|stellen|pack|packe|besuche|besuch|besuchen|geh zu|geh zum|geh zur|geh in|gehe zu|plane|plan|planen|tu',
    move: 'verschiebe|verschieb|verschieben|verlege|verleg|verlegen|schiebe|schieb|schieben|rucke|ruck|bewege|verlagere', sooner: 'ziehe~vor|zieh~vor|vorziehen|verschiebe~vor|schieb~vor', postpone: 'schieb~auf|aufschieben|verschiebe~zuruck',
    swap: 'ersetze|ersetz|ersetzen|tausche|tausch|tauschen|austauschen|eintauschen|wechsle|wechseln|vertausche|andere', by: 'durch|gegen|mit|fur|fuer|in|aus gegen|zu', takes: 'nimm|nehmen|nehme', instead: 'anstatt|statt|anstelle von|anstelle|an stelle von|anstatt von|statt dem',
    before: 'direkt vor|kurz vor|gleich vor|vor', after: 'direkt nach|gleich nach|kurz nach|nach|hinter', between: 'zwischen', and: 'und',
    earlier: 'etwas fruher|fruher|frueher|eher|nach vorne?|weiter vorne?|weiter nach vorne?', later: 'etwas spater|spater|spaeter|nach hinten|weiter nach hinten|weiter hinten',
    first: 'als erstes|als erste[nr]?|zuerst|an den anfang|am anfang|ganz nach vorne?|zum anfang|zu beginn|an erste stelle|an erster stelle|ganz am anfang', last: 'als letztes|als letzte[nr]?|zuletzt|ans ende|an das ende|am ende|zum schluss|an den schluss|am schluss|ganz nach hinten|ganz zum schluss|ganz ans ende|an letzte stelle|zum ende', asThe: 'als|zum|zur|an|auf|der|die|das',
    start: 'beginne den tag mit|beginn den tag mit|starte den tag mit|start den tag mit|beginne mit|beginn mit|beginnen mit|starte mit|start mit|starten mit|fang~an mit|fang mit|fange mit|beginne bei|beginne in|beginne am', end: 'beende den tag in|schliesse den tag mit|schliess den tag mit|ende mit|beende mit|schliesse mit|schliess~ab mit|aufhoren mit|hor mit|beende den tag mit',
    ordLast: 'letzte[nrsm]?', ordPenult: 'vorletzte[nrsm]?|zweitletzte[nrsm]?', stop: 'stopp|stopps|stop|stops|station|stationen|halt|ort|punkt|programmpunkt|besuch|sehenswurdigkeit|aktivitat|ziel|stelle|nummer|nr|platz',
    morning: 'vormittag|vormittags|am morgen|auf den morgen|in den morgen|zum morgen|morgens|fruhmorgens|in der fruh|vor dem mittagessen|vor dem mittag|am fruhen morgen', afternoon: 'nachmittag|nachmittags|nach dem mittagessen|nach dem essen', evening: 'abend|abends|heute abend|nachts|nach dem abendessen', bandPrep: 'am|auf den|in den|zum|fur den|bis zum|in die|auf|gegen|den|im|an den',
    filler: 'lass uns|lasst uns|bitte|kannst|konntest|kann|konnte|soll|sollen|will|wollen|wurde|mochte|mochten|moechte|du|sie|wir|ich|uns|mir|gern|gerne|lieber|mal|doch|noch|auch|dann|jetzt|also|einfach|ein bisschen|bisschen|ein wenig|etwas|schone|schones|schonen|bekannte|bekannten|danke|hallo',
    not: 'nicht|kein|keine|keinen|nie|niemals|behalte|behalten|behalt|ohne|ausser|wenn|falls|ruckgangig', ask: 'soll ich|sollen wir|sollte ich|warum|wann|wie|was|ist|sind|war|hat|haben wir|wo|wer|welche|welcher|welches|wieviel',
    vague: 'irgendwas|irgendetwas|irgendwo|etwas anderes|etwas schones|was schones|was anderes|was nettes|etwas nettes|etwas ruhiges|schones|nettes|sachen|dinge|uberrasch|ihn',
    all: 'alles|alle|beide|beiden|jeden|jede|leere|leeren|ersten zwei|ersten beiden|ersten drei|letzten zwei|letzten beiden|den rest|ubrigen',
    plan: 'neu|neuen plan|von vorn|von vorne|von null|nochmal|noch einmal|ganzen tag|ganze tag|kompletten tag|kurzer|kurzeren|kurzere|kurzen|verkurze|verkurzen|langer|langeren|weniger voll|weniger stressig|entspannter|entspannteren|ruhiger|ruhigeren|voller|regnet|regen|regnen|drinnen|draussen|optimiere|optimieren|reihenfolge|beste route|sortiere|umplanen|plane~um',
    otherDay: 'morgen|ubermorgen|uebermorgen|gestern|nachsten tag|nachster tag|anderen tag|andern tag|vorherigen tag|tag \\d+|(?:mon|diens|donners|frei|sams|sonn)tags?|mittwochs?|sonnabend|(?:ersten|zweiten|dritten|vierten|letzten) tag|\\d+ tag',
    clock: '\\d+ ?(?:uhr|h)|uhr|stunden?|minuten|halb \\w+|viertel \\w+',
  },
  fr: {
    a: 'un|une|encore un|encore une|un autre|une autre', the: 'le|la|les|l|ce|cet|cette|mon|ma|notre|nos',
    more: 'encore un|encore une|encore|aussi|en plus|un autre|une autre|egalement',
    remove: 'enlevons|supprimons|sautons|retirons|supprime|supprimer|supprimez|enleve|enlever|enlevez|retire|retirer|retirez|efface|effacer|saute|sauter|sautez|annule|annuler|oublie|laisse tomber|laisser tomber|vire|virer|ote|oter|raye|barre|laisse~de cote|zappe|passe a la trappe',
    add: 'ajoutons|ajoute|ajouter|ajoutez|rajoute|rajouter|rajoutez|insere|inserer|inclus|inclure|incluez|integre|prevois|prevoir', put: 'mettons|mets|mettre|mettez|met|place|placer|placez|fais|faire|visite|visiter|va a|va au|va voir|planifie|pose|programme|programmer',
    move: 'deplacons|decalons|deplace|deplacer|deplacez|decale|decaler|decalez|passe|passer|passez|bouge|bouger|change|glisse|remets', sooner: 'avance|avancer|avancez', postpone: 'recule|reculer|retarde|retarder|repousse|repousser|reporte|reporter',
    swap: 'remplacons|remplace|remplacer|remplacez|echange|echanger|echangez|change|changer|troque|substitue', by: 'par|contre|avec|pour', takes: 'prends|prendre|prenons', instead: 'au lieu|a la place|au lieu de|au lieu du|au lieu des|au lieu d|a la place de|a la place du|a la place des|a la place d|plutot que|a defaut de',
    before: 'juste avant|avant', after: 'juste apres|apres|derriere|a la suite de|a la suite du', between: 'entre', and: 'et',
    earlier: 'un peu plus tot|plus tot|avant', later: 'un peu plus tard|plus tard|apres',
    first: 'en premier lieu|en premier|en premiere|d abord|au debut|au tout debut|en tete|pour commencer|en debut', last: 'en dernier lieu|en dernier|en derniere|a la fin|a la toute fin|pour la fin|pour finir|en fin|a la fin fin', asThe: 'comme|en|le|la',
    start: 'commence la journee par|commencer la journee par|debute la journee par|commence la journee avec|commence par|commencer par|commencez par|commencons par|debute par|debuter par|demarre par|commence avec', end: 'finis la journee par|termine la journee par|terminer la journee par|finis la journee avec|finis par|finir par|finis avec|finir avec|termine par|terminer par|terminez par|termine avec|terminer avec|finissons par',
    ordLast: 'derniere?|tout dernier', ordPenult: 'avant derniere?|penultieme', stop: 'arret|arrets|etape|etapes|lieu|endroit|visite|activite|stop|point|halte|numero|position|place',
    morning: 'matin|matinee|avant le dejeuner|avant midi|avant le repas de midi', afternoon: 'apres midi|apres le dejeuner', evening: 'soir|soiree|ce soir|nuit|apres le diner', bandPrep: 'dans la|dans l|dans le|en fin d|en|au|a l|a la|pour le|pour la|pour l|le|la|l|cet|ce|cette|vers le|vers|du|de l',
    filler: 's il te plait|s il vous plait|stp|svp|peux|pouvez|pourrais|pourriez|peut|tu|vous|on|je|j|nous|veux|voudrais|voudrait|aimerais|aimerions|voulons|veut|me|moi|plutot|bien|donc|alors|puis|maintenant|aussi|un peu|joli|jolie|beau|belle|celebre|merci|bonjour|salut|il faudrait|il faut',
    not: 'ne|n|pas|jamais|garde|garder|gardez|sans|sauf|si|aucun|aucune|annule la suppression', ask: 'dois je|devrais je|devrait on|faut il|pourquoi|quand|comment|est ce|est|sont|qu est ce|ou|qui|quel|quelle|quels|quelles|combien|quoi',
    vague: 'quelque chose|autre chose|quelque part|un truc|truc|trucs|choses|surprends|surprise|ca|cela|n importe',
    all: 'tout|tous|toutes|les deux|chaque|vide|vider|deux premiers|deux premieres|trois premiers|deux derniers|deux dernieres|le reste|les autres',
    plan: 'a zero|de zero|refais|refaire|recommence|recommencer|replanifie|replanifier|reorganise|reorganiser|toute la journee|journee entiere|jour entier|nouveau plan|nouvelle journee|nouveau programme|plus court|plus courte|plus long|plus longue|raccourcis|raccourcir|rallonge|allonge|moins charge|moins chargee|plus calme|plus tranquille|plus leger|plus legere|allege|alleger|pluie|pleut|pleuvoir|pleuvra|interieur|exterieur|optimise|optimiser|ordre|meilleur itineraire',
    otherDay: 'demain|apres demain|hier|jour suivant|lendemain|veille|autre jour|jour d apres|jour \\d+|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|(?:premier|deuxieme|troisieme|quatrieme|dernier) jour',
    clock: '\\d+ ?(?:h|heures?)|heures?|minutes?|\\d+ h \\d+',
  },
  es: {
    a: 'un|una|otro|otra|algun|alguna|uno', the: 'el|la|los|las|lo|ese|esa|este|esta|mi|nuestro|nuestra',
    more: 'otro|otra|tambien|ademas|uno mas|una mas',
    remove: 'fuera|quitemos|quitamos|saltamos|saltemos|saltarme|saltarse|saltate|eliminemos|quitarme|quita|quitar|quite|quitad|elimina|eliminar|elimine|borra|borrar|borre|salta|saltar|saltate|saltarnos|suprime|suprimir|cancela|cancelar|omite|omitir|descarta|descartar|saca|sacar|tacha|deja~fuera|deja fuera|olvidate de|olvida',
    add: 'anadamos|agreguemos|incluyamos|anade|anadir|anada|anadid|agrega|agregar|agregue|incluye|incluir|incluya|suma|sumar|mete|meter|inserta|insertar|incorpora', put: 'ir a|ir al|pongamos|pon|poner|ponga|ponme|pone|coloca|colocar|haz|hacer|visita|visitar|ve a|ve al|planea|programa|deja|dejar',
    move: 'movamos|pasemos|mueve|mover|mueva|pasa|pasar|pase|cambia|cambiar|traslada|trasladar|desplaza|lleva|llevar', sooner: 'adelanta|adelantar', postpone: 'retrasa|retrasar|atrasa|atrasar|aplaza|aplazar|pospon|posponer|pospone',
    swap: 'cambiemos|sustituyamos|reemplaza|reemplazar|reemplace|remplaza|sustituye|sustituir|sustituya|cambia|cambiar|cambie|intercambia|intercambiar|canjea', by: 'por|con', takes: 'toma|tomar|coge', instead: 'en vez|en lugar|en vez de|en vez del|en lugar de|en lugar del|antes que',
    before: 'antes|justo antes de|justo antes del|antes de|antes del', after: 'despues|justo despues de|justo despues del|despues de|despues del|tras|detras de|detras del|a continuacion de', between: 'entre', and: 'y|e',
    earlier: 'un poco mas temprano|un poco antes|mas temprano|mas pronto|antes', later: 'un poco mas tarde|un poco despues|mas tarde|despues|mas adelante',
    first: 'al principio|al inicio|al comienzo|en primer lugar|primero|de primero|de primera|el primero|la primera|lo primero|para empezar|a primera hora', last: 'al final|al final del todo|para el final|por ultimo|de ultimo|de ultima|en ultimo lugar|ultimo|ultima|el ultimo|la ultima|lo ultimo|para terminar|a ultima hora', asThe: 'como|en|a|de|la|el|a la|al',
    start: 'empieza el dia con|empieza el dia en|comienza el dia con|empieza con|empieza por|empezar con|empezar por|comienza con|comienza por|comenzar con|comenzar por|empecemos con|empecemos por|empieza en', end: 'termina el dia con|acaba el dia con|termina el dia en|termina con|terminar con|acaba con|acabar con|terminemos con|acaba en|termina en|finaliza con',
    ordLast: 'ultim[oa]', ordPenult: 'penultim[oa]|antepenultim[oa] no', stop: 'parada|paradas|sitio|lugar|visita|actividad|stop|punto|numero|posicion',
    morning: 'por la manana|a la manana|en la manana|para la manana|de la manana|la manana|antes de comer|antes del almuerzo|antes de la comida', afternoon: 'tarde|despues de comer|despues del almuerzo|despues de la comida', evening: 'noche|esta noche|despues de cenar|despues de la cena', bandPrep: 'por la|a la|en la|para la|de la|al|a|la|hasta la|durante la',
    filler: 'por favor|porfa|puedes|podrias|puede|podria|podemos|podriamos|quiero|queremos|quisiera|quisieramos|me|nos|te|tu|yo|gustaria|mejor|prefiero|preferimos|tambien|un poco|ahora|luego|entonces|bonito|bonita|famoso|famosa|gracias|hola|vamos a',
    not: 'no|nunca|conserva|conservar|manten|mantener|sin|salvo|si|ningun|ninguna|deshacer|deshaz', ask: 'debo|deberia|deberiamos|por que|cuando|como|es|son|esta|estan|donde|quien|cual|cuales|cuanto|cuantos|que hay|que hago|hay',
    vague: 'algo|alguna cosa|otra cosa|cosa|cosas|algun sitio|algun lugar|sorprendeme|eso|esto|lo que sea',
    all: 'todo|todos|todas|ambos|ambas|cada|vacia|vaciar|dos primer[oa]s|primer[oa]s dos|tres primer[oa]s|dos ultim[oa]s|ultim[oa]s dos|el resto|los demas|las demas',
    plan: 'desde cero|de cero|de nuevo|otra vez|replanifica|replanificar|replanea|reprograma|rehaz|rehacer|reorganiza|reorganizar|todo el dia|dia entero|dia completo|nuevo plan|nuevo dia|mas corto|mas corta|mas largo|mas larga|acorta|acortar|alarga|menos cargado|menos lleno|mas tranquilo|mas tranquila|mas relajado|mas relajada|lluvia|llueve|llover|llovera|interior|interiores|exterior|exteriores|aire libre|optimiza|optimizar|orden|mejor ruta',
    otherDay: 'manana|pasado manana|ayer|dia siguiente|otro dia|dia anterior|dia \\d+|lunes|martes|miercoles|jueves|viernes|sabado|domingo|(?:primer|segundo|tercer|cuarto|ultimo) dia',
    clock: '(?:a )?las \\d+|horas?|minutos?|\\d+ ?h',
  },
  it: {
    a: 'un|uno|una|un altro|un altra|ancora un|ancora una', the: 'il|lo|la|i|gli|le|l|quel|quella|questo|questa|quello|mio|nostro|nostra',
    more: 'un altro|un altra|ancora un|ancora una|ancora|anche|inoltre',
    remove: 'via|eliminiamo|rimuoviamo|leviamo|cancelliamo|togli|togliere|tolga|togliamo|rimuovi|rimuovere|rimuova|elimina|eliminare|elimini|cancella|cancellare|salta|saltare|saltiamo|leva|levare|escludi|escludere|ometti|taglia|lascia perdere|lascia~fuori|lascia fuori|lascia stare',
    add: 'aggiungi|aggiungere|aggiunga|aggiungiamo|inserisci|inserire|inserisca|includi|includere|infila|aggiungici', put: 'metti|mettere|metta|mettiamo|fai|fare|visita|visitare|vai a|vai al|vai alla|colloca|pianifica|programma|poni|lascia',
    move: 'sposta|spostare|sposti|spostiamo|muovi|muovere|porta|portare|cambia|passa', sooner: 'anticipa|anticipare', postpone: 'posticipa|posticipare|rimanda|rimandare|rinvia|ritarda|posponi',
    swap: 'sostituisci|sostituire|sostituisca|scambia|scambiare|cambia|cambiare|rimpiazza|rimpiazzare', by: 'con|per', takes: 'prendi|prendere', instead: 'invece|al posto|invece di|invece del|invece della|invece dello|invece dell|invece dei|al posto di|al posto del|al posto della|al posto dello|al posto dell|anziche|piuttosto che',
    before: 'prima|subito prima di|subito prima del|subito prima della|prima di|prima del|prima della|prima dello|prima dell|prima dei|prima delle|prima degli', after: 'subito dopo|dopo di|dopo il|dopo la|dopo lo|dopo l|dopo le|dopo i|dopo gli|dopo|dietro', between: 'tra|fra', and: 'e|ed',
    earlier: 'un po prima|piu presto|un po piu presto|prima', later: 'un po dopo|piu tardi|un po piu tardi|dopo|piu avanti',
    first: 'per primo|per prima|all inizio|all inizio della giornata|come prima cosa|come primo|come prima|in apertura|innanzitutto|a inizio giornata|al primo posto', last: 'per ultimo|per ultima|alla fine|in fondo|come ultima cosa|come ultimo|come ultima|a fine giornata|infine|in chiusura|a fine giro|all ultimo posto', asThe: 'come|per|la|il|alla|al',
    start: 'comincia la giornata con|inizia la giornata con|comincia la giornata dal|inizia la giornata dal|comincia con|cominciare con|cominciamo con|inizia con|iniziare con|iniziamo con|comincia da|inizia da|comincia dal|comincia dalla|inizia dal|inizia dalla|parti con|parti da|parti dal|parti dalla', end: 'finisci la giornata con|termina la giornata con|concludi la giornata con|chiudi la giornata con|finisci con|finire con|finiamo con|termina con|terminare con|concludi con|concludere con|chiudi con',
    ordLast: 'ultim[oa]', ordPenult: 'penultim[oa]', stop: 'tappa|tappe|fermata|luogo|posto|visita|attivita|stop|punto|numero|posizione',
    morning: 'mattina|mattino|mattinata|prima di pranzo', afternoon: 'pomeriggio|dopo pranzo', evening: 'sera|serata|stasera|notte|dopo cena', bandPrep: 'nel|nella|al|alla|di|in|la|il|per la|per il|verso la|verso il|della|del|durante la|durante il',
    filler: 'per favore|per piacere|puoi|potresti|puo|potrebbe|possiamo|vorrei|vorremmo|voglio|vogliamo|mi|ci|ti|tu|noi|io|piacerebbe|meglio|preferisco|preferirei|preferiamo|anche|un po|adesso|poi|bel|bella|bello|famoso|famosa|grazie|ciao|pure',
    not: 'non|mai|tieni|tenere|mantieni|mantenere|conserva|senza|tranne|se|nessun|nessuna|annulla', ask: 'devo|dovrei|dovremmo|perche|quando|come|e aperto|sono|dove|chi|quale|quali|quanto|quanti|cosa|che cosa',
    vague: 'qualcosa|qualcos altro|qualche cosa|altro|cose|da qualche parte|sorprendimi|quello|questo|quella cosa',
    all: 'tutto|tutti|tutte|entrambi|entrambe|ogni|svuota|svuotare|prim[ei] due|due prim[ei]|prim[ei] tre|ultim[ei] due|due ultim[ei]|il resto|gli altri|le altre',
    plan: 'da zero|da capo|di nuovo|un altra volta|ripianifica|ripianificare|riprogramma|riprogrammare|rifai|rifare|riorganizza|riorganizzare|tutta la giornata|tutto il giorno|intera giornata|giornata intera|nuovo piano|nuova giornata|piu corta|piu corto|piu breve|piu lunga|piu lungo|accorcia|accorciare|allunga|meno piena|meno pieno|meno intensa|piu tranquilla|piu rilassata|piu leggera|alleggerisci|pioggia|piove|piovere|piovera|al chiuso|al coperto|all aperto|ottimizza|ottimizzare|ordine|percorso migliore',
    otherDay: 'domani|dopodomani|ieri|giorno dopo|giorno successivo|giorno prima|altro giorno|giorno \\d+|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|(?:primo|secondo|terzo|quarto|ultimo) giorno',
    clock: '(?:alle|le) \\d+|ore|ora|minuti|\\d+ ore',
  },
};

// "The evening after", "la noche siguiente": a part of another day, seen before "in the evening" is taken out.
const NEXT_BAND = /(?<![\p{L}\p{N}])(?:(?:morning|afternoon|evening|night) (?:after|before)|(?:ochtend|middag|avond) (?:erna|ervoor|daarna|daarvoor|nadien)|(?:morgen|nachmittag|abend|vormittag) (?:danach|davor|darauf|zuvor)|(?:matin|midi|soir) (?:suivant|precedent|d apres|d avant)|(?:manana|tarde|noche) (?:siguiente|anterior|despues|antes)|(?:mattina|pomeriggio|sera|notte) (?:dopo|prima|successiv[ao]|seguente|precedente))(?![\p{L}\p{N}])/u;
const HOURS = {
  en: 'one two three four five six seven eight nine ten eleven twelve', nl: 'een twee drie vier vijf zes zeven acht negen tien elf twaalf', de: 'eins zwei drei vier funf sechs sieben acht neun zehn elf zwolf',
  fr: 'une deux trois quatre cinq six sept huit neuf dix onze douze', es: 'una dos tres cuatro cinco seis siete ocho nueve diez once doce', it: 'una due tre quattro cinque sei sette otto nove dieci undici dodici',
};

/**
 * What makes a sentence something else than one clear edit. The lists above say
 * what a command may hold; these say what may not be read past.
 *
 *   polite    a request in the form of a question; only these may carry a question mark
 *   asks      a question without its mark, or a statement about the plan ("on visite")
 *   askAny    question words anywhere in the sentence
 *   would     asks for an opinion or gives one ("would you skip it?", "I would skip it"), unless a `wish` word is with it
 *   open      words that may stand in front of a question ("ok, can we skip it")
 *   weak      verbs that ask as easily as they order: "can you visit the castle in the evening?"
 *   own       this very day, in the words a command may use
 *   day       every word for a day or a trip; outside `own` and "at the end of the day" it is another day
 *   at        before a bare number it is an hour, or a place in the order: nobody knows which
 *   noon      times said in words
 *   toward    before the place it is the way there, not the place: "skip to the opera", "via dell'opera"
 *   from      before a part of the day it takes something out of it; where to is not said
 *   which     tells one place from another, so it may not be dropped: "the old bridge"
 */
const GUARDS = {
  en: {
    polite: '(?:can|could) you', asks: '(?:can|could|shall|should|will|would|may|must|does|did|has|had) \\S+|do (?:i|we|you|they)|(?:have|are|is) \\S+|(?:i|you|we|they|he|she) (?:can|could|should|go|do|visit|see|have|are|am|cut|put|set)|(?:you|they|he|she) (?:want|would|like)|\\S+ (?:i|we)', askAny: 'is|are|was|were|does|did|why|what|when|where|who|which|how|whether|or|(?:can|could|may|will) (?:i|we)',
    would: 'would|d', wish: 'like|love|prefer|rather', open: 'hey|hi|hello|ok|okay|please|pls|now|then|and|so|well|just|thanks',
    weak: 'do|doing|visit|visiting|see|go to|have', own: '(?:in|on|to|from|of|for|off|into|out of) (?:the|this|my|our|today s) (?:day|plan|list|route|itinerary|schedule|day plan)|(?:the|this|my|our) (?:day|plan|list|route|itinerary|schedule)|(?:from |for )?today',
    day: 'days?|trips?|journeys?|holidays?|vacation|tour|weeks?|weekend|months?|night|nights', at: 'at|by|around|until|till|from|to|before|after|for', noon: 'noon|midday|midnight|half past|quarter (?:to|past)',
    toward: 'to|at|into|in|on|onto|for|towards?|by|past|via|through|with', from: 'out of|from|off|of', which: 'old|older|oldest|new|newer|newest|small|smaller|little|big|bigger|large|tall|upper|lower|other',
  },
  nl: {
    polite: '(?:kun|kan) (?:je|jij)|wil je|(?:kunt|wilt) u|zou (?:je|u)(?= .*\\b(?:willen|kunnen)\\b)|zou jij(?= .*\\bkunnen\\b)', asks: '(?!laten )\\S+ (?:ik|we|wij|je|jij|u)|(?:kan|kunnen|mag|mogen|zal|zullen|moet|moeten|zou|zouden|gaat|staat|komt|wordt|heeft) \\S+|(?:je|jij|u|ze|zij|hij|jullie) (?:zou|zouden|wil|wilt|willen)|(?:ik|je|jij|u|we|wij|ze|zij|hij) (?:kan|kunt|kunnen|mag|mogen|zie|zien|bezoek|bezoeken|doe|doen|heb|hebben)', askAny: 'is|zijn|was|waren|waarom|wanneer|hoe|waar|wie|welke|welk|hoeveel|of|(?:kunnen|mogen|zullen) (?:we|wij)|(?:kan|mag|zal) ik',
    would: 'zou|zouden', wish: 'willen|kunnen|graag|liever', open: 'hoi|hey|he|hallo|ok|oke|graag|nu|dan|en|dus|nou|maar|alsjeblieft|aub|bedankt',
    weak: 'doe|doen|bezoek|bezoeken|ga naar|zien', own: '(?:in|op|aan|uit|van|voor|naar|bij) (?:de|het|deze|dit|mijn|ons|onze) (?:dag|plan|planning|programma|lijst|route|dagplan)|(?:de|deze|mijn|onze) dag|(?:het|de|mijn|ons) (?:plan|planning|programma|lijst|route|dagplan)|vandaag',
    day: 'dag|dagen|dagje|dagjes|\\p{L}+dag|\\p{L}+dagen|reis|reisje|trip|vakantie|week|weken|weekend|maand|nacht|nachten', at: 'om|rond|rondom|tegen|tot|vanaf|op|voor|na|naar', noon: 'middernacht|half|kwart',
    toward: 'naar|bij|in|op|langs|richting|via|aan|om|voor|over|van', from: 'uit|van|vanuit', which: 'oude|oud|nieuwe|nieuw|kleine|klein|grote|groot|andere|ander',
  },
  de: {
    polite: '(?:kannst|konntest) du|(?:konnen|konnten) sie', asks: '\\S+ (?:wir|ich|du|sie|ihr|man)|(?:kann|soll|sollte|darf|muss|konnte|wird|geht|hat) \\S+|(?:du|er|sie|ihr|man) (?:will|willst|wollen|wollt|mochte|mochten|mochtest)|(?:ich|du|wir|ihr|man|sie) (?:kann|kannst|konnen|konnte|konnten|darf|durfen|besuche|besuchen|mache|machen|sehe|sehen|habe|haben)', askAny: 'ist|sind|war|waren|warum|wann|wie|was|wo|wer|welche|welcher|welches|ob|oder|(?:konnen|konnten|durfen|sollen) wir|(?:kann|darf|soll|konnte) (?:ich|man)',
    would: 'wurde|wurden|wurdest', wish: 'gern|gerne|lieber', open: 'hallo|hi|hey|ok|okay|bitte|jetzt|dann|und|also|danke|nun',
    weak: 'mach|mache|machen|besuch|besuche|besuchen|geh zu|geh zum|geh zur|geh in|gehe zu', own: '(?:am|vom|im|zum|ins|(?:in|an|auf|aus|von|zu|fur) (?:den|dem|der|die|das|diesen|diesem|dieser|diese|meinen|meinem|meiner|unseren|unserem)|des|dieses) (?:tag|tages|plan|tagesplan|tagesplans|programm|programms|liste|route)|(?:den|der|diesen|dieser|mein|meinen) tag|(?:dem|der|den) (?:plan|tagesplan|programm|liste|route)|heute',
    day: 'tag|tage|tagen|tages|\\p{L}+tag|\\p{L}+tage|\\p{L}+tages|reise|reisen|urlaub|urlaubs|ferien|woche|wochen|wochenende|monat|nacht|nachte', at: 'um|gegen|ab|bis|auf|nach|vor|zu|an', noon: 'mittags?|mitternacht|halb|viertel',
    toward: 'zu|zum|zur|nach|in|ins|im|an|am|ans|auf|bei|beim|uber|fur|von|vom|durch|mit', from: 'aus|von|vom', which: 'alt|alte|alten|altes|alter|neu|neue|neuen|neues|neuer|klein|kleine|kleinen|kleines|kleiner|gross|grosse|grossen|grosses|grosser|andere|anderen|anderes',
  },
  fr: {
    polite: '(?:est ce que )?(?:tu|vous) (?:peux|pouvez|pourrais|pourriez)|(?:peux|pourrais) tu|(?:pouvez|pourriez) vous', asks: '(?:tu|vous|il|elle|ils|elles) (?:veux|veut|voulez|veulent|voudrais|voudrait|aimerais|aimerait)|\\S+ (?:nous|vous|tu|on|t on|il|elle|je)|(?:on|nous|je|tu|vous) (?:a|ai|as|avons|avez|va|vais|vas|allons|allez|visite|visitons|fait|fais|faisons|prend|prends|prenons|passe|passons|commence|termine|finit|peux|peut|pouvons|pourrais|pourrait|pourrions)', askAny: 'est|sont|etait|pourquoi|quand|comment|ou|qui|quel|quelle|quels|quelles|combien|quoi|(?:peut|pourrait) on|pouvons nous|puis je',
    open: 'bonjour|salut|ok|alors|donc|et|maintenant|bon|merci|stp|svp',
    weak: 'fais|faire|visite|visiter|va a|va au|va voir|passe|passer|passez', own: '(?:(?:de|dans|a|sur|pour|en) (?:la|le|ma|mon|cette|ce|notre)|du|au|en) (?:jour|journee|programme|plan|liste|itineraire)|(?:la|ma|cette|notre) journee|ce jour|(?:en )?(?:debut|fin) de journee|de la journee|aujourd hui',
    day: 'jours?|journees?|voyages?|sejour|vacances|semaines?|week end|weekend|mois|lendemain|veille|nuits?', at: 'a|vers|pour|jusqu a|des|avant|apres|en', noon: 'midi|minuit|et demie?|et quart',
    toward: 'a|au|aux|vers|dans|chez|sur|par|pour|en|jusqu|du|de|avec', from: '(?<!(?:fin|debut) )(?:de|du|d|des)', which: 'petite?s?|grande?s?|vieux|vieille|vieil|ancien|ancienne|nouveau|nouvelle|nouvel|neuf|neuve|autre',
  },
  es: {
    polite: '(?:(?:me|nos) )?(?:puedes|podrias|puede|podria)', asks: '(?:se puede|podemos|podriamos|puedo|podria yo|yo puedo|debo|debemos|hacemos|vamos(?! a (?!ir|ver|visitar|hacer)\\S+[aei]r )|visitamos|tenemos|tengo) ?\\S*', askAny: 'son|estan|hay|por que|cuando|donde|quien|cual|cuales|cuanto|cuantos|que|o|u',
    open: 'hola|ok|vale|por favor|porfa|ahora|entonces|y|bueno|gracias',
    weak: 'haz|hacer|visita|visitar|ve a|ve al|ir a|ir al|pasa|pasar|pase', own: '(?:(?:de|a|en|para) (?:el|la|mi|este|esta|nuestro|nuestra)|del|al) (?:dia|jornada|plan|programa|lista|ruta|itinerario)|(?:el|mi|este|nuestro) dia|(?:la|esta|mi) jornada|hoy',
    day: 'dias?|jornadas?|viajes?|vacaciones|semanas?|fin de semana|mes|estancia|noches', at: '(?:a|sobre|hasta|desde|hacia|para|antes de|despues de) (?:la|las)|a', noon: 'medio ?dia|media ?noche|y media|y cuarto|menos cuarto',
    toward: 'a|al|hacia|hasta|por|para|en|sobre|del', from: 'de(?= (?:la|esta))|del|desde', which: 'viej[oa]s?|antigu[oa]s?|nuev[oa]s?|pequen[oa]s?|grandes?|gran|otr[oa]s?',
  },
  it: {
    polite: '(?:(?:mi|ci) )?(?:puoi|potresti|puo|potrebbe)', asks: 'io posso|(?:si puo|possiamo|potremmo|posso|dobbiamo|facciamo|andiamo|visitiamo|abbiamo|ho|hai|ha) ?\\S*', askAny: 'sono|perche|quando|dove|chi|quale|quali|quanto|quanti|o|oppure|se',
    open: 'ciao|ok|per favore|per piacere|adesso|allora|e|bene|grazie|dai',
    weak: 'fai|fare|visita|visitare|vai a|vai al|vai alla|passa|porta', own: '(?:del|della|al|alla|nel|nella|dal|dalla|(?:di|in|per|a|da) (?:il|la|questo|questa|mio|mia|nostro|nostra)|a questa) (?:giorno|giornata|piano|programma|lista|percorso|itinerario)|(?:il|questo) giorno|(?:la|questa|mia|nostra) giornata|a (?:inizio|fine) giornata|oggi',
    day: 'giorn[oi]|giornat[ae]|viaggi?o?|vacanz[ae]|settiman[ae]|weekend|fine settimana|mese|soggiorno|nott[ei]', at: 'alla|all|alle|a|per l|per le|verso l|verso le|dalle|fino alle|prima delle|dopo le|dopo l', noon: 'mezzogiorno|mezzanotte|e mezz[ao]|e un quarto',
    toward: 'a|al|allo|alla|all|ai|verso|per|in|nel|nella|nell|su|sul|sulla|del|dello|della|dell|dal|dalla|dall', from: 'del|della|dal|dalla|dallo|dall', which: 'vecchi[oa]|antic[oa]|nuov[oa]|piccol[oa]|grande|gran|altr[oa]',
  },
};
// More than one of a kind: "add some churches". How many is not said, so nothing is added.
const PLURAL = new Set(wordsOf('museums musea museen musees museos musei churches kerken kirchen eglises iglesias chiese cathedrals kathedralen cathedrales catedrales cattedrali castles kastelen burgen chateaux castillos castelli palaces paleizen palacios palazzi towers torens turme torres torri tours bridges bruggen brucken ponts puentes ponti theatres theaters teatros teatri places platze plazas piazze pleinen'));
// These name one place and no kind: without a place of that name the day does not hold it.
const ONLY_BY_NAME = new Set(wordsOf('opera oper operahuis opernhaus operahouse chapel kapel kapelle chapelle capilla cappella basilica basiliek basilika basilique'));

const B = '(?<![\\p{L}\\p{N}@])';
const E = '(?![\\p{L}\\p{N}])';
const M = '@(\\d+)';
const byLength = (list) => [...list].sort((x, y) => y.length - x.length);
const anyOf = (list) => `(?:${byLength(list).join('|')})`;
const none = /(?!)/gu;
const MANY_STOPS = new Set(wordsOf('stops stopps stationen arrets etapes paradas tappe'));
const FIGURE_ENDING = 'st|nd|rd|th|e|de|ste|er|re|ere|eme|ieme|a|o|te|ten|ter|tes';
const A_FIGURE = /(?<![\p{L}\p{N}@])\d+(?![\p{L}\p{N}])/u;
/** "2º", "2.ª", "2°" and the German "2. Stopp" with their ending in letters, before folding takes the sign off. */
function spellFigures(text, lex) {
  const s = String(text).replace(/(\d{1,2})(?:\. ?| )?([ºª°])/g, (_, n, sign) => `${n}${sign === 'ª' ? 'a' : 'o'}`);
  if (lex.lang !== 'de') return s;
  // "Streiche Stopp 2. Danke" ends a sentence there.
  return s.replace(/(\d{1,2})\.(?=\s*\p{L})/gu, (m, n, i) => (lex.stopNumber.test(`${foldText(s.slice(Math.max(0, i - 30), i))} ${n}`) ? `${n} ` : `${n}te `));
}

/** One language's lists as patterns, plus the set of single words it knows. */
function compile(lang) {
  const w = WORDS[lang];
  const lists = Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v.split(/\|(?![^(]*\))/)]));
  const rx = (list) => (list?.length ? new RegExp(`${B}${anyOf(list)}${E}`, 'gu') : none);
  // "haal ... weg": the particle may stand anywhere behind the verb.
  const verb = (list) => {
    const whole = list.filter((x) => !x.includes('~'));
    const split = list.filter((x) => x.includes('~')).map((x) => x.split('~'));
    return { whole: rx(whole), split: split.map(([v, p]) => new RegExp(`${B}${v}${E}(.*?)${B}${p}${E}`, 'u')) };
  };
  const numbers = NUMBER_WORDS[lang].map((x) => `(?:${x})`);
  const stop = anyOf(lists.stop);
  // "the last stops": more than one, and nobody says how many.
  const oneStop = anyOf(lists.stop.filter((x) => !MANY_STOPS.has(x)));
  // A bare figure is an amount: "skip 3 stops". Only with its ending is it a place in the order.
  const digits = `(\\d{1,2})(?:${FIGURE_ENDING})`;
  const ordinal = `(?:${numbers.map((x) => `(${x})`).join('|')}|${digits}|(${anyOf(lists.ordPenult)})|(${anyOf(lists.ordLast)}))`;
  // "más tarde" is later, not the afternoon.
  const band = (k) => new RegExp(`${B}(?<!mas )(?:${anyOf(lists.bandPrep)} )?${anyOf(lists[k])}${E}`, 'gu');
  const lexicon = new Set();
  const wild = [];
  for (const list of [...Object.values(lists), numbers.flatMap((x) => x.slice(3, -1).split('|')), CARDINALS[lang]]) {
    for (const item of list) {
      for (const t of item.split(/[ ~]/)) {
        if (/^[\p{L}\p{N}]+$/u.test(t)) lexicon.add(t);
        else if (t && !/^\\[wd]\+$/.test(t)) { try { wild.push(new RegExp(`^(?:${t})$`, 'u')); } catch { /* half of a group that holds a space; its words are listed on their own */ } }
      }
    }
  }
  // The guards' own words are no names either: "a day later" is another day, not a place called Day. `which` stays out: "the old bridge" is a place nobody knows.
  const g = GUARDS[lang];
  for (const list of [g.own, g.day, g.noon, g.askAny, g.toward, HOURS[lang].replace(/ /g, '|')]) {
    // "trips?" is trips and trip.
    for (const t of list.replace(/(\p{L}+)(\p{L})\?/gu, '$1$2|$1').split(/[|() ?:]+/)) {
      if (/^[\p{L}\p{N}]+$/u.test(t)) lexicon.add(t); else if (/^\\p/.test(t)) wild.push(new RegExp(`^${t}$`, 'u'));
    }
  }
  return {
    lang,
    a: new RegExp(`${B}${anyOf(lists.a)} (?=@)`, 'gu'),
    the: new RegExp(`${B}${anyOf([...lists.the, ...(CONTRACTED[lang] || [])])} (?=@)`, 'gu'),
    articles: new Set([...lists.a, ...lists.the, ...(CONTRACTED[lang] || [])]), moreSet: rx(lists.more),
    remove: verb(lists.remove), add: verb(lists.add), put: verb(lists.put), move: verb(lists.move), sooner: verb(lists.sooner), postpone: verb(lists.postpone),
    swapVerb: rx(lists.swap), takes: rx(lists.takes),
    by: new RegExp(`${M}(?: ${anyOf(lists.swap)})? ${anyOf(lists.by)}(?: ${anyOf(lists.swap)})? ${M}`, 'u'),
    insteadAfter: new RegExp(`${M}(?: ${anyOf([...lists.put, ...lists.filler])})* ${anyOf(lists.instead)} ${M}`, 'u'),
    insteadBefore: new RegExp(`${B}${anyOf(lists.instead)} ${M}(?: ${anyOf([...lists.put, ...lists.filler])})* ${M}`, 'u'),
    before: new RegExp(`${B}${anyOf(lists.before)} ${M}`, 'u'), after: new RegExp(`${B}${anyOf(lists.after)} ${M}`, 'u'),
    between: new RegExp(`${B}${anyOf(lists.between)} ${M} ${anyOf(lists.and)} ${M}`, 'u'),
    earlier: rx(lists.earlier), later: rx(lists.later), first: rx(lists.first), last: rx(lists.last),
    // "as the third stop", "op plek 2": a place in the order, never the stop that stands there now.
    asOrdinal: new RegExp(`${B}${anyOf(lists.asThe.filter((x) => !(lists.the.includes(x))))}(?: ${anyOf(lists.the)})? ${ordinal}(?: ${stop})?${E}`, 'u'),
    madeOrdinal: new RegExp(`${M} ${anyOf(lists.the)} ${ordinal} ${stop}${E}`, 'u'),
    start: verb(lists.start), end: verb(lists.end),
    ordinalStop: new RegExp(`${B}${ordinal}(?: ${oneStop}${E}| (?=@))`, 'u'),
    stopNumber: new RegExp(`${B}${oneStop}(?: (?:number|nummer|nr|numero|no))? (?:(\\d{1,2})|${CARDINALS[lang].map((x) => `(${x})`).join('|')})${E}`, 'u'), stopWord: rx(lists.stop),
    bands: [['morning', band('morning')], ['afternoon', band('afternoon')], ['evening', band('evening')]],
    filler: rx(lists.filler), and: rx(lists.and), not: verb(lists.not), ask: new RegExp(`^${anyOf(lists.ask)}${E}`, 'u'), vague: rx(lists.vague), all: rx(lists.all),
    plan: verb(lists.plan), otherDay: rx(lists.otherDay), clock: rx(lists.clock),
    knows: (t) => lexicon.has(t) || wild.some((r) => r.test(t)),
    ...guardsOf(lang, lists),
  };
}
function guardsOf(lang, lists) {
  const g = GUARDS[lang];
  const all = (list) => new RegExp(`${B}(?:${list})${E}`, 'gu');
  const edges = [...lists.first, ...lists.last, ...lists.start, ...lists.end].filter((x) => !x.includes('~'));
  const the = anyOf([...lists.the, ...(CONTRACTED[lang] || [])]);
  const hour = HOURS[lang].split(' ').join('|');
  return {
    polite: new RegExp(`^(?:${g.polite})${E}`, 'u'), asks: new RegExp(`^(?:${g.asks})${E}`, 'u'), askAny: all(g.askAny), weak: all(g.weak),
    own: all(g.own), day: all(g.day), dayEdges: all([...edges.sort((a, b) => b.length - a.length), g.own].join('|')), which: all(g.which), noon: all(g.noon),
    // "at one", "a la 1", "to 3"; with a word for a stop behind it the number is a place in the order.
    hour: new RegExp(`${B}(?:${g.at}) (?:${hour}|\\d{1,2})${E}(?! (?:@|${anyOf(lists.stop)}${E}|na laatste))`, 'gu'),
    verbs: [lists.start, lists.end, lists.put, lists.remove].flat().filter((x) => x.includes(' ') && !x.includes('~')),
    would: g.would ? all(g.would) : none, wish: g.wish ? all(g.wish) : none, open: new RegExp(`^(?:(?:${g.open})${E} )+`, 'u'),
    fromBand: new RegExp(`${B}(?:${g.from}) (?:${the} )?${anyOf([...lists.morning, ...lists.afternoon, ...lists.evening].map((x) => x.replace(/^(?:de )?la manana$/, '(?:la )?manana')))}${E}`, 'u'),
    toward: (n) => new RegExp(`${B}(?:${g.toward})(?: ${the})? @${n}${E}`, 'u'),
  };
}
// An article glued to a preposition still says which one: "al", "zum", "nella".
const CONTRACTED = {
  de: ['zum', 'zur', 'vom', 'beim', 'ins', 'im'], fr: ['au', 'aux', 'du', 'des'], es: ['al', 'del'],
  it: ['al', 'allo', 'alla', 'all', 'ai', 'agli', 'alle', 'del', 'dello', 'della', 'dell', 'dal', 'dalla', 'dallo', 'dall', 'nel', 'nella', 'col'],
};
const compiled = new Map();
const wordsFor = (lang) => { if (!compiled.has(lang)) compiled.set(lang, compile(lang)); return compiled.get(lang); };

/* ---- places in the text ---- */

/** A day's stops and pool, each name cut into words once. */
function namesOf(day) {
  const all = [...(day.stops || []).map((p) => ({ p, side: 's' })), ...(day.pool || []).map((p) => ({ p, side: 'p' }))]
    .map((x) => ({ ...x, words: wordsOf(foldText(x.p.name)).slice(0, NAME_LIMIT) }));
  const seen = new Map();
  for (const x of all) for (const w of new Set(x.words)) seen.set(w, (seen.get(w) || 0) + 1);
  const town = new Set([day.town, ...(day.also || [])].flatMap((n) => wordsOf(foldText(n))));
  for (const x of all) {
    x.content = x.words.filter((w) => !JOINERS.has(w) && !town.has(w));
    x.sorts = x.words.map((w) => conceptsOf(w));
  }
  const words = [...seen.keys()].map((w) => ({ w, sorts: conceptsOf(w), of: all.filter((x) => x.words.includes(w)) }));
  const met = new Map();
  /**
   * What a typed word can be: the words of the names it is or nearly is, and the
   * places that hold one of those or one of its kind. Each word of the names is
   * compared once a sentence, not once for every run it stands in.
   */
  const meet = (t, lang) => {
    const key = `${lang} ${t}`;
    if (!met.has(key)) {
      const c = conceptsOf(t, lang);
      const near = new Set(words.filter(({ w }) => nearWord(t, w)).map(({ w }) => w));
      const of = town.has(t) ? all : words.filter(({ w, sorts }) => near.has(w) || (c.length && sorts.some((k) => c.includes(k)))).flatMap((x) => x.of);
      met.set(key, { near, sorts: c, places: new Set(of) });
    }
    return met.get(key);
  };
  return { all, common: (w) => (seen.get(w) || 0) >= COMMON_FROM, town, meet, work: 0 };
}

/** How well a run of typed words names one place: null, or { hits, full }. */
function fits(run, place, { town, common, meet }, lex) {
  const left = [...place.words];
  const sorts = [...place.sorts];
  let hits = 0;
  let tells = false;
  const matched = [];
  for (const [i, t] of run.entries()) {
    const edge = i === 0 || i === run.length - 1;
    let at = left.indexOf(t);
    let near = false;
    const { near: nearly, sorts: c } = meet(t, lex.lang);
    if (at < 0) { at = left.findIndex((w) => nearly.has(w)); near = at >= 0; }
    const exactOrNear = at >= 0;
    if (at < 0 && c.length) at = sorts.findIndex((list) => list.some((x) => c.includes(x)));
    if (at < 0 && town.has(t)) { matched.push(t); if (edge) hits += 0; continue; }
    if (at < 0) { if (JOINERS.has(t) && !edge) continue; return null; }
    if (JOINERS.has(t) && edge) return null;
    const [w] = left.splice(at, 1);
    sorts.splice(at, 1);
    matched.push(w);
    if (JOINERS.has(t)) continue;
    hits += near ? 0.9 : exactOrNear ? 1 : 0.8;
    // "Den Dom" is the cathedral, not Dom Luís I Bridge.
    // The word that tells this place from others: no sort of place, no town, not in half the list, no word of the command itself.
    if (exactOrNear && !CONCEPT.has(w) && !KIND_WORDS_IN[lex.lang]?.[t] && !town.has(w) && !common(w) && w.length > 2 && !lex.knows(t) && !has(t, lex.which)) tells = true;
  }
  const full = place.content.length > 0 && place.content.every((w) => matched.includes(w)) && matched.some((w) => !town.has(w));
  if (!tells && !(full && hits >= (place.content.length > 1 ? 2 : 1) && !(run.length === 1 && lex.knows(run[0])))) return null;
  return { hits, full };
}

/**
 * Every run of words that names a place, with the places it fits best. Read once:
 * after one name is taken out, what is left is the runs that do not touch it.
 * Null when it would take too long: no sentence about one stop comes near MAX_WORK.
 */
function namedRuns(tokens, names, lex) {
  const out = [];
  for (let from = 0; from < tokens.length; from += 1) {
    if (tokens[from][0] === '@' || JOINERS.has(tokens[from])) continue;
    // The places every word so far belongs to; it only gets smaller, and an empty one ends the walk.
    let left = [...names.meet(tokens[from], lex.lang).places];
    let said = 0;
    for (let to = from + 1; to <= Math.min(tokens.length, from + LONGEST_NAME) && left.length; to += 1) {
      const t = tokens[to - 1];
      if (t[0] === '@') break;
      const mine = names.meet(t, lex.lang).places;
      if (JOINERS.has(t)) continue;
      said += names.town.has(t) ? 0 : 1;
      left = left.filter((x) => mine.has(x) && x.words.length >= said);
      const run = tokens.slice(from, to);
      names.work += left.length * run.length;
      if (names.work > MAX_WORK) return null;
      const found = left.map((place) => ({ place, fit: fits(run, place, names, lex) })).filter((x) => x.fit);
      if (!found.length) continue;
      const top = found.reduce((a, b) => (b.fit.hits > a.fit.hits || (b.fit.hits === a.fit.hits && b.fit.full && !a.fit.full) ? b : a)).fit;
      const same = found.filter((x) => x.fit.hits === top.hits && x.fit.full === top.full);
      // "de San Miniato": the saint belongs to the name, though he tells nothing.
      let front = from;
      while (SAINTS.has(tokens[front - 1]) && same.every((x) => x.place.words.includes(tokens[front - 1]))) front -= 1;
      out.push({ from: front, to, size: to - from, ...top, places: same.map((x) => ({ side: x.place.side, p: x.place.p, hides: !top.full && hidesSort(run, x.place.words) })) });
    }
  }
  return out;
}
const betterRun = (a, b) => b.hits - a.hits || Number(b.full) - Number(a.full) || a.size - b.size;

const bySide = (places, side) => places.filter((x) => x.side === side).map((x) => x.p);

/** The places a word for a sort of place can mean: "the castle", "la torre", "the fortress". */
function placesOfWord(word, kind, names, lang) {
  const same = SAME_WORD.get(word) || [word];
  const named = names.all.filter((x) => x.words.some((w) => same.includes(w))).map(({ side, p }) => ({ side, p }));
  const sounds = names.all.filter((x) => x.words.some((w) => conceptsOf(w).includes(kind))).map(({ side, p }) => ({ side, p }));
  const isOne = names.all.filter((x) => isKind(x.p, kind)).map(({ side, p }) => ({ side, p }));
  const side = (s) => {
    const byName = bySide(named, s);
    if (kind.startsWith('name:')) return bySide(sounds, s);
    if (!MAIN.has(word) && !KIND_WORDS_IN[lang]?.[word] && (byName.length || ONLY_BY_NAME.has(word))) return byName;
    if (kind === 'square') return bySide(isOne, s).length ? bySide(isOne, s) : bySide(sounds, s);
    return [...new Set([...bySide(isOne, s), ...bySide(sounds, s)])];
  };
  return { stops: side('s'), pool: side('p') };
}

/** Text to markers: "remove @0", with what each marker can be. */
function mark(text, names, lex) {
  const marks = [];
  const add = (m) => `@${marks.push(m) - 1}`;
  let tokens = wordsOf(foldText(text));
  const runs = namedRuns(tokens, names, lex);
  if (!runs) return null;
  const taken = [];
  for (const run of runs.sort(betterRun)) {
    if (taken.length === 6) break;
    if (taken.some((x) => run.from < x.to && x.from < run.to)) continue;
    taken.push({ ...run, mark: add({ type: 'name', full: run.full, hides: ['s', 'p'].filter((side) => run.places.some((x) => x.side === side && x.hides)), stops: bySide(run.places, 's'), pool: bySide(run.places, 'p') }) });
  }
  tokens = tokens.flatMap((t, i) => { const x = taken.find((r) => i >= r.from && i < r.to); return !x ? [t] : i === x.from ? [x.mark] : []; });
  let s = ` ${tokens.join(' ')} `;
  for (const [kind, re] of KIND_PHRASES) s = s.replace(re, () => add({ type: 'kind', kind, ...placesOfWord('', kind, names) }));
  s = s.trim().split(' ').map((t) => {
    if (t[0] === '@') return t;
    const kind = KIND_WORDS_IN[lex.lang]?.[t] || CONCEPT.get(t);
    // A word this language uses for the command itself ("place", "stop") is no sort of place.
    if (!kind || (lex.knows(t) && !MAIN.has(t) && !KIND_WORDS_IN[lex.lang]?.[t])) return t;
    if (lex.lang === 'fr' && t === 'place' && !names.all.some((x) => isKind(x.p, 'square'))) return t;
    return add({ type: 'kind', kind, ...(PLURAL.has(t) ? { plural: true } : {}), ...(ONLY_BY_NAME.has(t) ? { byName: true } : {}), ...placesOfWord(t, kind, names, lex.lang) });
  }).join(' ');
  // Words nobody knows are a name Viantra does not have, with the sort of place beside them: "the eiffel tower".
  const parts = s.split(' ');
  const known = (t) => t[0] === '@' || /^\d+\p{L}{0,3}$/u.test(t) || lex.knows(t);
  const out = [];
  for (let i = 0; i < parts.length; i += 1) {
    if (known(parts[i])) { out.push(parts[i]); continue; }
    while (i + 1 < parts.length && (!known(parts[i + 1]) || (JOINERS.has(parts[i + 1]) && i + 2 < parts.length && !known(parts[i + 2])))) i += 1;
    const isSort = (t) => t?.[0] === '@' && marks[Number(t.slice(1))].type === 'kind';
    while (out.length && (isSort(out[out.length - 1]) || (JOINERS.has(out[out.length - 1]) && isSort(out[out.length - 2])))) out.pop();
    while (isSort(parts[i + 1])) i += 1;
    out.push(add({ type: 'unknown', stops: [], pool: [] }));
  }
  return { s: out.join(' '), marks };
}

/* ---- the command ---- */

// Articles for one of a kind; the longer ones of `a` ("another", "nog een", "un autre") mean one more or a different one.
const ONE = new Set(wordsOf('a an one een n ein eine einen einem einer ne nen un une una uno algun alguna'));

const refuse = (code, why) => ({ refuse: code, ...(why ? { why } : {}) });
const tidy = (s) => s.replace(/\s+/g, ' ').trim();

function take(s, re) {
  re.lastIndex = 0;
  if (!re.test(s)) return [s, false];
  re.lastIndex = 0;
  return [tidy(s.replace(re, ' ')), true];
}
/** A verb with or without its particle, taken out of the sentence; `once` takes only the first. */
function takeVerb(s, { whole, split }, once = false) {
  for (const re of split) {
    const m = re.exec(s);
    if (m) return [tidy(`${s.slice(0, m.index)} ${m[1]} ${s.slice(m.index + m[0].length)}`), true];
  }
  if (!once) return take(s, whole);
  whole.lastIndex = 0;
  const m = whole.exec(s);
  return m ? [tidy(`${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`), true] : [s, false];
}
const has = (s, re) => { re.lastIndex = 0; return re.test(s); };
const hasVerb = (s, v) => has(s, v.whole) || v.split.some((re) => re.test(s));

/** Which stop an ordinal match means: 1.., 'last' or 'penult'. Groups: ten words, a digit, penult, last. */
function ordinalOf(m) {
  const g = m.slice(1, 14);
  const word = g.slice(0, 10).findIndex(Boolean);
  if (word >= 0) return word + 1;
  if (g[10]) return Number(g[10]);
  return g[11] ? 'penult' : 'last';
}
const nth = (n, count) => (n === 'last' ? count : n === 'penult' ? count - 1 : n);

/**
 * "J'ai supprimé la tour", "quité la torre": done already, not asked for. The
 * accent is what tells it from the command, and folding takes the accent off.
 */
function saidAsDone(text, lex) {
  if (!['fr', 'es', 'it'].includes(lex.lang)) return false;
  return (String(text).normalize('NFC').toLowerCase().match(/[\p{L}]+(?:é|ée|és|ées|ò|ó)(?![\p{L}])/gu) || [])
    .some((w) => [lex.remove, lex.add, lex.move, lex.put, lex.sooner, lex.postpone].some((v) => has(foldText(w), v.whole)) || has(foldText(w), lex.swapVerb));
}

function readIn(lang, text, day, names) {
  const lex = wordsFor(lang);
  const stops = day.stops || [];
  if (/\d{1,2}[:.]\d{2}\b/.test(text)) return refuse('not_possible', 'clock');
  const marked = mark(spellFigures(text, lex), names, lex);
  if (!marked) return refuse('unclear', 'too_much');
  let { s } = marked;
  const { marks } = marked;

  // A question asks, it never edits. Only a request in question form may go on, and only with a verb that can be nothing but an edit.
  s = s.replace(lex.open, '');
  const polite = lex.polite.exec(s);
  if (!polite && (lex.asks.test(s) || (has(s, lex.would) && !has(s, lex.wish)))) return refuse('unclear', 'question');
  if (!polite && /[?\u00BF\uFF1F\u061F]/.test(text)) return refuse('unclear', 'mark');
  if (polite) {
    s = tidy(s.slice(polite[0].length));
    const [rest] = take(s, lex.weak);
    if (rest !== s && ![lex.remove, lex.add, lex.move, lex.sooner, lex.postpone, lex.start, lex.end, lex.put].some((v) => hasVerb(rest, v)) && !has(rest, lex.swapVerb)) return refuse('unclear', 'question');
  }
  if (has(s, lex.askAny)) return refuse('unclear', 'question');
  if (saidAsDone(text, lex)) return refuse('unclear', 'done');

  // "the second stop", "stop 3", "the first museum": which one, before "first" can mean a place in the order.
  const numbered = (n, list) => {
    const i = nth(n, list.length);
    return { type: 'ordinal', stops: i >= 1 && i <= list.length ? [list[i - 1]] : [], pool: [] };
  };
  const intoMark = (m) => `@${marks.push(m) - 1}`;
  let pos = null;
  const dayWords = hasVerb(s, lex.plan) ? 'plan' : has(s, lex.otherDay) ? 'day' : null;
  // Only as a whole sentence: "alle vorherigen" and "all right" hold the same words.
  if (has(s, lex.all) && !marks.some((m) => m.type === 'name')) return refuse(dayWords === 'plan' ? 'needs_plan' : 'not_possible', 'all');

  if (NEXT_BAND.test(s)) return refuse('not_possible', 'other_day');
  // "Take the opera out of the evening": out of the day, or to another part of it?
  if (lex.fromBand.test(s)) return refuse('unclear', 'out_of');
  // Bands go first: "l'après-midi" holds "après", "de la mañana" holds "mañana".
  const at = {};
  for (const [band, re] of lex.bands) {
    let hit;
    [s, hit] = take(s, re);
    if (hit) { if (at.band) return refuse('unclear', 'two_places'); at.band = band; }
  }
  if (hasVerb(s, lex.not)) return refuse('unclear', 'not');
  if (lex.ask.test(s)) return refuse('unclear', 'question');
  if (hasVerb(s, lex.plan)) return refuse('needs_plan');
  if (has(s, lex.otherDay)) return refuse('not_possible', 'other_day');
  // Whatever is said about a day or a trip and is not this day ("a day later", "the end of the trip") is another one.
  if (has(take(s, lex.dayEdges)[0], lex.day)) return refuse('not_possible', 'other_day');
  if (has(s, lex.clock) || has(s, lex.noon) || has(s, lex.hour)) return refuse('not_possible', 'clock');

  const asOrd = lex.asOrdinal.exec(s);
  if (asOrd && marks.length) {
    // "als dritte Station" says where it goes; "als erste" alone is caught below as well, with the same answer.
    s = tidy(`${s.slice(0, asOrd.index)} ${s.slice(asOrd.index + asOrd[0].length)}`);
    pos = ordinalOf(asOrd);
  }
  for (let m = lex.stopNumber.exec(s); m; m = lex.stopNumber.exec(s)) {
    s = tidy(`${s.slice(0, m.index)} ${intoMark(numbered(m[1] ? Number(m[1]) : m.slice(2).findIndex(Boolean) + 2, stops))} ${s.slice(m.index + m[0].length)}`);
  }
  const makes = lex.madeOrdinal.exec(s);
  if (pos == null && makes && hasVerb(s, lex.put)) {
    // "make the castle the last stop"
    pos = ordinalOf(makes.slice(1));
    s = tidy(s.replace(makes[0], `@${makes[1]} `));
  }
  for (let m = lex.ordinalStop.exec(s); m; m = lex.ordinalStop.exec(s)) {
    const rest = s.slice(m.index + m[0].length);
    const next = /^@(\d+)/.exec(rest);
    if (next) {
      const k = marks[Number(next[1])];
      // "first Albertina": a place in the order, not the first of several Albertinas.
      if (k.type !== 'kind') break;
      if (k.plural) return refuse('unclear', 'amount');
      s = tidy(`${s.slice(0, m.index)} ${intoMark(numbered(ordinalOf(m), k.stops))} ${rest.slice(next[0].length)}`);
    } else s = tidy(`${s.slice(0, m.index)} ${intoMark(numbered(ordinalOf(m), stops))} ${rest}`);
  }
  // What is left of figures is no place in the order: "skip 3 stops", "two places" in figures, a price.
  if (A_FIGURE.test(s)) return refuse('unclear', 'amount');

  const whole = s;
  // Articles: "a museum" asks for one, "the museum" means one.
  s = s.replace(lex.a, (m, i, all) => { const n = Number(/@(\d+)/.exec(all.slice(i + m.length))[1]); marks[n].any = true; if (has(m.trim(), lex.moreSet)) marks[n].more = true; if (!ONE.has(m.trim())) marks[n].other = true; return ''; });
  s = tidy(s.replace(lex.the, (m, i, all) => { const n = Number(/@(\d+)/.exec(all.slice(i + m.length))[1]); if (!marks[n].any) marks[n].the = true; return ''; }));

  const inDay = (m) => {
    // "Remove another museum": another than which? The one in the day may be the one to keep.
    if (m.other) return refuse('unclear', 'another');
    if (m.hides?.includes('s')) return refuse('unknown_target', 'another_sort');
    if (m.stops.length > 1) return refuse('unclear', 'two_targets');
    return m.stops.length ? { target: m.stops[0].ref } : refuse('unknown_target');
  };
  const inPool = (m) => {
    if (m.type === 'ordinal') return refuse('not_possible');
    if (m.type === 'unknown') return refuse('no_match');
    if (m.type === 'name') {
      // Named better by a stop of the day than by anything in the town's list: it is there already.
      if (m.stops.length) return refuse('not_possible', 'in_day');
      // "a restaurant" is not the one place with that word in its name.
      if (m.any && !m.full) return refuse('no_match');
      if (m.hides?.includes('p')) return refuse('no_match', 'another_sort');
      return m.pool.length > 1 ? refuse('unclear', 'two_places') : { ref: m.pool[0].ref };
    }
    // "swap the tower for the bridge" with a bridge in the day: that one, or the other one in town? Ask.
    if (!m.any && m.stops.length) return refuse('unclear', 'in_day');
    if (m.the && m.pool.length === 1) return { ref: m.pool[0].ref };
    if (m.the && m.pool.length > 1) return refuse('unclear', 'two_places');
    if (m.byName) return m.pool.length === 1 ? { ref: m.pool[0].ref } : refuse(m.pool.length ? 'unclear' : 'no_match', 'by_name');
    if (!KINDS.has(m.kind) || !(day.pool || []).some((p) => isKind(p, m.kind))) return refuse('no_match');
    return { want: { kind: m.kind } };
  };
  const nothingLeft = (rest, ...lists) => {
    let r = ` ${rest} `;
    for (const re of [...lists, lex.own, lex.filler]) [r] = take(r, re);
    return !tidy(r.replace(/@\d+/g, ' '));
  };

  const vague = has(s, lex.vague);
  if (has(s, lex.which)) return refuse('unknown_target', 'which');
  if (marks.some((m, n) => m.plural && whole.includes(`@${n}`))) return refuse('unclear', 'amount');
  /* swap */
  const instead = lex.insteadAfter.exec(s) || lex.insteadBefore.exec(s);
  const by = !instead && has(s, lex.swapVerb) ? lex.by.exec(s) : null;
  if (instead || by) {
    if (vague || marks.length > 2 + marks.filter((m) => m.type === 'ordinal').length) return refuse('unclear', vague ? 'vague' : 'several');
    const m = instead || by;
    const turned = instead && lex.insteadAfter.exec(s);
    const [out, into] = (turned ? [m[2], m[1]] : [m[1], m[2]]).map((n) => marks[Number(n)]);
    if (at.band || pos != null) return refuse('unclear', 'several');
    const t = inDay(out);
    if (t.refuse) return t;
    const p = inPool(into);
    if (p.refuse) return p;
    const rest = tidy(s.replace(m[0], ' '));
    if (/@\d/.test(rest) || !nothingLeft(rest, lex.swapVerb, lex.put.whole, lex.takes)) return refuse('unclear', 'leftover');
    return { op: { op: 'swap', ...t, ...p } };
  }

  /* where it goes */
  let ref = null;
  const span = lex.between.exec(s);
  if (span) {
    const [a, b] = [marks[Number(span[1])], marks[Number(span[2])]].map(inDay);
    if (a.refuse || b.refuse) return a.refuse ? a : b;
    const i = Number(a.target.slice(1));
    if (Number(b.target.slice(1)) !== i + 1) return refuse('unclear', 'two_places');
    at.after = a.target;
    s = tidy(s.replace(span[0], ' '));
  }
  for (const side of ['before', 'after']) {
    const m = lex[side].exec(s);
    if (!m) continue;
    if (ref || at.after) return refuse('unclear', 'two_places');
    const r = inDay(marks[Number(m[1])]);
    if (r.refuse) return r;
    ref = { side, n: Number(r.target.slice(1)), target: r.target };
    s = tidy(s.replace(m[0], ' '));
  }
  let hit;
  let dir = 0;
  [s, hit] = takeVerb(s, lex.start); if (hit) pos = 1;
  [s, hit] = takeVerb(s, lex.end); if (hit) pos = 'last';
  if (pos == null) { [s, hit] = take(s, lex.last); if (hit) pos = 'last'; }
  if (pos == null) { [s, hit] = take(s, lex.first); if (hit) pos = 1; }
  // "nach vorne" and "earlier"; a move verb of its own ("anticipa", "postpone") says the same.
  [s, hit] = takeVerb(s, lex.sooner); if (hit) dir = -1;
  [s, hit] = takeVerb(s, lex.postpone); if (hit) dir = dir ? NaN : 1;
  const directed = dir !== 0;
  [s, hit] = take(s, lex.earlier); if (hit) dir = dir > 0 ? NaN : -1;
  [s, hit] = take(s, lex.later); if (hit) dir = dir < 0 ? NaN : 1;
  if (Number.isNaN(dir)) return refuse('unclear', 'two_places');

  /* what to do */
  let removes; let adds; let moves; let puts;
  [s, removes] = takeVerb(s, lex.remove, true);
  // "Of the plan", "in deze dag": this day, said in full. Behind "take ... out", and gone before "plan" is read as a verb.
  [s] = take(s, lex.own);
  [s, adds] = takeVerb(s, lex.add);
  [s, moves] = takeVerb(s, lex.move);
  [s, puts] = takeVerb(s, lex.put);
  moves = moves || directed;
  // "Cancel removing the opera", "skip adding a museum": the second word undoes the first.
  if (removes && (adds || moves || hasVerb(s, lex.remove))) return refuse('unclear', 'several');
  if (adds && moves) return refuse('unclear', 'several');

  const targets = [...s.matchAll(/@(\d+)/g)].map((m) => marks[Number(m[1])]);
  const anyVerb = removes || adds || moves || puts;
  const places = [at.band, at.after, ref, pos, dir || null].filter((x) => x != null).length;
  if (!anyVerb && !places && !targets.some((m) => m.any)) return refuse('unclear', 'no_verb');
  if (vague || !targets.length) return refuse('unclear', vague ? 'vague' : anyVerb ? 'no_target' : 'no_verb');
  if (targets.length > 1) return refuse('unclear', 'several');
  if (places > 1 && !(places === 2 && at.band && dir)) return refuse('unclear', 'two_places');
  const more = has(s, lex.moreSet) || targets[0].more;
  const [m] = targets;
  if (!nothingLeft(s, ...(more && !removes ? [lex.moreSet] : []))) return refuse('unclear', 'leftover');
  // "Skip to the opera", "op weg naar de opera": the words are the way there. "Go to" and "weg mit" are verbs of their own.
  const way = lex.toward(marks.indexOf(m)).exec(whole);
  if (way && !lex.verbs.some((v) => ` ${whole.slice(0, way.index + way[0].length)} `.includes(` ${v} `) && v.split(' ').pop() === way[0].split(' ')[0])) return refuse('unclear', 'way');

  if (removes) {
    const t = inDay(m);
    if (t.refuse) return t;
    // "remove the museum in the afternoon": the part of the day says which one, and must agree.
    const band = stops.find((x) => x.ref === t.target)?.band;
    if (places && !(places === 1 && at.band && at.band === band)) return refuse('unclear', 'two_places');
    return { op: { op: 'remove', ...t } };
  }

  const here = m.type !== 'unknown' && m.stops.length > 0;
  const wants = m.type === 'kind' && m.any;
  // "Put X in the morning" moves X when it is in the day and adds it when it is not.
  const adding = adds || (!moves && ((puts && (!here || wants)) || (!anyVerb && wants && more)));
  if (adding) {
    if (dir) return refuse('unclear', 'two_places');
    const p = inPool(m);
    if (p.refuse) return p;
    const place = placeFor(stops.length + 1, null);
    return { op: { op: 'add', ...p, ...(place ? { at: place } : {}) } };
  }
  if (!anyVerb && wants) return refuse('unclear', 'no_verb');
  // Only a name in the pool and no verb ("Albertina in the afternoon"): add it or not? Ask.
  if (!anyVerb && !here && m.pool.length) return refuse(dir ? 'unknown_target' : 'unclear', 'no_verb');
  const t = inDay(m);
  if (t.refuse) return t;
  if (!places) return refuse('unclear', 'no_place');
  const now = Number(t.target.slice(1));
  if (at.band && dir) {
    const order = ['morning', 'afternoon', 'evening'];
    const band = stops[now - 1].band;
    if (band && Math.sign(order.indexOf(at.band) - order.indexOf(band)) !== dir) return refuse('unclear', 'two_places');
    dir = 0;
  }
  // The first stop of the morning cannot go earlier: say so now, not after the traveller has tapped.
  const bands = stops.map((x) => x.band);
  const clocked = bands.every(Boolean);
  if (dir) return clocked && !canMoveStop(bands, now - 1, dir) ? refuse('not_possible', 'edge') : { op: { op: 'move', ...t, dir } };
  if (at.band && at.band === bands[now - 1]) return refuse('not_possible', 'already');
  const place = placeFor(stops.length, now);
  if (place.pos === now || place.after === `s${now - 1}`) return refuse('not_possible', 'already');
  if (place.after === t.target) return refuse('not_possible');
  return { op: { op: 'move', ...t, at: place } };

  /** The `at` of the op. A `pos` counts in the day after the change, so a stop taken from the front shifts it. */
  function placeFor(count, from) {
    if (at.band) return { band: at.band };
    if (at.after) return { after: at.after };
    if (ref?.side === 'after') return { after: ref.target };
    if (ref) return { pos: from != null && from < ref.n ? ref.n - 1 : ref.n };
    if (pos == null) return null;
    return { pos: Math.max(1, nth(pos, count)) };
  }
}

/**
 * One sentence to one op, or a refusal.
 *
 *   day   { stops: [{ ref: 's1', name, kind, band }], pool: [{ ref: 'p1', name, kind }], town, also }
 *         `also` is the town's name in other languages (src/data/town-names)
 *
 * Returns { op } or { refuse: code, why? }. `why` is for logs of a test run, not
 * for a traveller. The traveller's language is tried first; another one only
 * when nothing in the sentence reads as a command there (people type German into
 * an English page), and two languages that read different edits are no answer.
 */
export function parseDayCommand(text, lang, day) {
  const said = String(text ?? '').trim();
  if (!said || !Array.isArray(day?.stops)) return refuse('unclear', 'empty');
  if (wordsOf(foldText(said)).length > MAX_WORDS) return refuse('unclear', 'too_long');
  const own = COMMAND_LANGS.includes(lang) ? lang : 'en';
  const names = namesOf(day);
  const first = readIn(own, said, day, names);
  if (first.op || !['no_verb', 'mark'].includes(first.why)) return first;
  const rest = COMMAND_LANGS.filter((l) => l !== own).map((l) => readIn(l, said, day, names));
  const ops = [...new Map(rest.filter((r) => r.op).map((r) => [JSON.stringify(r.op), r])).values()];
  if (ops.length === 1) return ops[0];
  if (ops.length > 1) return refuse('unclear', 'two_languages');
  return rest.find((r) => r.refuse !== 'unclear') || first;
}

/* ---- the day as the parser and the route see it ---- */

export const DAY_BODY_V = 1;

/**
 * A day of the planner as refs, names and kinds. A place the traveller typed
 * (an index at or past the catalogue's length) keeps its ref, so s3 stays s3,
 * but loses its name: a name typed by hand can be a person's or an address.
 *
 *   order, bands   the day's stop indexes and the part of the day of each
 *   items          the town's list, catalogue first; `catalogueLength` where it ends
 *   pool           indexes that may be added, best first
 */
export function dayView({ n, town, also = [], order, bands = [], items, catalogueLength, pool = [], max = 40 }) {
  const ours = (idx) => Number.isInteger(idx) && idx >= 0 && idx < (catalogueLength ?? 0) && !!items[idx]?.name;
  const place = (ref, idx) => (ours(idx) ? { ref, name: items[idx].name, kind: items[idx].kind || '' } : { ref, name: '', kind: '' });
  return {
    n,
    town,
    ...(also.length ? { also } : {}),
    stops: order.map((idx, i) => ({ ...place(`s${i + 1}`, idx), ...(bands[i] ? { band: bands[i] } : {}) })),
    pool: pool.filter((idx) => ours(idx) && !order.includes(idx)).slice(0, max).map((idx, i) => place(`p${i + 1}`, idx)),
  };
}

/**
 * The body for POST /api/day-op. `scrub` is scrubTrip with the traveller's own
 * names already in it; it has no default, so nobody can send a sentence without.
 */
export function dayOpBody({ text, lang, day, baseTouchedAt = null, scrub }) {
  const place = ({ ref, name, kind, band }) => ({ ref, name, kind, ...(band ? { band } : {}) });
  return {
    v: DAY_BODY_V,
    lang,
    text: scrub(String(text)).text.slice(0, 200),
    ...(Number.isFinite(baseTouchedAt) ? { baseTouchedAt } : {}),
    day: { n: day.n, town: day.town, ...(day.also?.length ? { also: day.also } : {}), stops: day.stops.map(place), pool: day.pool.map(place) },
  };
}
