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
const MAX_WORDS = 40;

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
  const plain = (w) => w.replace(/([aou])e/g, '$1');
  if (a.length < FUZZY_FROM || b.length < FUZZY_FROM - 1) return false;
  if (plain(a) === plain(b)) return true;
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
    a: 'a|an|another|one more|some|an extra|one', the: 'the|this|that|my|our|your',
    more: 'another|one more|extra|also|too|as well',
    remove: 'remove|removing|delete|deleting|drop|dropping|skip|skipping|cut|cutting|cancel|erase|scrap|omit|ditch|lose|scratch|forget about|forget|can go|should go|has to go|is out|leave out|take out|take off|take away|get rid of|cut out|cross off|throw out|kick out|take~out|take~off|take~away|leave~out|leave~off|cut~out|cross~off|throw~out|kick~out',
    add: 'add|adding|include|including|insert|squeeze in|fit in|put in|throw in|squeeze~in|fit~in|throw~in',
    put: 'put|place|do|doing|visit|visiting|see|go to|set|make|schedule|plan|have',
    move: 'move|moving|shift|push|bring|reschedule|change|switch', sooner: 'bring~forward|move~forward|move~up|advance|bring forward', postpone: 'postpone|delay|push back|push~back|move~back|move~down',
    swap: 'replace|replacing|swap|swapping|switch|exchange|change|trade|substitute', by: 'with|for|by|to', takes: 'take', instead: 'instead of|rather than|in place of|in stead of',
    before: 'right before|just before|before|ahead of', after: 'right after|just after|straight after|after|behind|following', between: 'between', and: 'and',
    earlier: 'a bit earlier|earlier|sooner', later: 'a bit later|later|later on',
    first: 'first thing|first of all|first|to the start|at the start|to the beginning|at the beginning|to the top|to the front|at the front|in the beginning',
    last: 'last thing|last|to the end|at the end|at the very end|to the very end|in the end|to the back|at the back|to the bottom', asThe: 'as the|as|to the|in|to|the',
    start: 'start with|begin with|start off with|starting with|start at|begin at', end: 'end with|finish with|end at|finish at|ending with|close with|end on',
    ordLast: 'last|final', ordPenult: 'second to last|second last|penultimate|last but one|next to last', stop: 'stop|stops|place|one|sight|visit|activity|item|spot|position|number',
    morning: 'morning', afternoon: 'afternoon|after lunch|midday|noon', evening: 'evening|tonight|night|after dinner', bandPrep: 'in the|to the|into the|for the|during the|until the|till the|on the|at|this|the|for|in|to|by|of the',
    filler: 'please|pls|can|could|would|will|you|we|i|id|d|ll|want|like|wanna|to|lets|let|us|me|now|then|so|just|maybe|rather|today|day|the day|plan|list|route|itinerary|trip|schedule|from|in|on|at|of|for|into|go|going|take|taking|visit|see|do|get|hey|hi|ok|okay|thanks|thank|a bit|still|again|and|nice|beautiful|good|great|famous|small|big|old|it s|better',
    not: 'don t|dont|do not|not|never|keep|keeping|leave~in|without|no|no more|won t|unless|if|undo',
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
    remove: 'weg met|weg|schrappen we|van de lijst|verwijder|verwijderen|schrap|schrappen|wis|wissen|skip|skippen|overslaan|weghalen|weglaten|weg laten|weg halen|annuleer|annuleren|eruit halen|eruit|mag weg|mag eruit|kan weg|kan eruit|moet weg|moet eruit|haal~weg|haal~eruit|haal~eraf|haal~uit|laat~weg|laat~vallen|laat~eruit|laat~schieten|sla~over|slaan~over|halen~weg|halen~eruit|laten~weg|laten~vallen|haal~van de lijst|haal~van het programma|haal~uit het programma|gooi~eruit|gooi~weg|neem~weg|neem~eruit|doe~weg|doe~eruit|streep~door|streep~weg|laten vallen',
    add: 'voegen~toe|voeg~toe|voeg~bij|voeg~in|voeg|toevoegen|zet~erbij|zet~bij|doe~erbij|doe~bij|neem~op|neem~mee|neem~erbij|plan~in|inplannen|inplan|invoegen|stop~bij|erbij doen|erbij zetten|prop~in|plak~erbij',
    put: 'zet|zetten|doe|doen|leg|plaats|plan|plannen|bezoek|bezoeken|ga naar|maak|maken',
    move: 'verplaats|verplaatsen|verschuif|verschuiven|verzet|verzetten|schuif|schuiven|verleg|verander', sooner: 'vervroeg|vervroegen|haal~naar voren', postpone: 'stel~uit|uitstellen|schuif~op',
    swap: 'vervang|vervangen|ruil|ruilen|omruilen|wissel|wisselen|omwisselen|verwissel|verwisselen|verander|veranderen|verruil|inruilen', by: 'door|voor|met|tegen|in|om voor|in voor|om met|om tegen|naar', takes: 'neem|nemen', instead: 'in plaats van|in de plaats van|ipv',
    before: 'vlak voor|net voor|voor', after: 'vlak na|net na|direct na|meteen na|na|achter', between: 'tussen', and: 'en',
    earlier: 'wat eerder|iets eerder|eerder|vroeger|wat vroeger|iets vroeger|naar voren|vooruit', later: 'wat later|iets later|later|naar achteren|naar achter',
    first: 'als eerste|eerst|als eerst|vooraan|aan het begin|naar het begin|in het begin|bij het begin|helemaal vooraan', last: 'als laatste|als laatst|als allerlaatste|laatst|achteraan|aan het einde?|naar het einde?|op het einde?|op het laatst|tot het laatst|helemaal achteraan', asThe: 'als|op|tot|de',
    start: 'begin met|start met|beginnen met|begin bij|starten met|begin in', end: 'eindig met|eindigen met|sluit~af met|sluit af met|eindig bij|eindig in|afsluiten met',
    ordLast: 'laatste|allerlaatste', ordPenult: 'voorlaatste|een na laatste|op een na laatste|op 1 na laatste', stop: 'stop|stops|plek|plaats|bezoek|halte|activiteit|bezienswaardigheid|ding|punt|tussenstop|onderdeel|nummer|nr|adres',
    morning: 's ochtends|s morgens|ochtend|voormiddag|in de morgen|naar de morgen|voor de middag', afternoon: 's middags|middag|namiddag|na de lunch|na de middag', evening: 's avonds|avond|vanavond|na het eten|na het avondeten', bandPrep: 'in de|naar de|op de|voor de|tijdens de|tot de|de|in|naar|voor|op',
    filler: 'er|eens|even|maar|graag|alsjeblieft|alstublieft|aub|svp|kun|kan|kunt|kunnen|zou|willen|wil|je|jij|u|we|wij|ik|mag|ook|nog|wat|een beetje|op|in|aan|naar|van|uit|bij|vandaag|dag|dagplan|plan|planning|programma|lijst|route|reis|dan|toch|liever|gaan|ga|bezoeken|doen|dus|nu|en|leuk|leuke|mooi|mooie|bekend|bekende|klein|kleine|groot|grote|oud|oude|hoi|dank|bedankt|te|om|beter|laten|laat',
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
    start: 'beginne mit|beginn mit|beginnen mit|starte mit|start mit|starten mit|fang~an mit|fang mit|fange mit|beginne bei|beginne in|beginne am', end: 'ende mit|beende mit|schliesse mit|schliess~ab mit|aufhoren mit|hor mit|beende den tag mit',
    ordLast: 'letzte[nrsm]?', ordPenult: 'vorletzte[nrsm]?|zweitletzte[nrsm]?', stop: 'stopp|stopps|stop|stops|station|stationen|halt|ort|punkt|programmpunkt|besuch|sehenswurdigkeit|aktivitat|ziel|stelle|nummer|nr|platz',
    morning: 'vormittag|vormittags|am morgen|auf den morgen|in den morgen|zum morgen|morgens|fruhmorgens|in der fruh|vor dem mittagessen|vor dem mittag|am fruhen morgen', afternoon: 'nachmittag|nachmittags|mittags|mittag|nach dem mittagessen|nach dem essen', evening: 'abend|abends|heute abend|nachts|nach dem abendessen', bandPrep: 'am|auf den|in den|zum|fur den|bis zum|in die|auf|gegen|den|im|an den',
    filler: 'bitte|kannst|konntest|konnen|konnten|kann|konnte|soll|sollen|will|wollen|wurde|wurden|mochte|mochten|moechte|du|sie|wir|ich|uns|mir|gern|gerne|lieber|mal|doch|noch|auch|dann|jetzt|heute|tag|tagesplan|plan|programm|liste|route|reise|tages|also|vom|von|aus|im|in|ins|am|zu|zum|zur|auf|an|es|gehen|geh|hin|statt|einfach|ein bisschen|bisschen|ein wenig|etwas|und|schon|schone|schones|schonen|bekannte|bekannten|kleine|kleinen|kleines|grosse|grossen|alte|alten|altes|danke|hallo|besser|im programm|haben|um',
    not: 'nicht|kein|keine|keinen|nie|niemals|behalte|behalten|behalt|ohne|ausser|wenn|falls|ruckgangig', ask: 'soll ich|sollen wir|sollte ich|warum|wann|wie|was|ist|sind|war|hat|haben wir|wo|wer|welche|welcher|welches|wieviel',
    vague: 'irgendwas|irgendetwas|irgendwo|etwas anderes|etwas schones|was schones|was anderes|was nettes|etwas nettes|etwas ruhiges|schones|nettes|sachen|dinge|uberrasch|ihn',
    all: 'alles|alle|beide|beiden|jeden|jede|leere|leeren|ersten zwei|ersten beiden|ersten drei|letzten zwei|letzten beiden|den rest|ubrigen',
    plan: 'neu|neuen plan|von vorn|von vorne|von null|nochmal|noch einmal|ganzen tag|ganze tag|kompletten tag|kurzer|kurzeren|kurzere|kurzen|verkurze|verkurzen|langer|langeren|weniger voll|weniger stressig|entspannter|entspannteren|ruhiger|ruhigeren|voller|regnet|regen|regnen|drinnen|draussen|optimiere|optimieren|reihenfolge|beste route|sortiere|umplanen|plane~um',
    otherDay: 'morgen|ubermorgen|uebermorgen|gestern|nachsten tag|nachster tag|anderen tag|andern tag|vorherigen tag|tag \\d+|(?:mon|diens|donners|frei|sams|sonn)tags?|mittwochs?|sonnabend|(?:ersten|zweiten|dritten|vierten|letzten) tag|\\d+ tag',
    clock: '\\d+ ?(?:uhr|h)|uhr|stunden?|minuten|halb \\w+|viertel \\w+',
  },
  fr: {
    a: 'un|une|encore un|encore une|un autre|une autre|des|un petit|une petite', the: 'le|la|les|l|ce|cet|cette|mon|ma|notre|nos',
    more: 'encore un|encore une|encore|aussi|en plus|un autre|une autre|egalement',
    remove: 'enlevons|supprimons|sautons|retirons|supprime|supprimer|supprimez|enleve|enlever|enlevez|retire|retirer|retirez|efface|effacer|saute|sauter|sautez|annule|annuler|oublie|laisse tomber|laisser tomber|vire|virer|ote|oter|raye|barre|laisse~de cote|zappe|passe a la trappe',
    add: 'ajoutons|ajoute|ajouter|ajoutez|rajoute|rajouter|rajoutez|insere|inserer|inclus|inclure|incluez|integre|prevois|prevoir', put: 'mettons|mets|mettre|mettez|met|place|placer|placez|fais|faire|visite|visiter|va a|va au|va voir|planifie|pose|programme|programmer',
    move: 'deplacons|decalons|deplace|deplacer|deplacez|decale|decaler|decalez|passe|passer|passez|bouge|bouger|change|glisse|remets', sooner: 'avance|avancer|avancez', postpone: 'recule|reculer|retarde|retarder|repousse|repousser|reporte|reporter',
    swap: 'remplacons|remplace|remplacer|remplacez|echange|echanger|echangez|change|changer|troque|substitue', by: 'par|contre|avec|pour', takes: 'prends|prendre|prenons', instead: 'au lieu|a la place|au lieu de|au lieu du|au lieu des|au lieu d|a la place de|a la place du|a la place des|a la place d|plutot que|a defaut de',
    before: 'juste avant|avant', after: 'juste apres|apres|derriere|a la suite de|a la suite du', between: 'entre', and: 'et',
    earlier: 'un peu plus tot|plus tot|avant', later: 'un peu plus tard|plus tard|apres',
    first: 'en premier lieu|en premier|en premiere|d abord|au debut|au tout debut|en tete|pour commencer|en debut', last: 'en dernier lieu|en dernier|en derniere|a la fin|a la toute fin|pour la fin|pour finir|en fin|a la fin fin', asThe: 'comme|en|le|la',
    start: 'commence par|commencer par|commencez par|commencons par|debute par|debuter par|demarre par|commence avec', end: 'finis par|finir par|finis avec|finir avec|termine par|terminer par|terminez par|termine avec|terminer avec|finissons par',
    ordLast: 'derniere?|tout dernier', ordPenult: 'avant derniere?|penultieme', stop: 'arret|arrets|etape|etapes|lieu|endroit|visite|activite|stop|point|halte|numero|position|place',
    morning: 'matin|matinee|avant le dejeuner|avant midi|avant le repas de midi', afternoon: 'apres midi|apres le dejeuner|midi', evening: 'soir|soiree|ce soir|nuit|apres le diner', bandPrep: 'dans la|dans l|dans le|en fin d|en|au|a l|a la|pour le|pour la|pour l|le|la|l|cet|ce|cette|vers le|vers|du|de l',
    filler: 's il te plait|s il vous plait|stp|svp|peux|pouvez|pourrais|pourriez|peut|tu|vous|on|je|j|nous|veux|voudrais|voudrait|aimerais|aimerions|voulons|veut|me|moi|le jour|jour|journee|aujourd hui|programme|plan|liste|itineraire|voyage|de|du|des|d|dans|a|au|aux|y|sur|plutot|bien|donc|alors|puis|maintenant|aussi|un peu|et|joli|jolie|beau|belle|petit|petite|grand|grande|vieux|vieille|celebre|merci|bonjour|salut|mieux|la journee|voir|aller|faire|en|qu|que|il faudrait|il faut|peu',
    not: 'ne|n|pas|jamais|garde|garder|gardez|sans|sauf|si|aucun|aucune|annule la suppression', ask: 'dois je|devrais je|devrait on|faut il|pourquoi|quand|comment|est ce|est|sont|qu est ce|ou|qui|quel|quelle|quels|quelles|combien|quoi',
    vague: 'quelque chose|autre chose|quelque part|un truc|truc|trucs|choses|surprends|surprise|ca|cela|n importe',
    all: 'tout|tous|toutes|les deux|chaque|vide|vider|deux premiers|deux premieres|trois premiers|deux derniers|deux dernieres|le reste|les autres',
    plan: 'a zero|de zero|refais|refaire|recommence|recommencer|replanifie|replanifier|reorganise|reorganiser|toute la journee|journee entiere|jour entier|nouveau plan|nouvelle journee|nouveau programme|plus court|plus courte|plus long|plus longue|raccourcis|raccourcir|rallonge|allonge|moins charge|moins chargee|plus calme|plus tranquille|plus leger|plus legere|allege|alleger|pluie|pleut|pleuvoir|pleuvra|interieur|exterieur|optimise|optimiser|ordre|meilleur itineraire',
    otherDay: 'demain|apres demain|hier|jour suivant|lendemain|veille|autre jour|jour d apres|jour \\d+|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|(?:premier|deuxieme|troisieme|quatrieme|dernier) jour',
    clock: '\\d+ ?(?:h|heures?)|heures?|minutes?|\\d+ h \\d+',
  },
  es: {
    a: 'un|una|otro|otra|algun|alguna|unos|unas|uno|un poco de', the: 'el|la|los|las|lo|ese|esa|este|esta|mi|nuestro|nuestra',
    more: 'otro|otra|tambien|ademas|uno mas|una mas',
    remove: 'fuera|quitemos|quitamos|saltamos|saltemos|saltarme|saltarse|saltate|eliminemos|quitarme|quita|quitar|quite|quitad|elimina|eliminar|elimine|borra|borrar|borre|salta|saltar|saltate|saltarnos|suprime|suprimir|cancela|cancelar|omite|omitir|descarta|descartar|saca|sacar|tacha|deja~fuera|deja fuera|olvidate de|olvida',
    add: 'anadamos|agreguemos|incluyamos|anade|anadir|anada|anadid|agrega|agregar|agregue|incluye|incluir|incluya|suma|sumar|mete|meter|inserta|insertar|incorpora', put: 'pongamos|pon|poner|ponga|ponme|pone|coloca|colocar|haz|hacer|visita|visitar|ve a|ve al|vamos a|planea|programa|deja|dejar',
    move: 'movamos|pasemos|mueve|mover|mueva|pasa|pasar|pase|cambia|cambiar|traslada|trasladar|desplaza|lleva|llevar', sooner: 'adelanta|adelantar|adelante', postpone: 'retrasa|retrasar|atrasa|atrasar|aplaza|aplazar|pospon|posponer|pospone',
    swap: 'cambiemos|sustituyamos|reemplaza|reemplazar|reemplace|remplaza|sustituye|sustituir|sustituya|cambia|cambiar|cambie|intercambia|intercambiar|canjea', by: 'por|con', takes: 'toma|tomar|coge', instead: 'en vez|en lugar|en vez de|en vez del|en lugar de|en lugar del|antes que',
    before: 'antes|justo antes de|justo antes del|antes de|antes del', after: 'despues|justo despues de|justo despues del|despues de|despues del|tras|detras de|detras del|a continuacion de', between: 'entre', and: 'y|e',
    earlier: 'un poco mas temprano|un poco antes|mas temprano|mas pronto|antes', later: 'un poco mas tarde|un poco despues|mas tarde|despues|mas adelante',
    first: 'al principio|al inicio|al comienzo|en primer lugar|primero|de primero|de primera|el primero|la primera|lo primero|para empezar|a primera hora', last: 'al final|al final del todo|para el final|por ultimo|de ultimo|de ultima|en ultimo lugar|ultimo|ultima|el ultimo|la ultima|lo ultimo|para terminar|a ultima hora', asThe: 'como|en|a|de|la|el|a la|al',
    start: 'empieza con|empieza por|empezar con|empezar por|comienza con|comienza por|comenzar con|comenzar por|empecemos con|empecemos por|empieza en', end: 'termina con|terminar con|acaba con|acabar con|terminemos con|acaba en|termina en|finaliza con',
    ordLast: 'ultim[oa]', ordPenult: 'penultim[oa]|antepenultim[oa] no', stop: 'parada|paradas|sitio|lugar|visita|actividad|stop|punto|numero|posicion',
    morning: 'por la manana|a la manana|en la manana|para la manana|de la manana|la manana|antes de comer|antes del almuerzo|antes de la comida', afternoon: 'tarde|mediodia|despues de comer|despues del almuerzo|despues de la comida', evening: 'noche|esta noche|despues de cenar|despues de la cena', bandPrep: 'por la|a la|en la|para la|de la|al|a|la|hasta la|durante la',
    filler: 'por favor|porfa|puedes|podrias|puede|podria|podemos|podriamos|quiero|queremos|quisiera|quisieramos|me|nos|te|tu|yo|gustaria|vamos|ir|ver|hoy|dia|jornada|del dia|plan|programa|lista|ruta|itinerario|viaje|de|del|en|a|al|mejor|prefiero|preferimos|tambien|un poco|ahora|luego|entonces|pues|y|bonito|bonita|bonitos|famoso|famosa|pequeno|pequena|grande|gran|antiguo|antigua|gracias|hola|que|ya',
    not: 'no|nunca|conserva|conservar|manten|mantener|sin|salvo|si|ningun|ninguna|deshacer|deshaz', ask: 'debo|deberia|deberiamos|por que|cuando|como|es|son|esta|estan|donde|quien|cual|cuales|cuanto|cuantos|que hay|que hago|hay',
    vague: 'algo|alguna cosa|otra cosa|cosa|cosas|algun sitio|algun lugar|sorprendeme|eso|esto|lo que sea',
    all: 'todo|todos|todas|ambos|ambas|cada|vacia|vaciar|dos primer[oa]s|primer[oa]s dos|tres primer[oa]s|dos ultim[oa]s|ultim[oa]s dos|el resto|los demas|las demas',
    plan: 'desde cero|de cero|de nuevo|otra vez|replanifica|replanificar|replanea|reprograma|rehaz|rehacer|reorganiza|reorganizar|todo el dia|dia entero|dia completo|nuevo plan|nuevo dia|mas corto|mas corta|mas largo|mas larga|acorta|acortar|alarga|menos cargado|menos lleno|mas tranquilo|mas tranquila|mas relajado|mas relajada|lluvia|llueve|llover|llovera|interior|interiores|exterior|exteriores|aire libre|optimiza|optimizar|orden|mejor ruta',
    otherDay: 'manana|pasado manana|ayer|dia siguiente|otro dia|dia anterior|dia \\d+|lunes|martes|miercoles|jueves|viernes|sabado|domingo|(?:primer|segundo|tercer|cuarto|ultimo) dia',
    clock: '(?:a )?las \\d+|horas?|minutos?|\\d+ ?h',
  },
  it: {
    a: 'un|uno|una|un altro|un altra|ancora un|ancora una|qualche|dei|delle', the: 'il|lo|la|i|gli|le|l|quel|quella|questo|questa|quello|mio|nostro|nostra',
    more: 'un altro|un altra|ancora un|ancora una|ancora|anche|inoltre',
    remove: 'via|eliminiamo|rimuoviamo|leviamo|cancelliamo|togli|togliere|tolga|togliamo|rimuovi|rimuovere|rimuova|elimina|eliminare|elimini|cancella|cancellare|salta|saltare|saltiamo|leva|levare|escludi|escludere|ometti|taglia|lascia perdere|lascia~fuori|lascia fuori|lascia stare',
    add: 'aggiungi|aggiungere|aggiunga|aggiungiamo|inserisci|inserire|inserisca|includi|includere|infila|aggiungici', put: 'metti|mettere|metta|mettiamo|fai|fare|visita|visitare|vai a|vai al|vai alla|colloca|pianifica|programma|poni|lascia',
    move: 'sposta|spostare|sposti|spostiamo|muovi|muovere|porta|portare|cambia|passa', sooner: 'anticipa|anticipare', postpone: 'posticipa|posticipare|rimanda|rimandare|rinvia|ritarda|posponi',
    swap: 'sostituisci|sostituire|sostituisca|scambia|scambiare|cambia|cambiare|rimpiazza|rimpiazzare', by: 'con|per', takes: 'prendi|prendere', instead: 'invece|al posto|invece di|invece del|invece della|invece dello|invece dell|invece dei|al posto di|al posto del|al posto della|al posto dello|al posto dell|anziche|piuttosto che',
    before: 'prima|subito prima di|subito prima del|subito prima della|prima di|prima del|prima della|prima dello|prima dell|prima dei|prima delle|prima degli', after: 'subito dopo|dopo di|dopo il|dopo la|dopo lo|dopo l|dopo le|dopo i|dopo gli|dopo|dietro', between: 'tra|fra', and: 'e|ed',
    earlier: 'un po prima|piu presto|un po piu presto|prima', later: 'un po dopo|piu tardi|un po piu tardi|dopo|piu avanti',
    first: 'per primo|per prima|all inizio|all inizio della giornata|come prima cosa|come primo|come prima|in apertura|innanzitutto|a inizio giornata|al primo posto', last: 'per ultimo|per ultima|alla fine|in fondo|come ultima cosa|come ultimo|come ultima|a fine giornata|infine|in chiusura|a fine giro|all ultimo posto', asThe: 'come|per|la|il|alla|al',
    start: 'comincia con|cominciare con|cominciamo con|inizia con|iniziare con|iniziamo con|comincia da|inizia da|comincia dal|comincia dalla|inizia dal|inizia dalla|parti con|parti da|parti dal|parti dalla', end: 'finisci con|finire con|finiamo con|termina con|terminare con|concludi con|concludere con|chiudi con',
    ordLast: 'ultim[oa]', ordPenult: 'penultim[oa]', stop: 'tappa|tappe|fermata|luogo|posto|visita|attivita|stop|punto|numero|posizione',
    morning: 'mattina|mattino|mattinata|prima di pranzo', afternoon: 'pomeriggio|dopo pranzo|mezzogiorno', evening: 'sera|serata|stasera|notte|dopo cena', bandPrep: 'nel|nella|al|alla|di|in|la|il|per la|per il|verso la|verso il|della|del|durante la|durante il',
    filler: 'per favore|per piacere|puoi|potresti|puo|potrebbe|possiamo|vorrei|vorremmo|voglio|vogliamo|mi|ci|ti|tu|noi|io|piacerebbe|andiamo|andare|vedere|oggi|giorno|giornata|della giornata|del giorno|piano|lista|percorso|itinerario|viaggio|di|del|della|dal|dalla|dai|da|in|nel|nella|al|alla|allo|all|a|meglio|preferisco|preferirei|preferiamo|anche|un po|po|adesso|ora|poi|quindi|e|bel|bella|bello|famoso|famosa|piccolo|piccola|grande|antico|antica|vecchio|vecchia|grazie|ciao|pure|che',
    not: 'non|mai|tieni|tenere|mantieni|mantenere|conserva|senza|tranne|se|nessun|nessuna|annulla', ask: 'devo|dovrei|dovremmo|perche|quando|come|e aperto|sono|dove|chi|quale|quali|quanto|quanti|cosa|che cosa',
    vague: 'qualcosa|qualcos altro|qualche cosa|altro|cose|da qualche parte|sorprendimi|quello|questo|quella cosa',
    all: 'tutto|tutti|tutte|entrambi|entrambe|ogni|svuota|svuotare|prim[ei] due|due prim[ei]|prim[ei] tre|ultim[ei] due|due ultim[ei]|il resto|gli altri|le altre',
    plan: 'da zero|da capo|di nuovo|un altra volta|ripianifica|ripianificare|riprogramma|riprogrammare|rifai|rifare|riorganizza|riorganizzare|tutta la giornata|tutto il giorno|intera giornata|giornata intera|nuovo piano|nuova giornata|piu corta|piu corto|piu breve|piu lunga|piu lungo|accorcia|accorciare|allunga|meno piena|meno pieno|meno intensa|piu tranquilla|piu rilassata|piu leggera|alleggerisci|pioggia|piove|piovere|piovera|al chiuso|al coperto|all aperto|ottimizza|ottimizzare|ordine|percorso migliore',
    otherDay: 'domani|dopodomani|ieri|giorno dopo|giorno successivo|giorno prima|altro giorno|giorno \\d+|lunedi|martedi|mercoledi|giovedi|venerdi|sabato|domenica|(?:primo|secondo|terzo|quarto|ultimo) giorno',
    clock: '(?:alle|le) \\d+|ore|ora|minuti|\\d+ ore',
  },
};

const B = '(?<![\\p{L}\\p{N}@])';
const E = '(?![\\p{L}\\p{N}])';
const M = '@(\\d+)';
const byLength = (list) => [...list].sort((x, y) => y.length - x.length);
const anyOf = (list) => `(?:${byLength(list).join('|')})`;
const none = /(?!)/gu;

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
  const digits = '(\\d{1,2}) ?(?:st|nd|rd|th|e|de|ste|er|ere|eme|a|o)?';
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
    ordinalStop: new RegExp(`${B}${ordinal}(?: ${stop}${E}| (?=@))`, 'u'), ordinalBare: new RegExp(`${B}${ordinal}${E}`, 'u'),
    stopNumber: new RegExp(`${B}${stop}(?: (?:number|nummer|nr|numero|no))? (?:(\\d{1,2})|${CARDINALS[lang].map((x) => `(${x})`).join('|')})${E}`, 'u'), stopWord: rx(lists.stop),
    bands: [['morning', band('morning')], ['afternoon', band('afternoon')], ['evening', band('evening')]],
    filler: rx(lists.filler), and: rx(lists.and), not: verb(lists.not), ask: new RegExp(`^${anyOf(lists.ask)}${E}`, 'u'), vague: rx(lists.vague), all: rx(lists.all),
    plan: verb(lists.plan), otherDay: rx(lists.otherDay), clock: rx(lists.clock),
    knows: (t) => lexicon.has(t) || wild.some((r) => r.test(t)),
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
    .map((x) => ({ ...x, words: wordsOf(foldText(x.p.name)) }));
  const seen = new Map();
  for (const x of all) for (const w of new Set(x.words)) seen.set(w, (seen.get(w) || 0) + 1);
  const town = new Set([day.town, ...(day.also || [])].flatMap((n) => wordsOf(foldText(n))));
  for (const x of all) x.content = x.words.filter((w) => !JOINERS.has(w) && !town.has(w));
  const met = new Map();
  /** The places a typed word can belong to. Kept per word: without it a long sentence costs a tenth of a second. */
  const having = (t, lang) => {
    const key = `${lang} ${t}`;
    if (!met.has(key)) {
      const c = conceptsOf(t, lang);
      met.set(key, new Set(town.has(t) ? all : all.filter((x) => x.words.some((w) => nearWord(t, w) || (c.length && conceptsOf(w).some((k) => c.includes(k)))))));
    }
    return met.get(key);
  };
  return { all, common: (w) => (seen.get(w) || 0) >= COMMON_FROM, town, having };
}

/** How well a run of typed words names one place: null, or { hits, full }. */
function fits(run, place, { town, common }, lex) {
  const left = [...place.words];
  let hits = 0;
  let tells = false;
  const matched = [];
  for (const [i, t] of run.entries()) {
    const edge = i === 0 || i === run.length - 1;
    let at = left.indexOf(t);
    let near = false;
    if (at < 0) { at = left.findIndex((w) => nearWord(t, w)); near = at >= 0; }
    const exactOrNear = at >= 0;
    if (at < 0) { const c = conceptsOf(t, lex.lang); if (c.length) at = left.findIndex((w) => conceptsOf(w).some((x) => c.includes(x))); }
    if (at < 0 && town.has(t)) { matched.push(t); if (edge) hits += 0; continue; }
    if (at < 0) { if (JOINERS.has(t) && !edge) continue; return null; }
    if (JOINERS.has(t) && edge) return null;
    const [w] = left.splice(at, 1);
    matched.push(w);
    if (JOINERS.has(t)) continue;
    hits += near ? 0.9 : exactOrNear ? 1 : 0.8;
    // "Den Dom" is the cathedral, not Dom Luís I Bridge.
    // The word that tells this place from others: no sort of place, no town, not in half the list, no word of the command itself.
    if (exactOrNear && !CONCEPT.has(w) && !KIND_WORDS_IN[lex.lang]?.[t] && !town.has(w) && !common(w) && w.length > 2 && !lex.knows(t)) tells = true;
  }
  const full = place.content.length > 0 && place.content.every((w) => matched.includes(w)) && matched.some((w) => !town.has(w));
  if (!tells && !(full && hits >= (place.content.length > 1 ? 2 : 1) && !(run.length === 1 && lex.knows(run[0])))) return null;
  return { hits, full };
}

/** The best run of words that names a place, or null. */
function bestName(tokens, names, lex) {
  let best = null;
  for (let from = 0; from < tokens.length; from += 1) {
    if (tokens[from][0] === '@' || JOINERS.has(tokens[from])) continue;
    const start = names.having(tokens[from], lex.lang);
    if (!start.size) continue;
    for (let to = Math.min(tokens.length, from + LONGEST_NAME); to > from; to -= 1) {
      const run = tokens.slice(from, to);
      if (run.some((t) => t[0] === '@')) continue;
      const end = names.having(run[run.length - 1], lex.lang);
      const found = [...start].filter((x) => end.has(x)).map((place) => ({ place, fit: fits(run, place, names, lex) })).filter((x) => x.fit);
      if (!found.length) continue;
      const top = found.reduce((a, b) => (b.fit.hits > a.fit.hits || (b.fit.hits === a.fit.hits && b.fit.full && !a.fit.full) ? b : a)).fit;
      const same = found.filter((x) => x.fit.hits === top.hits && x.fit.full === top.full);
      const better = !best || top.hits > best.hits || (top.hits === best.hits && ((top.full && !best.full) || (top.full === best.full && to - from < best.to - best.from)));
      // "de San Miniato": the saint belongs to the name, though he tells nothing.
      let front = from;
      while (better && SAINTS.has(tokens[front - 1]) && same.every((x) => x.place.words.includes(tokens[front - 1]))) front -= 1;
      if (better) best = { from: front, to, ...top, places: same.map((x) => ({ side: x.place.side, p: x.place.p })) };
    }
  }
  return best;
}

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
    if (!MAIN.has(word) && !KIND_WORDS_IN[lang]?.[word] && byName.length) return byName;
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
  for (let best = bestName(tokens, names, lex); best && marks.length < 6; best = bestName(tokens, names, lex)) {
    const m = { type: 'name', full: best.full, stops: bySide(best.places, 's'), pool: bySide(best.places, 'p') };
    tokens = [...tokens.slice(0, best.from), add(m), ...tokens.slice(best.to)];
  }
  let s = ` ${tokens.join(' ')} `;
  for (const [kind, re] of KIND_PHRASES) s = s.replace(re, () => add({ type: 'kind', kind, ...placesOfWord('', kind, names) }));
  s = s.trim().split(' ').map((t) => {
    if (t[0] === '@') return t;
    const kind = KIND_WORDS_IN[lex.lang]?.[t] || CONCEPT.get(t);
    // A word this language uses for the command itself ("place", "stop") is no sort of place.
    if (!kind || (lex.knows(t) && !MAIN.has(t) && !KIND_WORDS_IN[lex.lang]?.[t])) return t;
    if (lex.lang === 'fr' && t === 'place' && !names.all.some((x) => isKind(x.p, 'square'))) return t;
    return add({ type: 'kind', kind, ...placesOfWord(t, kind, names, lex.lang) });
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

const refuse = (code, why) => ({ refuse: code, ...(why ? { why } : {}) });
const tidy = (s) => s.replace(/\s+/g, ' ').trim();

function take(s, re) {
  re.lastIndex = 0;
  if (!re.test(s)) return [s, false];
  re.lastIndex = 0;
  return [tidy(s.replace(re, ' ')), true];
}
/** A verb with or without its particle, taken out of the sentence. */
function takeVerb(s, { whole, split }) {
  for (const re of split) {
    const m = re.exec(s);
    if (m) return [tidy(`${s.slice(0, m.index)} ${m[1]} ${s.slice(m.index + m[0].length)}`), true];
  }
  return take(s, whole);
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

function readIn(lang, text, day, names) {
  const lex = wordsFor(lang);
  const stops = day.stops || [];
  if (/\d{1,2}[:.]\d{2}\b/.test(text)) return refuse('not_possible', 'clock');
  const marked = mark(text, names, lex);
  let { s } = marked;
  const { marks } = marked;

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
  if (has(s, lex.clock)) return refuse('not_possible', 'clock');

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
      s = tidy(`${s.slice(0, m.index)} ${intoMark(numbered(ordinalOf(m), k.stops))} ${rest.slice(next[0].length)}`);
    } else s = tidy(`${s.slice(0, m.index)} ${intoMark(numbered(ordinalOf(m), stops))} ${rest}`);
  }

  // Articles: "a museum" asks for one, "the museum" means one.
  s = s.replace(lex.a, (m, i, all) => { const n = Number(/@(\d+)/.exec(all.slice(i + m.length))[1]); marks[n].any = true; if (has(m.trim(), lex.moreSet)) marks[n].more = true; return ''; });
  s = tidy(s.replace(lex.the, (m, i, all) => { const n = Number(/@(\d+)/.exec(all.slice(i + m.length))[1]); if (!marks[n].any) marks[n].the = true; return ''; }));

  const inDay = (m) => {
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
      return m.pool.length > 1 ? refuse('unclear', 'two_places') : { ref: m.pool[0].ref };
    }
    // "swap the tower for the bridge" with a bridge in the day: that one, or the other one in town? Ask.
    if (!m.any && m.stops.length) return refuse('unclear', 'in_day');
    if (m.the && m.pool.length === 1) return { ref: m.pool[0].ref };
    if (m.the && m.pool.length > 1) return refuse('unclear', 'two_places');
    if (!KINDS.has(m.kind) || !(day.pool || []).some((p) => isKind(p, m.kind))) return refuse('no_match');
    return { want: { kind: m.kind } };
  };
  const nothingLeft = (rest, ...lists) => {
    let r = ` ${rest} `;
    for (const re of [...lists, lex.filler, lex.moreSet]) [r] = take(r, re);
    r = tidy(r.replace(/@\d+/g, ' '));
    return !r || r.split(' ').every((t) => JOINERS.has(t) || lex.articles.has(t));
  };

  const vague = has(s, lex.vague);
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
  [s, removes] = takeVerb(s, lex.remove);
  [s, adds] = takeVerb(s, lex.add);
  [s, moves] = takeVerb(s, lex.move);
  [s, puts] = takeVerb(s, lex.put);
  moves = moves || directed;
  if (removes && (adds || moves)) return refuse('unclear', 'several');
  if (adds && moves) return refuse('unclear', 'several');

  const targets = [...s.matchAll(/@(\d+)/g)].map((m) => marks[Number(m[1])]);
  const anyVerb = removes || adds || moves || puts;
  const places = [at.band, at.after, ref, pos, dir || null].filter((x) => x != null).length;
  if (!anyVerb && !places && !targets.some((m) => m.any)) return refuse('unclear', 'no_verb');
  if (vague || !targets.length) return refuse('unclear', vague ? 'vague' : anyVerb ? 'no_target' : 'no_verb');
  if (targets.length > 1) return refuse('unclear', 'several');
  if (places > 1 && !(places === 2 && at.band && dir)) return refuse('unclear', 'two_places');
  const more = has(s, lex.moreSet) || targets[0].more;
  if (!nothingLeft(s)) return refuse('unclear', 'leftover');
  const [m] = targets;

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
  if (first.op || first.why !== 'no_verb') return first;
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
