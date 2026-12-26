/*
 * Ask Viantra, stage 1: a typed question becomes one Intent (T553). No model
 * and no network: this reads the question against the guided search's
 * closed vocabulary (lib/guidedSearch.js, T442) and adds what that one
 * cannot hold, the trip around the place: who goes, for how long, with how
 * much money in total, how they travel, from where, and what kind of
 * question it is.
 *
 *   {
 *     type     'find' | 'budget' | 'when' | 'about' | 'compare' | 'near' | 'plan'
 *     facets   Explore's own facets ({vibe, area|country|near, month, budget,
 *              nb, nocar, quiet, sort}) plus `warm`
 *     monthRange  [m, m, m] for a season ("this winter")
 *     budget   {total, perDay, adults, children, family, days, mode, origin}
 *     places   [id] the place a when/about question is about
 *     compare  [id, id, ...]
 *     around   true when facets.near was said as "near", not as the subject
 *     ground   { cc, name, ids, told } (told: only one or two towns' texts hold the name) when the country was said by a part of it
 *              ("Umbria"): the covered places there, and no others, answer
 *     vague    true for a wish without a place or a filter ("surprise me")
 *     unknown  words nothing could place (stage 2 tries them semantically)
 *   }
 *
 * The facets stay Explore's, so "Show all" is one applyGuided() call.
 *
 * T1215 (row T1153-d): a place word the vocabulary does not hold (a typo,
 * a sound-alike, a booking-style name: "dubrovnk", "pafos") is read by
 * the shared place linker (src/lib/linking/) when the caller passes one as
 * ctx.link or buildAskVocab's ctx.link (mention -> linkPlace result; the app
 * gives one behind the place linking flag, hooks/usePlaceLink.js). It is a fallback only: it runs
 * when the question named no place the vocabulary knows, on the words left
 * unknown, and takes a confident link alone. Without ctx.link nothing changes.
 */
import { unheld } from './notHeld.js';
import { rule } from '../price/config.js';
import {
  buildVocab, parseQuery, partsToFacets, budgetStep, words,
  VIBE_WORDS_I18N, STOP, NEAR,
} from '../guidedSearch.js';

/** A name in the texts of this many places is a region they lie in (scope.js REGION_MENTIONS). */
const TOLD = 3;
const LANG_LIST = ['en', 'nl', 'de', 'fr', 'es', 'it'];
export const LANGS = LANG_LIST;
export const BUDGET_STEPS = rule('ask.budget_steps');

// ---- Word lists (folded: lower case, no accents, apostrophes as spaces) ----

const NUM = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10,
  zwei: 2, drei: 3, funf: 5, sechs: 6, sieben: 7, neun: 9, zehn: 10,
  deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10,
  dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, twenty: 20, thirty: 30,
  elf: 11, twaalf: 12, dertien: 13, veertien: 14, vijftien: 15, zestien: 16, twintig: 20, dertig: 30,
  zwolf: 12, dreizehn: 13, vierzehn: 14, funfzehn: 15, sechzehn: 16, zwanzig: 20, dreissig: 30,
  onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, veinte: 20, treinta: 30,
  undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, venti: 20, trenta: 30,
};
// The same word in the reader's own language: Dutch "onze" is "our", English "once" is a time.
const NO_NUM = { nl: 'onze', en: 'once' };
const DAY_WORDS = new Set(['day', 'days', 'dag', 'dagen', 'tag', 'tage', 'tagen', 'jour', 'jours',
  'dia', 'dias', 'giorno', 'giorni', 'daagse', 'daagsche', 'tagige', 'tagiger', 'tagiges', 'journees', 'giornate']);
// "Vierdaagse", "dreitägige": the figure and the day in one word.
const DAY_COMPOUND = /^(twee|drie|vier|vijf|zes|zeven|acht|zwei|drei|funf|sechs|sieben)(?:daags\w*|tagig\w*|tages\w+)$/;
// The days of the week in the six languages, Monday first: "from Thursday to Sunday" says for how long.
const WEEK = LANG_LIST.map((lang) => {
  const at = (style) => Array.from({ length: 7 }, (_, i) => words(new Intl.DateTimeFormat(lang, { weekday: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 5, 1 + i))).replace('.', '')).join(' '));
  return { long: at('long'), short: at('short') };
});
const NIGHT_WORDS = new Set(['night', 'nights', 'nacht', 'nachten', 'nachte', 'nuit', 'nuits',
  'noche', 'noches', 'notte', 'notti']);
const PEOPLE_WORDS = new Set(['people', 'persons', 'person', 'adults', 'adult', 'pax', 'mensen',
  'personen', 'persoon', 'volwassenen', 'leute', 'erwachsene', 'personnes', 'personne', 'adultes',
  'personas', 'persona', 'adultos', 'persone', 'adulti', 'of us', 'travellers', 'travelers']);
const CHILD_WORDS = new Set(['child', 'children', 'kids', 'kid', 'kind', 'kinderen', 'kinder',
  'enfant', 'enfants', 'nino', 'ninos', 'hijos', 'bambino', 'bambini', 'figli']);
const PARTY_PREP = new Set(['for', 'voor', 'fur', 'pour', 'para', 'per', 'with', 'met', 'mit', 'avec', 'con']);
// Phrases, longest first within each list (the matcher tries them all).
const WEEKS = [
  [14, ['two weeks', '2 weeks', 'a fortnight', 'fortnight', 'twee weken', '2 weken', 'zwei wochen', '2 wochen',
    'deux semaines', '2 semaines', 'dos semanas', '2 semanas', 'due settimane', '2 settimane']],
  [7, ['a week', 'one week', '1 week', 'week', 'een week', 'eine woche', 'woche', 'une semaine', 'semaine',
    'una semana', 'semana', 'una settimana', 'settimana', 'week long', 'weeklang', 'huit jours', 'ocho dias']],
  [15, ['quinze jours', 'quinzaine', 'quince dias', 'quindicina']],
  [21, ['three weeks', '3 weeks', 'drie weken', '3 weken', 'drei wochen', '3 wochen', 'trois semaines', '3 semaines',
    'tres semanas', '3 semanas', 'tre settimane', '3 settimane']],
  [10, ['ten days', 'una decina di giorni', 'une dizaine de jours']],
  [3, ['long weekend', 'a long weekend', 'lang weekend', 'een lang weekend', 'langes wochenende',
    'verlangertes wochenende', 'long week end', 'puente', 'ponte', 'a few days', 'few days', 'couple of days', 'een paar dagen', 'paar dagen',
    'ein paar tage', 'paar tage', 'quelques jours', 'unos dias', 'algunos dias', 'qualche giorno', 'fin de semana largo', 'midweek']],
  [1, ['one day', '1 day', 'day trip', 'just a day', '24 hours', 'een dag', 'een dagje', 'dagje', '1 dag', 'ein tag', 'einen tag', '1 tag',
    'une journee', 'un jour', '1 jour', 'un dia', '1 dia', 'una giornata', 'un giorno', '1 giorno', '24 uur', '24 stunden', '24 heures', '24 horas', '24 ore',
    'a rainy day', 'a day in', 'a day at', 'in a day', 'in one day', 'an einem tag', 'in einem tag', 'op een dag', 'in een dag', 'in 1 dag', 'en une journee', 'en un jour', 'en un dia', 'in giornata', 'regendag', 'regentag']],
  [2, ['48 hours', '48 uur', '48 stunden', '48 heures', '48 horas', '48 ore']],
  [3, ['72 hours', '72 uur', '72 stunden', '72 heures', '72 horas', '72 ore']],
  [2, ['weekend', 'a weekend', 'een weekend', 'wochenende', 'week end', 'fin de semana', 'finde', 'fine settimana', 'weekendje', 'een weekendje', 'weekendjes', 'weekendtrip', 'weekendtrips', 'weekend trip', 'weekend break', 'weekend away', 'wochenendtrip', 'wochenendausflug', 'week ends', 'weekends', 'wochenenden', 'escapade d un week end']],
];
// "Met zijn vieren", "zu dritt", "à quatre", "in tre": how many go.
const TOGETHER = [[3, ['met zijn drieen', 'met z n drieen', 'zu dritt', 'a trois', 'in tre']], [4, ['met zijn vieren', 'met z n vieren', 'zu viert', 'a quatre', 'in quattro']],
  [5, ['met zijn vijven', 'met z n vijven', 'zu funft', 'a cinq', 'in cinque']], [6, ['met zijn zessen', 'met z n zessen', 'zu sechst', 'a six', 'in sei']]];
const COUPLE = ['a couple', 'couple', 'with my partner', 'my partner and i', 'koppel', 'stel', 'met z n tweeen',
  'met zijn tweeen', 'zu zweit', 'als paar', 'en couple', 'en pareja', 'in coppia', 'in due'];
const SOLO = ['solo', 'alone', 'on my own', 'by myself', 'alleen', 'allein', 'seul', 'seule', 'sola', 'da solo', 'da sola', 'solo trip'];
const FAMILY = ['family of', 'with the family', 'with my family', 'met het gezin', 'met ons gezin', 'gezin',
  'mit der familie', 'familie', 'en famille', 'famille', 'en familia', 'con la familia', 'in famiglia', 'con la famiglia'];

const MODE = {
  public: ['by train', 'by bus', 'train or bus', 'by train or bus', 'train', 'trains', 'bus', 'public transport',
    'met de trein', 'trein', 'met de bus', 'openbaar vervoer', 'mit dem zug', 'mit der bahn', 'zug', 'bahn',
    'en train', 'en bus', 'transports en commun', 'en tren', 'tren', 'en autobus', 'in treno', 'treno', 'in autobus'],
  fly: ['by plane', 'fly', 'flying', 'flight', 'flights', 'by air', 'vliegen', 'vliegtuig', 'met het vliegtuig',
    'fliegen', 'flug', 'flugzeug', 'en avion', 'avion', 'vol', 'en avion', 'volar', 'vuelo', 'en avion', 'in aereo', 'aereo', 'volo'],
  car: ['road trip', 'roadtrip', 'by car', 'drive', 'driving', 'rental car', 'met de auto', 'rijden', 'autorit',
    'mit dem auto', 'auto fahren', 'autofahrt', 'en voiture', 'voiture', 'en coche', 'coche', 'conducir',
    'in macchina', 'in auto', 'macchina'],
};
// Said before the mode words, so "without a car" never reads as "by car".
const NOCAR = ['no car needed', 'no car', 'car free', 'car-free', 'without a car', 'without car', 'no driving',
  'zonder auto', 'geen auto', 'autovrij', 'ohne auto', 'kein auto', 'autofrei', 'sans voiture', 'pas de voiture',
  'sin coche', 'sin auto', 'senza auto', 'senza macchina'];
const QUIET = ['least crowded', 'not crowded', 'not too crowded', 'uncrowded', 'no crowds', 'avoid crowds', 'without crowds',
  'few tourists', 'fewer tourists', 'off the beaten track', 'niet druk', 'rustig', 'weinig toeristen',
  'nicht uberlaufen', 'wenig touristen', 'ruhig', 'ruhige', 'ruhiges', 'ruhigen', 'peu de monde', 'peu de touristes', 'sans foule',
  'sin multitudes', 'pocos turistas', 'sin aglomeraciones', 'poco affollato', 'pochi turisti', 'senza folla'];
const WARM = ['still warm', 'warm', 'warmth', 'sunny', 'sun', 'hot', 'heat', 'zon', 'zonnig', 'warm weer', 'warme',
  'sonne', 'sonnig', 'chaud', 'soleil', 'calor', 'sol', 'caldo', 'sole', 'caliente'];
const TOTAL = ['in total', 'total', 'totaal', 'in totaal', 'insgesamt', 'gesamt', 'au total', 'en total', 'in totale',
  'totale', 'budget of', 'a budget of', 'budget', 'i have', 'we have', 'ik heb', 'we hebben', 'wij hebben',
  'ich habe', 'wir haben', 'j ai', 'nous avons', 'tengo', 'tenemos', 'ho', 'abbiamo'];
const PER_DAY = ['a day', 'per day', 'each day', 'daily', 'a night', 'per night', 'per dag', 'een dag', 'pro tag',
  'am tag', 'par jour', 'por dia', 'al dia', 'al giorno', 'a notte', 'per persoon per dag'];
const EURO_AFTER = ['eur', 'euro', 'euros', 'e'];

const PLAN = ['plan us', 'planning', 'schedule for', 'day by day', 'dag per dag', 'dag tot dag', 'tag fur tag', 'jour par jour', 'dia a dia', 'dia por dia', 'giorno per giorno',
  'stel een', 'maak mij een', 'maak me een', 'dagplanning', 'reisplanning', 'planning voor', 'programma voor', 'reiseplan', 'plan mir', 'mach mir einen', 'erstell',
  'prevois', 'prevoir', 'prepare moi', 'preparer', 'fais moi', 'programme pour', 'organise', 'organise moi', 'organiser', 'planifie moi',
  'planificame', 'planifica', 'planificar', 'prepara', 'preparame', 'organizame', 'hazme', 'preparami', 'fammi', 'programma di', 'organizzami', 'organizzare', 'pianificami',
  'plan me', 'plan a', 'plan', 'make me a', 'make a', 'build me a', 'itinerary', 'route', 'road trip',
  'roadtrip', 'reisplan', 'reisroute', 'plannen', 'maak een', 'plane', 'planen', 'reiseroute', 'erstelle',
  'planifie', 'planifier', 'itineraire', 'planea', 'planear', 'itinerario', 'ruta', 'pianifica', 'pianificare', 'organizza'];
const WHEN = ['best time to visit', 'best time to go to', 'best time for', 'best time', 'best month for', 'best month',
  'when should i go to', 'when should i go', 'when to go to', 'when to visit', 'when to go', 'when is', 'when',
  'wanneer is de beste tijd voor', 'beste reistijd', 'beste tijd', 'wanneer', 'beste reisezeit fur', 'beste reisezeit',
  'reisezeit', 'wann ist', 'wann', 'meilleure periode', 'quand partir a', 'quand partir', 'quand',
  'mejor epoca para', 'mejor epoca', 'mejor momento', 'cuando es la mejor epoca para', 'cuando', 'periodo migliore',
  'quando andare a', 'quando andare', 'quando',
  // Which month, which season, the right moment: the same question without a "when".
  'what month', 'which month', 'which months', 'what time of year', 'which season', 'what season', 'best season', 'best months', 'best period', 'best weeks',
  'right time', 'good time to visit', 'good time to go', 'good time for', 'ideal time', 'ideal month', 'cheapest month', 'cheapest time', 'quietest month', 'quietest time',
  'welke maand', 'welke maanden', 'beste maand', 'beste maanden', 'beste periode', 'welk seizoen', 'beste seizoen', 'beste moment', 'ideale periode', 'ideale reistijd', 'welke periode',
  'goedkoopste maand', 'rustigste maand', 'hoogseizoen', 'laagseizoen',
  'welcher monat', 'welchem monat', 'welchen monat', 'welche monate', 'bester monat', 'beste monat', 'besten monate', 'beste monate', 'beste zeit', 'gute zeit', 'beste jahreszeit',
  'welche jahreszeit', 'welcher jahreszeit', 'gunstigste zeit', 'ideale reisezeit', 'ideale zeit', 'zu welcher zeit', 'gunstigster monat', 'hauptsaison', 'nebensaison',
  'quel mois', 'quels mois', 'meilleur mois', 'meilleurs mois', 'meilleure saison', 'quelle saison', 'quelle periode', 'quelle epoque', 'meilleur moment', 'bon moment', 'quel moment',
  'meilleure epoque', 'periode ideale', 'saison ideale', 'mois ideal', 'haute saison', 'basse saison',
  'que mes', 'que meses', 'mejor mes', 'mejores meses', 'mejor temporada', 'que epoca', 'que temporada', 'epoca ideal', 'mejor fecha', 'mejores fechas', 'buen momento', 'buena epoca',
  'mes mas barato', 'temporada alta', 'temporada baja',
  'che mese', 'quale mese', 'quali mesi', 'mese migliore', 'miglior mese', 'mesi migliori', 'miglior periodo', 'stagione migliore', 'miglior stagione', 'che periodo', 'quale periodo',
  'momento migliore', 'miglior momento', 'periodo ideale', 'quale stagione', 'che stagione', 'alta stagione', 'bassa stagione',
  // The weather of a place is a question about its months.
  'weather', 'temperature', 'temperatures', 'climate', 'how warm', 'how hot', 'how cold', 'het weer', 'weer in', 'temperatuur', 'klimaat', 'hoe warm', 'hoe koud', 'hoe heet',
  'wetter', 'temperatur', 'temperaturen', 'klima', 'wie warm', 'wie kalt', 'wie heiss', 'meteo', 'climat', 'quel temps', 'clima', 'temperatura', 'temperaturas', 'temperature',
  'que tiempo', 'tiempo hace', 'che tempo', 'tempo fa',
  'does it rain', 'rain a lot', 'rain much', 'rainy season', 'does it snow', 'regent het', 'sneeuwt het', 'regnet es', 'schneit es', 'pleut il', 'il pleut souvent', 'llueve mucho', 'llueve en', 'nieva en', 'piove molto', 'piove a', 'nevica a',
  // Neighbours who ask in their own language.
  'kiedy', 'kiedy jechac', 'basta tiden', 'melhor altura', 'melhor epoca', 'quando ir',
  'best week', 'which week', 'what week', 'beste week', 'welke week', 'beste woche', 'welche woche', 'welcher woche', 'meilleure semaine', 'quelle semaine', 'mejor semana', 'que semana', 'settimana migliore', 'miglior settimana', 'che settimana', 'quale settimana'];
// Before "week" these say which week, not how long: "the week before Easter", "per week".
const WHICH_WEEK = new Set(('the this that next last per which what de deze die volgende elke der dieser diese nachste nachsten jede pro la cette prochaine chaque par quelle esta proxima cada por que questa prossima ogni alla che quale').split(' '));
const ONE_WEEK = new Set(['week', 'woche', 'semaine', 'semana', 'settimana']);
const ABOUT = ['what is', 'whats', 'tell me about', 'how expensive is', 'how expensive', 'how much does', 'is it worth',
  'worth it', 'worth', 'do i need a car in', 'do i need a car', 'what to do in', 'what to do', 'things to do in',
  'things to do', 'how is', 'info about', 'hoe is', 'wat is', 'wat te doen in', 'wat te doen', 'wie ist', 'was ist',
  'was tun in', 'comment est', 'que faire a', 'que faire', 'como es', 'que hacer en', 'que hacer', 'com e', 'come e',
  'cosa fare a', 'cosa fare',
  'where is', 'where s', 'waar ligt', 'wo liegt', 'ou se trouve', 'ou est', 'donde esta', 'dove si trova', 'dov e', 'tell me more about', 'vertel me over', 'vertel over',
  'erzahl mir von', 'parle moi de', 'cuentame sobre', 'hablame de', 'parlami di', 'raccontami di', 'lohnt sich', 'de moeite waard', 'vaut le coup', 'vaut le detour', 'vaut elle',
  'vaut il', 'merece la pena', 'vale la pena'];
const ABOUT_TAIL = ['like', 'eigentlich'];
// A traveller also types another language than the page's, so every language's word counts between two places.
const CONNECT = new Set(['or', 'vs', 'v', 'versus', 'against', 'than', 'of', 'tegen', 'dan', 'oder', 'gegen', 'als', 'ou', 'contre', 'que', 'o', 'u', 'contra', 'oppure', 'ovvero', 'contro', 'eller', 'lub', 'czy']);
// The part of it that is always a choice, whatever stands further on.
const CHOICE = new Set(['or', 'vs', 'versus', 'oder', 'ou', 'of', 'o', 'u', 'oppure', 'eller', 'lub', 'czy']);
const AND = new Set(['and', 'en', 'und', 'et', 'y', 'e', 'ed', 'with', 'met', 'mit', 'avec', 'con', 'och', 'i']);
// Not "van", "von" or "da": they are also "of" and "near" ("in der Nahe von").
const ORIGIN = ['from', 'vanaf', 'starting from', 'departing from', 'au depart d', 'en partant de', 'partant de', 'partendo dal', 'con partenza da', 'con salida de', 'abfahrt', 'leaving from', 'starting in', 'vanuit', 'vertrek uit', 'ab', 'aus', 'depuis',
  'au depart de', 'desde', 'saliendo de', 'partendo da', 'in partenza da'];
// "Land in Catania and fly home from Palermo": the end of the trip, not where the traveller comes from.
const HOMEWARD = new Set(['home', 'back', 'return', 'naar huis', 'huis', 'terug', 'thuis', 'zuruck', 'heim', 'nach hause', 'hause', 'rentrer', 'rentre', 'rentrons', 'retour', 'repartir', 'repartons', 'vuelta', 'volver', 'volvemos', 'vuelvo', 'regreso', 'ritorno', 'tornare', 'torniamo', 'ripartire', 'ripartiamo']);
const NEXT_MONTH = ['next month', 'volgende maand', 'nachsten monat', 'le mois prochain', 'mois prochain',
  'el proximo mes', 'proximo mes', 'il mese prossimo', 'mese prossimo'];
const THIS_MONTH = ['this month', 'deze maand', 'diesen monat', 'ce mois ci', 'este mes', 'questo mese'];
const SEASONS = [
  [[6, 7, 8], ['this summer', 'in summer', 'summer', 'zomer', 'deze zomer', 'zomervakantie', 'summer holidays', 'summer holiday', 'summer vacation', 'sommerferien', 'sommerurlaub', 'vacances d ete', 'grandes vacances', 'vacaciones de verano', 'vacanze estive', 'des zomers', 'zomers', 'zomerse', 'sommer', 'im sommer', 'ete', 'cet ete', 'en ete', 'verano', 'en verano', 'estate', 'in estate', 'questa estate']],
  [[12, 1, 2], ['this winter', 'in winter', 'winter', 'deze winter', 'im winter', 'hiver', 'cet hiver', 'en hiver', 'invierno', 'en invierno', 'inverno', 'in inverno', 'questo inverno']],
  [[3, 4, 5], ['this spring', 'in spring', 'spring', 'lente', 'voorjaar', 'in de lente', 'fruhling', 'fruhjahr', 'im fruhling', 'printemps', 'au printemps', 'primavera', 'en primavera', 'in primavera']],
  [[9, 10, 11], ['this autumn', 'in autumn', 'autumn', 'this fall', 'in the fall', 'herfst', 'in de herfst', 'herbst', 'im herbst', 'automne', 'en automne', 'otono', 'en otono', 'autunno', 'in autunno']],
];
// "Late October" is October: the modifier is noise to the month facet.
// Feasts and school holidays a traveller names instead of the month.
const FEASTS = [
  // A Christmas market says what is wanted, not when a place is at its best: as "good in December" it left no place at all.
  [null, ['christmas markets', 'christmas market', 'xmas markets', 'xmas market', 'kerstmarkt', 'kerstmarkten', 'weihnachtsmarkt', 'weihnachtsmarkte', 'christkindlmarkt', 'christkindlesmarkt', 'christkindlmarkte',
    'marche de noel', 'marches de noel', 'mercadillo de navidad', 'mercadillos de navidad', 'mercado de navidad', 'mercados de navidad', 'mercado navideno', 'mercadillo navideno', 'mercados navidenos', 'mercadillos navidenos',
    'mercatini natalizi', 'mercatino di natale', 'mercatini di natale']],
  [12, ['christmas', 'christmas time', 'xmas', 'kerst', 'kerstmis', 'kerstvakantie', 'weihnachten',
    'weihnachtsferien', 'noel', 'navidad', 'navidades', 'advent', 'natale', 'new year s eve', 'silvester',
    'oud en nieuw', 'nochevieja', 'capodanno', 'nouvel an', 'reveillon']],
  [4, ['easter', 'pasen', 'paasvakantie', 'ostern', 'osterferien', 'paques', 'semana santa', 'pascua', 'pasqua']],
  [10, ['herfstvakantie', 'herbstferien', 'toussaint', 'vacances de la toussaint', 'halloween', 'october half term']],
];
const MONTH_MOD = ['late', 'early', 'mid', 'end of', 'start of', 'beginning of', 'eind', 'begin', 'half', 'midden',
  'ende', 'anfang', 'mitte', 'fin', 'debut', 'mi', 'finales de', 'principios de', 'mediados de', 'fine', 'inizio', 'meta'];

const CITY_WORDS = new Set(['city', 'cities', 'city break', 'break', 'urban', 'stad', 'steden', 'stedentrip', 'stadt',
  'stadte', 'ville', 'villes', 'ciudad', 'ciudades', 'citta']);

// ---- What is asked about a place ----
// Each is a question on its own, in the words of six languages. asksOf() gives
// them in the order they were said: the answer leads with the first.
const ASKS = {
  compare: ['compare', 'comparing', 'comparison', 'difference between', 'differences between', 'choose between', 'choosing between', 'decide between', 'torn between', 'side by side', 'head to head',
    'vergelijk', 'vergelijken', 'vergelijking', 'verschil tussen', 'verschillen tussen', 'kiezen tussen', 'twijfel tussen', 'twijfelen tussen', 'keuze tussen', 'naast elkaar',
    'vergleiche', 'vergleich', 'vergleichen', 'unterschied zwischen', 'unterschiede zwischen', 'entscheiden zwischen', 'schwanke zwischen', 'wahl zwischen', 'gegenuberstellung',
    'comparer', 'comparez', 'comparaison', 'compares', 'difference entre', 'differences entre', 'choisir entre', 'hesite entre', 'hesitons entre',
    'compara', 'comparar', 'comparame', 'comparacion', 'comparativa', 'diferencia entre', 'diferencias entre', 'elegir entre', 'dudo entre', 'dudamos entre',
    'confronta', 'confrontare', 'confronto', 'confrontami', 'paragona', 'paragone', 'paragonare', 'differenza tra', 'differenze tra', 'scegliere tra', 'indeciso tra', 'indecisa tra', 'indecisi tra',
    'porownaj', 'jamfor'],
  // Only between two places: "the better of the two".
  than: ['costs less', 'cost less', 'spend less', 'kost minder', 'minder uit', 'minder duur', 'kostet weniger', 'weniger aus', 'weniger geld', 'coute moins', 'coutent moins', 'depense moins', 'better', 'cheaper', 'warmer', 'nicer', 'prettier', 'quieter', 'busier', 'sunnier', 'more expensive', 'more beautiful', 'less crowded', 'less touristy', 'which one', 'rather', 'prefer', 'instead of',
    'beter', 'goedkoper', 'duurder', 'mooier', 'rustiger', 'drukker', 'leuker', 'zonniger', 'liever',
    'besser', 'gunstiger', 'guenstiger', 'billiger', 'teurer', 'schoner', 'ruhiger', 'lieber', 'eher',
    'mieux', 'meilleur', 'meilleure', 'moins cher', 'moins chere', 'plus cher', 'plus chere', 'plus chaud', 'plus beau', 'plus belle', 'plus calme', 'plutot', 'laquelle', 'lequel',
    'cuesta menos', 'gasta menos', 'gastas menos', 'sale mas barato', 'mejor', 'mas barato', 'mas barata', 'mas caro', 'mas cara', 'mas bonito', 'mas bonita', 'mas tranquilo', 'mas tranquila', 'prefieres',
    'spende meno', 'spendere meno', 'costa meno', 'meglio', 'migliore', 'piu economico', 'piu economica', 'piu caro', 'piu cara', 'piu bello', 'piu bella', 'piu tranquilla', 'preferisci'],
  // Too weak on its own ("wat is"), enough between two names.
  which: ['which is', 'welke is', 'wat is', 'cual es', 'quale', 'which', 'welke', 'welches', 'cual'],
  when: WHEN,
  cost: ['set me back', 'set us back', 'kwijt aan', 'kwijt voor', 'ben je kwijt', 'ben ik kwijt', 'zijn we kwijt', 'geef je uit', 'gibt man aus', 'gebe ich aus', 'geben wir aus', 'muss ich einplanen', 'depense t on', 'faut compter', 'se gasta', 'si spende', 'how much', 'how expensive', 'cost', 'costs', 'cost me', 'expensive', 'price', 'prices', 'priced', 'pricey', 'afford', 'daily budget', 'budget per day', 'budget fur', 'budget voor', 'budget pour', 'budget per', 'budget para', 'presupuesto para', 'presupuesto de viaje', 'cost of living', 'what budget', 'budget for', 'budget do i need', 'spend per day', 'spending money', 'price level', 'cost of',
    'hoeveel kost', 'wat kost', 'kost', 'kosten', 'duur', 'dure', 'prijs', 'prijzen', 'prijzig', 'prijsniveau', 'hoeveel geld', 'hoeveel budget', 'welk budget', 'dagbudget', 'betaal je', 'betaalbaar',
    'kostet', 'teuer', 'preis', 'preise', 'preisniveau', 'wie viel geld', 'wieviel geld', 'wie viel budget', 'tagesbudget', 'welches budget', 'wie viel muss', 'bezahlbar',
    'coute', 'coutent', 'cout', 'couts', 'cher', 'chere', 'prix', 'combien', 'quel budget', 'budget par jour', 'budget journalier', 'tarif', 'tarifs', 'abordable',
    'cuesta', 'cuestan', 'costaria', 'caro', 'cara', 'caros', 'precio', 'precios', 'cuanto dinero', 'cuanto', 'que presupuesto', 'presupuesto diario', 'coste', 'costes', 'costo', 'asequible',
    'quanto costa', 'quanto costano', 'quanto costerebbe', 'quanto viene', 'quanto si spende', 'quanto spendo', 'quanti soldi', 'quanto budget', 'che budget', 'costoso', 'costosa', 'costi', 'prezzo', 'prezzi', 'costa molto', 'costa tanto', 'abbordabile',
    'kostar', 'hur mycket', 'ile kosztuje', 'quanto custa', 'drogo'],
  // Cheap is a wish ("cheap beaches"), and a question about one place ("is Porto cheap").
  cheap: ['cheap', 'affordable', 'inexpensive', 'goedkoop', 'billig', 'gunstig', 'guenstig', 'preiswert', 'pas cher', 'pas chere', 'bon marche', 'barato', 'barata', 'economico', 'economica', 'a buon mercato'],
  stay: ['how many days', 'how many nights', 'how long', 'how much time', 'enough time', 'days enough', 'day enough', 'days is enough', 'days are enough', 'weekend enough', 'week enough', 'too long', 'too short', 'number of days', 'days do i need', 'days needed',
    'hoeveel dagen', 'hoeveel nachten', 'hoe lang', 'hoelang', 'hoeveel tijd', 'dagen genoeg', 'weekend genoeg', 'lang genoeg', 'dagen voldoende',
    'wie viele tage', 'wieviele tage', 'wieviel tage', 'wie viele nachte', 'wie lange', 'wie viel zeit', 'wieviel zeit', 'tage genug', 'tage reichen', 'reichen', 'lange genug',
    'combien de jours', 'combien de nuits', 'combien de temps', 'quelle duree', 'jours suffisent', 'jours suffisant', 'suffit', 'suffisent',
    'cuantos dias', 'cuantas noches', 'cuanto tiempo', 'dias bastan', 'dias son suficientes', 'suficiente', 'suficientes', 'bastan',
    'quanti giorni', 'quante notti', 'quanto tempo', 'giorni bastano', 'bastano', 'giorni sono sufficienti', 'basta un',
    'ile dni', 'hur manga dagar', 'quantos dias'],
  todo: ['what to do', 'things to do', 'thing to do', 'what can i do', 'what can we do', 'what should i do', 'what should we do', 'what do i do', 'what is there to do', 'what is there to see', 'what s there to do', 'to do in', 'what to see', 'things to see', 'what can i see', 'what can we see', 'what should i see', 'what should we see',
    'must see', 'must sees', 'must do', 'sights', 'sightseeing', 'attractions', 'highlights', 'what to visit', 'worth seeing', 'how to spend',
    'wat te doen', 'wat kan ik doen', 'wat kan je doen', 'wat kun je doen', 'wat kunnen we doen', 'wat is er te doen', 'wat is er te zien', 'wat kan ik zien', 'wat valt er te', 'te beleven', 'bezienswaardigheden', 'te doen in', 'te zien in', 'wat moet ik zien', 'wat moet je zien', 'wat zien', 'wat doen', 'wat bezoeken', 'hoogtepunten',
    'was tun', 'unternimmt man', 'was unternimmt', 'was macht man', 'was kann man', 'was kann ich', 'was konnen wir', 'was gibt es', 'was gibt s', 'sehenswurdigkeiten', 'sehenswuerdigkeiten', 'sehenswert', 'unternehmen', 'zu sehen', 'was machen', 'zu tun', 'was sollte ich', 'was sollte man', 'was muss man', 'was ansehen',
    'que faire', 'quoi faire', 'que voir', 'quoi voir', 'que visiter', 'quoi visiter', 'a voir', 'a faire', 'choses a faire', 'choses a voir', 'incontournables', 'que peut on', 'qu y a t il',
    'que hacer', 'que ver', 'que puedo hacer', 'que podemos hacer', 'que visitar', 'que se puede', 'cosas que', 'que hago', 'que hacemos', 'imprescindibles', 'lugares de interes', 'que hay',
    'cosa fare', 'che fare', 'cosa vedere', 'che vedere', 'cosa visitare', 'che cosa', 'cosa c e', 'cose da fare', 'cose da vedere', 'da vedere', 'da fare', 'cosa posso fare', 'cosa si puo', 'cosa possiamo', 'attrazioni'],
  daytrip: ['day trip', 'day trips', 'daytrip', 'daytrips', 'day out', 'excursion', 'excursions', 'trips from', 'dagtrip', 'dagtrips', 'dagtocht', 'dagtochten', 'daguitstap', 'daguitstappen', 'daguitstapje', 'daguitstapjes', 'uitstap', 'uitstappen', 'uitstapje', 'uitstapjes', 'omgeving van', 'omgeving',
    'tagesausflug', 'tagesausfluge', 'tagesausfluege', 'ausflug', 'ausfluge', 'ausfluege', 'ausflugsziele', 'tagestrip', 'tagestrips', 'umgebung', 'umgebung von', 'environs', 'alentours', 'excursion d une journee', 'sorties',
    'excursiones', 'excursiones de un dia', 'escapadas', 'escapadas desde', 'alrededores', 'gita', 'gite', 'gite fuori porta', 'escursioni in giornata', 'dintorni', 'nei dintorni', 'surroundings', 'surrounding area', 'nearby'],
  go: ['get to', 'get there', 'getting to', 'getting there', 'get from', 'reach', 'ferry', 'veerboot', 'veerpont', 'fahre', 'faehre', 'traghetto', 'traghetti', 'arriver a', 'arrivare a', 'rejoindre', 'llegar a', 'travel to', 'travel from', 'fly to', 'flight', 'flights', 'direct flight', 'how far is', 'distance', 'afstand', 'entfernung', 'distancia', 'a que distancia', 'distanza', 'quanto dista', 'dista', 'quanto e lontano', 'train to', 'bus to', 'ferry to', 'how far',
    'hoe kom ik', 'hoe kom je', 'hoe komen we', 'hoe geraak ik', 'geraken', 'raak ik', 'reis ik', 'bereik ik', 'bereiken', 'vlucht', 'vluchten', 'vliegen', 'hoe ver',
    'wie komme ich', 'wie kommt man', 'wie kommen wir', 'komme ich', 'erreiche ich', 'erreichen', 'flug', 'fluge', 'fluege', 'direktflug', 'anreise', 'hinkommen', 'wie weit',
    'comment aller', 'comment se rendre', 'comment rejoindre', 'comment arriver', 'aller de', 'vol', 'vols', 'trajet', 'se rendre',
    'como llegar', 'como llego', 'como se llega', 'como llegamos', 'como ir', 'como voy', 'vuelo', 'vuelos', 'ir de', 'ir desde',
    'come arrivare', 'come arrivo', 'come si arriva', 'come ci arrivo', 'come raggiungere', 'come raggiungo', 'come andare', 'come vado', 'volo', 'voli'],
  // A wish without a place, a month or a mood: the answer is a few places to start from.
  vague: ['somewhere', 'anywhere', 'some place', 'surprise', 'surprise me', 'surprise us', 'inspire me', 'inspiration', 'inspire', 'ideas', 'any idea', 'any ideas', 'any tips', 'suggestion', 'suggestions', 'suggest', 'recommend', 'recommendation', 'recommendations',
    'where should i go', 'where should we go', 'where to go', 'where can i go', 'where can we go', 'where shall we go', 'where next', 'where do i go', 'need a break', 'need a holiday', 'need a vacation', 'need to get away', 'get away', 'getaway', 'want to travel', 'want a holiday', 'want to go on holiday', 'go on holiday', 'bored', 'no idea where', 'don t know where', 'not sure where', 'help me choose', 'help me pick', 'help me decide', 'something different', 'something new', 'something nice', 'something fun', 'dream trip',
    'ergens', 'verras', 'verras me', 'verras mij', 'verras ons', 'inspiratie', 'inspireer', 'idee', 'ideeen', 'suggestie', 'suggesties', 'raad me', 'raad je', 'raden jullie', 'aanrader', 'aanraders', 'aanbevelen', 'waarheen', 'waar naartoe', 'waar naar toe', 'waar zal ik', 'waar moet ik', 'waar kan ik heen', 'waar kunnen we heen', 'waar gaan we', 'wil weg', 'wil op reis', 'op vakantie', 'er tussenuit', 'even weg', 'toe aan vakantie', 'iets leuks', 'iets anders', 'geen idee', 'weet niet waar',
    'irgendwo', 'irgendwohin', 'uberrasch', 'ueberrasch', 'uberrasche', 'ueberrasche', 'uberrascht', 'inspiriere', 'ideen', 'vorschlag', 'vorschlage', 'vorschlaege', 'empfiehl', 'empfehlung', 'empfehlungen', 'empfehlt', 'wohin', 'wo soll ich hin', 'will weg', 'brauche urlaub', 'urlaub machen', 'mal raus', 'muss raus', 'auszeit', 'etwas schones', 'was anderes', 'keine ahnung', 'reif fur die insel',
    'quelque part', 'n importe ou', 'surprends', 'surprenez', 'surprends moi', 'surprenez moi', 'idees', 'inspirez', 'suggere', 'suggerez', 'conseille', 'conseillez', 'conseils', 'recommande', 'recommandez', 'ou aller', 'ou partir', 'ou puis je aller', 'ou devrais je', 'besoin de vacances', 'envie de partir', 'envie d evasion', 'envie de voyager', 'besoin d une pause', 'changer d air', 'm evader', 'je m ennuie', 'partir en vacances', 'une idee', 'aucune idee',
    'algun sitio', 'algun lugar', 'cualquier sitio', 'cualquier lugar', 'sorprendeme', 'sorprendenos', 'sorprende', 'inspirame', 'inspiracion', 'sugerencia', 'sugerencias', 'sugiere', 'sugiereme', 'recomienda', 'recomiendame', 'recomiendas', 'recomendacion', 'recomendaciones', 'adonde ir', 'a donde ir', 'donde ir', 'a donde voy', 'adonde voy', 'donde voy', 'donde puedo ir', 'desconectar', 'necesito vacaciones', 'necesito un descanso', 'quiero viajar', 'quiero irme', 'escaparme', 'una escapada', 'me aburro', 'ni idea', 'no se donde', 'no se adonde',
    'da qualche parte', 'qualche parte', 'un posto', 'qualche posto', 'sorprendimi', 'sorprendici', 'stupiscimi', 'ispirami', 'ispirazione', 'suggerimento', 'suggerimenti', 'suggerisci', 'suggeriscimi', 'consiglia', 'consigliami', 'consigli', 'dove andare', 'dove vado', 'dove andiamo', 'dove posso andare', 'dove potrei', 'staccare', 'staccare la spina', 'bisogno di vacanza', 'bisogno di vacanze', 'voglio partire', 'voglio viaggiare', 'voglia di partire', 'mi annoio', 'nessuna idea', 'non so dove', 'qualcosa di bello'],
};
const NEED = ['worth it', 'worth having', 'worth', 'lohnt sich', 'lohnt', 'de moeite', 'vaut le coup', 'vaut il', 'merece la pena', 'vale la pena', 'useful', 'handy', 'recommended', 'have to rent', 'manage without', 'nuttig', 'aangeraden', 'aan te raden', 'nutzlich', 'sinnvoll', 'empfehlenswert', 'utile', 'recommandee', 'conseille', 'se passer de', 'passer de', 'util', 'recomendable', 'conviene', 'consigliata', 'need', 'needed', 'necessary', 'require', 'required', 'worth renting', 'rent', 'renting', 'hire', 'hiring', 'get by', 'get around', 'getting around', 'possible', 'do without', 'nodig', 'huren', 'noodzakelijk', 'handig', 
  'brauch', 'brauche', 'brauchen', 'braucht', 'notig', 'noetig', 'notwendig', 'mieten', 'geht das', 'besoin', 'faut', 'faut il', 'necessaire', 'louer', 'indispensable', 'necesito', 'necesitamos', 'necesita', 'hace falta', 'necesario', 'alquilar', 'imprescindible', 
  'serve', 'servono', 'bisogno', 'necessaria', 'necessario', 'noleggiare', 'indispensabile', 'occorre'];
// "Without" asks about the car only when it stands before it: "sin dormir cada noche en un sitio" does not.
const WITHOUT = new Set(['without', 'zonder', 'ohne', 'sans', 'sin', 'senza']);
const CAR_WORD = ['car', 'cars', 'rental car', 'rental cars', 'auto', 'autos', 'huurauto', 'huurwagen', 'wagen', 'mietwagen', 'leihwagen', 'pkw', 'voiture', 'voitures', 'vehicule', 'coche', 'coches', 'carro', 'macchina', 'automobile'];
// The rules of the road, papers, money and health are no price and no season of a place: a question about them is not answered with one.
const PRACTICAL = ['vignette', 'vignet', 'toll', 'tolls', 'peaje', 'peajes', 'peage', 'peages', 'maut', 'tolwegen', 'tol', 'pedaggio', 'pedaggi', 'license', 'licence', 'fuhrerschein', 'rijbewijs', 'permis', 'patente', 'carnet', 'insurance', 'verzekering', 'versicherung', 'assurance', 'seguro',
  'assicurazione', 'visa', 'visas', 'visum', 'visado', 'visto', 'passport', 'paspoort', 'reisepass', 'passeport', 'pasaporte', 'passaporto', 'id card', 'sim', 'esim', 'roaming', 'plug', 'adapter', 'stekker', 'steckdose', 'stecker', 'prise', 'enchufe', 'presa', 'alcohol', 'speed limit', 'petrol', 'fuel',
  'benzine', 'benzin', 'sprit', 'essence', 'gasolina', 'benzina', 'parking', 'parkeren', 'parken', 'stationner', 'stationnement', 'aparcar', 'parcheggio', 'parcheggiare', 'tax', 'taxes', 'tourist tax', 'tip', 'tipping', 'fooi', 'trinkgeld', 'pourboire', 'propina', 'mancia', 'boete',
  'atm', 'cash', 'bargeld', 'currency', 'wahrung', 'monnaie', 'moneda', 'valuta', 'vaccine', 'vaccines', 'vaccinations', 'tap water', 'kraanwater', 'leitungswasser', 'emergency number', 'doctor', 'pharmacy', 'customs', 'winter tyres', 'winterbanden', 'winterreifen', 'schengen', 'brexit',
  'taxi', 'taxis', 'uber', 'metro ticket', 'ov kaart', 'zug ticket', 'interrail', 'beer', 'bier', 'biere', 'cerveza', 'birra', 'coffee', 'koffie', 'kaffee', 'cigarettes', 'sigaretten', 'zigaretten', 'tabac'];
const QUESTION = new Set(['is', 'are', 'does', 'do', 'can', 'will', 'was', 'ist', 'sind', 'hat', 'gibt', 'lohnt', 'kan', 'heeft', 'zijn', 'est', 'es', 'e', 'son', 'tiene', 'hay', 'ha', 'vale', 'merece', 'vaut']);

// ---- Names --------------------------------------------------------------------
// Places the catalogue holds that are ordinary words, by the language they are a word in. There a name in
// lower case in the middle of a sentence is the word: "somewhere nice", "für eine Woche", "the best bar",
// "temporada alta". In any other language it is a name like all the others: "Fano con i bambini", "Kiel".
// `any` are words that are part of names and brands everywhere ("Casa Blanca", "Villa Aurora").
const WORD_IN = Object.entries({
  any: 'moana zara chia penne rugby spa sandwich bar rum tours derby pergola costa scala borgo als van mar paul kali lion mars arca bande camino chora cuba golem marsa mello mori sami sande star hall ham rose salt solo casa villa vera tata tui coca mode zone paredes pico vis',
  en: 'rye hull bard bale bray bud bun convoy crooked cheddar flushing holy horning hum keel lizard mull mousehole needles pickering sever trinity roses nice split bath cork reading battle orange wells lens are ask place hot list lies loop lost moss ripple ruse sandy thorn worth anger barking best bury core dale deal each eyes hook leek leer odder ogre over plunge puke tab sort manger '
    + 'fur die quart sale man stage buck cross crest dover downe bran chard kind genes holt scale store fry knock settle vulcan rest gap',
  nl: 'geel hoorn hulst hoek haag sluis wedde bol hel kas stip wieden kleef borg lila doorn putten haren echt horst kampen essen skien lens lies loop best deal leek leer over tab marken melk regen baden berg bergen die loket minden borre man stage kind alle namen warten buren tuin reis vals rest mol grazie',
  de: 'siegen singen kamen giessen ringe sonntag wenden jahrmarkt moos spital eide haag sitten lila weiden wangen laufen mitte fussen orange lies lost deal leer tab marken regen essen baden berg bergen fur oder die halle quart man boda boden holt kind nette rose alle auch namen warten werfen ruinen reis rest hot',
  fr: 'grasse eu cassis cordes noyers roses rousse russe salies tonnerre aiguilles bouillon plaisance trente bol digne saintes sens assise orange place ruse ogre sort manger marin halle nes quart lune stage bourg chard nette omis potes aucun permet',
  es: 'alba alcazar angustias salas tias cabo cedros graciosa ingenio pilas velas bol boticas frasco sacra lila arcos oliva rota mula torres dale leer lagos tarifa tomar aguilas campo barco cara caro alta baja flores frontera guarda posada corte roja muro muros seda mora pau luz stage arco banda boda comino genes perla pino pinos posta potes grado toro una redondo valle vals',
  it: 'alba chiusi chiusa nona sacra caprioli ferro fiume furore mosso ottava scapoli gela marino massa latina vasto cento alle sella celle noia campo cara caro alta guarda fermo corte fondi muro allegre seda mora modica sale stage arco banda campi castelli dover perla piana pino posta scale sete siano baia grazie grado noto stampa toro rilievo una valle opi',
}).reduce((m, [lang, list]) => { for (const w of list.split(' ')) m.set(w, [...(m.get(w) || []), lang]); return m; }, new Map());
/** The languages a question is written in: the app's, and another one it holds a small word of ("wandelen in de bergen" in an English app). */
const tonguesOf = (toks, lang) => new Set(['any', lang, ...LANGS.filter((l) => l !== lang && toks.some((w) => SMALL[l].has(w) && !SMALL[lang]?.has(w) && !WORD_IN.has(w)))]);
/** Well known towns whose name is also a word: the town, unless what stands around it says otherwise ("un león de verdad", "porto il cane"). */
const TOWN_OR_WORD = { fr: 'lourdes rennes vannes vienne menton grenade liege valence', es: 'granada leon palma cuenca ronda pisa brujas ginebra colonia faro', it: 'porto pisa prato potenza lodi faro brindisi colonia', nl: 'luik wenen leiden lier', de: 'leiden kiel' };
const EITHER = Object.fromEntries(Object.entries(TOWN_OR_WORD).map(([l, list]) => [l, new Set(list.split(' '))]));
// Before a thing and never before a town.
const A_THING = { fr: 'un une des mon ma mes ton son sa ses leur nos vos notre votre ce cette ces deux trois quelques', es: 'un una unos unas mi mis tu tus su sus este esta estos estas ese esa esos esas dos tres muchos muchas hay', it: 'un uno una dei degli delle mio mia miei tuo tua suo sua questo questa questi queste due tre', nl: 'een mijn je jouw onze dit deze dat die twee drie', de: 'ein eine einen einem einer mein meine meinen dein unser unsere dieser diese dieses zwei drei' };
const THING = Object.fromEntries(Object.entries(A_THING).map(([l, list]) => [l, new Set(list.split(' '))]));
const THE_THING = { fr: 'le la les au aux du trop tres plus si se', es: 'el la los las al del muy mas tan se', it: 'il lo la i gli le al alla del della molto troppo piu si se io', nl: 'de het te heel erg zo', de: 'der die das den dem des sehr zu so unter' };
const ONLY = Object.fromEntries(Object.entries(THE_THING).map(([l, list]) => [l, new Set(`${list} ${A_THING[l]}`.split(' '))]));
const VERB_OF = { es: new Set('el la los las un una mi'.split(' ')), it: new Set('il lo la i gli le un una mio mia'.split(' ')) };
/** A name in lower case that is only a word here, by the words right beside it. */
function onlyWord(w, prev, next, lang) {
  // A Dutch or a German one can stand before a town: "een parijs weekend".
  if (THING[lang]?.has(prev) && !['nl', 'de'].includes(lang)) return true;
  return !!EITHER[lang]?.has(w) && (!!ONLY[lang].has(prev) || (['porto', 'pisa'].includes(w) && !!VERB_OF[lang]?.has(next)));
}
const worded = (w, tongues) => !!WORD_IN.get(w)?.some((l) => tongues.has(l));
/** Whether a name is an ordinary word for whoever wrote this. English is read everywhere: "nice beaches" in a Dutch app. */
const ordinary = (w, tongues) => worded(w, tongues) || !!WORD_IN.get(w)?.includes('en');
// What stands before a place in the six languages. "A" is a place word in
// Italian and Spanish and an article in English, so English leaves it out.
const BEFORE_PLACE = new Set(('to in at near around from visit visiting via through versus vs or about naar bij rond rondom vanuit nach bei aus um ab von da ad di per vers depuis desde hacia '
  + 'visiter visitar visitare besuchen bezoeken ou oder of o tussen between zwischen entre tra').split(' '));

// Names travellers type that neither the catalogue, the search index nor the
// shipped lexicon holds, folded: [name, id, a second id when the first is gone].
const EXONYMS = [
  ['madere', 'FNC'], ['madera', 'FNC'], ['funchal', 'FNC'], ['la haya', 'gem:the-hague'], ['la haye', 'gem:the-hague'], ['l aia', 'gem:the-hague'], ['roterdam', 'gem:rotterdam'],
  ['coblenza', 'gem:koblenz'], ['coblence', 'gem:koblenz'], ['ratisbonne', 'gem:regensburg'], ['ratisbona', 'gem:regensburg'], ['treves', 'gem:trier'], ['treveris', 'gem:trier'], ['treviri', 'gem:trier'],
  ['freiburg', 'gem:freiburg'], ['friburgo', 'gem:freiburg'], ['fribourg en brisgau', 'gem:freiburg'], ['bazel', 'BSL'], ['lausana', 'gem:lausanne'], ['losanna', 'gem:lausanne'],
  ['presburgo', 'BTS'], ['liubliana', 'LJU'], ['zara', 'ZAD'], ['fiume', 'RJK'], ['pola', 'PUY'], ['belgrad', 'BEG'], ['tesalonica', 'SKG'], ['thessalonique', 'SKG'], ['corfou', 'CFU'],
  ['santorin', 'JTR'], ['zante', 'ZTH'], ['zakintos', 'ZTH'], ['cefalonia', 'EFL'], ['cephalonie', 'EFL'], ['kefallonia', 'EFL'], ['nikosia', 'gem:nicosia'], ['nicosie', 'gem:nicosia'],
  ['cadix', 'gem:cadiz'], ['cadice', 'gem:cadiz'], ['saragossa', 'ZAZ'], ['saragosse', 'ZAZ'], ['saragozza', 'ZAZ'], ['donostia', 'gem:san-sebastian'], ['saint sebastien', 'gem:san-sebastian'],
  ['minorque', 'MAH'], ['minorca', 'MAH'], ['tenerife', 'TFS'], ['teneriffa', 'TFS'], ['tenerif', 'TFS'], ['gran canarie', 'LPA'], ['grande canarie', 'LPA'], ['saint jacques de compostelle', 'SCQ'],
  ['santiago', 'SCQ'], ['bolonia', 'BLQ'], ['pise', 'PSA'], ['siena', 'gem:tuscany-siena'], ['sienne', 'gem:tuscany-siena'], ['lucques', 'gem:lucca'], ['asis', 'gem:assisi'], ['assise', 'gem:assisi'],
  ['palerme', 'PMO'], ['catane', 'CTA'], ['sorrent', 'gem:sorrento'], ['sorrente', 'gem:sorrento'], ['comer see', 'gem:como'], ['comomeer', 'gem:como'], ['lac de come', 'gem:como'], ['lago di como', 'gem:como'],
  ['lago de como', 'gem:como'], ['gardasee', 'gem:garda'], ['gardameer', 'gem:garda'], ['lac de garde', 'gem:garda'], ['lago di garda', 'gem:garda'], ['lago de garda', 'gem:garda'],
  ['bleder see', 'gem:bled'], ['meer van bled', 'gem:bled'], ['lac de bled', 'gem:bled'], ['lago di bled', 'gem:bled'], ['lago de bled', 'gem:bled'], ['rijsel', 'gem:lille'], ['lilla', 'gem:lille'],
  ['edinburg', 'EDI'], ['lipsia', 'LEJ'], ['posen', 'POZ'], ['tallin', 'TLL'], ['gotemburgo', 'GOT'], ['reikiavik', 'KEF'], ['reykjavik', 'KEF'], ['reikjavik', 'KEF'], ['lofoten', 'gem:lofoten'], ['lofoteninseln', 'gem:lofoten'],
  ['loiretal', 'gem:loire-valley'], ['vallee de la loire', 'gem:loire-valley'], ['valle de la loira', 'gem:loire-valley'], ['valle della loira', 'gem:loire-valley'], ['chateaux de la loire', 'gem:loire-valley'],
  ['costiera amalfitana', 'gem:amalfi-coast'], ['costa amalfitana', 'gem:amalfi-coast'], ['amalfikuste', 'gem:amalfi-coast'], ['amalfikust', 'gem:amalfi-coast'], ['cote amalfitaine', 'gem:amalfi-coast'],
  ['turijn', 'TRN'], ['triest', 'TRS'], ['perouse', 'PEG'], ['perusa', 'PEG'], ['estugarda', 'STR'], ['stoccarda', 'STR'], ['breme', 'BRE'], ['brema', 'BRE'], ['lubecca', 'gem:lubeck'],
  ['zuerich', 'ZRH'], ['brugges', 'gem:bruges'], ['liegi', 'gem:liege'], ['lovanio', 'gem:leuven'], ['namen', 'gem:namur'], ['duinkerke', 'gem:dunkirk'], ['avignone', 'gem:avignon'],
  ['avinon', 'gem:avignon'], ['carcasona', 'CCF'], ['eivissa', 'IBZ'], ['mikonos', 'JMK'], ['miconos', 'JMK'], ['vilna', 'VNO'], ['sofie', 'SOF'], ['sarajewo', 'SJJ'], ['escopia', 'SKP'],
  ['trente', 'gem:trento'], ['aoste', 'gem:aosta'], ['rovigno', 'gem:rovinj'], ['segovie', 'gem:segovia'], ['salamanque', 'gem:salamanca'], ['gerona', 'GRO'], ['gerone', 'GRO'],
  ['krumau', 'gem:cesky-krumlov'], ['krumlov', 'gem:cesky-krumlov'], ['karlsbad', 'gem:karlovy-vary'], ['carlsbad', 'gem:karlovy-vary'], ['hermannstadt', 'SBZ'], ['temeswar', 'TSR'],
  ['upsala', 'gem:uppsala'], ['iraklion', 'HER'], ['candia', 'HER'], ['hania', 'CHQ'], ['la canee', 'CHQ'], ['la canea', 'CHQ'], ['santiago de compostelle', 'SCQ'], ['compostela', 'SCQ'],
  ['cinqueterre', 'gem:cinque-terre'], ['cluj', 'CLJ'], ['den bosch', 'gem:s-hertogenbosch'], ['sint petersburg', 'LED'], ['florenze', 'FLR'], ['sevilha', 'SVQ'], ['san marin', 'gem:san-marino'],
  ['saint marin', 'gem:san-marino'], ['wurzbourg', 'gem:wurzburg'], ['maestricht', 'MST'], ['aix la chapelle', 'gem:aachen'], ['munich', 'MUC'], ['monaco di baviera', 'MUC'],
  ['monaco de baviera', 'MUC'], ['frankfurt am main', 'FRA'], ['nizza', 'NCE'], ['niza', 'NCE'], ['estocolmo', 'ARN'], ['stoccolma', 'ARN'],
  // The case endings and spellings of neighbours who ask in their own language.
  ['pragi', 'PRG'], ['pradze', 'PRG'], ['aten', 'ATH'], ['rzymu', 'FCO'], ['rzymie', 'FCO'], ['lizbony', 'LIS'], ['lizbonie', 'LIS'], ['wiednia', 'VIE'], ['wiedniu', 'VIE'], ['barcelony', 'BCN'], ['barcelonie', 'BCN'],
  ['krakowa', 'KRK'], ['krakowie', 'KRK'], ['florenca', 'FLR'], ['veneza', 'VCE'], ['viena', 'VIE'], ['londyn', 'LHR'], ['londynu', 'LHR'], ['milao', 'MXP'], ['copenhaga', 'CPH'], ['sevilha', 'SVQ'], ['kopenhamn', 'CPH'],
];
// Moods in the everyday and small words of six languages ("dorpjes", "plages",
// "seaside"), beside the guided search's own (guidedSearch.js), folded.
const MOODS = {
  village: ['dorpje', 'dorpjes', 'stadje', 'stadjes', 'dorfchen', 'kleinstadt', 'village charmant', 'villages', 'hameau', 'pueblito', 'pueblitos', 'aldea', 'aldeas', 'paesino', 'paesini', 'paesi', 'cittadina', 'cittadine', 'borgata', 'hamlet', 'hamlets'],
  beach: ['seaside', 'sea', 'ocean', 'coast', 'coastal', 'strandje', 'strandjes', 'strandvakantie', 'badplaats', 'aan zee', 'kust', 'kustplaats', 'strande', 'strandurlaub', 'badeurlaub', 'kuste', 'am meer', 'ostsee', 'bord de mer', 'station balneaire', 'littoral', 'cote', 'playita', 'costa', 'al mar', 'sul mare', 'al mare', 'beach holiday', 'beach town'],
  mountain: ['bergdorp', 'gebergte', 'gebirge', 'bergdorf', 'in den bergen', 'alpin', 'sommets', 'sierra', 'monti'],
  lake: ['meertje', 'seeufer', 'am see', 'bord du lac', 'laghetto', 'lakeside'],
  island: ['eilandje', 'inselchen', 'ilot', 'islita', 'isolotto', 'isola', 'islands', 'isle'],
  hiking: ['wandelvakantie', 'wandeltocht', 'wandelgebied', 'hike', 'hikes', 'walks', 'wanderurlaub', 'wandergebiet', 'randonner', 'marcher', 'excursionismo', 'trekking', 'passeggiate', 'escursione'],
  food: ['lekker eten', 'culinair', 'foodie', 'foodies', 'street food', 'gastronomy', 'gutes essen', 'gut essen', 'bien manger', 'gastronomique', 'comer bien', 'buena comida', 'mangiare bene', 'buon cibo', 'gastronomico', 'wine', 'weingebiet', 'vignobles', 'vinedos', 'vigneti'],
  art: ['museums', 'museumsstadt', 'kunststad', 'culture', 'cultuur', 'kultur', 'cultura', 'galleries', 'arts'],
  nightlife: ['clubs', 'clubbing', 'bars', 'partying', 'party', 'uitgaansleven', 'stappen', 'nachtleben', 'feiern', 'vie nocturne', 'faire la fete', 'vida nocturna', 'salir de fiesta', 'vita notturna'],
  family: ['with kids', 'with children', 'kids', 'kindvriendelijk', 'kindvriendelijke', 'kinderfreundlich', 'kinderfreundliche', 'kinderfreundlicher', 'familienfreundlich', 'familienfreundliche', 'gezinsvriendelijk', 'gezinsvriendelijke', 'familial', 'familiale', 'familiales', 'kid friendly', 'family friendly', 'met kinderen', 'mit kindern', 'kindern', 'avec des enfants', 'avec enfants', 'con ninos', 'con hijos', 'con bambini', 'con i bambini', 'toddler', 'peuter', 'kleuters'],
  romantic: ['romantic', 'romantische', 'romantisches', 'romantiques', 'romanticos', 'romantici', 'romantiche', 'honeymoon', 'huwelijksreis', 'flitterwochen', 'lune de miel', 'luna de miel', 'luna di miele', 'en amoureux'],
  nature: ['nature', 'natuurgebied', 'natuurpark', 'nationaal park', 'naturpark', 'parc naturel', 'parc national', 'parque natural', 'parque nacional', 'parco naturale', 'parco nazionale', 'wildlife', 'forest', 'forests', 'bos', 'bossen', 'wald', 'foret', 'bosque', 'bosco'],
  quiet: ['peaceful', 'calm', 'rustige', 'rustig plekje', 'stille', 'ruhige', 'ruhiger ort', 'calmes', 'paisible', 'tranquilles', 'tranquilos', 'tranquilas', 'tranquille', 'tranquilli', 'pace'],
  castles: ['castle', 'burchten', 'burgen', 'schlosser', 'chateau fort', 'fortezza', 'fortezze', 'alcazar'],
  city: ['citytrip', 'city trip', 'city break', 'stadsreis', 'grote stad', 'stadtetrip', 'stadtereise', 'grossstadt', 'escapade urbaine', 'grande ville', 'escapada urbana', 'gran ciudad', 'grande citta'],
  adventure: ['kayak', 'kajak', 'rafting', 'climbing', 'klimmen', 'klettern', 'escalade', 'escalada', 'arrampicata', 'adventurous', 'avontuurlijk'],
};
// Countries by a name Intl does not give.
const COUNTRY_NAMES = {
  NL: ['holland', 'olanda', 'holanda', 'hollande', 'pays bas', 'paises bajos', 'paesi bassi', 'the netherlands', 'niederlanden', 'den niederlanden'],
  CZ: ['czech republic', 'tschechische republik', 'tschechien', 'republique tcheque', 'republica checa', 'repubblica ceca', 'tsjechische republiek'],
  GB: ['uk', 'the uk', 'england', 'engeland', 'angleterre', 'inglaterra', 'inghilterra', 'great britain', 'britain', 'groot brittannie', 'grossbritannien', 'grande bretagne', 'gran bretana', 'gran bretagna'],
  BA: ['bosnia', 'bosnie', 'bosnien'], MK: ['macedonia', 'mazedonien', 'macedonie', 'macedonie du nord'], CH: ['der schweiz', 'la suisse'], TR: ['turkey'],
};
// "Una isla griega", "Italian villages": the country's adjective beside what is
// looked for. Never on its own: "a French passport" asks about no French place.
const ADJECTIVES = {
  GR: 'greek griekse grieks griechische griechischen griechisches grec grecque grecs grecques griego griega griegos griegas greco greca greci greche',
  IT: 'italian italiaanse italiaans italienische italienischen italienisches italien italienne italiens italiennes italiano italiana italianos italianas italiani italiane',
  ES: 'spanish spaanse spaans spanische spanischen spanisches espagnol espagnole espagnols espagnoles espanol espanola espanoles espanolas spagnolo spagnola spagnoli spagnole',
  PT: 'portuguese portugese portugees portugiesische portugiesischen portugiesisches portugais portugaise portugaises portugues portuguesa portugueses portuguesas portoghese portoghesi',
  FR: 'french franse frans franzosische franzosischen franzosisches francais francaise francaises frances francesa franceses francesas francese francesi',
  DE: 'german duitse duits deutsche deutschen deutsches allemand allemande allemands allemandes aleman alemana alemanes alemanas tedesco tedesca tedeschi tedesche',
  AT: 'austrian oostenrijkse oostenrijks osterreichische osterreichischen osterreichisches autrichien autrichienne autrichiens autrichiennes austriaco austriaca austriacos austriacas austriaci austriache',
  CH: 'swiss zwitserse zwitsers schweizer schweizerische schweizerischen suisse suisses suizo suiza suizos suizas svizzero svizzera svizzeri svizzere',
  HR: 'croatian kroatische kroatisch kroatischen kroatisches croate croates croata croatas croati croate',
  NL: 'dutch nederlandse nederlands niederlandische niederlandischen neerlandais neerlandaise holandes holandesa olandese olandesi',
  BE: 'belgian belgische belgisch belgischen belge belges belga belgas belgi belghe',
  PL: 'polish poolse pools polnische polnischen polonais polonaise polonaises polaco polaca polacos polacas polacco polacca polacchi polacche',
  NO: 'norwegian noorse noors norwegische norwegischen norvegien norvegienne norvegiens norvegiennes noruego noruega noruegos noruegas norvegese norvegesi',
  SE: 'swedish zweedse zweeds schwedische schwedischen suedois suedoise suedoises sueco sueca suecos suecas svedese svedesi',
  DK: 'danish deense deens danische danischen danois danoise danoises danes danesa daneses danesas danese danesi',
  IE: 'irish ierse iers irische irischen irlandais irlandaise irlandaises irlandes irlandesa irlandeses irlandesas irlandese irlandesi',
  GB: 'british english britse engelse britische britischen englische englischen britannique britanniques anglais anglaise anglaises britanico britanica ingles inglesa ingleses inglesas britannico britannica inglese inglesi',
  SI: 'slovenian sloveense slowenische slowenischen slovene slovenes esloveno eslovena sloveno slovena slovene',
  IS: 'icelandic ijslandse islandische islandischen islandais islandaise islandes islandesa islandese islandesi', FI: 'finnish finse finnische finnischen finlandais finlandaise finlandes finlandesa finlandese',
  AL: 'albanian albanese albanische albanischen albanais albanaise albanes albanesa', ME: 'montenegrin montenegrijnse montenegrinische montenegrino montenegrina',
  HU: 'hungarian hongaarse ungarische ungarischen hongrois hongroise hungaro hungara ungherese', CZ: 'czech tsjechische tschechische tschechischen tcheque tcheques checo checa ceco ceca',
  RO: 'romanian roemeense rumanische rumanischen roumain roumaine rumano rumana rumeno rumena', BG: 'bulgarian bulgaarse bulgarische bulgarischen bulgare bulgares bulgaro bulgara', MT: 'maltese maltees maltesische maltais maltes', CY: 'cypriot cypriotische zypriotische chypriote chipriota cipriota',
};
const ADJECTIVE = new Map(Object.entries(ADJECTIVES).flatMap(([cc, l]) => l.split(' ').map((w) => [w, cc])));
const PLACE_NOUN = new Set(('town towns place places destination region coast riviera countryside capital plaats plaatsen stadje stadjes streek kust platteland ort orte region kuste stadtchen lieu lieux region cote campagne '
  + 'lugar lugares region costa posto posti luogo luoghi regione cittadina cittadine').split(' '));
// Walks, rides and swims are looked for around a place, though no vibe says so.
const OUTDOOR = / (?:trails?|walks?|hikes?|bike rides?|cycling|cycle routes?|swim|swimming|wandelroutes?|wandelingen|fietsroutes?|fietstochten|zwemmen|wanderwege?|wanderungen|radwege?|radtouren|schwimmen|baden|sentiers?|randonnees?|balades?|promenades?|baignade|pistes cyclables|nager|baigner|rutas|senderos?|banarse|nadar|sentieri|escursioni|percorsi|piste ciclabili|nuotare) /;
/** What an adjective of a country can stand beside. */
const SCENE = new Set(['vibe', 'extra']);

const fold = (list) => [...new Set(list.map((s) => words(s).join(' ')).filter(Boolean))]
  .sort((a, b) => b.split(' ').length - a.split(' ').length);
const L = {
  couple: fold(COUPLE), solo: fold(SOLO), family: fold(FAMILY), nocar: fold(NOCAR), quiet: fold(QUIET),
  warm: fold(WARM), total: fold(TOTAL), perDay: fold(PER_DAY), plan: fold(PLAN), when: fold(WHEN),
  about: fold(ABOUT), aboutTail: fold(ABOUT_TAIL), origin: fold(ORIGIN), nextMonth: fold(NEXT_MONTH),
  thisMonth: fold(THIS_MONTH), monthMod: fold(MONTH_MOD), euro: fold(EURO_AFTER),
  modes: Object.entries(MODE).map(([k, v]) => [k, fold(v)]),
  // Longest first over all lengths, so French "week end" is never the English week.
  weeks: WEEKS.flatMap(([n, v]) => fold(v).map((x) => [n, [x]])).sort((a, b) => b[1][0].split(' ').length - a[1][0].split(' ').length),
  seasons: SEASONS.map(([m, v]) => [m, fold(v)]),
  feasts: FEASTS.map(([m, v]) => [m, fold(v)]),
  near: fold([...Object.values(NEAR).flat(), 'pres d', 'autour d', 'a cote d', 'aux alentours d', 'aux alentours de', 'du cote d', 'du cote de', 'non loin de', 'pas loin de', 'close to', 'not far from', 'round', 'surroundings of', 'niet ver van', 'dicht bij', 'nicht weit von', 'unweit von', 'rund um',
    'no lejos de', 'alrededor de', 'non lontano da', 'nei pressi di', 'intorno a', 'vicino ad', 'attorno a']),
};
const A = Object.fromEntries(Object.entries({ ...ASKS, need: NEED, car: CAR_WORD, practical: PRACTICAL }).map(([k, v]) => {
  // By first word, longest first: a question is matched against some two thousand phrases.
  const by = new Map();
  for (const ph of fold(v)) {
    const w = ph.split(' ');
    if (!by.has(w[0])) by.set(w[0], []);
    by.get(w[0]).push(w);
  }
  return [k, by];
}));
const A_DAY = new Map(['per day', 'per dag', 'pro tag', 'par jour', 'al dia', 'por dia', 'al giorno'].map((x) => [x.split(' ')[0], [x.split(' ')]]));
A_DAY.set('al', [['al', 'dia'], ['al', 'giorno']]);
A_DAY.set('per', [['per', 'day'], ['per', 'dag']]);
/** Where a phrase of the list stands first, or -1. */
function phraseIn(toks, by) {
  for (let i = 0; i < toks.length; i++) {
    for (const w of by.get(toks[i]) || []) if (w.every((x, j) => toks[i + j] === x)) return i;
  }
  return -1;
}

/**
 * What a question asks, whatever place it is about:
 *   { list: ['when', 'cost', ...] in the order said, compare, better, than,
 *     daytrip, vague, car, practical }
 * `than` is a word that holds two places side by side on its own ("cheaper");
 * `better` counts the weaker ones too ("which is").
 * A question about papers, tolls or tips asks for none of these (`practical`).
 */
export function asksOf(text) {
  const toks = Array.isArray(text) ? text : tokenize(text);
  const at = {};
  for (const k of ['when', 'cost', 'cheap', 'stay', 'todo', 'go', 'compare', 'than', 'which', 'daytrip', 'vague', 'practical']) at[k] = phraseIn(toks, A[k]);
  // "Combien par jour à Sofia, taxis compris" asks what a day costs, whatever is in it.
  const practical = at.practical >= 0 && !(at.cost >= 0 && phraseIn(toks, A_DAY) >= 0);
  // "How long is the flight", "how long does it take to get there" is the way, not the stay.
  if (at.go >= 0) { at.stay = -1; at.cost = -1; at.cheap = -1; }
  // "Combien de jours", "cuánto tiempo": how much of the days, not of the money.
  if (at.stay >= 0 && at.stay === at.cost) at.cost = -1;
  const has = (k) => at[k] >= 0;
  const auto = phraseIn(toks, A.car);
  const car = !practical && auto >= 0 && (phraseIn(toks, A.need) >= 0 || toks.slice(Math.max(0, auto - 2), auto).some((w) => WITHOUT.has(w)));
  const list = practical ? [] : ['when', 'cost', 'stay', 'todo', 'go'].filter(has).sort((a, b) => at[a] - at[b]);
  return { list, first: list[0] || null, compare: has('compare'), better: has('than') || has('which'), than: has('than'), cheap: has('cheap') && !practical, daytrip: has('daytrip'), vague: has('vague'), car, practical };
}

const SIGN = String.fromCharCode(0x20ac);
const MONEY = new RegExp(`^(?:${SIGN}|eur)?([0-9]{1,5})(?:${SIGN}|eur|euro|euros|e)?$`);

const clean = (text) => String(text || '').slice(0, 200).replace(/[¿¡"“”„«»()]/g, ' ')
  // "Riga: when?", "Rome + Florence".
  .replace(/:(?=\s|$)/g, ' ').replace(/\s[+&]\s/g, ' and ');

/** Which words were typed with a capital, beside tokenize()'s; null when the two do not line up. */
function capitalsOf(text, n) {
  const list = clean(text).replace(/(\d)[,.](\d{3})(?!\d)/g, '$1$2').replace(/(\d)\s*k\b/gi, '$1000')
    .replace(/[-'’]/g, ' ').split(/[\s,;/.!?]+/).filter(Boolean);
  return list.length === n ? list.map((w) => /^\p{Lu}/u.test(w)) : null;
}

// "Koeln", "guenstig", "fuer": German typed without its umlauts, read as if it had them.
const plainGerman = (toks, vocab) => toks.map((w) => {
  if (w.length < 4 || !/[aou]e/.test(w) || vocab.byKey.has(w)) return w;
  const bare = w.replace(/([aou])e/g, '$1');
  return vocab.byKey.has(bare) || CUE_WORDS.has(bare) ? bare : w;
});

/** Tokens as the guided search reads them, with "1,500" and "1.500" kept whole. */
export function tokenize(text) {
  const t = clean(text)
    .replace(/(\d)[,.](\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d)\s*k\b/gi, '$1000');
  return words(t);
}

/**
 * The vocabulary Ask reads with: the guided search's own for the reader's
 * language, widened with every language's vibe and area labels and words
 * (people type German into an English page) and with the reviewed lexicon
 * (public/search/ask/lexicon.json, T552) of synonyms and place exonyms.
 */
export function buildAskVocab(ctx) {
  const vocab = buildVocab(ctx);
  const { guided, lexicon, rows } = ctx;
  const addKey = (entry, key) => {
    const k = words(key).join(' ');
    if (!k) return;
    if (!vocab.byKey.has(k)) vocab.byKey.set(k, []);
    const list = vocab.byKey.get(k);
    // "Island" on a German page is Iceland (guidedSearch.js), in English it is any island.
    if (entry.kind === 'vibe' && ctx.lang !== 'en' && list.some((e) => e.kind === 'country')) return;
    if (!list.includes(entry)) list.push(entry);
    if (!entry.keys.includes(k)) entry.keys.push(k);
  };
  const find = (kind, value) => vocab.entries.find((e) => e.kind === kind && e.value === value);
  for (const v of guided?.vibes || []) {
    const e = find('vibe', v.id);
    if (!e) continue;
    for (const lang of LANGS) {
      if (v.label?.[lang]) addKey(e, v.label[lang]);
      for (const w of VIBE_WORDS_I18N[lang]?.[v.id] || []) addKey(e, w);
    }
  }
  for (const [id, list] of Object.entries(MOODS)) {
    const e = find('vibe', id);
    // A word that already means something else here ("costa", "party") keeps that.
    if (e) for (const w of list) if (!vocab.byKey.has(words(w).join(' '))) addKey(e, w);
  }
  for (const a of guided?.areas || []) {
    const e = find('area', a.id);
    if (!e) continue;
    for (const lang of LANGS) if (a.label?.[lang]) addKey(e, a.label[lang]);
  }
  for (const lang of LANGS) {
    let region = null;
    try { region = new Intl.DisplayNames([lang], { type: 'region' }); } catch { /* old engine */ }
    if (!region) continue;
    for (const e of vocab.entries) if (e.kind === 'country') addKey(e, region.of(e.value) || '');
    const mf = new Intl.DateTimeFormat(lang, { month: 'long' });
    for (let m = 1; m <= 12; m++) {
      const e = find('month', m);
      if (e) addKey(e, mf.format(new Date(2026, m - 1, 15)));
    }
  }
  // T1215 (T1153-d): the place linker parseIntent falls back on, when given.
  vocab.link = ctx.link || null;
  const byId = new Map((rows || []).map((p) => [p.id, p]));
  for (const [phrase, , slot, value] of lexicon?.phrases || []) {
    let e = null;
    if (slot === 'place') e = vocab.places.find((x) => x.value === value) || null;
    else if (slot === 'vibe' || slot === 'area' || slot === 'country' || slot === 'extra' || slot === 'sort') e = find(slot, value);
    if (!e && slot === 'place' && byId.has(value)) continue;
    if (e) addKey(e, phrase);
  }
  const placeOf = new Map(vocab.places.map((e) => [e.value, e]));
  for (const [name, id] of EXONYMS) { const e = placeOf.get(id); if (e) addKey(e, name); }
  for (const [cc, names] of Object.entries(COUNTRY_NAMES)) { const e = find('country', cc); if (e) for (const x of names) addKey(e, x); }
  return vocab;
}

// Small words of the six languages, for the places that are also words.
const SMALL = Object.fromEntries(LANGS.map((l) => [l, new Set(STOP[l].split(' '))]));
const STOP_ALL = new Set(LANGS.flatMap((l) => STOP[l].split(' ')).filter((w) => !['place', 'nice'].includes(w)));
// Before the place a way goes to, and before the one it starts from ("de" and "von" are also "of").
const TOWARD = new Set(['to', 'naar', 'nach', 'a', 'ad', 'au', 'vers', 'hasta', 'hacia', 'en', 'in', 'per', 'zu', 'zum', 'into', 'verso', 'till', 'tot', 'bis']);
const ARTICLE = new Set(['the', 'de', 'het', 'den', 'der', 'dem', 'die', 'das', 'la', 'le', 'les', 'l', 'el', 'los', 'las', 'il', 'lo', 'i', 'gli']);
const BETWEEN = new Set(['between', 'tussen', 'zwischen', 'entre', 'tra', 'fra']);
const FROM_WORD = new Set(['from', 'vanaf', 'van', 'von', 'vom', 'vanuit', 'de', 'desde', 'depuis', 'da', 'dal', 'ab', 'aus', 'del', 'd']);
// Never the words that are also "of": "kerstmarkt van Keulen" is the one in Köln.
const AWAY_FROM = new Set(['from', 'vanaf', 'vanuit', 'ab', 'aus', 'depuis', 'desde', 'da', 'dal']);
const FROM_SURE = new Set(['from', 'vanaf', 'vanuit', 'desde', 'depuis', 'da', 'dal', 'ab', 'van', 'von']);
/** What a traveller looks for around a place; the rest (food, art, nightlife) is found in it. */
const AROUND = new Set(['beach', 'lake', 'mountain', 'hiking', 'island', 'nature', 'village', 'adventure', 'castles']);
// Words that carry no wish of their own: never "Viantra can't search for 'can' yet" beside an answer.
const FILLER = new Set(('can could should would do does did is are be it its there my your our how much many need want like please think really see best visit going go take make this that some any will just '
  + 'kan kun kunnen moet zou is er zijn het beste mijn je jij jullie hoe veel graag wat doen zien bezoeken gaan heen deze dit nog al maar dan te om '
  + 'kann konnen soll sollte ist es gibt sind mein meine wie viel man am besten was machen sehen besuchen fahren gerne noch dort hin mal doch zu '
  + 'peux peut puis dois faut est ce c il y a mon ma mes comment qu que quoi faire voir visiter aller s d l j n me on nous plus tres bien fait '
  + 'puedo puede debo deberia es son hay mi mis como que hacer ver visitar ir se me lo le mas muy cual cuales '
  + 'posso puo devo dovrei e sono c ci mio mia come che cosa fare vedere visitare andare si mi piu molto quale quali un una '
  + 'welke welk welcher welche welches welchem einen einem einer eines eine dieser diesen quel quelle quels quelles cette cet cual cuales quali which what whats '
  + 'she he they them us these those there here about someone else also too very quite really currently usually actually still maybe perhaps hello hi hey thanks please '
  + 'wij jullie zij ze hem haar hun ons ook heel erg echt eigenlijk soms misschien hallo hoi bedankt alsjeblieft per dag dagen kwijt ongeveer '
  + 'sie er wir ihr uns auch sehr wirklich eigentlich vielleicht hallo danke bitte pro tag tage ungefahr etwa '
  + 'elle il elles ils t vous aussi vraiment peut etre bonjour merci par jour jours environ journee sur place '
  + 'ella el ellos nosotros tambien realmente quizas hola gracias por favor al dia dias aproximadamente '
  + 'lei lui loro noi anche davvero forse ciao grazie favore al giorno giorni giornata circa si day days daily').split(' '));
/** The words of the question an ask was read from ("how", "much"): never words the search missed. */
function askWords(toks) {
  const out = new Set();
  for (const k of ['when', 'cost', 'cheap', 'stay', 'todo', 'go', 'compare', 'than', 'which', 'daytrip', 'vague', 'car', 'need']) {
    toks.forEach((tok, i) => {
      for (const w of A[k].get(tok) || []) if (w.every((x, j) => toks[i + j] === x)) w.forEach((x) => out.add(x));
    });
  }
  return out;
}
// Every word a list above knows, for plainGerman().
const CUE_WORDS = new Set([...Object.values(A).flatMap((by) => [...by.values()].flat(2)),
  ...[...L.plan, ...L.when, ...L.about, ...L.warm, ...L.family, ...PARTY_PREP, ...Object.keys(NUM), 'schon', 'schone', 'schones', 'konnen', 'mochte'].flatMap((x) => x.split(' '))]);

// ---- The scanner ------------------------------------------------------------

function matchAt(toks, i, phrases, used) {
  for (const ph of phrases) {
    const w = ph.split(' ');
    if (i + w.length > toks.length) continue;
    let ok = true;
    for (let j = 0; j < w.length; j++) {
      if (used[i + j] || toks[i + j] !== w[j]) { ok = false; break; }
    }
    if (ok) return w.length;
  }
  return 0;
}
const take = (used, i, n) => { for (let j = 0; j < n; j++) used[i + j] = true; };
const numOf = (tok, lang) => {
  if (/^[0-9]{1,5}$/.test(tok)) return Number(tok);
  return NO_NUM[lang] === tok ? null : NUM[tok] ?? null;
};
/** One letter wrong, too many, too few or two changed round, after the same first letter: "Decmber", "dgen". */
function slip(a, b) {
  if (a === b || a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y || y.slice(1) === x || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
const dayLike = (w) => !!w && (DAY_WORDS.has(w) || (w.length >= 4 && ['days', 'dagen', 'tagen', 'jours', 'giorni'].some((x) => slip(w, x))));

/** "Donderdag tot zondag", "Fr-So", "vrijdagavond ... zondagmiddag": { days, at: [token indexes] } or null. */
function weekSpan(toks, text) {
  const dayOf = (w) => { for (const { long } of WEEK) { const i = long.findIndex((d) => w === d || (d.length > 5 && w.startsWith(d) && w !== `${d}s`)); if (i >= 0) return i; } return -1; };
  const hits = toks.map((w, i) => ({ i, d: dayOf(w) })).filter((x) => x.d >= 0);
  if (hits.length >= 2) {
    const [a, b] = [hits[0], hits[hits.length - 1]];
    const gap = toks.slice(a.i + 1, b.i);
    // "Monday or Tuesday" is a choice, and "Mondays and Fridays" a habit.
    if (!(gap.length === 1 && (CONNECT.has(gap[0]) || AND.has(gap[0]))) && a.d !== b.d) return { days: ((b.d - a.d + 7) % 7) + 1, at: hits.map((x) => x.i) };
  }
  const s = ` ${String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()} `;
  for (const { short } of WEEK) {
    const m = new RegExp(`[^a-z](${short.join('|')})\\.?(?:\\s?[-/\u2013]\\s?|\\s(?:bis|tot|t/m)\\s)(${short.join('|')})[^a-z]`).exec(s);
    if (!m || m[1] === m[2]) continue;
    const at = toks.findIndex((w, i) => w === m[1] && toks.slice(i + 1, i + 4).includes(m[2]));
    if (at < 0) continue;
    return { days: ((short.indexOf(m[2]) - short.indexOf(m[1]) + 7) % 7) + 1, at: [at, toks.indexOf(m[2], at + 1)] };
  }
  return null;
}

// "San Vicente de la Barquera".
const NAME_WORDS = 5;
/** Every place named in the question, longest name first, never a word the
 *  reader's language uses for something else unless it is the only reading. */
function placeMentions(toks, used, vocab, stop, preferPlace = false, isName = () => true, tongues = ANY) {
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    if (used[i]) continue;
    for (let n = Math.min(NAME_WORDS, toks.length - i); n >= 1; n--) {
      if (toks.slice(i, i + n).some((_, j) => used[i + j])) continue;
      const key = toks.slice(i, i + n).join(' ');
      const list = vocab.byKey.get(key);
      if (!list) continue;
      const places = list.filter((e) => e.kind === 'place');
      if (!places.length || (n === 1 && isName.word?.(i))) break;
      const other = list.some((e) => e.kind !== 'place');
      // A word for something else is the place by its capital only where that is the whole name: "Lagos", not the Alcázar of Segovia.
      // Malta is the country, Monaco the one place of it.
      // "Crete" is the island, not the airport town that is found under its name.
      if (list.some((e) => e.kind === 'area')) break;
      // "Bergen" is mountains in Dutch and German, and only the town in English.
      const owned = places.some((e) => (e.own ? e.own.has(key) : words(String(e.label).replace(/\s*\(.*$/, '')).join(' ') === key));
      const foreign = n === 1 && WORD_IN.has(key) && !ordinary(key, tongues);
      if (n === 1 && ordinary(key, tongues) ? !isName(i) || (other && !preferPlace && !MEANT.has(isName(i))) : n === 1 && !foreign && (stop.has(key) || (other && !preferPlace && isName(i) !== BESIDE && !(isName(i) === SURE && (places.some((e) => e.only) || !list.some((e) => e.kind === 'country')) && owned)))) break;
      // "In campo" is in the field: a second name of a place that is a word is that place only with its capital.
      if (n === 1 && !owned && worded(key, tongues) && !MEANT.has(isName(i))) break;
      // "Freiburg Schweiz": the country behind the name says which of the two it is.
      const land = landOf(vocab, toks[i + n]) || [];
      const best = [...places].sort((a, b) => land.includes(b.cc) - land.includes(a.cc) || (b.weight || 0) - (a.weight || 0))[0];
      out.push({ i, n, id: best.value, entry: best });
      i += n - 1;
      break;
    }
  }
  return out;
}

const ANY = new Set(['any', 'en']);
/** Asked for a place to go to, or on the way out, whatever else is in the line. */
const ANYWHERE = / (?:leav(?:e|ing)|depart(?:ing)?|start(?:ing)?|vertrek(?:ken)?|weg|wegfliegen|abreisen|losfahren|starten|part(?:ir|ons|ant|ire|iamo|endo|enza)|salir|salimos|saliendo|where|anywhere|somewhere|places?|destinations?|trips?|getaways?|waar|ergens|plekken|bestemming(?:en)?|uitstapjes?|wohin|irgendwohin|irgendwo|orte|ziele?|ausfluge?|reise|ou|quelque part|endroits?|destinations|voyage|escapades?|donde|adonde|algun|algunos|sitios?|lugares?|destinos?|viajes?|escapadas?|dove|posti?|mete|destinazioni|viaggi?o?|gite?|escursion[ei]) /;
/** The countries a word names, or nothing. */
const landOf = (vocab, w) => vocab.byKey.get(w)?.filter((e) => e.kind === 'country').map((e) => e.value);
/** What follows a place that opens the question. */
const FOLLOWS = new Set('with without for in met zonder voor mit ohne im avec sans pour con sin para senza per'.split(' '));
/** A name by its capital in the middle of a sentence: "in Bergen" is no mountain. */
const SURE = 'sure';
/** A name by the place it is held against: "Lagos o Tavira" is no lake. */
const BESIDE = 'beside';
const MEANT = new Set([SURE, BESIDE]);
/**
 * Whether a word that is also a place (WORD_IN) is meant as the place: it is the
 * whole question, or it has a place's capital, or it stands where a place
 * stands: after "to" or "in", or beside an "or" with another place.
 */
function nameTest(toks, typed, vocab, lang, tongues) {
  // A line that is all capitals ("Nice Beaches With Kids") tells nothing by them.
  const caps = typed?.length > 3 && typed.every(Boolean) ? null : typed;
  const isPlace = (w) => vocab.byKey.get(w)?.some((e) => e.kind === 'place');
  const only = (w) => (vocab.byKey.get(w)?.every((e) => e.kind === 'place') && !ordinary(w, tongues) ? BESIDE : true);
  const anyCaps = !!caps?.some((c, i) => c && i > 0);
  const near = new Set(L.near.map((x) => x.split(' ').pop()));
  // What can follow a place in lower case: nothing, a month, a figure, a small word. "In nice weather" is no place.
  const ends = (w) => !w || /^[0-9]/.test(w) || BEFORE_PLACE.has(w) || CONNECT.has(w) || AND.has(w) || STOP_ALL.has(w) || vocab.byKey.get(w)?.some((e) => e.kind === 'month' || e.kind === 'place');
  // "Nice in spring", "Split with kids": first, then when or for how long.
  const timed = (i) => /^[0-9]/.test(toks[i] || '') || NUM[toks[i]] || vocab.byKey.get(toks[i])?.some((e) => e.kind === 'month') || L.seasons.some(([, list]) => list.includes(toks[i]));
  const test = (i) => {
    const w = toks[i];
    if (toks.length === 1) return true;
    const [prev, next] = [toks[i - 1], toks[i + 1]];
    const here = worded(w, tongues);
    const starts = i === 0 && caps?.[0];
    if (starts && !here && FOLLOWS.has(next)) return SURE;
    // "Tomar (Portugal): qué ver": the name with its own country behind it is that place, whatever the word says.
    if ((caps?.[i] || toks.length === 2) && landOf(vocab, next)?.some((cc) => vocab.byKey.get(w)?.some((p) => p.cc === cc))) return SURE;
    // "cork à vélo", "derby met 100 euro": an English word before a small word of the language that is asked in.
    if (i === 0 && !here && WORD_IN.has(w) && SMALL[lang]?.has(next) && !SMALL.en.has(next)) return SURE;
    if (i === 0 && !['fur', 'oder', 'regen'].includes(w) && (timed(1) || (['in', 'im', 'en', 'a', 'for', 'voor', 'pour', 'para', 'per', ...(here && lang === 'de' ? [] : ['with', 'met', 'mit', 'avec', 'con'])].includes(next) && timed(2)))) return starts && lang !== 'de' ? SURE : true;
    // "Leek with kids", "Worth for a weekend": a word with something said of it, and in German only one that is no German word.
    if (starts && FOLLOWS.has(next) && lang !== 'de') return SURE;
    if (starts && lang !== 'de' && !here) return next && !STOP_ALL.has(next) && WORD_IN.get(w)?.includes('en') ? false : SURE;
    if (i > 0 && caps?.[i] && !(lang === 'de' && here)) return SURE;
    if (CONNECT.has(next) && isPlace(toks[i + 2]) && w !== 'oder') return only(toks[i + 2]);
    if (CONNECT.has(prev) && isPlace(toks[i - 2]) && w !== 'oder') return only(toks[i - 2]);
    const placed = BEFORE_PLACE.has(prev) || (near.has(prev) && !(prev === 'a' && lang === 'en')) || (prev === 'a' && lang !== 'en') || (prev === 'en' && lang !== 'nl');
    if (!placed || w === 'fur' || w === 'oder' || (w === 'regen' && prev !== 'in' && prev !== 'nach')) return false;
    // German writes every noun with a capital, so there the small word before it has to carry it.
    if (caps?.[i]) return true;
    // "Naar de bergen": in Dutch no town has an article of its own before it.
    return !(anyCaps && lang !== 'de') && !(lang === 'nl' && here && (prev === 'de' || prev === 'het')) && ends(next);
  };
  test.word = (i) => !typed?.[i] && onlyWord(toks[i], toks[i - 1], toks[i + 1], lang);
  return test;
}

/** The vocabulary with those words taken out where they are only words. */
function maskedVocab(vocab, blocked) {
  if (!blocked.size) return vocab;
  const byKey = {
    get: (k) => {
      const list = vocab.byKey.get(k);
      if (!list || !blocked.has(k)) return list;
      const rest = list.filter((e) => e.kind !== 'place');
      return rest.length ? rest : undefined;
    },
    keys: () => vocab.byKey.keys(),
  };
  return { ...vocab, byKey };
}

/** The place the way starts from, when a second place says where it goes:
 *  "van A naar B", "de A à B", "a B da A", "A to B". Two indexes, or null. */
function wayOf(toks, mentions, go) {
  for (let k = 0; k < mentions.length - 1; k++) {
    const [a, b] = [mentions[k], mentions[k + 1]];
    const gap = toks.slice(a.i + a.n, b.i);
    if (gap.length > 4) continue;
    const [pa, pb] = [toks[a.i - 1], toks[b.i - 1]];
    const toB = gap.length > 0 && TOWARD.has(pb);
    if (FROM_WORD.has(pa) && toB) return { from: a, to: b };
    if (gap.length > 0 && gap.length <= 2 && FROM_SURE.has(pb) && (TOWARD.has(pa) || go)) return { from: b, to: a };
    if (gap.length > 0 && go && FROM_WORD.has(pb) && TOWARD.has(pa)) return { from: b, to: a };
    if (gap.length === 1 && toB && !AND.has(pb) && !['in', 'per'].includes(pb)) return { from: a, to: b };
    if (gap.length === 0 && go) return { from: a, to: b };
  }
  // "The connection in Zurich is gone, how do I get to Chur": the last one, after a word for the way there.
  const [a, b] = mentions;
  if (go && mentions.length === 2 && TOWARD.has(toks[b.i - 1]) && !toks.slice(a.i + a.n, b.i).some((w) => CONNECT.has(w))) return { from: a, to: b };
  return null;
}

// From this many days on a land with a mood ("ten days in Croatia, some beach") is a trip through it, not a list.
const LONG = 5;
// A single word shorter than this is never sent to the linker on its own.
const LINK_MIN = 4;

/**
 * The longest run of unknown words the place linker links with confidence:
 * { id, words } or null. Runs of up to three neighbouring unknown words,
 * longest first; `link` is ctx.link (a mention -> linkPlace result).
 */
export function linkUnknownPlace(unknown, link, stop = new Set()) {
  if (!link || !unknown?.length) return null;
  const list = unknown.filter((w) => w && !stop.has(w));
  for (let n = Math.min(3, list.length); n >= 1; n--) {
    for (let i = 0; i + n <= list.length; i++) {
      const run = list.slice(i, i + n);
      if (n === 1 && run[0].length < LINK_MIN) continue;
      if (/^\d+$/.test(run.join(''))) continue;
      const r = link(run.join(' '));
      if (r?.confident && r.linked?.id) return { id: r.linked.id, words: run };
    }
  }
  return null;
}

/**
 * The question as one Intent.
 *
 *   ctx: { vocab (buildAskVocab), lang, now: Date, steps?, link? }
 *   link defaults to vocab.link (buildAskVocab's ctx.link).
 */
export function parseIntent(text, ctx) {
  const { vocab, lang = 'en' } = ctx;
  const now = ctx.now || new Date();
  const steps = ctx.steps || BUDGET_STEPS;
  const typed = tokenize(text);
  const caps = capitalsOf(text, typed.length);
  const toks = lang === 'de' ? plainGerman(typed, vocab) : typed;
  const asks = asksOf(toks);
  const used = toks.map(() => false);
  const stop = new Set(`${STOP.en} ${STOP[lang] || ''}`.split(' '));
  const cues = { plan: false, when: false, about: false, total: false };
  const budget = {};
  const extra = {};
  let monthRange = null;
  let month = null;
  const num = (w) => numOf(w, lang);
  // Dutch "meer" is a lake, and "more" in "niet meer dan 3 uur".
  toks.forEach((w, i) => { if (w === 'meer' && (toks[i + 1] === 'dan' || ['niet', 'geen', 'nog', 'wat', 'iets', 'veel'].includes(toks[i - 1]))) used[i] = true; });
  // A long month with one letter wrong is that month ("Decmber").
  toks.forEach((w, i) => {
    if (w.length < 6 || vocab.byKey.has(w)) return;
    const k = vocab.entries.filter((x) => x.kind === 'month').flatMap((x) => x.keys).find((x) => x.length >= 7 && slip(w, x));
    if (k) toks[i] = k;
  });
  // "In May or in August": two months held side by side ask when to go.
  const said2 = toks.map((w, i) => ({ i, m: vocab.byKey.get(w)?.find((x) => x.kind === 'month')?.value })).filter((x) => x.m);
  const pair = said2.length === 2 && said2[0].m !== said2[1].m && toks.slice(said2[0].i + 1, said2[1].i).length <= 4
    && toks.slice(said2[0].i + 1, said2[1].i).some((w) => CHOICE.has(w)) ? said2.map((x) => x.m) : null;
  if (pair) { cues.when = true; said2.forEach((x) => { used[x.i] = true; }); monthRange = pair; }

  // "Ponte di Legno", "Cinque Terre", "Tre Cime": a name of more words is one name, and none of its words is a bridge day or a figure.
  // "Worth with kids": so is a place that opens the question with something said of it.
  const tongues = tonguesOf(toks, lang);
  const isName = nameTest(toks, caps, vocab, lang, tongues);
  const held = [];
  for (let i = 0; i < toks.length; i++) {
    for (let n = Math.min(NAME_WORDS, toks.length - i); n >= (WORD_IN.has(toks[i]) && isName(i) === SURE ? 1 : 2); n--) {
      const run = toks.slice(i, i + n);
      if (used.slice(i, i + n).some(Boolean) || run.some((w) => /^\d/.test(w)) || (n > 1 && run.every((w) => STOP_ALL.has(w)))) continue;
      if (!vocab.byKey.get(run.join(' '))?.some((e) => e.kind === 'place' || e.kind === 'area')) continue;
      for (let j = i; j < i + n; j++) { used[j] = true; held.push(j); }
      i += n - 1;
      break;
    }
  }

  // Pass 1: the question words and the trip around the place.
  for (let i = 0; i < toks.length; i++) {
    if (used[i]) continue;
    let n;
    if ((n = matchAt(toks, i, L.nocar, used))) { extra.nocar = true; take(used, i, n); continue; }
    if ((n = matchAt(toks, i, L.quiet, used))) { extra.quiet = true; take(used, i, n); continue; }
    if ((n = matchAt(toks, i, L.plan, used))) {
      cues.plan = true;
      if (toks.slice(i, i + n).join(' ').includes('road')) budget.mode = 'car';
      take(used, i, n); continue;
    }
    if ((n = matchAt(toks, i, L.when, used))) { cues.when = true; take(used, i, n); continue; }
    if ((n = matchAt(toks, i, L.about, used))) { cues.about = true; take(used, i, n); continue; }
    if ((n = matchAt(toks, i, L.nextMonth, used))) { month = (now.getMonth() + 1) % 12 + 1; take(used, i, n); continue; }
    if ((n = matchAt(toks, i, L.thisMonth, used))) { month = now.getMonth() + 1; take(used, i, n); continue; }
    let hit = false;
    for (const [m, list] of L.feasts) {
      if ((n = matchAt(toks, i, list, used))) {
        month = m ?? month;
        if (m == null) cues.market = asTyped(text, [toks.slice(i, i + n).join(' ')]);
        take(used, i, n); hit = true; break;
      }
    }
    if (hit) continue;
    for (const [m, list] of L.seasons) {
      if ((n = matchAt(toks, i, list, used))) { monthRange = m; take(used, i, n); hit = true; break; }
    }
    if (hit) continue;
    if (ONE_WEEK.has(toks[i]) && WHICH_WEEK.has(toks[i - 1])) { used[i] = true; continue; }
    for (const [days, list] of L.weeks) {
      // "What does one day in Rome cost" asks for a price, not a trip of a day.
      if ((n = matchAt(toks, i, list, used))) { if (days > 1 || !asks.list.includes('cost')) budget.days = days; take(used, i, n); hit = true; break; }
    }
    if (hit) continue;
    for (const [k, list] of TOGETHER) {
      // "In tre giorni", "à trois heures": a figure of something else.
      if ((n = matchAt(toks, i, list, used)) && !dayLike(toks[i + n]) && !NIGHT_WORDS.has(toks[i + n]) && !/^(?:heures?|h|km|euros?|ore|settimane|semaines|mesi|mois|stelle|etoiles)$/.test(toks[i + n] || '')) { budget.adults = k; take(used, i, n); hit = true; break; }
    }
    if (hit) continue;
    if ((n = matchAt(toks, i, L.couple, used))) { budget.adults = 2; take(used, i, n); continue; }
    if ((n = matchAt(toks, i, L.solo, used))) { budget.adults = 1; take(used, i, n); continue; }
    if ((n = matchAt(toks, i, L.family, used))) {
      budget.family = true; take(used, i, n);
      const k = num(toks[i + n] || '');
      if (k != null && k >= 2 && k <= 10) { budget.adults = 2; budget.children = Math.max(0, k - 2); used[i + n] = true; }
      continue;
    }
    for (const [mode, list] of L.modes) {
      if ((n = matchAt(toks, i, list, used))) { budget.mode = mode; take(used, i, n); hit = true; break; }
    }
    if (hit) continue;
    if ((n = matchAt(toks, i, L.total, used))) { cues.total = true; take(used, i, n); continue; }
    if ((n = matchAt(toks, i, L.warm, used))) { extra.warm = true; take(used, i, n); continue; }
    if ((n = matchAt(toks, i, L.monthMod, used))) {
      // Only before a month ("late october"), so "fine" and "mid" stay words elsewhere.
      const next = vocab.byKey.get(toks[i + n]);
      if (next?.some((e) => e.kind === 'month')) { take(used, i, n); continue; }
    }
    // A figure: days, people, children, or money.
    const tok = toks[i];
    const whole = tok.match(DAY_COMPOUND);
    if (whole) { budget.days = NUM[whole[1]]; take(used, i, 1); continue; }
    const k = num(tok);
    const after = toks[i + 1] || '';
    const after2 = toks.slice(i + 1, i + 3).join(' ');
    if (k != null && (dayLike(after) || NIGHT_WORDS.has(after))) {
      budget.days = NIGHT_WORDS.has(after) ? k + 1 : k; take(used, i, 2); continue;
    }
    if (k != null && (PEOPLE_WORDS.has(after) || PEOPLE_WORDS.has(after2))) {
      budget.adults = k; take(used, i, PEOPLE_WORDS.has(after2) ? 3 : 2); continue;
    }
    if (k != null && CHILD_WORDS.has(after)) { budget.children = k; take(used, i, 2); continue; }
    if (k != null && k <= 10 && !/^[0-9]/.test(tok) && PARTY_PREP.has(toks[i - 1] || '')) {
      budget.adults = k; take(used, i, 1); if (used[i - 1] === false) used[i - 1] = true; continue;
    }
    if (k != null && k <= 10 && /^[0-9]/.test(tok) && PARTY_PREP.has(toks[i - 1] || '') && !DAY_WORDS.has(after)) {
      budget.adults = k; take(used, i, 1); continue;
    }
    const money = tok.match(MONEY);
    if (money && Number(money[1]) >= 20) {
      const eur = Number(money[1]);
      take(used, i, 1);
      let j = i + 1;
      const e = matchAt(toks, j, L.euro, used);
      if (e) { take(used, j, e); j += e; }
      const pd = matchAt(toks, j, L.perDay, used);
      if (pd) take(used, j, pd);
      const tt = matchAt(toks, j, L.total, used);
      if (tt) { take(used, j, tt); cues.total = true; }
      if (pd || (eur < 300 && !tt && !cues.total)) budget.perDay = eur;
      else budget.total = eur;
      continue;
    }
  }
  const span = budget.days ? null : weekSpan(toks, text);
  if (span) { budget.days = span.days; for (const i of span.at) used[i] = true; }
  if (budget.perDay && cues.total && !budget.total && budget.perDay >= 200) {
    budget.total = budget.perDay; delete budget.perDay;
  }
  // A small "for 2" read as money before the money cue came: never under 20.

  // "Combien faut-il prévoir par jour" plans the money, not the days.
  if (asks.first === 'cost' && !budget.days) cues.plan = false;

  // Pass 2: where from ("from Biarritz"), then the places asked about.
  for (const i of held) used[i] = false;
  let around = null;
  let homeward = false;
  for (let i = 0; i < toks.length; i++) {
    if (used[i]) continue;
    const n = matchAt(toks, i, L.origin, used);
    if (!n) continue;
    if (toks.slice(Math.max(0, i - 2), i).some((w) => HOMEWARD.has(w))) { homeward = true; take(used, i, n); continue; }
    const ms = placeMentions(toks.slice(0, i + n + 4), used.map((u, j) => u || j < i + n), vocab, new Set());
    const m = ms.find((x) => x.i === i + n);
    // "Day trips from Florence" stay around Florence; "from Florence" alone is where the way starts.
    if (m && asks.daytrip) { around = m.id; take(used, i, n + m.n); } else if (m) { budget.origin = m.id; take(used, i, n + m.n); }
  }
  // After "when", "what is" or "plan" a name is read as the place first
  // ("when to go to Bergen" is the city, not the Dutch for mountains).
  const asked = asks.list.length > 0 || asks.compare || asks.car;
  let mentions = placeMentions(toks, used, vocab, stop, cues.when || cues.about || cues.plan || asked, isName, tongues);
  const verb = asks.compare;
  homeward = homeward && mentions.length >= 2;
  const way = !verb && !homeward && mentions.length >= 2 ? wayOf(toks, mentions, asks.first === 'go' || !!budget.mode) : null;
  // A route from one place to the next is a trip through both.
  if (way && !(cues.plan && budget.mode === 'car')) {
    budget.origin = way.from.id; take(used, way.from.i, way.from.n);
    mentions = mentions.filter((m) => m !== way.from);
  }
  const gapOf = (k) => toks.slice(mentions[k].i + mentions[k].n, mentions[k + 1].i);
  const gaps = mentions.slice(1).map((_, k) => gapOf(k));
  const said = (gap, list) => gap.some((w) => list.has(w));
  // "Billund mit dem ganzen Legokram oder doch Odense": the "or" stands right before the second name.
  const late = (g) => g.length > 3 && g.slice(-2).some((w) => CHOICE.has(w) && !(w === 'of' && lang !== 'nl') && !(w.length === 1 && !['es', 'it'].includes(lang)));
  const joined = gaps.some((g) => (g.length <= 3 && said(g, CONNECT) && !(g.length === 1 && g[0] === 'que' && !asks.better)) || late(g));
  const listed = gaps.some((g) => g.length === 0) || gaps.every((g) => g.length <= 1 && said(g, AND));
  // "Villages between Florence and Siena" is looked for on the way, not a choice.
  const between = !verb && !joined && !asks.better && BETWEEN.has(toks[(mentions[0]?.i ?? 0) - 1]);
  const isCompare = mentions.length >= 2 && !homeward && !between && !(cues.plan && !verb) && (verb || joined
    || (asks.better && !cues.when) || (listed && asks.first === 'cost')
    // "Rome and Naples", with nothing asked: side by side.
    || (listed && !budget.days && !asked && !cues.when && !budget.total));
  const one = mentions[0];

  let type = 'find';
  if (isCompare) type = 'compare';
  else if (cues.plan || homeward) type = 'plan';
  else if (one && cues.when) type = 'when';
  else if (one && cues.about) type = 'about';
  else if (budget.total) type = 'budget';

  // The places of a when, about, plan or compare question are its subject,
  // not a place to search around; take them out before the guided parse.
  const places = [];
  const compare = [];
  let aroundSaid = false;
  if (type === 'compare') {
    for (const m of mentions) { if (!compare.includes(m.id)) compare.push(m.id); take(used, m.i, m.n); }
    for (let i = 0; i < toks.length; i++) if (!used[i] && CONNECT.has(toks[i])) used[i] = true;
  } else if (one) {
    // "Beaches near Split", "villages Split": looked for around it. "Food in
    // Split", "Split with kids", "is Split good for beaches": about it.
    let to = one.i;
    while (to > 0 && ARTICLE.has(toks[to - 1]) && L.near.some((p) => ` ${toks.slice(0, to - 1).join(' ')}`.endsWith(` ${p}`))) to -= 1;
    const before = toks.slice(0, to).join(' ');
    const nearWord = L.near.find((p) => ` ${before}`.endsWith(` ${p}`));
    aroundSaid = !!nearWord || BETWEEN.has(toks[one.i - 1]);
    // The words of "du côté de" are no coast.
    if (nearWord) take(used, to - nearWord.split(' ').length, nearWord.split(' ').length);
    const nearSaid = asks.daytrip || BETWEEN.has(toks[one.i - 1]) || !!nearWord;
    const left = toks.filter((_, i) => !used[i] && !(i >= one.i && i < one.i + one.n)).join(' ');
    const scene = left ? partsToFacets(parseQuery(`${left} `, vocab, lang).parts, steps) : {};
    const looks = AROUND.has(scene.vibe) || (scene.nb || []).length > 0 || OUTDOOR.test(` ${left} `);
    const question = asked || cues.plan || cues.when || cues.about || !!budget.days || QUESTION.has(toks[0]);
    // "When does the lavender flower around Gordes": its months, with nothing to look for there.
    if (nearSaid && !cues.plan && !(cues.when && !looks && !asks.daytrip)) { around ||= one.id; take(used, one.i, one.n); }
    else if (looks && !question) { around = one.id; take(used, one.i, one.n); }
    else {
      // "Arrive in Porto on Friday, leave Lisbon on Tuesday": some days and two places are one trip.
      const many = type === 'plan' || (budget.days && (listed || (!way && !asks.first && mentions.length === 2))) ? mentions : [one];
      for (const m of many) { if (!places.includes(m.id)) places.push(m.id); }
      for (const m of mentions) take(used, m.i, m.n);
      if (type === 'find' || type === 'budget' || type === 'about') {
        type = asks.first === 'stay' && !budget.days ? 'plan' : asks.first === 'when' ? 'when' : places.length > 1 ? 'plan' : 'about';
      } else if (type === 'when' && asks.first && asks.first !== 'when' && asks.list.includes('stay')) type = 'plan';
    }
  }
  if (cues.about) for (let i = 0; i < toks.length; i++) {
    const n = matchAt(toks, i, L.aboutTail, used);
    if (n) take(used, i, n);
  }
  // A word that is only a word here ("nice", "für", "best") is no place below either.
  const blocked = new Set(toks.filter((w, i) => !used[i] && ((ordinary(w, tongues) && !isName(i)) || isName.word(i))));
  const read = maskedVocab(vocab, blocked);
  // Said as a thing ("un león"): no name for scope.js either.
  const things = toks.filter((w, i) => blocked.has(w) && isName.word(i));
  // Only a word of another language: "split the cost" is no question about Split, "motel one reading parkplatz" may be one about Reading.
  const strange = [...blocked].filter((w) => w.length > 2 && !STOP_ALL.has(w) && !FILLER.has(w) && !worded(w, tongues) && !things.includes(w));
  const word = strange.length === 1 ? strange[0] : null;

  const rest = toks.filter((_, i) => !used[i]).join(' ');
  // A whole question, never a word still being typed: the trailing space
  // keeps parseQuery from holding the last word back as a fragment.
  let parsed = parseQuery(`${rest} `, read, lang);
  // "City" is the weakest vibe: beside another ("a romantic city break") the
  // other one is what was asked for.
  if (parsed.parts.some((p) => p.kind === 'vibe' && p.value === 'city')) {
    const bare = rest.split(' ').filter((w) => !CITY_WORDS.has(w)).join(' ');
    const again = parseQuery(`${bare} `, read, lang);
    if (again.parts.some((p) => p.kind === 'vibe' && p.value !== 'city')) parsed = again;
  }
  const facets = partsToFacets(parsed.parts, steps);
  // "A flight from Bari to anywhere in Germany": the country is where it goes, the place where it starts.
  const land0 = facets.country && !compare.length && places.length === 1 && asks.list.includes('go') && !['when', 'cost', 'stay'].includes(asks.first)
    ? vocab.entries.find((x) => x.kind === 'country' && x.value === facets.country) : null;
  if (land0 && !around && one.entry.sub && !land0.keys.includes(words(one.entry.sub).join(' '))) {
    budget.origin = places.pop();
    type = 'find';
  }
  // "Christmas markets from Utrecht": the market is somewhere else, the town is where it starts.
  if (cues.market && places.length === 1 && !around && mentions.length === 1 && AWAY_FROM.has(toks[mentions[0].i - 1])) {
    budget.origin = places.pop();
    type = 'find';
  }
  // Another place in what is left over is not looked around when the question is about a named one.
  if (places.length || compare.length) delete facets.near;
  if (around) { facets.near = around; delete facets.area; delete facets.country; }
  let unknown = parsed.unknown;
  if (!facets.near && !facets.area && !facets.country && !places.length && !compare.length) {
    const i = unknown.findIndex((w) => ADJECTIVE.has(w));
    if (i >= 0 && besideScene(toks, unknown[i], vocab)) { facets.country = ADJECTIVE.get(unknown[i]); unknown = unknown.filter((_, j) => j !== i); }
  }
  // One vibe slot, but a beach or a lake beside another vibe ("a seaside
  // town with great seafood") is still asked for: it becomes the close-by
  // extra, so the answer keeps both.
  // One word is one reading (T1206, T1141-i): Dutch "meer" is a lake and
  // German "Meer" the sea, so a word the vibe was already read from never
  // adds the other one as well ("rustig dorp aan een meer" is no beach).
  const restToks = rest.split(' ');
  const vibeKeys = new Set(vocab.entries.find((x) => x.kind === 'vibe' && x.value === facets.vibe)?.keys || []);
  for (const [vibe, nb] of [['beach', 'beach'], ['lake', 'lake']]) {
    if (!facets.vibe || facets.vibe === vibe) continue;
    const e = vocab.entries.find((x) => x.kind === 'vibe' && x.value === vibe);
    const said = e?.keys.some((k) => {
      if (vibeKeys.has(k)) return false;
      const w = k.split(' ');
      return restToks.some((_, i) => w.every((x, j) => restToks[i + j] === x));
    });
    if (said) facets.nb = [...new Set([...(facets.nb || []), nb])];
  }
  // T1215 (T1153-d): no known place was named, but a word left unknown
  // links to one (a typo, a sound-alike): read it as that place.
  const link = ctx.link || vocab.link || null;
  if (link && !mentions.length && !facets.near && !facets.area && !facets.country && !budget.origin) {
    const hit = linkUnknownPlace(unknown, link, stop);
    if (hit) {
      const gone = new Set(hit.words);
      unknown = unknown.filter((w) => !gone.has(w));
      if (type === 'find' && (cues.when || cues.about)) type = cues.when ? 'when' : 'about';
      if (type === 'when' || type === 'about' || type === 'plan') places.push(hit.id);
      else if (type === 'find' || type === 'budget') {
        facets.near = hit.id;
        // A place and nothing to look for around it is a question about it.
        if (!facets.vibe && !facets.nb && !facets.budget && !budget.total && !extra.nocar && !extra.quiet) {
          places.push(hit.id); delete facets.near; type = 'about';
        }
      }
    }
  }
  // A quiet place alone is a place out of the crowds too.
  if (facets.vibe === 'quiet') extra.quiet = true;
  // A lone place with a month and nothing else is a question about it
  // ("Annecy in August"), not a search around it.
  if (type === 'find' && facets.near && !around && !facets.vibe && !facets.nb && !facets.budget && facets.month
    && !extra.nocar && !extra.quiet && !budget.total) {
    places.push(facets.near); delete facets.near; delete facets.area; delete facets.country;
    type = 'about';
  }
  const lone = parsed.parts.length === 1 && parsed.parts[0].kind === 'place' && !places.length && !around;
  if (lone && type === 'find') { type = 'about'; places.push(parsed.parts[0].value); }
  if (type === 'find' && facets.near) type = 'near';
  // "What is there to see around Rome" asks for the places near it, "is a day trip to Siena worth it" about Siena.
  if (type === 'about' && facets.near && !places.length) {
    if (aroundSaid || !one || Object.keys(facets).length > 1) type = 'near';
    else { places.push(one.id); delete facets.near; around = null; }
  }
  if (type === 'plan' && facets.near && !places.length) { places.push(facets.near); }
  // "Ten days in Portugal" is a trip there, said without the word plan.
  if (type === 'find' && budget.days && (facets.country || facets.area) && (!facets.vibe || facets.vibe === 'family' || budget.days >= LONG) && !facets.nb && !facets.budget && !asks.practical
    && !['when', 'cost'].includes(asks.first) && !asks.car && !extra.warm) type = 'plan';
  if (type === 'find' && asks.list.includes('stay') && (facets.country || facets.area) && !asks.practical && !unknown.some((w) => w.length > 3 && !CUE_WORDS.has(w) && !FILLER.has(w))) type = 'plan';
  if (month) facets.month = month;
  if (pair) delete facets.month;
  if (extra.nocar) facets.nocar = true;
  if (extra.quiet) facets.quiet = true;
  if (extra.warm) facets.warm = true;
  if (budget.perDay) facets.budget = budgetStep(budget.perDay, steps);
  if (facets.sort == null && type === 'when' && /cheap|goedko|billig|gunstig|pas cher|barat|economic/.test(rest)) facets.sort = 'cost';
  for (const k of Object.keys(facets)) if (facets[k] == null) delete facets[k];
  // "Umbria", "Scotland": a part of the country, and the answer stands on that part.
  const land = (facets.country && parsed.parts.find((p) => p.kind === 'country' && p.value === facets.country && p.ground)?.ground) || null;
  // The Ardennes lie in three countries, so there the places say where, not a country.
  if (land && !land.cc) delete facets.country;
  // "Malerweg", "GR34": a trail that is named is walked.
  if (land?.trail && !facets.vibe && type === 'find') facets.vibe = 'hiking';
  // Beside something that was read, a small word is no word the search missed.
  if (places.length || compare.length || Object.keys(facets).length || land || budget.total || asks.vague) {
    const heard = asks.practical ? new Set() : askWords(toks);
    unknown = unknown.filter((w) => !FILLER.has(w) && !heard.has(w));
  }
  // "The steam train from Keighley, does it run every day": a question about Keighley, and no wish for a trip that starts there.
  const wishes = Object.keys(facets).length || places.length || compare.length || month || budget.days || budget.total || asks.vague || asks.list.includes('go');
  const onlyFrom = type === 'find' && !!budget.origin && !wishes && unknown.some((w) => w.length > 3 && !FILLER.has(w)) && !ANYWHERE.test(` ${toks.join(' ')} `);

  // A wish nothing here holds data on (notHeld.js), unless its words are part of a place's name.
  const wish = cues.market ? null : unheld(toks);
  const named = wish && mentions.some((m) => m.i < wish.i + wish.n && wish.i < m.i + m.n);
  // Food and nights out are filters of ours: "wine tasting" gets the towns for it.
  const ours = wish && vocab.byKey.get(toks.slice(wish.i, wish.i + wish.n).join(' '))?.some((e) => e.kind === 'vibe' && ['food', 'nightlife'].includes(e.value));
  const lacks = cues.market || (wish && !named && !ours ? asTyped(text, [toks.slice(wish.i, wish.i + wish.n).join(' ')]) || toks.slice(wish.i, wish.i + wish.n).join(' ') : null);

  return {
    type,
    facets,
    monthRange,
    budget,
    places,
    compare,
    // Said to be around the place ("near", "day trips from"), never about it.
    around: !!around,
    // "Somewhere nice": a wish with nothing to filter on.
    vague: asks.vague,
    // Nothing here lists a market or a football match: the phrase counts as not read, so the answer says it can't search for it.
    unknown: lacks ? [lacks, ...unknown.filter((w) => !words(lacks).includes(w))] : unknown,
    ...(lacks ? { lacks, market: !!cues.market } : {}),
    // The names it was read with, and the one word that is also a place and was read as the word ("motel one reading parkplatz").
    named: mentions.map((m) => toks.slice(m.i, m.i + m.n).join(' ')),
    ...(word ? { word } : {}),
    ...(things.length ? { things } : {}),
    ...(onlyFrom ? { onlyFrom } : {}),
    fragment: parsed.fragment,
    ...(land ? { ground: { cc: land.cc || null, name: saidAs(text, land) || land.name, ids: land.ids, ...(land.said < TOLD ? { told: land.said } : {}) } } : {}),
    text: String(text || '').slice(0, 200),
  };
}

/** A region under the name the traveller gave it: "Umbrië". */
function saidAs(text, land) {
  const said = asTyped(text, land.names || words(land.name));
  return said && said.charAt(0).toUpperCase() + said.slice(1);
}

/** The first of these names as it was typed, accents and all, or null. */
function asTyped(text, names) {
  const list = String(text || '').split(/[\s,;.!?()"]+/).filter(Boolean);
  for (let n = Math.min(4, list.length); n >= 1; n--) {
    for (let i = 0; i + n <= list.length; i++) {
      const said = list.slice(i, i + n).join(' ');
      if (names.includes(words(said).join(' '))) return said;
    }
  }
  return null;
}

/** "Una isla griega": the adjective beside, or one word from, something that is looked for. */
function besideScene(toks, w, vocab) {
  const at = toks.indexOf(w);
  return [at - 2, at - 1, at + 1, at + 2].some((j) => {
    const x = toks[j];
    return !!x && (PLACE_NOUN.has(x) || vocab.byKey.get(x)?.some((e) => SCENE.has(e.kind)));
  });
}

/** True when the Intent holds anything Viantra can answer. */
export function intentIsEmpty(intent) {
  return !intent || (intent.type === 'find' && !Object.keys(intent.facets).length
    && !intent.monthRange && !Object.keys(intent.budget).length);
}
