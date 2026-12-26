/*
 * Which part of a line asks for something (ROADMAP E1, E7). unread.js never says
 * of the rest that Viantra can't search for it.
 *
 *   isVerb(word, lang) -> true for a French, Spanish or Italian verb that is no activity ("fuir", "andarci")
 *   whoTheyAre(text) -> the words somebody says they are ("ik ben fotograaf")
 *   wishIn(text)   -> the part of a longer story that asks for something
 *
 * Pure: no React, no fetch.
 */
import { plain } from './scope.js';

/** A verb says what somebody does with a thing, seldom the thing: these three languages show it in the ending. */
const VERB = {
  fr: /(?:[^i]er|[^o]ir|(?:en|on|er|ai)dre|ttre)$/,
  es: /(?:[aei]r(?:se|me|nos|lo)?|ando|iendo)$/,
  it: /(?:(?:[ae]|[^i]e|i)re|[aei]r(?:mi|ti|si|ci|vi|lo|ne)|ando|endo)$/,
};
/** Nouns of the same ending, and the verbs that are a wish by themselves. */
const NO_VERB = {
  fr: /^(?:mer|hiver|foyer|clocher|rocher|verger|berger|boulanger|loisir|souvenir|plaisir|cuir|saphir|tir|burger|hamburger|poker|laser|diner|dejeuner|menhir|elixir|nager|surfer|danser|grimper|patiner|camper|bruncher|chiner|plonger|naviguer|pedaler|cuisiner|bivouaquer|bronzer|pecher|chasser|ramer|chanter|tricoter|jardiner|dormir)$/,
  es: /^(?:mar|bar|lugar|hogar|altar|pilar|pinar|palmar|olivar|solar|lunar|polar|taller|mujer|alquiler|placer|amanecer|atardecer|anochecer|poker|crater|elixir|souvenir|estelar|pulgar|collar|calamar|nadar|bucear|esquiar|surfear|bailar|pescar|escalar|patinar|cabalgar|remar|volar|acampar|banar(?:se|me|nos)?|cantar|tejer|cocinar|dormir|fernando|contrabando)$/,
  it: /^(?:mare|altare|cenere|genere|venere|lunare|polare|solare|stellare|cellulare|alveare|casolare|collare|marmi|versi|diversi|percorsi|corsi|sciare|nuotare|pescare|ballare|arrampicare|navigare|cantare|pattinare|remare|campeggiare|surfare|immerger(?:e|si)|cucinare|bagnar(?:e|si)|dormire|.*iere)$/,
};
export const isVerb = (word, lang) => word.length > 3 && !!VERB[lang]?.test(word) && !NO_VERB[lang].test(word);

/** "Je suis infirmiere", "I'm a teacher": who asks, not what for. A diet or a chair with wheels is a wish. */
const AM = / (?:i am|i m|im|we are|we re|he is|she is|(?:ik )?ben|ik ben|we zijn|wij zijn|ich bin|bin|wir sind|je suis|nous sommes|on est|soy|estoy|somos|sono|siamo|(?:my|our) \w+ is|mijn \w+ is|mein\w* \w+ ist|m(?:on|a) \w+ est|mi \w+ es)(?: (?:a|an|een|ein|eine|un|une|una|uno|die|der|the|very|erg|sehr|tres|muy|molto))* (\w+)(?= )/gu;
const NEEDS = /^(?:veg|hala|ko?sch?|cash|allerg|alerg|celia|coelia|zoli|glut|lacto|lakto|blin|deaf|doof|taub|gehor|sourd|sord|aveug|cieg|ciec|rolst|wheel|roll|dia[bl])/;
export const whoTheyAre = (text) => [...plain(text).matchAll(AM)].map((m) => m[1]).filter((w) => !NEEDS.test(w));

/** Up to here a line is one question; a longer one also tells who asks, and "my knee" and "the move" are no wish. */
const STORY = 14;
const ASKS = new RegExp(` (?:${[
  'want|wants|like|likes|love|loves|looking for|look for|need|needs|find|where|which|what|somewhere|anywhere|prefer|recommend|best|hoping|dream|into',
  'wil|willen|wilt|graag|houd|houden|hou|gek op|zoek|zoeken|waar|welke|wat|ergens|liefst|liever|tip|aanrader|beste|droom',
  'will|wollen|mochte|mochten|gern|gerne|liebe|liebt|lieben|suche|suchen|wo|welche[nrsm]?|was (?:gibt|kann|konnen|tun|machen)|irgendwo|am liebsten|brauche|brauchen|beste\\w*|wunscht?|wunschen|traum\\w*',
  'veux|veut|voudrais|voudrions|voudrait|aime|aimons|aiment|adore\\w*|cherch\\w+|ou|quel(?:le)?s?|quelque part|besoin|envie|passionn\\w+|fan|reve\\w*|aimerai\\w*|aimerions|meilleur\\w*',
  'quiero|quiere|queremos|quieren|gustan?|gustaria|encantan?|encantaria|busco|buscamos|donde|que (?:hacer|ver|visitar|lugar|sitio|ciudad|pueblo|zona)|cual(?:es)?|algun\\w*|necesit\\w+|apetece|mejor\\w*|sueno|prefer\\w+',
  'voglio|vogliamo|vuole|vorrei|vorremmo|piac\\w+|adoro|ama|amo|amiamo|cerco|cerchiamo|dove|qual[ei]?|cosa|qualche|bisogno|serve|sogn\\w+|preferi\\w+|miglior\\w*',
].join('|')})(?= )`, 'u');
/** An earlier trip is no wish either: "we did the Camino del Norte last summer". */
const BEFORE = / (?:already|last (?:year|summer|winter|spring|autumn|time|week|month)|did|went|spent|used to|al (?:gehad|geweest|gedaan|gezien)|vorige?|geleden|waren|schon (?:gemacht|gesehen|da|mal)|letzte[nrsm]?|deja|derniere?s?|avons fait|sommes alles|ya (?:hemos|fuimos|estuv\w+|conoc\w+)|pasad[oa]s?|hicimos|fuimos|estuvimos|vivi|gia|scors[oaie]|abbiamo fatto|siamo (?:stati|andati))(?= )/u;
/** A story goes on without a full stop: "I play the violin and I look for a town with music". */
const ANDS = /\s(?:and|but|en|maar|und|aber|et|mais|y|pero|e|ma)\s(?=(?:i|we|my|our|ik|wij|mijn|ons|onze|ich|wir|mein|meine|unser|unsere|je|j'|on|nous|mon|ma|mes|yo|mi|nos|io|mio|mia|noi|ci)[\s'])/iu;

export function wishIn(text) {
  const s = String(text || '');
  if (s.split(/\s+/).length <= STORY) return s;
  return s.split(/[.;:!?()\n]+|,\s/).flatMap((c) => c.split(ANDS)).filter((c) => { const p = ` ${plain(c).trim()} `; return ASKS.test(p) && !BEFORE.test(p); }).join('. ');
}
