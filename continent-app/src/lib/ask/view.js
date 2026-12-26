/*
 * What an answer looks like (K1, Explore's final round, lane C). The facts
 * of a question are rank.js's and the outdoor filter's; this file only says
 * which face they get in the chat and writes the line above it. Every
 * figure comes in ready made from the app's own helpers; nothing here
 * computes a price.
 *
 *   shapeOf(text, intent)   style | versus | trip | when | cost | about | plan |
 *                           budget | find | null (nothing to go on). Two asks
 *                           in one ("when and how much") lead with the first
 *   landOf(text, intent)    { country | area } when the cost, the months or the
 *                           car of a whole country is asked for, else null
 *   refines(text)           "Also without a car", "And in September": the
 *                           question goes on from the one before it
 *   joinIntents(a, b)       the two read together
 *   countLine({ n, noun, tails }, ctx)     "512 dorpen aan een meer, onder ... per dag."
 *   whenLine, versusLine, costLine, tripLine
 *   followUps(shape, view, ctx)   at most three questions to go on with
 */
import { words } from '../guidedSearch.js';
import { asksOf } from './intent.js';

const re = (list) => new RegExp(` (?:${list}) `);
const COST = re('kost|kosten|duur|duurder|prijs|prijzen|betaal|betaal je|cost|costs|expensive|price|prices|pricey|kostet|teuer|preis|preise|coute|coutent|cher|prix|cuesta|cuestan|caro|cara|precio|precios|costano|prezzo|prezzi');
const STYLE = re('stijl|stijlen|reisstijl|reisstijlen|travel style|my style|styles|stil|stile|reisstil|reisstile|reisestil|reisestile|style de voyage|mon style|estilo|estilos|stili');
// Read in the reader's own language: Spanish "en" is "in", Dutch "en" is "and".
const REFINE = {
  nl: 'en|ook|maar|liever|alleen', en: 'and|also|but|rather|only', de: 'und|auch|aber|lieber|nur',
  fr: 'et|aussi|mais|plutot|seulement', es: 'y|tambien|pero|mejor|solo', it: 'e|anche|ma|piuttosto|solo',
};
// These two hold the figure's own word, so they stay in the question.
const UNDER = /^(?:onder|under|unter|moins de|menos de|sotto) /;
const CAR = re('auto|car|voiture|coche|macchina');

const pad = (text) => ` ${words(text).join(' ').replace(/['’‘()"¿¡]/g, ' ').replace(/ +/g, ' ').trim()} `;

/** What is left of "Also without a car" once its first word is read, or null
 *  when the question stands on its own. */
export function refines(text, lang = 'en') {
  const s = pad(text).trim();
  if (UNDER.test(`${s} `)) return s;
  const m = new RegExp(`^(?:${REFINE[lang] || REFINE.en}) (.+)$`).exec(s);
  return m ? m[1] : null;
}
/** The question as the parser reads it: Spanish opens with a mark, and the
 *  Italian "quanto costa" is a price, never a coast. */
export function askable(text) {
  return String(text || '').replace(/[¿¡]/g, ' ').replace(/\bquanto costa(?:no)?\b/gi, ' ').replace(/\s+/g, ' ').trim();
}
export const asksCar = (text) => CAR.test(pad(text)) || asksOf(text).car;

const OTHER = ['vibe', 'area', 'budget', 'nb', 'country', 'nocar', 'quiet', 'warm'];

/** The one place a question is about, or null. */
export function placeOf(intent) {
  if (intent.places?.length) return intent.places[0];
  const f = intent.facets || {};
  // "Day trips from Florence" are not about Florence.
  if (!f.near || intent.around) return null;
  return OTHER.some((k) => (Array.isArray(f[k]) ? f[k].length : f[k])) ? null : f.near;
}

const LAND_KEYS = new Set(['country', 'area', 'month', 'quiet', 'sort']);
export function landOf(text, intent) {
  const f = intent?.facets || {};
  if (!(f.country || f.area) || intent.places?.length || intent.compare?.length) return null;
  if (Object.keys(f).some((k) => !LAND_KEYS.has(k))) return null;
  // What a train or a museum costs there is not what a day costs.
  if (intent.budget?.total || intent.unknown?.some((w) => w.length > 3)) return null;
  const asks = asksOf(text);
  const ask = asks.first === 'when' ? 'when' : asks.car ? 'car'
    : asks.first === 'cost' || (asks.cheap && !asks.list.length && ASKS_IF.test(pad(text))) ? 'cost' : null;
  if (!ask || (ask !== 'when' && (f.month || f.quiet))) return null;
  if (ask === 'cost' && intent.budget?.mode) return null;
  return { ask, ...(f.area ? { area: f.area } : { country: f.country }) };
}
const ASKS_IF = /^ (?:is|are|ist|sind|est|es|e|son|sono|hoe|how|wie|zijn) /;

/** "I want to open a locked cottage on holiday": three words that say what it is about were not read, so three famous cities are no "good fit". */
const mostlyLost = (intent) => (intent.unknown || []).filter((w) => w.length > 3).length >= 2;

export function shapeOf(text, intent) {
  if (!intent) return null;
  const s = pad(text);
  const f = intent.facets || {};
  const place = placeOf(intent);
  if (intent.type === 'compare' && intent.compare?.length > 1) return 'versus';
  // Dutch "stil" is quiet, which the parser read as a facet.
  if (!place && STYLE.test(s) && !Object.keys(f).length) return 'style';
  const asks = asksOf(text);
  if (place) {
    if (intent.places?.length > 1 && (intent.type === 'plan' || intent.budget?.days)) return 'plan';
    const { days, total } = intent.budget || {};
    if (asks.first === 'when') return 'when';
    if (asks.first === 'cost' || total) return 'cost';
    if (asks.car && !asks.list.length && intent.type !== 'plan') return 'about';
    // "How long is the train from Paris to Lyon" is the way, not a stay.
    if (asks.first === 'stay' && !days && intent.budget?.origin && intent.budget?.mode) return 'about';
    if (asks.first === 'stay' || asks.first === 'todo' || days || intent.type === 'plan') return 'trip';
    if (intent.type === 'when') return 'when';
    if (asks.first !== 'go' && (COST.test(s) || asks.cheap)) return 'cost';
    return 'about';
  }
  const land = landOf(text, intent);
  if (land) return land.ask === 'car' ? 'about' : land.ask;
  if (intent.type === 'plan') return 'plan';
  if (intent.type === 'budget') return 'budget';
  // "A weekend from Brussels by train": nothing to filter on, and still a wish for places.
  return Object.keys(f).length || intent.ground || intent.monthRange || (intent.vague && !mostlyLost(intent)) || intent.budget?.days || intent.budget?.origin ? 'find' : null;
}

export function joinIntents(a, b) {
  if (!a) return b;
  const facets = { ...a.facets, ...b.facets };
  const nb = [...new Set([...(a.facets?.nb || []), ...(b.facets?.nb || [])])];
  if (nb.length) facets.nb = nb;
  // "Rather quiet" adds the calm to a village question; it does not trade the village for it.
  if (b.facets?.vibe === 'quiet' && a.facets?.vibe) { facets.vibe = a.facets.vibe; facets.quiet = true; }
  const ground = b.ground || (b.facets?.country || b.facets?.area || b.facets?.near ? null : a.ground);
  return { ...b, ...(ground ? { ground } : {}), type: facets.near ? 'near' : 'find', facets, monthRange: b.facets?.month ? null : b.monthRange || a.monthRange || null };
}

const pick = (pair, n) => { const [one, many = one] = String(pair).split(','); return n === 1 ? one : many; };
export const nounOf = (noun, n, t) => pick(t(`askv.n.${noun}`), n);

function tailText([key, p], { t, monthName, countryName, areaName, placeName, money }) {
  const q = { ...p };
  if (q.month) q.month = monthName(q.month);
  if (q.country || p.name) q.country = p.name || countryName(q.country);
  if (q.place) q.place = placeName(q.place);
  if (q.price) q.price = money(q.price);
  return key === 'askv.t.area' ? `, ${areaName(p.area)}` : t(key, q);
}

/** "512 dorpen aan een meer, zonder auto." The first tail leans on the noun. */
export function countLine({ n, noun, tails, without = null }, ctx) {
  const { t, number } = ctx;
  const said = tails.map((x) => tailText(x, ctx)).filter(Boolean);
  const rest = `${number(n)} ${nounOf(noun, n, t)}${said.length ? ` ${said.join(', ')}` : ''}.`.replace(/\s*,\s*,\s*|\s+, /g, ', ');
  return without ? t('askv.h.without', { x: without, rest }) : rest;
}

const list = (items, lang, type = 'disjunction') => {
  try { return new Intl.ListFormat(lang, { type }).format(items); } catch { return items.join(', '); }
};

/** months: rank.js monthRow list; best: the months to go. */
export function whenLine({ months, best }, { t, lang, monthName }) {
  const rows = months.filter((m) => best.includes(m.m));
  if (!rows.length) return null;
  const hi = rows.map((m) => Math.round(m.high));
  const [a, b] = [Math.min(...hi), Math.max(...hi)];
  const go = t('askv.h.when', { months: list(best.map(monthName), lang) });
  return `${go} ${a === b ? t('askv.h.whenOne', { a }) : t('askv.h.whenTemp', { a, b })}`;
}

/** a, b: { name, eur, score }; the figures as they stand on the cards. */
export function versusLine([a, b], { t, money, span }) {
  if (a.eur == null || b.eur == null) return null;
  const d = Math.round(a.eur) - Math.round(b.eur);
  const cheap = d <= 0 ? a : b;
  const other = cheap === a ? b : a;
  const x = d === 0 ? t('askv.h.vsSame')
    : t(span === 'day' ? 'askv.h.vsDay' : 'askv.h.vsTrip', { a: cheap.name, price: money(Math.abs(d)) });
  if (a.score == null || b.score == null || a.score === b.score) return `${x}.`;
  const good = a.score > b.score ? a : b;
  return d !== 0 && good === cheap ? t('askv.h.vsBoth', { x }) : t('askv.h.vsOther', { x, b: d === 0 ? good.name : other.name });
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function tripLine(place, days, { t }) {
  if (days <= 1) return t('askv.h.tripOne', { place });
  const n = t('askv.num').split(',')[days - 2] || String(days);
  return cap(t('askv.h.trip', { n, place }));
}

/** The questions an answer leads on to. */
export function followUps(shape, view, { t, money }) {
  const p = view.place;
  const when = p && t('askv.f.when', { place: p });
  const cost = p && t('askv.f.cost', { place: p });
  const days = p && t('askv.f.days', { place: p });
  const f = view.facets || {};
  switch (shape) {
    case 'find': case 'budget':
      return [!f.nocar && t('askv.f.nocar'), !f.quiet && t('askv.f.quiet'), (!f.budget || f.budget > 80) && shape === 'find' && t('askv.f.under', { price: money(80) })].filter(Boolean);
    case 'kind':
      return [!view.state?.cc?.length && view.kind !== 'cycling' && t('askv.f.italy'), view.kind === 'beaches' && view.state?.m !== 9 && t('askv.f.september')].filter(Boolean);
    case 'versus': return (view.places || []).slice(0, 2).map((x) => t('askv.f.when', { place: x }));
    case 'when': return [cost, days].filter(Boolean);
    case 'cost': return [when, days].filter(Boolean);
    case 'trip': return [when, cost].filter(Boolean);
    case 'about': case 'plan': return [when, cost, days].filter(Boolean);
    case 'item': case 'style': return [];
    default: return [t('askv.q.villages', { price: money(100) }), t('askv.q.versus'), t('askv.q.sea')];
  }
}
