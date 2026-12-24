/*
 * Ask Viantra beyond towns (K1, Explore's final round, lane C): a question
 * about walks, beaches, lakes, mountains or bike rides becomes the same
 * filter state the pane sets (browse/filters/kindFilters.js), so the figure
 * in the answer is the figure Explore's list shows, from the same rows.
 *
 *   readKind(text, { lang, facets, month }) -> { kind, state, tails, word } | null
 *       kind   trails | beaches | lakes | mountains | cycling
 *       tails  [[key, params]] the filter in words, in the answer's order
 *   placeState(intent, { today }) -> { state, exact }
 *       the same for towns; `exact` is false when the question holds
 *       something the pane cannot set (an area, near a place, a mood)
 *   tailsOf(intent, { today })    a town question in words
 *   findNamed(text, lists)        the outdoor row a question names, or null
 *
 * Pure: no React, no fetch. Rules in six languages; what they do not read
 * stays with the town search (intent.js).
 */
import { words } from '../guidedSearch.js';
import { definition, emptyState } from '../../browse/filters/kindFilters.js';
import { WARM_C } from './rank.js';

/** Water this warm, in degrees, is what "still warm" means at the sea or a lake. */
export const WATER_C = 22;
const NEAR_KM = 50;

const re = (list) => new RegExp(` (?:${list}) `);
const VILLAGE = re('dorp|dorpen|dorpje|dorpjes|village|villages|dorf|dorfer|pueblo|pueblos|borgo|borghi|paese|paesi');
const CITY = re('stad|steden|stedentrip|city|cities|stadt|stadte|ville|villes|ciudad|ciudades|citta');
const PLACE_WORD = re('dorp|dorpen|dorpje|dorpjes|stad|steden|stadje|stadjes|stedentrip|plek|plekken|plekje|bestemming|bestemmingen|hotel|hotels|village|villages|town|towns|city|cities|place|places|destination|destinations|dorf|dorfer|stadt|stadte|stadtchen|ort|orte|ville|villes|lieu|lieux|endroit|endroits|pueblo|pueblos|ciudad|ciudades|lugar|lugares|paese|paesi|borgo|borghi|citta|posto|posti|luogo|luoghi');
const BIKE = re('fiets|fietsen|fietsroute|fietsroutes|fietstocht|fietstochten|ritten|bike|bikes|biking|cycling|cycle|cycle routes|bike rides|rides|rad|radtour|radtouren|radweg|radwege|radroute|radrouten|fahrrad|velo|bici|bicicleta|bicicletta|cycliste|cyclistes');
const TRAIL = re('rondwandeling|rondwandelingen|rundwanderung|rundwanderungen|route|routes|wandelroute|wandelroutes|wandeling|wandelingen|wandelpad|wandelpaden|wandeltocht|wandeltochten|walk|walks|hike|hikes|trail|trails|wanderung|wanderungen|wanderweg|wanderwege|wanderroute|wanderrouten|randonnee|randonnees|sentier|sentiers|ruta|rutas|sendero|senderos|caminata|caminatas|sentiero|sentieri|escursione|escursioni|percorso|percorsi');
const TRIP_WORD = re('dag|dagen|week|weken|weekend|days|week|weeks|tage|woche|wochen|jours|semaine|semaines|dias|semana|semanas|giorni|settimana|settimane|roadtrip|road trip|reisplan|itinerary|plan|planifie|planea|pianifica');
const BEACH = re('strand|stranden|strandje|strandjes|beach|beaches|strande|plage|plages|playa|playas|spiaggia|spiagge');
const SEA = { nl: re('zee|zeewater'), en: re('sea|ocean'), de: re('meer|see wasser|meerwasser'), fr: re('mer'), es: re('mar'), it: re('mare') };
const LAKES = { nl: re('meren|zwemmeren|bergmeren'), en: re('lakes'), de: re('seen|bergseen|badeseen'), fr: re('lacs'), es: re('lagos'), it: re('laghi') };
const LAKE = { nl: re('meer|meertje|meren'), en: re('lake|lakes'), de: re('see|seen'), fr: re('lac|lacs'), es: re('lago|lagos'), it: re('lago|laghi') };
const PEAKS = re('bergtop|bergtoppen|toppen|gipfel|peaks|summits|sommets|cimas|picos|cime|vette');
const HILLS = re('berg|bergen|mountain|mountains|berge|montagne|montagnes|montana|montanas|montagna');
const CLIMB = re('beklim|beklimmen|beklimt|op kan|op kunt|opkan|omhoog|te voet op|climb|climbing|summit|besteigen|hochkommen|gravir|grimper|monter|subir|escalar|salire|scalare|naar boven|walk up');
const SWIM = re('zwem|zwemt|zwemmen|zwemwater|swim|swimming|baden|schwimmen|schwimme|schwimmt|nager|nage|baigner|nadar|nado|banarse|bano|nuotare|nuota|nuoto|bagno|water|wasser|eau|agua|acqua');
const WARM = re('warm|warme|warmer|warmste|chaud|chaude|chaudes|caliente|calientes|calida|calido|caldo|calda|calde');
const EASY = re('licht|lichte|makkelijk|makkelijke|gemakkelijk|gemakkelijke|easy|leicht|leichte|leichten|einfach|einfache|facile|faciles|facil|facili|simple|simples');
const COAST = re('zee|kust|langs zee|sea|coast|coastal|meer|kuste|am meer|mer|cote|mar|costa|mare');
const QUIET = re('rustig|rustige|stil|stille|quiet|calm|ruhig|ruhige|ruhigen|calme|calmes|tranquille|tranquilles|tranquilo|tranquila|tranquilos|tranquilas|tranquillo|tranquilla|tranquilli|tranquille');
const LOOP = re('rondje|rondwandeling|rondwandelingen|loop|loops|circular|rundweg|rundwege|rundwanderung|rundwanderungen|boucle|boucles|circular|circulares|circuito|anello|ad anello');
const FALLS = re('waterval|watervallen|waterfall|waterfalls|wasserfall|wasserfalle|cascade|cascades|cascada|cascadas|cascata|cascate');
const HUT = re('berghut|berghutten|hut|huts|berghutte|berghutten|refuge|refuges|refugio|refugios|rifugio|rifugi');
const SAND = re('zand|zandstrand|zandstranden|sand|sandy|sandstrand|sandstrande|sable|arena|sabbia');
const LIFT = re('lift|kabelbaan|cable car|seilbahn|gondel|telepherique|remontee|teleferico|funivia');
const FOOT = re('te voet|lopend|wandelend|on foot|walk up|walk|zu fuss|zu fuß|a pied|a pie|a piedi');
const RAIL = re('trein|train|zug|bahn|tren|treno');
const KIDS = re('kinderen|gezin|gezinnen|kids|children|family|families|kinder|kindern|familie|familien|enfants|famille|ninos|familia|bambini|famiglia|famiglie');
const FLAT = re('vlak|vlakke|flat|flach|flache|plat|plate|plats|llano|llana|llanas|pianeggiante|pianeggianti|in piano');

const pad = (text) => ` ${words(text).join(' ').replace(/[()"'’‘«»¿¡]/g, ' ').replace(/ +/g, ' ').trim()} `;

/** The size a town question asks for ("villages on a lake"), said beside its
 *  mood: intent.js holds one mood, and the lake wins it. */
export const sizeWord = (text) => (VILLAGE.test(pad(text)) ? 'village' : CITY.test(pad(text)) ? 'city' : null);

/** "Can I get up the Matterhorn": a climb, though no word says mountain. */
export const saysClimb = (text) => CLIMB.test(pad(text));
/** The same, read widely: worth looking for a peak by name. */
const ONTO = re('auf das|auf den|auf die|au sommet|sul|sulla|en haut');
export const asksClimb = (text) => saysClimb(text) || pad(text).endsWith(' op ') || ONTO.test(pad(text));

/** Peaks a neighbour calls by another name than the data does. */
const ALSO = [[/ (?:monte )?(?:cervin|cervino) /, ' matterhorn '], [/ monte bianco /, ' mont blanc ']];

/** A word the filters or the shapes read: "past a waterfall" names no place. */
const READ = [PLACE_WORD, BIKE, TRAIL, TRIP_WORD, BEACH, PEAKS, HILLS, CLIMB, SWIM, WARM, EASY, COAST, QUIET, LOOP, FALLS, HUT, SAND, LIFT, FOOT, RAIL, KIDS, FLAT];
export const isReadWord = (text) => READ.some((r) => r.test(pad(text)));

/** Which outdoor kind a question is about, or null. */
export function kindWord(text, { lang = 'en', facets = {} } = {}) {
  const s = pad(text);
  if (PLACE_WORD.test(s) || facets.budget) return null;
  if (BIKE.test(s)) return 'cycling';
  if (TRAIL.test(s) && !TRIP_WORD.test(s)) return 'trails';
  if (BEACH.test(s)) return 'beaches';
  const sea = (SEA[lang] || SEA.en).test(s);
  if ((LAKES[lang] || LAKES.en).test(s)) return 'lakes';
  if ((LAKE[lang] || LAKE.en).test(s) && SWIM.test(s) && !(lang === 'nl' && / in het meer van /.test(s))) return 'lakes';
  if (sea && (WARM.test(s) || SWIM.test(s))) return 'beaches';
  if (PEAKS.test(s) || (HILLS.test(s) && CLIMB.test(s))) return 'mountains';
  return null;
}

/** The month a question without one is read in: the coming one, as the town search does. */
const nextMonth = (today) => (today.getMonth() + 1) % 12 + 1;

/** An outdoor question as the pane's own state, or null. `keep` is the
 *  reading before it, for "Only in Italy". */
export function readKind(text, { lang = 'en', facets = {}, monthRange = null, today = new Date(), keep = null } = {}) {
  const kind = keep?.kind || kindWord(text, { lang, facets });
  if (!kind) return null;
  const s = pad(text);
  const def = definition(kind);
  const state = keep ? { ...keep.state, r: { ...keep.state.r }, on: [...keep.state.on], cc: [...keep.state.cc] } : emptyState(kind);
  const on = (id) => { if (def.options.has(id) && !state.on.includes(id)) state.on.push(id); };
  if (kind === 'trails') {
    if (EASY.test(s)) on('easy');
    if (COAST.test(s) && !(LAKE[lang] || LAKE.en).test(s)) on('coast');
    if ((LAKE[lang] || LAKE.en).test(s)) on('water');
    if (FALLS.test(s)) on('waterfall');
    if (HUT.test(s)) on('huts');
    if (LOOP.test(s)) on('loop');
  } else if (kind === 'beaches') {
    if (SAND.test(s)) on('sand');
  } else if (kind === 'lakes') {
    if (SWIM.test(s)) on('swimming');
  } else if (kind === 'mountains') {
    if (LIFT.test(s)) on('up');
    else if (FOOT.test(s)) on('walk');
    if (KIDS.test(s)) on('families');
  } else if (kind === 'cycling') {
    if (QUIET.test(s)) on('calm');
    if (COAST.test(s)) on('coast');
    if (LOOP.test(s)) on('loop');
    if (RAIL.test(s)) on('railAccess');
    if (FLAT.test(s)) on('flat');
  }
  const month = facets.month || monthRange?.[1] || null;
  if (kind === 'beaches' || kind === 'lakes') {
    if (month || WARM.test(s)) {
      state.m = month || state.m || nextMonth(today);
      state.r.t = [WATER_C, null];
    }
  } else if (kind === 'mountains' && month) state.m = month;
  if (facets.country && !state.cc.includes(facets.country)) state.cc = [facets.country];
  const near = facets.near || keep?.near || null;
  return { kind, state, near, word: s.trim() };
}

/** The outdoor state in words: [key, params] pairs, most telling first. */
export function kindTails({ state }) {
  const out = [];
  const KEY = { easy: 'light', water: 'water1', calm: 'quiet' };
  for (const id of state.on) out.push([`askv.t.${KEY[id] || id}`, {}]);
  if (state.r.t && state.m) out.push(['askv.t.water', { deg: state.r.t[0], month: state.m }]);
  else if (state.m) out.push(['askv.t.month', { month: state.m }]);
  for (const cc of state.cc) out.push(['askv.t.in', { country: cc }]);
  return out;
}

/** The mood of a question the pane can set too, by its option's id. */
const VIBE_PICK = { village: 'village', city: 'city', beach: 'sea', lake: 'lake', mountain: 'mountains', island: 'island', oldtown: 'oldtown', hiking: 'hiking', unesco: 'unesco', quiet: 'quiet' };

/** A town question as the pane's state; `exact` when nothing is left out. */
export function placeState(intent, { today = new Date(), size = null } = {}) {
  const f = intent.facets || {};
  const def = definition('places');
  const state = emptyState('places');
  let exact = !f.area && !f.near && !(f.nb || []).length && !f.sort;
  const on = (id) => { if (def.options.has(id)) { if (!state.on.includes(id)) state.on.push(id); } else exact = false; };
  if (f.vibe) { if (VIBE_PICK[f.vibe]) on(VIBE_PICK[f.vibe]); else exact = false; }
  if (size) on(size);
  if (f.nocar) on('nocar');
  if (f.quiet) on('quiet');
  if (f.budget) state.r.e = [null, f.budget];
  if (f.country) state.cc = [f.country];
  if (f.warm) {
    state.m = f.month || (intent.monthRange ? null : nextMonth(today));
    if (state.m) state.r.t = [WARM_C, null]; else exact = false;
  } else if (f.month || intent.monthRange) exact = false;
  return { state, exact: exact && (state.on.length > 0 || Object.keys(state.r).length > 0 || state.cc.length > 0) };
}

const NB_KEY = { beach: 'nbBeach', trail: 'nbTrail', lake: 'nbLake' };
/** A town question in words: its noun and what is asked of it. `skip` names
 *  the facets the answer had to let go. */
export function tailsOf(intent, { today = new Date(), skip = [], size = null } = {}) {
  const f = { ...(intent.facets || {}) };
  for (const k of skip) delete f[k];
  const out = [];
  const noun = size || (f.vibe === 'village' || f.vibe === 'city' ? f.vibe : 'place');
  if (f.vibe && f.vibe !== noun && f.vibe !== 'quiet') out.push([`askv.t.${f.vibe}`, {}]);
  for (const k of f.nb || []) if (NB_KEY[k]) out.push([`askv.t.${NB_KEY[k]}`, {}]);
  if (f.nocar) out.push(['askv.t.nocar', {}]);
  if (f.quiet || f.vibe === 'quiet') out.push(['askv.t.quiet', {}]);
  if (f.budget) out.push(['askv.t.under', { price: f.budget }]);
  const month = f.month || (skip.includes('month') ? null : intent.monthRange?.[1]) || null;
  if (f.warm) out.push(['askv.t.warm', { deg: WARM_C, month: month || nextMonth(today) }]);
  else if (month) out.push(['askv.t.month', { month }]);
  if (f.near) out.push(['askv.t.near', { place: f.near }]);
  if (f.area) out.push(['askv.t.area', { area: f.area }]);
  if (f.country || intent.ground) out.push(['askv.t.in', { country: f.country, ...(intent.ground ? { name: intent.ground.name } : {}) }]);
  return { noun, tails: out };
}

/** The outdoor row a question names ("can I climb the Matterhorn"): the
 *  longest name found whole in the question. lists: [{ kind, rows }]. */
export function findNamed(text, lists) {
  const s = ALSO.reduce((q, [other, name]) => q.replace(other, name), pad(text));
  let best = null;
  for (const { kind, rows } of lists || []) {
    for (const row of rows || []) {
      for (const n of [row.name, row.nameLocal]) {
        const k = pad(String(n || '').split('(')[0]).trim();
        if (k.length < 5 || !s.includes(` ${k} `)) continue;
        if (!best || k.length > best.len) best = { kind, row, len: k.length };
      }
    }
  }
  return best ? { kind: best.kind, row: best.row } : null;
}

export const nearKm = NEAR_KM;
