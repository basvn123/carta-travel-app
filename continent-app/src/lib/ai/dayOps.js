/**
 * One change to one planned day (ROADMAP E1): a closed list of edits, applied
 * by code. Whoever reads the traveller's words (the rule parser in
 * dayCommands.js, later maybe a model) may only name an op and refs; this file
 * decides whether it can be done and does it. Pure, no storage.
 *
 *   day    { order: [itemIdx], pins: { [itemIdx]: band } }, as the planner keeps
 *          it (daySchedule.js); other keys are carried along untouched
 *   pool   [{ ref: 'p4', idx, name, kind, lat, lon, score? }]: the places of the
 *          town that may be added. s1..sn are the day's own stops in order
 *   op     { op: 'remove', target }
 *          { op: 'add', ref | want: { kind }, at? }
 *          { op: 'move', target, at | dir: -1 | 1 }
 *          { op: 'swap', target, ref | want }
 *          at is { band }, { after: 's1' } or { pos } (from 1, in the day after
 *          the change). `baseTouchedAt` is planTouchedAt when the day was read
 *
 * Answers { ok: true, day, diff, inverse } or { ok: false, code }. The inverse
 * is itself an op: it puts back the very same day, and only while the day is
 * still the one this op left behind.
 */
import {
  bandIndex, insertStopInBand, moveStopInDay, prunePins,
} from '../../planner/daySchedule.js';
import { foldName } from '../searchIndex.js';

export const OPS = Object.freeze(['remove', 'add', 'move', 'swap']);
/** Every refusal, the parser's and the route's too, so a screen needs one list. */
export const REFUSALS = Object.freeze([
  'unclear', 'unknown_target', 'no_match', 'not_in_catalogue', 'duplicate', 'not_possible', 'needs_plan', 'stale', 'unsafe',
]);
/** The catalogue's kinds, lower case: what a `want` may ask for. */
export const KINDS = Object.freeze(new Set([
  'square', 'church', 'peak', 'nature reserve', 'museum', 'castle', 'monastery', 'tower', 'theatre', 'bridge', 'palace', 'swimming',
  'theme park', 'cathedral', 'skiing', 'sauna & baths', 'climbing', 'water park', 'synagogue', 'activity', 'mosque', 'diving', 'glacier',
  'surfing', 'canyon', 'attraction', 'village', 'ferris wheel', 'river', 'island', 'town', 'geyser', 'lighthouse', 'waterfall', 'lake',
  'national park', 'cliffs', 'beach', 'viewpoint',
]));
/**
 * The catalogue files everything it cannot place under Square: stations,
 * stadiums, statues. A traveller who asks for a square means a square, so there
 * the name has to say so too.
 */
export const SQUARE_NAME = /\b(?:square|plein|plaza|placa|praca|piazza|piazzale|place|largo|campo|rynek|trg)\b|platz\b|plein\b/;
export const isKind = (item, kind) => {
  const k = String(item?.kind || '').toLowerCase();
  return k === kind && (k !== 'square' || SQUARE_NAME.test(foldName(item.name)));
};

/* ---- words for places ---- */

export const wordsOf = (s) => s.split(' ').filter(Boolean);
// "Bar Santa Maria Novella" is not Santa Maria Novella: a name with one of these words is another sort of place than the name alone says.
const OTHER_SORTS = [
  'restaurant restaurants restaurante ristorante trattoria brasserie bistro osteria pizzeria taverna tavern taberna gasthaus gasthof wirtshaus beisl grill', 'cafe cafes caffe coffee koffie kaffee kaffeehaus koffiebar gelateria konditorei patisserie bakery', 'bar bars pub kneipe kroeg',
  'hotel hotels hostel hostal pension guesthouse albergo auberge apartment apartments suites', 'shop shops store winkel laden geschaft magasin boutique tienda negozio', 'parking parkhaus parcheggio parkeergarage garage',
  'treasure schatz schatzkammer schat tresor tesoro', 'memorial denkmal gedenkstatte', 'battle schlacht slag bataille batalla battaglia',
].map((g) => new Set(wordsOf(g)));
export const otherSort = (w) => (w.endsWith('denkmal') ? 'memorial' : OTHER_SORTS.findIndex((g) => g.has(w)));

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
// A word that is a kind in one language and something else in another.
export const KIND_WORDS_IN = { fr: { tour: 'tower', tours: 'tower', place: 'square' }, de: { dom: 'cathedral', munster: 'cathedral' }, nl: { dom: 'cathedral' } };
// Words for a sort of place the catalogue has no kind for. They only find a name: "der Park" is Maria Luisa Park.
const NAME_WORDS = [
  'park parque parc parco', 'garden gardens tuin tuinen garten jardin jardins jardines giardino giardini jardim', 'station treinstation bahnhof hauptbahnhof gare estacion stazione estacao',
  'market markt marche mercado mercato', 'beach strand plage playa spiaggia praia', 'gallery galerij galerie galeria galleria', 'library bibliotheek bibliothek bibliotheque biblioteca',
  'zoo tiergarten dierentuin', 'cemetery begraafplaats kerkhof friedhof cimetiere cementerio cimitero', 'fountain fontein brunnen fontaine fuente fontana', 'statue standbeeld statua estatua',
  'stadium stadion stade estadio stadio', 'aqueduct aquaduct aquadukt aqueduc acueducto acquedotto', 'birthplace geboortehuis geburtshaus', 'hall rathaus stadhuis', 'lift elevator aufzug ascensor ascenseur ascensore',
  'crypt crypte krypta gruft cripta', 'university universiteit universitat universite universidad universita', 'harbour harbor haven hafen port puerto porto', 'restaurant restaurants restaurante ristorante trattoria brasserie bistro', 'cafe cafes coffee koffie kaffee caffe koffiebar', 'bar bars pub kneipe kroeg', 'hotel hotels',
  'shop shops winkel laden geschaft magasin tienda negozio',
];

export const CONCEPT = new Map();
export const MAIN = new Map();
for (const [kind, { main, also }] of Object.entries(KIND_WORDS)) {
  for (const w of wordsOf(main)) { CONCEPT.set(w, kind); MAIN.set(w, kind); }
  for (const w of wordsOf(also)) CONCEPT.set(w, kind);
}
for (const group of NAME_WORDS) for (const w of wordsOf(group)) if (!CONCEPT.has(w)) CONCEPT.set(w, `name:${wordsOf(group)[0]}`);
// German and Dutch write the sort of place into the name: Karlskirche, Residenzplatz, Kapuzinerberg.
const TAILS = ['kirche', 'platz', 'schloss', 'kloster', 'brucke', 'turm', 'berg', 'kerk', 'plein', 'brug', 'brunnen', 'garten', 'markt'];

export const conceptsOf = (w, lang) => {
  const c = KIND_WORDS_IN[lang]?.[w] || CONCEPT.get(w);
  if (c) return [c];
  const tail = TAILS.find((t) => w.length > t.length + 2 && w.endsWith(t));
  return tail ? [CONCEPT.get(tail)] : [];
};

/* ---- what a name says against the kind it is filed under ---- */

// One sort to a traveller: a Schloss is filed as a castle here and as a palace there.
const SAME_SORT = { castle: ['palace'], palace: ['castle'], museum: ['name:gallery', 'name:birthplace'] };
// Names of buildings that are the wanted kind often enough: the Bargello is a museum in a palace.
const CAN_BE = {
  museum: ['palace', 'castle', 'monastery', 'church', 'tower', 'theatre', 'name:hall', 'name:library', 'name:university'],
  church: ['cathedral', 'monastery'], cathedral: ['church', 'monastery'], monastery: ['church', 'cathedral'], tower: ['church', 'castle'],
  castle: ['tower'], palace: ['name:hall'], theatre: ['name:hall'], bridge: ['tower'],
};
const MIXED = Object.freeze(new Set([...Object.keys(CAN_BE), 'synagogue', 'mosque']));
const contentOf = (name) => wordsOf(foldName(String(name || '')).replace(/[^\p{L}\p{N}]+/gu, ' '));
const sortsOf = (name) => {
  const words = contentOf(name);
  // "Nonnberg" ends as a mountain and is an abbey: only a word of its own makes a peak.
  const sorts = new Set(words.flatMap((w) => conceptsOf(w).filter((k) => k !== 'peak' || CONCEPT.has(w))));
  if (SQUARE_NAME.test(words.join(' '))) sorts.add('square');
  return { sorts, hidden: words.some((w) => otherSort(w) !== -1) };
};
/**
 * Whether the name says it is something else than `kind`: Tiergarten Schönbrunn
 * is filed as a museum, a trattoria as the bridge it is called after. `loose`
 * lets a museum be in a palace; counting ("the second museum") does not.
 */
export function saysOther(item, kind, loose = false) {
  const { sorts, hidden } = sortsOf(item?.name);
  if (hidden) return true;
  if (!MIXED.has(kind)) return false;
  const fine = [kind, ...(SAME_SORT[kind] || [])];
  if (!sorts.size || fine.some((k) => sorts.has(k))) return false;
  return !(loose && [...sorts].every((k) => CAN_BE[kind]?.includes(k)));
}
/** Whether two kinds are one sort to a traveller. */
export const sameSort = (a, b) => a === b || !!SAME_SORT[a]?.includes(b);

// A bridge says so in its name, in most languages of Europe. The catalogue also files what stands beside one.
const BRIDGE_NAME = /\b(?:bridge|bridges|footbridge|viaduct|viadukt|viadotto|viaducto|viaduc|viaduto|aqueduct|aquadukt|acueducto|acquedotto|pont|ponts|passerelle|puente|pasarela|ponte|ponti|passerella|steg|most|mostu|bro|bron|hid|silta|sild|tilts|tiltas|kopru|koprusu|pod|podul|gefyra)\b|(?:bridge|brucke|bruecke|brug|steg|broen|bron|silta|hid)\b/;
// "Imperial Tour" is filed as a museum, a bullring as a square.
const NOT_WANTED = { museum: /\btours?\b/, square: /\bplaza de toros\b/ };
/**
 * Whether a place may be put in a day for a wanted kind. Stricter than isKind,
 * because nobody named the place: its name may not say something else, a bridge
 * has to say it is one, and "Amici di Ponte Vecchio" is called after the
 * Ponte Vecchio among `others`.
 */
export function isWanted(item, kind, others = []) {
  if (!isKind(item, kind) || saysOther(item, kind, true)) return false;
  if (kind === 'bridge' && !BRIDGE_NAME.test(foldName(item.name))) return false;
  if (NOT_WANTED[kind]?.test(foldName(item.name))) return false;
  const mine = ` ${contentOf(item.name).join(' ')} `;
  return !others.some((x) => {
    if (x === item || !isKind(x, kind)) return false;
    const w = contentOf(x.name);
    const its = ` ${w.join(' ')} `;
    return w.length > 1 && its.length < mine.length && mine.includes(its) && w.some((y) => y.length > 2 && !conceptsOf(y).length);
  });
}

const REF = /^([sp])([1-9]\d{0,2})$/;
const isRef = (r, side) => REF.exec(r)?.[1] === side;
const only = (o, keys) => Object.keys(o).every((k) => keys.includes(k));
const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

function readAt(at) {
  if (!plain(at) || Object.keys(at).length !== 1) return null;
  if (at.band !== undefined) return bandIndex(at.band) >= 0 ? { band: at.band } : null;
  if (at.after !== undefined) return isRef(at.after, 's') ? { after: at.after } : null;
  return Number.isInteger(at.pos) && at.pos > 0 ? { pos: at.pos } : null;
}

/** An op from outside, rebuilt from its known fields; null when anything is missing, extra or wrong. */
export function readOp(raw) {
  if (!plain(raw) || !OPS.includes(raw.op)) return null;
  if (!only(raw, ['op', 'target', 'ref', 'want', 'at', 'dir', 'baseTouchedAt'])) return null;
  const out = { op: raw.op };
  if (raw.op === 'add' ? raw.target !== undefined : !isRef(raw.target, 's')) return null;
  if (raw.op !== 'add') out.target = raw.target;
  if (raw.op === 'add' || raw.op === 'swap') {
    if ((raw.ref === undefined) === (raw.want === undefined)) return null;
    if (raw.ref !== undefined) {
      if (!isRef(raw.ref, 'p')) return null;
      out.ref = raw.ref;
    } else {
      if (!plain(raw.want) || !only(raw.want, ['kind']) || !KINDS.has(raw.want.kind)) return null;
      out.want = { kind: raw.want.kind };
    }
  } else if (raw.ref !== undefined || raw.want !== undefined) return null;
  if (raw.at !== undefined) {
    const at = raw.op === 'add' || raw.op === 'move' ? readAt(raw.at) : null;
    if (!at) return null;
    out.at = at;
  }
  if (raw.dir !== undefined) {
    if (raw.op !== 'move' || (raw.dir !== 1 && raw.dir !== -1)) return null;
    out.dir = raw.dir;
  }
  if (raw.op === 'move' && (out.at === undefined) === (out.dir === undefined)) return null;
  if (raw.baseTouchedAt !== undefined) {
    if (!Number.isFinite(raw.baseTouchedAt)) return null;
    out.baseTouchedAt = raw.baseTouchedAt;
  }
  return out;
}

/** The bands when nobody hands over the clock: a stop is in the part of the last pin before it. */
export function pinnedBands(order, pins) {
  let band = 'morning';
  return order.map((id) => {
    if (bandIndex(pins?.[id]) > bandIndex(band)) band = pins[id];
    return band;
  });
}

const kmBetween = (a, b) => {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
};
const placed = (x) => Number.isFinite(x?.lat) && Number.isFinite(x?.lon);

/**
 * The places of a kind, best first: the caller's own score (poiScore), then the
 * shortest way from the day's stops, then the catalogue's order. By code, so the
 * same words always give the same place.
 */
export function rankWanted(kind, { pool, order, items = [], near = null }) {
  const taken = new Set(order);
  const stops = (near != null ? [near] : order).map((id) => items.find((x) => x.idx === id)).filter(placed);
  const away = (p) => (stops.length ? Math.min(...stops.map((s) => kmBetween(s, p))) : 0);
  return pool
    .map((p, i) => ({ p, i, score: Number.isFinite(p.score) ? p.score : 0 }))
    .filter(({ p }) => isWanted(p, kind, [...pool, ...items]) && placed(p) && !taken.has(p.idx))
    .map((x) => ({ ...x, km: away(x.p) }))
    .sort((a, b) => b.score - a.score || a.km - b.km || a.i - b.i)
    .map((x) => x.p);
}

const no = (code) => ({ ok: false, code });

/** Puts back what an op changed. The day is kept as its JSON, so not even the order of its keys can drift. */
function restore(day, op) {
  if (typeof op.before !== 'string' || typeof op.after !== 'string') return no('unclear');
  if (JSON.stringify(day) !== op.after) return no('stale');
  const back = JSON.parse(op.before);
  return {
    ok: true,
    day: back,
    diff: diffOf(day, back),
    inverse: { op: 'restore', before: op.after, after: op.before },
  };
}

function diffOf(a, b, moved = []) {
  return {
    removed: a.order.filter((id) => !b.order.includes(id)),
    added: b.order.filter((id) => !a.order.includes(id)),
    moved,
  };
}

/** While an earlier place in the day gives the asked part and this one does not, take the earlier place. */
function settle({ order, pins }, id, band, bandsFor) {
  let next = [...order];
  for (let i = next.indexOf(id); i >= 0; i -= 1) {
    if (bandIndex(bandsFor(next, pins)[i]) <= bandIndex(band)) return { order: next, pins };
    if (i === 0) break;
    next = [...next];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
  }
  return { order, pins };
}

/** `id` put into a day that does not hold it. Null when the place does not exist. */
function putIn({ order, pins }, id, at, bandsFor) {
  if (at?.band) return settle(insertStopInBand({ order, pins, id, band: at.band, bands: bandsFor(order, pins) }), id, at.band, bandsFor);
  let i = order.length;
  if (at?.after !== undefined) i = order.indexOf(at.after) + 1;
  else if (at?.pos !== undefined) i = at.pos - 1;
  if (i > order.length || (at?.after !== undefined && i === 0)) return null;
  const next = [...order];
  next.splice(i, 0, id);
  return { order: next, pins };
}

/**
 * Apply one op. `items` are the day's stops with their coordinates (for the
 * distance of a wanted kind), `bandsFor(order, pins)` the planner's clock, and
 * `touchedAt` the plan's planTouchedAt now.
 */
export function applyOp(day, rawOp, pool = [], { bandsFor = pinnedBands, touchedAt = null, items = [] } = {}) {
  if (!Array.isArray(day?.order)) return no('unclear');
  if (rawOp?.op === 'restore') return restore(day, rawOp);
  const op = readOp(rawOp);
  if (!op) return no('unclear');
  // A co-planner, another tab or a drag may have changed the day meanwhile: then s2 is another stop.
  if ((op.baseTouchedAt ?? null) !== (touchedAt ?? null)) return no('stale');

  const { order } = day;
  const pins = prunePins(day.pins, order);
  const stopId = (ref) => order[Number(ref.slice(1)) - 1];
  const target = op.target && stopId(op.target);
  if (op.target && target === undefined) return no('unknown_target');
  let at = op.at || null;
  if (at?.after) {
    const after = stopId(at.after);
    if (after === undefined) return no('unknown_target');
    if (after === target) return no('not_possible');
    at = { after };
  }

  let id = null;
  let choices = [];
  if (op.ref || op.want) {
    const list = op.want
      ? rankWanted(op.want.kind, { pool, order, items, near: op.op === 'swap' ? target : null })
      : pool.filter((p) => p.ref === op.ref);
    if (!list.length) return no(op.want ? 'no_match' : 'not_in_catalogue');
    const [pick] = list;
    if (pick.idx === undefined || !placed(pick)) return no('not_in_catalogue');
    if (order.includes(pick.idx)) return no('duplicate');
    id = pick.idx;
    choices = op.want ? list.slice(0, 3).map((p) => p.ref) : [];
  }

  let next = null;
  if (op.op === 'remove') next = { order: order.filter((x) => x !== target), pins };
  else if (op.op === 'add') next = putIn({ order, pins }, id, at, bandsFor);
  else if (op.op === 'swap') {
    // The new stop takes the place and the part of the day of the old one.
    const { [target]: pin, ...rest } = pins;
    next = { order: order.map((x) => (x === target ? id : x)), pins: pin ? { ...rest, [id]: pin } : rest };
  } else if (op.dir) next = moveStopInDay({ order, pins, i: order.indexOf(target), dir: op.dir, bandsFor });
  else if (at.band && bandsFor(order, pins)[order.indexOf(target)] === at.band) return no('not_possible');
  else {
    const { [target]: _, ...rest } = pins;
    next = putIn({ order: order.filter((x) => x !== target), pins: rest }, target, at, bandsFor);
  }
  if (!next) return no('not_possible');
  const nextPins = prunePins(next.pins, next.order);
  // Already so: say it, instead of a change nobody can see with an Undo beside it.
  if (JSON.stringify([next.order, nextPins]) === JSON.stringify([order, pins])) return no('not_possible');

  const hadPins = day.pins !== undefined || Object.keys(nextPins).length > 0;
  const after = { ...day, order: next.order, ...(hadPins ? { pins: nextPins } : {}) };
  const moved = op.op === 'move' ? [{ id: target, from: order.indexOf(target) + 1, to: next.order.indexOf(target) + 1 }] : [];
  return {
    ok: true,
    day: after,
    diff: diffOf(day, after, moved),
    inverse: { op: 'restore', before: JSON.stringify(day), after: JSON.stringify(after) },
    ...(choices.length ? { choices } : {}),
  };
}
