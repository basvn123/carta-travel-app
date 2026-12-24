/*
 * A follow-up in an Ask Viantra chat (T572). "Where to stay there?" after an
 * answer about Porto names no place, so the parser reads it as a question
 * about all of Europe. This binds such a question to the place the last
 * answer was about: a question that names no place and either points back
 * ("there", "daar", "dort", "là", "allí", "lì") or asks nothing of its own
 * (no vibe, area, country, budget or other facet, a month at most).
 *
 *   bindFollowUp(text, intent, prev, { more }) -> intent (bound or as it was)
 *   prev = { id, city } the place the last answer was about, or null
 *   more = true when the question opens with "and" or "also": "And in July?"
 *          after Porto is Porto in July
 *   lang = the reader's language: French "y" is there, Spanish "y" is and
 *
 * What is asked survives the binding (E1): "When should I go there?" is the
 * months of the last place, "How many days?" a stay in it. A question that
 * names one other place beside a comparing word ("Or Porto?", "Is Lyon
 * cheaper?") sets that place next to the last one.
 *
 * A bound intent is about that place (or keeps `when` and `plan`, which take
 * a place too) and carries `followOf: prev.id`, so the turn can say which
 * place it answered about. Its unknown words are dropped: they were the
 * words of the question around the place ("stay", "eat"), not a search.
 */

import { words } from '../guidedSearch.js';
import { asksOf } from './intent.js';

// Words that point back to a place, as typed (accents kept, so French and
// Spanish "la" the article never matches "là").
const BACK = new Set([
  'there', 'here', 'daar', 'daarheen', 'hier', 'dort', 'dorthin', 'là', 'là-bas',
  'allí', 'allá', 'ahí', 'lì', 'laggiù', 'alli', 'ahi', 'daarnaartoe', 'daarnaar', 'ernaartoe', 'erheen', 'dahin', 'hin', 'hierher', 'hierheen', 'là-dedans',
  'andarci', 'andarvi', 'arrivarci', 'restarci', 'starci', 'viverci', 'visitarla', 'visitarlo', 'vederla', 'visiterla',
]);
// The same said in a few words, or with a word that only points in one language.
const BACK_SAID = [
  'this place', 'that place', 'this city', 'that city', 'this town', 'that town', 'this island', 'that island', 'the city', 'the place', 'the island', 'deze stad', 'die stad', 'deze plek', 'die plek', 'dit eiland', 'dat eiland',
  'diese stadt', 'dieser stadt', 'der stadt', 'dieser ort', 'diesem ort', 'diese insel', 'cette ville', 'cet endroit', 'cette ile', 'cette île', 'sur place', 'esta ciudad', 'esa ciudad', 'este lugar', 'ese lugar', 'esta isla', 'esa isla', 'este sitio', 'ese sitio',
  'questa citta', 'questa città', 'quella città', 'questo posto', 'quel posto', "quest'isola", 'in zona',
];
const BACK_LANG = {
  en: / (?:it|it's|its) /,
  nl: / (?:er|het|dat|ernaar) /,
  de: / (?:da|es|das) /,
  fr: / (?:y|c'est|est-ce|ça coûte|ca coute|coûte-t-il|fait-il) /,
  es: / (?:allí|es caro|es cara|es barato|es barata|cuesta|merece la pena|vale la pena|está|es bueno|es buena|tiene) /,
  it: / (?:ci|vi|è caro|è cara|e caro|e cara|costa|vale la pena|va bene|è adatto|è adatta|lo|la visito) /,
};
// Facets that make a question its own search, not a follow-up.
const OWN = ['vibe', 'area', 'country', 'near', 'budget', 'nb', 'nocar', 'quiet', 'warm'];
const KEEPS_PLACE = new Set(['when', 'plan', 'about']);

const SEEKS = /^ (?:where|which|waar|welke|wo|welche|welcher|où|ou|quelle|quel|dónde|donde|qué|dove|quale|quali) /;

export function pointsBack(text, lang = null) {
  const s = String(text || '').toLowerCase().replace(/’/g, "'");
  if (s.split(/[\s,.;:!?()"']+/).some((w) => BACK.has(w))) return true;
  const line = ` ${s.replace(/[,.;:!?¿¡()"]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (BACK_SAID.some((w) => line.includes(` ${w} `))) return true;
  // "Where is it warm?" asks for places: there "it" is no place.
  return !!(lang && !SEEKS.test(line) && BACK_LANG[lang]?.test(line));
}

// What is looked for in a town: with something asked, it is asked of the last
// one ("How many days for the museums?"). A beach or a lake is a new search.
const IN_TOWN = new Set(['food', 'art', 'nightlife', 'family', 'romantic', 'oldtown', 'spa', 'views', 'quiet', 'city', 'unesco']);
const OR = /^(?:or|of|oder|ou|o|u|oppure|en|and|und|et|y|e|versus|vs|than|dan|compared to|vergeleken met|verglichen mit|par rapport à|comparado con|rispetto a) /;
const PURE_OR = /^(?:or|oder|ou|oppure|versus|vs|than|compared|vergeleken|verglichen|par rapport|comparado|rispetto) /;
const OR_LANG = { nl: /^(?:of|dan) /, es: /^(?:o|u) /, it: /^o / };

// A yes or a well before the question itself: "vale y cerca algún pueblito?".
const NOD = /^[\s¿¡]*(?:(?:vale|ok|okay|oke|dann|super|prima|bon|bien|bene|va bene|perfetto|perfecto|parfait|thanks|great|leuk|goed|gut|danke|merci|gracias|grazie)[\s,.!]+)+/i;
export const afterNod = (text) => String(text || '').replace(NOD, '');
/** "What about beaches", "hoe zit het met ...": the same as an "and" before it. */
const WHAT_OF = /^[\s¿¡]*(?:what about|how about|and what about|hoe zit het met|wat met|en qua|qua|was ist mit|wie sieht es (?:mit|aus mit)|wie ist es mit|et pour|et niveau|niveau|qu en est il|qué tal|que tal|qué hay de|e per|che mi dici)\s/i;
export const asksOn = (text) => WHAT_OF.test(afterNod(text).replace(/['’]/g, ' '));
const CLOSE = / (?:nearby|close by|around there|round there|in the area|dichtbij|in de buurt|in de omgeving|vlakbij|in der nahe|in der umgebung|in der gegend|drumherum|pas loin|a cote|aux alentours|dans le coin|cerca|alrededor|por la zona|por alli|vicino|nei dintorni|li vicino|in zona) /;
// Looked for around a town, not in it.
const OUT = new Set(['beach', 'lake', 'mountain', 'hiking', 'island', 'nature', 'village', 'adventure', 'castles']);
/**
 * "Et niveau plages ?", "vale y cerca algún pueblito?", "gibts da auch Seen": a
 * wish that names no place of its own, said after an answer about one, is
 * looked for around that place. `more` as in bindFollowUp.
 */
export function staysNear(text, intent, prev, { more = false, lang = null, outdoor = false } = {}) {
  const f = intent?.facets || {};
  if (!prev?.id || intent.places?.length || intent.compare?.length || f.near || f.country || f.area) return false;
  if (!outdoor && !OUT.has(f.vibe) && !(f.nb || []).length) return false;
  return more || pointsBack(text, lang) || CLOSE.test(` ${words(text).join(' ')} `);
}

/** "Or Porto?", "Is Lyon cheaper?" after Rome: the two side by side, or null. */
function besideLast(text, intent, prev, lang, asks) {
  if (intent.compare?.length || intent.around) return null;
  const own = intent.places?.length ? intent.places : intent.facets?.near ? [intent.facets.near] : [];
  if (own.length !== 1 || own[0] === prev.id) return null;
  const s = String(text || '').toLowerCase().replace(/^[\s¿¡]+/, '');
  const or = PURE_OR.test(s) || !!OR_LANG[lang]?.test(s);
  if (!or && !asks.than && !asks.compare) return null;
  // "Or five days in Porto?" is another trip, not a comparison.
  if (or && !asks.than && !asks.compare && (intent.budget?.days || asks.list.length)) return null;
  const facets = { ...(intent.facets || {}) };
  delete facets.near;
  return { ...intent, type: 'compare', places: [], compare: [prev.id, own[0]], facets, unknown: [], followOf: prev.id };
}

export function bindFollowUp(text, intent, prev, { more = false, lang = null } = {}) {
  if (!intent || !prev?.id) return intent;
  const asks = asksOf(text);
  const beside = besideLast(text, intent, prev, lang, asks);
  if (beside) return beside;
  if (intent.places?.length || intent.compare?.length || intent.type === 'budget') return intent;
  const f = intent.facets || {};
  const back = pointsBack(text, lang);
  const said = asks.list.filter((k) => k !== 'go');
  const asked = said.length > 0 || asks.car;
  const held = (k) => (Array.isArray(f[k]) ? f[k].length > 0 : !!f[k]) && !(asked && (k === 'quiet' || k === 'nocar' || (k === 'vibe' && IN_TOWN.has(f[k]))));
  // "Y para comer bien ?": food is found in the town the last answer was about.
  const inTown = more && IN_TOWN.has(f.vibe) && !OWN.some((k) => k !== 'vibe' && held(k));
  const own = !inTown && OWN.some(held);
  if (own && !back) return intent;
  // "Is there a beach in Greece?" names its own ground.
  if (f.country || f.area) return intent;
  // "Where should I go next?" starts again; "Where is it warm?" asks for places.
  if (intent.vague && !back && !asked) return intent;
  if (!own && !more && !back && !asked && intent.type !== 'about' && (intent.unknown || []).length === 0) return intent;
  const type = said[0] === 'when' ? 'when' : said[0] === 'stay' ? 'plan' : null;
  return {
    ...intent,
    type: type || (KEEPS_PLACE.has(intent.type) ? intent.type : 'about'),
    places: [prev.id],
    around: false,
    unknown: [],
    followOf: prev.id,
  };
}
