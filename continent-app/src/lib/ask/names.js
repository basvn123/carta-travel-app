/*
 * Names in a question (ROADMAP E1, E7): what a traveller calls a place, beside
 * the names the catalogue has, and which words of a question can be a name at
 * all. The names themselves are data (src/data/ask-names.js, made from
 * GeoNames by scripts/build_ask_names.py), loaded with the chat only.
 *
 *   withNames(vocab, rows, lang)
 *                          the vocabulary of buildAskVocab, with every name of
 *                          that file in it, once: "Digione" is Dijon, "Schottland"
 *                          is the part of Great Britain it is. The same object
 *                          comes back, so the second reading (fields.js) has them too
 *   spelt(vocab, q)        the vocabulary for one question that writes a name exactly as the catalogue does where another
 *                          place has the plainer spelling: "Višegrad" beside "Visegrád", "Frankfurt (Oder)"
 *   isShared(vocab, key)   a name places in two countries have
 *   groundOf(code)         a region: { code, cc, name, ids } with its covered places
 *   regionNamed(name)      the region that opens with this name ("Mecklenburg"), or null
 *   plus(vocab, name, e)   the vocabulary for one question, with one name more
 *   looseNames(text, intent, { lang })
 *                          the left-over words that can be a name, most likely first:
 *                          [{ name, typed, weak, least }]. `least` is the number of
 *                          people a town must have before such a word is taken for it
 *   isPlainWord(w)         an ordinary word of the six languages that is also a town
 *   inEnglish(text, vocab) a Polish, Portuguese or Swedish question as the parser can read it
 *
 * A wrong place is worse than none: a word is only a candidate by the way it is
 * written and where it stands, and only the gazetteer or the catalogue makes it
 * a place (scope.js).
 *
 * Pure: no React, no fetch.
 */
import { kmBetween, words } from '../guidedSearch.js';
import { cityLabel } from '../placeName.js';
import { townNameIn } from '../townNames.js';
import { AREAS, ELSEWHERE, LAKES, LANDS, PLACES, REGIONS, TOWNS, WORDS } from '../../data/ask-names.js';

const set = (s) => new Set(s.split(' '));
const rowsOf = (s) => s.split('\n').map((l) => l.split('|'));
const PLAIN = new Set(WORDS.split(','));
export const isPlainWord = (w) => PLAIN.has(w);
let towns = null;
const isBigTown = (w) => (towns ||= new Set(TOWNS.split(','))).has(w);

// ---- regions -----------------------------------------------------------------

let regions = null;
function allRegions() {
  regions ||= new Map(rowsOf(REGIONS).map(([code, area, name, names, ids]) => [code, {
    code, cc: code.slice(0, 2), area, name, names: names.split(','), ids: ids.split(',').map((x) => (x[0] === ':' ? `gem${x}` : x)),
  }]));
  return regions;
}
export const groundOf = (code) => allRegions().get(code) || null;
/** "Mecklenburg" is Mecklenburg-Vorpommern: the one region with a name that opens so. */
export function regionNamed(name) {
  const k = words(name).join(' ');
  if (k.length < 5) return null;
  const hits = [...allRegions().values()].filter((r) => r.names.some((n) => n === k || n.startsWith(`${k} `)));
  return hits.length === 1 ? hits[0] : null;
}

/** The Vosges, the Costa del Sol, the West Highland Way: the covered places round their middle. `cc` is null when they lie in more than one country. */
function landsOf(rows) {
  return rowsOf(LANDS).map(([name, ccs, lat, lon, km, trail, names]) => {
    const [at, inside] = [{ lat: +lat, lon: +lon }, ccs.split(',')];
    const mine = (rows || []).filter((p) => inside.includes(p.iso2) && Number.isFinite(p.lat) && kmBetween(at, p) <= +km);
    const lies = [...new Set(mine.map((p) => p.iso2))];
    return { cc: lies.length > 1 ? null : lies[0], home: inside.find((x) => lies.includes(x)), name, names: names.split(','), ids: mine.map((p) => p.id), trail: !!trail };
  }).filter((x) => x.ids.length);
}

// ---- the vocabulary ------------------------------------------------------------

// Three languages the interface does not have and travellers write in.
const MORE = ['pl', 'pt', 'sv'];
// Polish months as they stand after "in" and in a date.
const PL_MONTHS = ['styczniu stycznia', 'lutym lutego', 'marcu marca', 'kwietniu kwietnia', 'maju maja', 'czerwcu czerwca', 'lipcu lipca', 'sierpniu sierpnia', 'wrzesniu wrzesnia', 'pazdzierniku pazdziernika', 'listopadzie listopada', 'grudniu grudnia'];

const done = new WeakSet();
/** By vocabulary: `twins`, the names only their exact spelling tells apart, as [name in lower case, folded, entry], and `shared`, the names of two countries. */
const exact = new WeakMap();
/** The names a place goes by itself. `short`: without what stands in brackets ("Visegrád (Danube Bend)"). `part`: "Vík" of "Vík & South Coast". */
const ownNames = (city) => {
  const short = String(city).replace(/\s*\(.*$/, '');
  const out = [{ name: city }, { name: cityLabel(city) }, { name: short, short: true }, { name: short.split(/\s+&\s+/)[0], short: true, part: true }];
  return out.filter((x, i) => out.findIndex((y) => y.name === x.name) === i);
};
// So many times better known than the village of the same name, and it is the one that is meant: Rome, not Roma in Sweden.
const FAMOUS = 100;
// As the words of a question are read: "Frankfurt (Oder)" is two words, and "&" is read as "and".
const keyOf = (name) => words(String(name).replace(/&/g, ' and ').replace(/[()'’-]/g, ' ')).join(' ');
/**
 * A place's own name is that place, before any other that only carries it as a second name: Tulcea is the town,
 * not the Danube Delta. The name the app shows in this language is its own as well: "Nauplia" on the Italian card of Nafplio.
 * Between two that both are called so the better known one is read, as everywhere.
 */
function ownFirst(vocab, rows, lang) {
  const { byKey } = vocab;
  const entry = new Map((vocab.places || []).map((e) => [e.value, e]));
  const w = (e) => e.weight || 0;
  const own = new Map();
  for (const p of rows) {
    const e = entry.get(p.id);
    if (e) e.cc = p.iso2;
    // With its brackets only as it is written (`exact`): "Frankfurt oder Berlin" is no Frankfurt (Oder).
    if (e) for (const x of [...ownNames(p.city), ...[townNameIn(p.id, lang)].filter(Boolean).map((name) => ({ name }))]) { const k = /\(/.test(x.name) ? '' : keyOf(x.name); if (k) (e.own ||= new Set()).add(k); if (k) own.set(k, [...(own.get(k) || []), { e, ...x }]); }
  }
  const of = {};
  for (const p of rows) (of[p.iso2] ||= []).push(p.id);
  for (const [id] of Object.values(of).filter((l) => l.length === 1)) if (entry.has(id)) entry.get(id).only = true;
  const twins = [];
  const shared = new Set();
  for (const [k, all] of own) {
    // A first part counts only where no place is called that by itself.
    const mine = all.some((x) => !x.part) ? all.filter((x) => !x.part) : all;
    const list = byKey.get(k) || [];
    // "Freiburg" is a short name of Freiburg im Breisgau, as good as the German name of Fribourg.
    for (const e of list) if (e.kind === 'place' && !mine.some((x) => x.e === e) && keyOf(e.label).startsWith(`${k} `)) mine.push({ e, name: k });
    const most = Math.max(...mine.map((x) => w(x.e)));
    const rest = list.filter((e) => e.kind !== 'place' || mine.some((x) => x.e === e) || w(e) > FAMOUS * most);
    // A shortened name never takes a word that is an area or a country, or another place's.
    if (mine.every((x) => x.short) && list.some((e) => SPOT.has(e.kind) && !mine.some((x) => x.e === e))) continue;
    for (const { e } of mine) if (!rest.includes(e)) rest.push(e);
    const places = rest.filter((e) => e.kind === 'place').sort((a, b) => w(b) - w(a));
    byKey.set(k, [...rest.filter((e) => e.kind !== 'place'), ...places]);
    if (new Set(mine.filter((x) => rest.includes(x.e) && w(x.e) * FAMOUS > most).map((x) => x.e.sub)).size > 1) shared.add(k);
    const best = places[0];
    for (const x of mine) if (x.e !== best && x.name.toLowerCase() !== k && !mine.some((y) => y.e === best && y.name.toLowerCase() === x.name.toLowerCase())) twins.push([x.name.toLowerCase(), k, x.e]);
  }
  for (const p of rows) if (/\(/.test(p.city) && entry.has(p.id)) twins.push([p.city.toLowerCase(), keyOf(p.city), entry.get(p.id)]);
  exact.set(vocab, { twins, shared });
}
/** Whether places in two countries are called this by themselves: then the answer says which one it is about. */
export const isShared = (vocab, key) => !!exact.get(vocab)?.shared.has(key);
export function spelt(vocab, q) {
  const s = String(q || '').normalize('NFC').toLowerCase();
  const hits = (exact.get(vocab)?.twins || []).filter(([name]) => s.includes(name) && !/[\p{L}\p{N}]/u.test((s[s.indexOf(name) - 1] || '') + (s[s.indexOf(name) + name.length] || '')));
  return hits.reduce((v, [, k, e]) => ({ ...v, byKey: new Map(v.byKey).set(k, [e]) }), vocab);
}

const SPOT = new Set(['place', 'area', 'country']);

export function withNames(vocab, rows = null, lang = 'en') {
  if (!vocab?.byKey || done.has(vocab)) return vocab;
  done.add(vocab);
  const { byKey, entries } = vocab;
  // "Hoorn" is a village on Terschelling, and a town of 68,000 elsewhere.
  for (const [k, ids] of rowsOf(ELSEWHERE)) {
    const left = (byKey.get(k) || []).filter((e) => !ids.split(',').includes(e.value));
    if (left.length) byKey.set(k, left); else byKey.delete(k);
  }
  // A name the vocabulary already reads as a place keeps that reading.
  const add = (e, name) => {
    const k = words(name).join(' ');
    if (!e || !k) return;
    const list = byKey.get(k);
    if (list?.some((x) => SPOT.has(x.kind) || x.kind === e.kind)) return;
    if (list) list.push(e); else byKey.set(k, [e]);
    e.keys?.push(k);
  };
  const of = (kind) => new Map(entries.filter((e) => e.kind === kind).map((e) => [e.value, e]));
  const [area, country, month] = ['area', 'country', 'month'].map(of);
  for (const lang of MORE) {
    let region = null;
    try { region = new Intl.DisplayNames([lang], { type: 'region' }); } catch { /* old engine */ }
    if (region) for (const [cc, e] of country) add(e, region.of(cc) || '');
    const mf = new Intl.DateTimeFormat(lang, { month: 'long' });
    for (const [m, e] of month) add(e, mf.format(new Date(2026, m - 1, 15)));
  }
  PL_MONTHS.forEach((l, i) => l.split(' ').forEach((w) => add(month.get(i + 1), w)));
  const place = new Map((vocab.places || []).map((e) => [e.value, e]));
  for (const [id, names] of rowsOf(PLACES)) for (const n of names.split(',')) add(place.get(id), n);
  for (const [id, names] of rowsOf(AREAS)) for (const n of names.split(',')) add(area.get(id), n);
  for (const l of landsOf(rows)) {
    const e = { kind: 'country', slot: 'where', value: l.home, label: l.name, ground: l, keys: [] };
    entries.push(e);
    for (const n of l.names) add(e, n);
  }
  for (const r of allRegions().values()) {
    const e = area.get(r.area) || (country.has(r.cc) ? { kind: 'country', slot: 'where', value: r.cc, label: r.name, ground: r, keys: [] } : null);
    if (!e) continue;
    if (e.ground) entries.push(e);
    for (const n of r.names) add(e, n);
  }
  for (const [name, id] of rowsOf(LAKES)) add(place.get(id), name);
  if (rows?.length) ownFirst(vocab, rows, lang);
  return vocab;
}

export function plus(vocab, name, entry) {
  return { ...vocab, byKey: new Map(vocab.byKey).set(words(name).join(' '), [entry]) };
}

// ---- languages beside the six ----------------------------------------------------

// Polish, Portuguese and Swedish: the small words a question is made of and what a traveller asks
// for, in the English the parser reads. A question in one of them is read through this list; the
// names in it stay as they were typed.
const ENGLISH = {
  pl: { czy: 'is', czas: 'time', pora: 'time', termin: 'time', jechac: 'go', pojechac: 'go', odwiedzic: 'visit', najlepszy: 'best', najlepsza: 'best', nad: 'by', morze: 'sea', morza: 'sea', morzem: 'sea', w: 'in', we: 'in', na: 'in', do: 'to', z: 'with', ze: 'with', od: 'from', i: 'and', albo: 'or', lub: 'or', bez: 'without', dla: 'for', kolo: 'near', blisko: 'near', gdzie: 'where', kiedy: 'when', ile: 'how much', kosztuje: 'cost', drogo: 'expensive', drogi: 'expensive', droga: 'expensive', tanio: 'cheap', tanie: 'cheap', tani: 'cheap', najtaniej: 'cheap', lepiej: 'better', lepsza: 'better', lepszy: 'better', warto: 'worth', dni: 'days', dzien: 'day', tydzien: 'a week', tygodnie: 'weeks', weekend: 'weekend', lato: 'summer', latem: 'summer', zima: 'winter', jesienia: 'autumn', wiosna: 'spring', plaza: 'beach', plaze: 'beach', gory: 'mountains', gorach: 'mountains', gor: 'mountains', jezioro: 'lake', jeziora: 'lake', jeziorem: 'lake', wyspa: 'island', wyspy: 'island', miasto: 'city', wies: 'village', wioski: 'village', szlak: 'hiking', szlaki: 'hiking', chodzic: 'hiking', dziecmi: 'kids', dzieci: 'kids', rodzina: 'family', jedzenie: 'food', muzea: 'museums', zamek: 'castles', zamki: 'castles', spokojnie: 'quiet', spokojne: 'quiet', samochodu: 'car', auta: 'car', samochodem: 'by car', pociagiem: 'by train', samolotem: 'by plane', dojechac: 'get to', dojazd: 'get to', jest: 'is', sa: 'are', sie: '', jak: 'how', co: 'what', zobaczyc: 'to see', robic: 'to do', cieplo: 'warm', cieplej: 'warmer', taniej: 'cheaper', najlepiej: 'best', najlepsze: 'best' },
  pt: { em: 'in', no: 'in', na: 'in', nos: 'in', nas: 'in', de: 'of', do: 'of', da: 'of', dos: 'of', das: 'of', com: 'with', sem: 'without', ou: 'or', e: 'and', para: 'to', ao: 'to', por: 'for', perto: 'near', onde: 'where', quando: 'when', quanto: 'how much', custa: 'cost', caro: 'expensive', cara: 'expensive', barato: 'cheap', barata: 'cheap', baratas: 'cheap', melhor: 'best', altura: 'time', epoca: 'time', visitar: 'visit', ir: 'go', dias: 'days', dia: 'day', semana: 'week', uma: 'a', um: 'a', fim: 'week', verao: 'summer', inverno: 'winter', outono: 'autumn', primavera: 'spring', praia: 'beach', praias: 'beach', montanha: 'mountains', montanhas: 'mountains', lago: 'lake', lagos: 'lake', ilha: 'island', ilhas: 'island', cidade: 'city', cidades: 'city', aldeia: 'village', aldeias: 'village', trilho: 'hiking', trilhos: 'hiking', trilhas: 'hiking', caminhadas: 'hiking', caminhada: 'hiking', criancas: 'kids', filhos: 'kids', familia: 'family', comida: 'food', comer: 'food', museus: 'museums', castelo: 'castles', castelos: 'castles', tranquilo: 'quiet', tranquila: 'quiet', calma: 'quiet', carro: 'car', comboio: 'train', trem: 'train', aviao: 'plane', chegar: 'get to', que: 'what', como: 'how', vale: 'worth', pena: 'it', fazer: 'to do', ver: 'to see', quente: 'warm', mais: 'more', nao: 'not' },
  sv: { tid: 'time', tiden: 'time', aka: 'go', resa: 'go', besoka: 'visit', havet: 'sea', i: 'in', pa: 'in', till: 'to', fran: 'from', med: 'with', utan: 'without', eller: 'or', och: 'and', for: 'for', nara: 'near', runt: 'around', var: 'where', nar: 'when', kostar: 'cost', dyrt: 'expensive', billigt: 'cheap', billig: 'cheap', billiga: 'cheap', billigast: 'cheap', battre: 'better', billigare: 'cheaper', varmare: 'warmer', basta: 'best', bast: 'best', dagar: 'days', dag: 'day', vecka: 'a week', veckor: 'weeks', helg: 'weekend', sommar: 'summer', sommaren: 'summer', vinter: 'winter', vintern: 'winter', hosten: 'autumn', host: 'autumn', varen: 'spring', strand: 'beach', strander: 'beach', berg: 'mountains', bergen: 'mountains', sjo: 'lake', sjon: 'lake', o: 'island', oar: 'island', stad: 'city', by: 'village', byar: 'village', vandra: 'hiking', vandring: 'hiking', vandringsleder: 'hiking', barn: 'kids', barnen: 'kids', familj: 'family', mat: 'food', museer: 'museums', slott: 'castles', lugnt: 'quiet', lugn: 'quiet', bil: 'car', tag: 'train', taget: 'train', flyg: 'flight', hur: 'how', mycket: 'much', vad: 'what', gora: 'do', att: 'to', se: 'see', varmt: 'warm', ar: 'is', finns: 'is', vart: 'worth' },
};
// Words only that language has. Two of them, or one in a question of a few words, and it is that language.
const TELLS = {
  pl: set('czy sie jest gdzie kiedy bez dla jaki jakie jaka lepiej warto mozna albo lub oraz przez kosztuje najlepiej w z dni tydzien'),
  pt: set('em com uma sem nao melhor onde custa praia praias cidade cidades altura voce estou aonde comboio verao'),
  sv: set('och att vill jag ett utan fran eller nar finns bast ar hur vad kostar dagar vecka billiga billigt strander stranden resa besoka'),
};
/** 'pl' | 'pt' | 'sv' when the question is in one of those, else null. */
export function otherLang(toks) {
  let best = null;
  for (const l of MORE) {
    const told = new Set(toks.filter((w) => TELLS[l].has(w)));
    const n = told.size;
    // One word tells little: "booking.com", a lone "w".
    if (n && (n >= 2 || (toks.length <= 5 && [...told].some((w) => w.length > 2 && w !== 'com'))) && n > (best?.n || 0)) best = { l, n };
  }
  return best?.l || null;
}

/** "Teneryfie", "Hiszpanii": a Polish case ending on a name the vocabulary has. The key, or null. */
function uninflected(vocab, w) {
  if (w.length < 6) return null;
  const stem = w.slice(0, -2);
  let best = null;
  for (const [k, list] of vocab.byKey) {
    if (!k.startsWith(stem) || k.includes(' ') || k.length > w.length + 1 || !list.some((e) => SPOT.has(e.kind))) continue;
    if (best && vocab.byKey.get(best)[0] !== list[0]) return null;
    best = k;
  }
  return best;
}

/** Where the names of two words and more stand in a text, written with a capital: [[from, to]]. */
function longNames(s, vocab) {
  const w = [...s.matchAll(/[\p{L}\p{M}\p{N}'’]+/gu)];
  const out = [];
  for (let i = 0; i < w.length; i++) {
    for (let n = Math.min(5, w.length - i); n >= 2; n--) {
      const [a, b] = [w[i].index, w[i + n - 1].index + w[i + n - 1][0].length];
      if (!/^\p{Lu}/u.test(w[i][0]) || !/^\p{Lu}/u.test(w[i + n - 1][0]) || !vocab.byKey.get(words(s.slice(a, b)).join(' '))?.some((e) => e.kind === 'place')) continue;
      out.push([a, b]);
      i += n - 1;
      break;
    }
  }
  return out;
}

/** A question in Polish, Portuguese or Swedish with its small words in English; any other as it is. */
export function inEnglish(text, vocab) {
  const s = String(text || '');
  // "Praia da Falesia" is a name, and tells nothing of the language around it.
  const names = longNames(s, vocab);
  const l = otherLang(words(names.reduce((x, [a, b]) => x.slice(0, a) + ' '.repeat(b - a) + x.slice(b), s)));
  if (!l) return s;
  const isName = (k) => vocab.byKey.get(k)?.some((e) => SPOT.has(e.kind) || e.kind === 'month');
  return s.replace(/[\p{L}][\p{L}\p{M}]*/gu, (w, at) => {
    if (names.some(([a, b]) => at >= a && at < b)) return w;
    const k = words(w).join(' ');
    const up = /^\p{Lu}/u.test(w) && at > 0;
    const en = up ? undefined : ENGLISH[l][k];
    // Polish "czy" opens a question, and is "or" between two things.
    if (k === 'czy' && at > 0) return 'or';
    if (en !== undefined) return en;
    if (l === 'pl' && !isName(k)) return (up ? uninflected(vocab, k)?.replace(/^./, (c) => c.toUpperCase()) : null) || w;
    return w;
  }).replace(/ +/g, ' ').trim();
}

// ---- which words can be a name -----------------------------------------------------

const fold = (s) => words(s).join(' ');
const capital = (w) => /^\p{Lu}/u.test(w);
// What makes the word after it an ordinary noun: "die Kirchen", "meine Tochter", "deux ados".
const DETERMINER = set('the a an my your our his her their this that these those some any no every which what '
  + 'de het een mijn jouw je onze ons zijn haar hun dit dat deze die geen elke welke wat veel '
  + 'der die das den dem des ein eine einen einem einer eines kein keine keinen mein meine meinen meiner meinem dein deine unser unsere unseren ihr ihre sein seine dieser diese dieses diesen welche welcher welches welchen viele alle mehr weniger wenig beim zum zur vom im am ins ans '
  + 'le la les l un une des du mon ma mes ton ta tes notre nos votre vos ce cet cette ces quel quelle quels quelles '
  + 'el los las una unos unas mi mis tu tus nuestro nuestra este esta esos algun alguna '
  + 'il lo gli i uno mio mia miei nostro nostra questo questa quale quali al allo alla del della dei');
// What stands before a place, also in German where it is all there is to go by.
const LEAD = set('to in into at near around from via through naar bij rond rondom vanuit uit nach bei aus um ab von uber durch richtung nahe a au vers depuis chez en desde hacia por verso da di per presso tra fra till fran em round rund dans nel nella nei negli sulla sulle');
const ARTICLE = set('the de het den der dem die das la le les el los las il lo i gli');
// Between two names, or from one to the next.
const HOLDS = set('or of oder ou o u oppure vs versus than dan als que contra contre tegen gegen tra fra entre zwischen tussen between eller lub czy');
const GOES = set('to naar nach vers hacia verso till');
// A name typed first is followed by one of these, by a comma or by nothing: "Murau im Winter", "Livigno per lo shopping".
const AFTER_FIRST = set('in im en a au aux for fur voor pour para per por with mit met avec con without ohne zonder sans sin senza ubers uber or oder of ou o vs is ist est es e een ein un une und and y et se si ca the that worth lohnt '
  + 'dat die which who conviene januari has have hat heeft a tiene tem ha se si va vale vaut merece merita puo kann kan peut puede can does should');
const JOIN = /^(?:de|del|della|dei|delle|degli|di|von|sur|ob|der|am|an|la|las|los|les|le|do|da|dos|upon|sous|aan|op|nad|du|des)$/;
// Words with which a question opens and that no list of the parser has.
/** Up to so many words are a search ("hotel husum parken"), more are a sentence. */
const SHORT = 4;
export const OPENERS = set('hab hat habe gibts gibt wer wie wo wann was warum kennt suche suchen brauche vale vorrei quiero queremos necesito busco buscamos cerco cerchiamo cherche cherchons je on nous ich wir we ik wij het er zijn heeft iemand someone anyone '
  + 'never nooit nie jamais nunca mai is are can does do have has '
  + 'andere anderer anderes other another autre autres otro otra altro altra welke welche welcher which what quel quelle que cual che quale '
  + 'looking thinking planning going hello hallo hola ciao salut bonjour moin servus hoi hey hi guten bon buenas buongiorno danke ok okay so also dann then well nee nein non no si ja yes oui vi jag czy jak gdzie onde qual tem');

/**
 * The names a question may hold that nothing knows yet. German writes every
 * noun with a capital, so there a word is only taken after a small word for a
 * place, beside another noun without one of its own ("Direktflug Memmingen"),
 * or first in the sentence with something said of it.
 */
export function looseNames(text, intent, { lang = 'en' } = {}) {
  const unknown = new Set((intent?.unknown || []).filter((w) => !intent.things?.includes(w)).map(fold));
  if (!unknown.size) return [];
  // Each word with what stands right before it, so that a comma parts two names.
  const list = [...String(text || '').slice(0, 200).matchAll(/([^\p{L}\p{N}]*)([\p{L}\p{N}][\p{L}\p{N}'’-]*)/gu)].map((m) => ({ gap: m[1], w: m[2], f: fold(m[2]) }));
  const open = (i) => i === 0 || /[.!?…]/.test(list[i].gap);
  const parted = (i) => i >= list.length || /[^\s'’-]/.test(list[i].gap);
  const left = (i) => i < list.length && (unknown.has(list[i].f) || list[i].f.split(' ').some((x) => unknown.has(x)));
  const small1 = (f) => OPENERS.has(f) || DETERMINER.has(f) || LEAD.has(f);
  const anyCapital = list.some((x, i) => capital(x.w) && !open(i));
  const shouts = list.every((x) => x.w === x.w.toUpperCase());
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const { w, f } = list[i];
    if (!left(i) || f.length < 3 || /^\d/.test(w) || small1(f)) continue;
    const before = i > 0 && !parted(i) ? list[i - 1] : null;
    const lead = !!before && (LEAD.has(before.f) || (ARTICLE.has(before.f) && i > 1 && !parted(i - 1) && LEAD.has(list[i - 2].f)));
    const beside = capital(w) && i > 0 && (HOLDS.has(list[i - 1].f) || GOES.has(list[i - 1].f) || (i > 1 && HOLDS.has(list[i - 2].f)))
      || (capital(w) && !parted(i + 1) && HOLDS.has(list[i + 1].f));
    const up = capital(w) && !shouts;
    let least = 0;
    if (up && open(i)) {
      // In German every first word and every noun has a capital: only what is said of it tells.
      if (isPlainWord(f) || (lang === 'de' && !(parted(i + 1) || AFTER_FIRST.has(list[i + 1].f) || /^\d/.test(list[i + 1].w)))) continue;
      // Said something of ("Monteriggioni se ve en una hora"), even a hamlet is meant.
      least = lang !== 'de' && (parted(i + 1) || AFTER_FIRST.has(list[i + 1].f)) ? 0 : 1000;
    } else if (up && lang === 'de') {
      if (isPlainWord(f) || (before && DETERMINER.has(before.f) && !lead)) continue;
      if (!lead && !beside && !(before && capital(before.w) && !small1(before.f) && !(i > 1 && DETERMINER.has(list[i - 2].f)))) continue;
      least = lead ? 500 : 2000;
    } else if (up) {
      if (before && DETERMINER.has(before.f) && isPlainWord(f)) continue;
      least = lead ? 0 : 1000;
    } else {
      // In lower case only a real city, and not where the traveller does write names with a capital.
      // "Mijn vriend speelt hoorn": in a whole sentence only where a place stands.
      if ((!lead && (anyCapital || list.length > SHORT)) || isPlainWord(f) || !isBigTown(f)) continue;
      least = 20000;
    }
    let name = w;
    let j = i;
    // "San Vicente de la Barquera", "Rota Vicentina".
    while (up && j + 1 < list.length && !parted(j + 1)) {
      let k = j + 1;
      while (k < list.length && k - j <= 3 && JOIN.test(list[k].w) && !parted(k)) k++;
      if (k >= list.length || !capital(list[k].w) || (k > j + 1 && parted(k)) || (lang === 'de' && k === j + 1 && !left(k))) break;
      for (let x = j + 1; x <= k; x++) name += ` ${list[x].w}`;
      j = k;
    }
    out.push({ name, first: w, typed: up, weak: !lead, beside, least, bare: true, whole: j > i });
    i = j;
  }
  return out.slice(0, 4);
}
