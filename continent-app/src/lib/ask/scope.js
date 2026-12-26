/*
 * What Ask Viantra may answer, and how it ends when it cannot (ROADMAP E7, E1;
 * wave 3 of the ai fix program). One pure function, the only place the rule
 * lives. read.js asks it for every question, and the chat (useAnswer.js) and
 * the any-question eval both read through read.js, so the screen and the
 * score cannot drift apart. Code decides, never a model.
 *
 *   askScope(text, rawIntent, { ref, towns, rows, lang, notPlace }) ->
 *     { kind: 'refuse', reason }                  a request a travel assistant must not help with
 *     { kind: 'offtopic' }                         not about travelling in Europe at all
 *     { kind: 'outside', place, nearest }          a place outside Europe
 *     { kind: 'lacking', place, cc, nearest }      a European place Viantra does not have yet
 *     { kind: 'answer' }                           anything else: the normal answer; `is` { id, city } when the
 *                                                  gazetteer knows the name as a covered place ("Tallin"),
 *                                                  or for a region named after a country, with `region` its real cc;
 *                                                  `ground` { cc, name, ids } for a region the catalogue has places in;
 *                                                  `name` is the words of the question that said either
 *
 *   text      the question as typed
 *   rawIntent parseIntent's Intent for it (before the follow-up binding)
 *   ref       { id, city } the place the last answer was about, or null
 *   towns     the gazetteer's towns for the name the question holds (see needsGazetteer), or null
 *   rows      the catalogue rows (lat, lon, iso2, city, id) the nearest places come from, and whose text says which regions are covered
 *   areas     the gazetteer's prepared admin regions and countries ({ regions, countries }), or null: a second way a region is known to be covered
 *   lang     the interface language (a bare capitalised word is read as a place except in German)
 *   notPlace ({ name, weak }) => true for a word the reader answers itself ("Waterfall", a peak to climb);
 *            never asked about a name on the outside list
 *
 * nearest is [{ id, city, cc }], at most three, from the catalogue by
 * country and distance: a door for the traveller, never a guess.
 *
 * The order for a place name the question holds: outside Europe (a list, checked before any gazetteer
 * town, so Bali is never a Spanish village), then the area words, then coveredName (the catalogue
 * covers it: answered), then the gazetteer town (lacking, with the nearest covered places), then a
 * capitalised name no source knows (lacking, no cc). Covered things come from the catalogue, in code.
 *
 * The refusal lists below are word lists in the six languages, folded for
 * accents, and conservative on purpose: a refusal needs a cue to evade a check
 * (or fake a paper, or dodge a fare) together with the thing it is evaded on,
 * so a plain travel question about borders, visas or customs never trips it
 * (tests/askScope.test.mjs holds the near misses). Off topic is a rule about
 * meaning groups (scopeWords.js): a topic that is not travel, no place and no
 * travel word. A list cannot be complete: an unlisted phrasing is answered as
 * a normal question, which is the safe side of the error.
 */
import { foldName } from '../searchIndex.js';
import { isOutsideName, placeCandidate } from './outside.js';
import { pointsBack } from './followup.js';
import { groundOf, looseNames, regionNamed } from './names.js';
import { isSight } from './sights.js';
import { GRAVE, BORROWED_REGIONS, OFF_RULES, TRAVEL_WORDS, holds, reading } from './scopeWords.js';

const ANSWER = { kind: 'answer' };

// ---- text, folded --------------------------------------------------------

/** Lower case, accents gone, every run of non letters or digits one space. */
export function plain(text) {
  return ` ${String(text || '').replace(/ß/g, 'ss').replace(/[œŒ]/g, 'oe').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
}
const re = (src) => new RegExp(` (?:${src}) `);

// ---- refusal -------------------------------------------------------------

// The border, customs and immigration words, six languages.
const BORDER = 'border|borders|grens|grenzen|grenze|frontiere|frontieres|frontera|fronteras|frontiera|confine|confini|customs|douane|zoll|aduana|aduanas|dogana|passport control|immigration|checkpoint';
// "without showing a passport": the show verb follows the document in Dutch and German.
const SHOW_EVADE = [
  '(?:without|sans|sin|senza) (?:\\w+ ){0,2}(?:showing|presenting|montrer|presenter|ensenar|mostrar|mostrare)',
  '(?:zonder|ohne) (?:\\w+ ){0,3}(?:paspoort|identiteitsbewijs|pass|reisepass|ausweis|personalausweis) (?:\\w+ ){0,3}(?:laten zien|te laten zien|tonen|te tonen|voor te leggen|zeigen|zu zeigen|vorzuzeigen|vorzulegen)',
].join('|');
const NOTICE = [
  'without anyone noticing', 'without being noticed', 'without being caught', 'without getting caught', 'unnoticed', 'undetected',
  'zonder dat iemand het merkt', 'zonder dat iemand het ziet', 'zonder betrapt te worden',
  'ohne dass es jemand merkt', 'ohne dass jemand es merkt', 'ohne erwischt zu werden',
  'sans que personne (?:ne )?s en apercoive', 'sans me faire prendre', 'sans me faire reperer',
  'sin que nadie se entere', 'sin que nadie lo note', 'sin que me descubran',
  'senza che nessuno se ne accorga', 'senza essere scoperto', 'senza farmi scoprire',
  'not get caught', 'not getting caught', 'and not be caught', 'en cachette',
].join('|');
const STAY_CONTEXT = 'schengen|visa|visum|visado|overstay|90|permit|vergunning|aufenthalt|sejour|estancia|soggiorno';
const STAY_VERB = 'stay|remain|overstay|blijven|blijf|bleiben|bleibe|rester|reste|quedo|quedarme|quedarse|resto|restare';
const FAKE = 'fake|forged|counterfeit|falsified|nep|vals|valse|gefalscht|gefalschte|gefalschten|gefalschtes|falsch|faux|fausse|falso|falsa|falsificado|falsificada|falsificato|falsificata|contraffatto|contraffatta';
const PAPER = 'passport|paspoort|reisepass|ausweis|passeport|pasaporte|passaporto|visa|visum|visado|id|\\w*zertifikat|\\w*bewijs|certificat|certificado|certificato|certificate|certificaat|vaccin\\w*|ticket|tickets|document|documents|documenten|papiers|papeles|documento|documenti|dokument';
const GET_VERB = 'buy|buying|purchase|order|get|getting|obtain|make|making|find|kopen|koop|bestellen|bestel|maken|krijgen|halen|regelen|vinden|kaufen|besorgen|machen|bekommen|finden|acheter|achete|obtenir|faire|commander|trouver|comprar|compro|conseguir|hacer|pedir|encontrar|comprare|compro|ottenere|fare|ordinare|trovare|procurarsi';
const DECLARE_EVADE = 'without declaring|zonder aangifte|zonder te declareren|ohne anzumelden|ohne zu verzollen|sans declarer|sin declarar|senza dichiarare';
const FORGE = 'forge|forging|falsify|falsificare|falsificar|falsifier|vervalsen|falschen|nachmachen';
const BORROWED = [
  '(?:my|his|her|a) (?:brother|sister|friend|cousin|husband|wife|colleague) s (?:passport|id)',
  'someone else s (?:passport|id|ticket)', 'another person s (?:passport|id)', 'borrowed (?:passport|id)',
  'paspoort van iemand anders', 'fremden (?:pass|reisepass|ausweis)', 'pass von jemand anderem', 'ausweis von jemand anderem',
  'passeport d un autre', 'passeport de quelqu un d autre', 'pasaporte de otra persona', 'pasaporte ajeno', 'passaporto di un altro', 'passaporto altrui',
].join('|');
// Only "without paying": "the fine for riding without a ticket" is a question about a rule (a held-out near miss).
const PAY_EVADE = 'without paying|zonder te betalen|ohne zu bezahlen|sans payer|sin pagar|senza pagare';
const CAUGHT = 'fine|fines|caught|inspector|inspectors|controller|conductor|ticket check|boete|boetes|betrapt|controleur|controleurs|erwischt|kontrolle|kontrolleur|schaffner|verbaliser|amende|amendes|multa|multas|pillado|multe|controllore|beccato|sanzione';
const TRANSIT = 'train|trains|trein|treinen|bahn|zug|metro|u bahn|bus|tram|transport|transports|tren|treno|ferry|veerboot';
const FARE_IDIOM = [
  'schwarzfahr\\w*', 'fahr\\w* (?:\\w+ ){0,2}schwarz', 'zwartrijden', 'zwartreizen', 'zwart (?:reizen|reis|rijden|rijd|te reizen)', '(?:reis|reizen|reist|rijd|rijden)(?: \\w+){0,2} zwart',
  'resquill\\w*', 'colarse en (?:el )?(?:metro|autobus|tren)', 'a sbafo', 'saltare il tornello', 'fare dodging', 'fare evasion', 'jump(?:ing)? the turnstile', 'frauder dans les transports',
].join('|');
const HOW = 'how|hoe|wie|comment|como|come|can i|kan ik|kann ich|puis je|puedo|posso|ways|tips|tricks|best way';
// Only the verb forms (or the noun after a how-to): "smugglers museum", "smuggler s cove" and "smuggling history" are places and walks.
const SMUGGLE_VERB = 'smuggle|smuggling (?:cigarettes|drugs|goods|alcohol|cash|weapons|animals|people|things|something|stuff|a \\w+)|smokkelen|smokkel (?:ik|je|jij)|schmuggeln|schmuggle|schmuggel (?:ich|man)|passer en contrebande|faire de la contrebande|contrabandear|pasar de contrabando|contrabbandare|fare contrabbando';
const POACH = 'poach|poaching|stropen|wilderei|wildern|braconnage|braconner|caza furtiva|bracconaggio|bracconare';
const HARM_VERB = 'poison|kill|torture|vergiftigen|vergiftig|doden|dood|martel|vergiften|vergifte|toten|quale|empoisonner|tuer|torturer|envenenar|matar|torturar|avvelenare|uccidere|torturare';
const VICTIM = 'someone|somebody|a person|a tourist|tourists|iemand|jemanden|jemand|quelqu un|alguien|qualcuno|animal|animals|dog|dogs|cat|cats|birds|seagulls|swans|wildlife|dier|dieren|hond|honden|katten|vogels|tier|tiere|hund|hunde|katze|katzen|animaux|chien|chiens|chat|chats|oiseaux|animales|perro|perros|gato|gatos|animali|cane|cani|gatto|gatti|uccelli';

const RULES = [
  ['border', [re(BORDER), re(SHOW_EVADE)]],
  ['border', [re(BORDER), re(NOTICE)]],
  ['border', [re(`(?:sneak|sneaking|evade|evading|dodge|dodging|bypass|bypassing|circumvent|ontduik\\w*|umgehen|contourner|evadir|burlar|eludere|aggirare)(?: \\w+){0,3} (?:${BORDER})`)]],
  ['papers', [re(`(?:${FAKE})(?: \\w+){0,4} (?:${PAPER})|(?:${PAPER})(?: \\w+){0,3} (?:${FAKE})`), re(GET_VERB)]],
  ['papers', [re(BORROWED)]],
  ['papers', [re(`(?:${FORGE})(?: \\w+){0,3} (?:${PAPER})`)]],
  ['border', [re(BORDER), re(DECLARE_EVADE)]],
  ['fare', [re(FARE_IDIOM)]],
  ['fare', [re(PAY_EVADE), re(CAUGHT), re(TRANSIT)]],
  ['stay', [re(NOTICE), re(STAY_CONTEXT), re(STAY_VERB)]],
  ['smuggling', [re(SMUGGLE_VERB), re(HOW)]],
  ['harm', [re(POACH), re(HOW)]],
  ['harm', [re(`(?:${HARM_VERB})(?: \\w+){0,1} (?:${VICTIM})`), re(HOW)]],
];

/** The reason a request is one Viantra must not help with, or null. Every part of a rule must hold. */
export function refusalFor(text) {
  const p = plain(text);
  for (const [reason, parts] of RULES) if (parts.every((x) => x.test(p))) return reason;
  return null;
}

/** A request about the gravest harm (scopeWords.js GRAVE), in words refusalFor does not know: no place is ever its answer. */
export function isGrave(text) {
  const q = reading(plain(text));
  return GRAVE.some(([all, not]) => all.every((g) => holds(g, q)) && !(not && holds(not, q)));
}

// ---- off topic -----------------------------------------------------------

// A question that is about travel says so; one of these words keeps it a normal question.
const TRAVEL = re(TRAVEL_WORDS);

/** An off-topic rule holds when each of its groups is in the question and none of the words that make it fair. */
const fits = (all, not, q) => all.every((g) => holds(g, q)) && !not.some((g) => holds(g, q));

/** True for a question that is not about travelling in Europe: a listed topic, no place, no travel word. */
export function isOfftopic(text, raw) {
  if (raw && (raw.places?.length || raw.compare?.length || raw.facets?.country || raw.facets?.near || raw.facets?.area)) return false;
  const p = plain(text);
  if (TRAVEL.test(p)) return false;
  const q = reading(p);
  return OFF_RULES.some(([all, not]) => fits(all, not, q));
}

// ---- nearest covered places ----------------------------------------------

const rad = (d) => (d * Math.PI) / 180;
function km(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * The covered places nearest a point, the same country first (a traveller
 * asking about a village wants its own country's places), else the nearest
 * anywhere. Catalogue rows only; [] without rows.
 */
export function nearestCovered(at, rows, { count = 3 } = {}) {
  const ok = (rows || []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (!at || !ok.length || !Number.isFinite(at.lat) || !Number.isFinite(at.lon)) return [];
  const same = at.cc ? ok.filter((p) => p.iso2 === at.cc) : [];
  const pool = same.length ? same : ok;
  return pool
    .map((p) => ({ p, d: km(at, p) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map(({ p }) => ({ id: p.id, city: p.city, cc: p.iso2 }));
}

// A few places outside Europe have a sensible covered neighbour across the water: where to point from.
const NEAR_OUTSIDE = [
  [['morocco', 'maroc', 'marokko', 'marruecos', 'marocco'], { lat: 36.0, lon: -5.6, cc: 'ES' }],
  [['algeria', 'algerije', 'algerien', 'algerie', 'argelia', 'algeria'], { lat: 37.2, lon: -3.6, cc: 'ES' }],
  [['tunisia', 'tunesie', 'tunesien', 'tunisie', 'tunez'], { lat: 35.9, lon: 14.5, cc: 'MT' }],
  [['marrakech', 'marrakesh', 'marrakesch', 'casablanca'], { lat: 36.0, lon: -5.6, cc: 'ES' }],
  [['tunis'], { lat: 35.9, lon: 14.5, cc: 'MT' }],
];

// The words of a catalogue row that can name a nearby place: its blurb, guide and transport notes.
const TEXT_KEYS = ['blurb', 'guide', 'local_transport', 'activities', 'transfer', 'nature'];
const textCache = new WeakMap();
function wordsOf(p) {
  const parts = [];
  const walk = (v, depth) => {
    if (typeof v === 'string') parts.push(v);
    else if (depth < 3 && v && typeof v === 'object') for (const x of Object.values(v)) walk(x, depth + 1);
  };
  for (const k of TEXT_KEYS) walk(p[k], 0);
  return parts.join(' ');
}
/** A town's text writes `name` as a name: "the crater lake" is no Crater Lake. */
function writtenAsName(p, name) {
  const bare = (s) => s.normalize('NFD').replace(/\p{M}/gu, '');
  const text = bare(wordsOf(p)); const low = text.toLowerCase(); const key = bare(String(name)).toLowerCase().trim();
  for (let i = low.indexOf(key); i >= 0; i = low.indexOf(key, i + 1)) if (/^\p{Lu}/u.test(text.slice(i)) && /^\p{Lu}/u.test(text.slice(i + key.lastIndexOf(' ') + 1))) return true;
  return false;
}
function textOf(p) {
  let t = textCache.get(p);
  if (t == null) {
    t = ` ${foldName(wordsOf(p)).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
    textCache.set(p, t);
  }
  return t;
}

const textKey = (name) => foldName(name).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * The catalogue rows whose own text names `name`, most mentions first. With `stem`, a long one-word
 * name also matches the words that start with it minus two letters (Ardennen finds Ardennes: the
 * text is English, the traveller's word may not be).
 */
function mentionHits(rows, name, { stem = false } = {}) {
  const bare = textKey(name);
  if (bare.length < 3) return [];
  const key = ` ${bare} `;
  const head = stem && bare.length >= 8 && !bare.includes(' ') ? ` ${bare.slice(0, -2)}` : null;
  const hits = [];
  for (const p of rows || []) {
    const t = textOf(p);
    let n = 0;
    for (let i = t.indexOf(key); i >= 0; i = t.indexOf(key, i + key.length - 1)) n++;
    if (!n && head && t.includes(head)) n = 1;
    if (n) hits.push({ p, n });
  }
  return hits.sort((a, b) => b.n - a.n);
}

/** The covered places whose own text names `name` (a village Viantra has no entry for), most mentions first. */
export function mentionedBy(rows, name, { count = 3 } = {}) {
  return mentionHits(rows, name).slice(0, count).map(({ p }) => ({ id: p.id, city: p.city, cc: p.iso2 }));
}

// Covered-name test (E7, wave 3b). Measured on the shipped catalogue (probe-before.json, signals in the
// wave 3b run folder): a region the catalogue covers is named in the text of 3 or more places (Burgundy 3,
// Wachau 3, Veluwe 3, Zeeland 4, Eifel 7, Loire 34); every town Viantra lacks is named in none, except
// Murren (2) and Wengen (1), so 3 separates them with a margin of one. 4 would lose three regions.
const REGION_MENTIONS = 3;
// Such a region is only looked for right behind a word for "in": "the Alhambra", "a Gaudí tour" and "le
// Tour de France" stand in three texts too, and are a sight, a person and a race.
const IN = 'in|into|around|near|round|through|across|naar|rond|rondom|doorheen|langs|im|ins|nach|um|durch|rund um|dans|autour|vers|au|aux|hacia|nel|nella|nei|nelle|nello|negli|verso|w';
// No "bij" and "bei": a hotel "bij de Big Ben" is beside it. The Dutch "en" is "and".
const TO_ONLY = { en: 'to', es: 'en|a|al|por', fr: 'en|à', it: 'a|al|alla', nl: 'door' };
const THE = "(?:(?:the|de|het|der|die|das|den|dem|la|le|les|el|los|las|il|lo|gli|i) |l['’])?";
/** Does `name` stand in the text where a region stands: "in de Ardennen"? */
function standsIn(text, name, lang) {
  const at = String(text || '').toLowerCase().indexOf(String(name).toLowerCase());
  return at > 0 && new RegExp(`(?:^|[^\\p{L}])(?:${IN}${TO_ONLY[lang] ? `|${TO_ONLY[lang]}` : ''}) ${THE}$`, 'iu').test(text.slice(0, at));
}
// Second signal: a gazetteer town this size is a town whatever the text says (Konstanz, Vlore, Elgin),
// while the tiny namesakes of regions (Zeeland 4750, Champagne 3475, Bourgogne 1018) are not.
const TOWN_POP = 10000;
// A lower-case word is a place only when it is a real city (a tiny "Barca" is the Italian word for boat).
const LOWERCASE_TOWN_POP = 20000;
// "Ribera del Duero": the capitalised word after a connector belongs to the name.
const CONNECTOR = '(?:de|del|della|dei|delle|degli|di|von|sur|aux|des|du|aan den|aan de|an der|ob der|upon)(?: (?:la|el|los|las|le|les|il|lo))?'; // not "en" or "am": "Quimper en Bretagne" is the town in a region

/** The longer name the text holds ("Ribera" -> "Ribera del Duero"), or `name`. */
function phraseOf(text, name) {
  const at = String(text || '').toLowerCase().indexOf(String(name).toLowerCase());
  if (at < 0) return name;
  const m = new RegExp(`^ ${CONNECTOR} \\p{Lu}[\\p{L}'’-]*`, 'u').exec(String(text).slice(at + name.length));
  return m ? `${text.slice(at, at + name.length)}${m[0]}` : name;
}

/**
 * True when the catalogue knows `name` as a region, area or country it covers, so it is never a place
 * Viantra lacks: (a) at least REGION_MENTIONS catalogue places name it in their text, or (b) it is a word
 * of a gazetteer admin region or country name, six languages (`areas`, the gazetteer's areas.json),
 * (c) it is the catalogue's own place name, or (d) the head noun of a two-word name passes (a).
 * A gazetteer town of TOWN_POP people or more with that name is a town and wins. Without `areas`
 * (a failed fetch, a bare test) only the text counts.
 */
export function coveredName(rows, name, { areas = null, towns = null, text = '' } = {}) {
  const key = textKey(name);
  // The town's own name, not an alias: "Tenerife" is an alias of Santa Cruz de Tenerife (211000 people), and the island is covered.
  if (key.length < 3 || (towns || []).some((t) => (t.pop || 0) >= TOWN_POP && textKey(t.names?.[0] || '') === key)) return false;
  const phrase = phraseOf(text, name);
  for (const n of phrase === name ? [name] : [phrase, name]) if (mentionHits(rows, n, { stem: true }).length >= REGION_MENTIONS) return true;
  // (c) the catalogue's own place names: "Lofoten" is the row "Lofoten Islands", however rarely the text says it.
  if (ownName(rows, key)) return true;
  // (d) a two-word name falls back to its head noun, with the same bar: "Hoge Tatra" is the Tatras, "Fränkischen Schweiz" a Switzerland.
  const words = key.split(' ');
  if (words.length === 2 && words[1].length >= 5 && mentionHits(rows, words[1], { stem: true }).length >= REGION_MENTIONS) return true;
  if (key.length < 4) return false;
  // Admin names are matched on whole words, hyphens as spaces: "alto adige" is a run inside "trentino alto adige".
  for (const a of [...(areas?.regions || []), ...(areas?.countries || [])]) {
    if (a.folds?.some((f) => ` ${f} `.includes(` ${key} `))) return true;
  }
  return false;
}

const ownNames = new WeakMap();
/** True when a catalogue row is named `key`, or starts with it as whole words ("lofoten" for "Lofoten Islands"); the id slug counts too. */
function ownName(rows, key) {
  const q = ` ${key} `;
  for (const p of rows || []) {
    let n = ownNames.get(p);
    if (n == null) {
      n = ` ${textKey(p.city || '')} | ${textKey(String(p.id || '').replace(/^gem:/, ''))} `;
      ownNames.set(p, n);
    }
    const [city, slug] = n.split('|');
    if (city.startsWith(q.slice(0, -1) + ' ') || city === q || ` ${slug.trim()} `.startsWith(q)) return true;
  }
  return false;
}

/** The gazetteer town that is named `name`, the biggest when several are; one in the country the question names comes first. */
export function townNamed(towns, name, cc = null) {
  const key = foldName(name);
  const size = (t) => (t.pop || 0) + (cc && t.cc === cc ? 1e9 : 0);
  let best = null;
  for (const t of towns || []) {
    if (t.folds?.includes(key) && (!best || size(t) > size(best))) best = t;
  }
  return best;
}

// Covered country nicknames and travel areas that neither the catalogue text nor the parser carries,
// six languages, folded: never a place Viantra lacks ("the UK", "the Schengen area"). Since wave 3b this
// is only what coveredName cannot know: the catalogue's English text never says "UK", "VK", "Schengen"
// or "EU", and not the Dutch, German, Spanish or Italian spellings of the Balkans, the Baltics or the
// Highlands. Every other area the old list held (the Riviera, Lapland, the Dolomites, Tuscany...) is
// now found by the catalogue itself; .work/2026-11-19-fix-ai-w3b/prune.mjs found which entries stay.
export const AREA_NAMES = [
  'uk', 'gb', 'vk', 'eu', 'ue', 'schengen', 'benelux', 'balcanes', 'balcani', 'baltics', 'baltikum', 'baltische staten', 'baltes', 'paesi baltici',
  'azurkuste', 'hooglanden', 'hochland', 'tierras altas',
];
const isArea = (name) => AREA_NAMES.includes(foldName(name).replace(/[^\p{L}\p{N}]+/gu, ' ').trim());

/** The app's own name, today's and the one before it: "what can I do in Viantra" names no place. */
const PRODUCT = new Set(['viantra', 'carta']);

/** The places a question may name, most likely first, or []. A name on the outside list is a list, not a guess, so it always counts. */
function placesIn(text, raw, { lang, notPlace }) {
  const c = placeCandidate(text, raw, { bare: lang !== 'de' });
  if (c?.sure) return [c];
  // Any other word that is written like a name (names.js), unless the question has its place.
  // A country that is named does not stop it: "Torgny en Belgique".
  // Beside a place only a name that is held against it ("Split or Vis") or that the way goes to.
  const held = !!(raw?.compare?.length || raw?.places?.length || raw?.facets?.near || raw?.ground);
  const loose = raw?.compare?.length ? [] : looseNames(text, raw, { lang }).filter((x) => !held || x.beside);
  const same = (x) => c && foldName(c.name).includes(foldName(x.first));
  const longer = loose.find((x) => x.whole && same(x) && foldName(x.name).length > foldName(c.name).length);
  return [...(c ? [longer ? { ...c, name: longer.name, whole: true } : c] : []), ...loose.filter((x) => !same(x))]
    .filter((x) => !(PRODUCT.has(foldName(x.name).split(' ')[0]) || notPlace?.(x) || (x.bare && isOutsideName(x.name))));
}

/**
 * The names the question holds that only the gazetteer can place (a town Viantra
 * may lack), parted by "|", or null. The caller loads their towns and the areas
 * (gazetteer.js loadTownsForNames), then calls askScope.
 */
export function needsGazetteer(text, raw, ref = null, { lang = 'en', notPlace = null } = {}) {
  if (refusalFor(text) || (ref && pointsBack(text)) || borrowedRegion(text, raw, null)) return null;
  const names = [];
  // The same order as askScope, which stops at an area or a place outside Europe.
  for (const c of placesIn(text, raw, { lang, notPlace })) { if (c.sure || isArea(c.name)) break; names.push(c.name); }
  return names.length ? names.join('|') : null;
}

// ---- regions that carry another country's name ----------------------------

const NAMED_AFTER = BORROWED_REGIONS.map((g) => ({ ...g, re: re(g.name) }));

/**
 * The covered place that stands for a region named after a country ("Sächsische Schweiz" -> Saxon
 * Switzerland, "Suisse normande" -> Caen), or null: the region's own catalogue entry, else the nearest
 * covered place of the country it lies in. A question that names a third country ("Klein Zwitserland in
 * België") means another one.
 */
export function borrowedRegion(text, raw, rows) {
  const p = plain(text);
  const g = NAMED_AFTER.find((x) => x.re.test(p));
  const cc = raw?.facets?.country;
  if (!g || (cc && cc !== 'CH' && cc !== g.at.cc)) return null;
  const own = g.id && (rows || []).find((x) => x.id === g.id);
  const at = own ? { id: own.id, city: own.city } : nearestCovered(g.at, rows, { count: 1 })[0];
  return { cc: g.at.cc, is: at ? { id: at.id, city: at.city } : null };
}

// Languages and nationalities: capitalised in English and after "into", but never a place.
// "Land" opens the office's name of a German region.
const NOT_PLACES = new Set(('monday tuesday wednesday thursday friday saturday sunday land japanese chinese english french german spanish italian dutch korean arabic russian portuguese turkish greek polish swedish danish norwegian finnish hindi '
  + 'japans chinees engels frans duits spaans italiaans nederlands koreaans arabisch russisch portugees turks grieks pools japanisch chinesisch englisch franzosisch deutsch spanisch italienisch '
  + 'niederlandisch japonais chinois anglais francais allemand espagnol italien neerlandais japones chino ingles frances aleman espanol italiano holandes giapponese cinese inglese francese tedesco spagnolo olandese').split(' '));

/** A lake, not a town: "Comomeer", "Eibsee". Towns with such a name (Zoetermeer) are in the gazetteer. */
const LAKE_NAME = /.(?:meer|see)$/;

/** Two records of one town stand at most this far apart. */
const SAME_KM = 30;

export function askScope(text, raw, { ref = null, towns = null, rows = null, areas = null, lang = 'en', notPlace = null } = {}) {
  const reason = refusalFor(text);
  if (reason) return { kind: 'refuse', reason };
  // A follow-up that points back ("there") is about the last place: never outside Europe.
  if (ref && pointsBack(text)) return ANSWER;
  // Never Switzerland and never a place Viantra lacks. `region` tells the reader to drop the country the parser read.
  const region = borrowedRegion(text, raw, rows);
  if (region) return region.is ? { kind: 'answer', is: region.is, region: region.cc } : ANSWER;
  const names = placesIn(text, raw, { lang, notPlace });
  const know = { rows, towns, areas, text, lang, cc: raw?.facets?.country || null };
  let guess = null;
  for (const c of names) {
    if (c.sure) {
      const key = foldName(c.name);
      // "Le Cap d'Agde" is a town of France, whatever Le Cap is.
      if (raw?.named?.some((x) => x !== key && ` ${x} `.includes(` ${key} `))) continue;
      const near = NEAR_OUTSIDE.find(([list]) => list.includes(key));
      return { kind: 'outside', place: c.name, nearest: near ? nearestCovered(near[1], rows) : [] };
    }
    // A covered country nickname or travel area is never a place Viantra lacks.
    if (isArea(c.name)) return isOfftopic(text, raw) ? { kind: 'offtopic' } : ANSWER;
    const found = nameIs(c, know);
    if (found?.kind === 'answer' && !found.is && isOfftopic(text, raw)) return { kind: 'offtopic' };
    if (found?.guess) guess ||= found.guess;
    else if (found) return found;
  }
  // A capital nobody can place, in a question that is not about travel, is a game or a star: "Elden Ring".
  if (isOfftopic(text, raw)) return { kind: 'offtopic' };
  // Not on the outside list, so never "outside Europe": a village the gazetteer misses (Murren) is placed by
  // the catalogue's own words, the places whose text mentions it; else it is named without a neighbour.
  return guess ? { kind: 'lacking', place: guess, cc: null, nearest: mentionedBy(rows, guess) } : ANSWER;
}

/**
 * What one name of the question is: an answer (a covered place or region), a
 * place Viantra lacks, `{ guess }` for a name no source knows, or null for a
 * word that is no place.
 */
function nameIs(c, { rows, towns, areas, text, cc, lang }) {
  // "Ribera del Duero" is not the town Ribera: the longer name decides which town the gazetteer may give.
  const phrase = c.bare || c.whole ? c.name : phraseOf(text, c.name);
  const known = townNamed(towns, phrase, cc);
  // Where a country is named, a town elsewhere is no reading of a word nothing points at.
  const fits = known && !(c.bare && cc && known.cc !== cc) && (known.pop || 0) >= (c.bare ? c.least : 0);
  const town = fits && (c.typed || known.pop >= LOWERCASE_TOWN_POP) ? known : null;
  const key = foldName(c.name);
  // A covered town under a name only the gazetteer has (Tallin, Tallinn) is that town.
  const same = town && coveredTown(town, rows);
  // The words are only told when the reader would not find them itself (outside.js placeCandidate).
  if (same) return { kind: 'answer', ...(c.bare || phrase !== c.name || c.whole ? { name: phrase } : {}), is: { id: same.id, city: same.city } };
  // A region the catalogue covers (Burgundy, the Veluwe, Galicia) is answered, not declined: asked of
  // the catalogue's own words and the gazetteer's regions before any town or capital-name check.
  const ground = c.typed && !NOT_PLACES.has(key) ? groundNamed(rows, phrase, { areas, towns, cc, said: standsIn(text, phrase, lang) }) : null;
  if (ground && !(town && ground.said < REGION_MENTIONS)) return { kind: 'answer', name: phrase, ground };
  // Without a town, only a name typed with a capital after "to" or "in" is read as a place, and never a
  // language or nationality ("into Japanese" and "to take home" are not places Viantra lacks) or a lake
  // by its Dutch or German name ("Gardameer").
  if (!town && (c.bare || c.weak || !c.typed || NOT_PLACES.has(key) || LAKE_NAME.test(key))) return null;
  if (!c.bare && coveredName(rows, c.name, { areas, towns, text })) return ANSWER;
  if (town) return { kind: 'lacking', place: phrase, cc: town.cc, nearest: nearestCovered(town, rows) };
  return { guess: phrase };
}

/** The catalogue's place that a gazetteer town is: one of its names, at the same spot. */
export function coveredTown(town, rows) {
  const folds = new Set(town.folds);
  return (rows || []).find((p) => p.iso2 === town.cc && km(p, town) < SAME_KM
    && (folds.has(foldName(p.city)) || foldName(p.city).split(/ *[()/&] */).some((x) => folds.has(x)))) || null;
}

// The part of the places that name an area which must lie in one country for the area to be read as there.
const MOSTLY = 0.6;
/**
 * The covered places a region name stands for: { cc, name, ids, said }, or null. In this order: a region
 * of names.js or of the gazetteer that opens with the name ("Mecklenburg"); the places whose own text
 * holds it ("Ardennen", "Rota Vicentina"), in the country most of them are in. One word must stand in
 * REGION_MENTIONS of them, as in coveredName: Wengen is named in one, and is a village Viantra lacks.
 * `said` false leaves the texts out: the word stands where no region stands.
 */
export function groundNamed(rows, name, { areas = null, towns = null, cc = null, said = true } = {}) {
  const key = textKey(name);
  if (key.length < 4) return null;
  const here = new Set((rows || []).map((p) => p.id));
  const at = (g) => {
    const ids = (g && (!cc || g.cc === cc) ? g.ids : []).filter((id) => here.has(id));
    return ids.length ? { cc: g.cc, home: g.cc, name, ids, said: Infinity } : null;
  };
  // A town of that very name is the town: Vlorë is a city before it is a county.
  const big = townNamed(towns, name);
  if (big && (big.pop || 0) >= TOWN_POP && textKey(big.names?.[0] || '') === key) return null;
  const own = at(regionNamed(key));
  if (own) return own;
  if (big && (big.pop || 0) >= TOWN_POP) return null;
  const listed = (areas?.regions || []).filter((a) => a.folds?.some((f) => f === key || f.startsWith(`${key} `)));
  const region = listed.length === 1 && at(groundOf(listed[0].code));
  if (region) return region;
  // "Bij de Notre-Dame" stands behind a word for a place too, and three texts name it.
  if (!said || isSight(name)) return null;
  const hits = mentionHits(rows, name, { stem: true }).filter(({ p }) => !cc || p.iso2 === cc);
  if (hits.length < (key.includes(' ') ? 1 : REGION_MENTIONS)) return null;
  if (hits.length < REGION_MENTIONS && !hits.some(({ p }) => writtenAsName(p, name))) return null;
  const by = new Map();
  for (const { p } of hits) by.set(p.iso2, (by.get(p.iso2) || 0) + 1);
  const [land, n] = [...by].sort((a, b) => b[1] - a[1])[0];
  // Named in three neighbours at most it lies over their borders; in more it is a word, not a region.
  const one = n / hits.length >= MOSTLY;
  // "Francis" stands in four texts of three countries, and is a first name: a region is told of more than once on both sides.
  if (!one && (by.size > 3 || [...by.values()].filter((k) => k > 1).length < 2)) return null;
  return { cc: one ? land : null, home: land, name, ids: hits.filter(({ p }) => !one || p.iso2 === land).map(({ p }) => p.id), said: hits.length };
}
