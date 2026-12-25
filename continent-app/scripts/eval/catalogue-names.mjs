/**
 * Does Ask know the names of its own catalogue (ROADMAP E1, E7)?
 *
 * Every place Viantra has, by the name a traveller sees in each of the six languages, is put in plain
 * questions and read the way the chat reads them. A name that stands in the catalogue as typed must be
 * recognised, or asked back when it is also a word or two places ("Did you mean ..."). "I don't know it"
 * is never right for one of our own.
 *
 * Two kinds of question: plain ones, and ones as people type them, with words beside the name that Ask cannot use
 * (a brand, a festival, a wish it has no filter for). In those the name is also written in lower case and without
 * its accents, half of the time each.
 *
 *   node scripts/eval/catalogue-names.mjs [--each 2] [--every 1] [--show 40] [--lang de] [--kind plain|typed] [--root <checkout>]
 *        --each   questions per name, language and kind
 *        --every  only every nth place: a fixed sample, the same one every time
 *
 * Counts by outcome: known, asked, offered (no answer, the place is only the next question), other (another
 * place is answered), list (places without the name), lacking ("Viantra doesn't have it"), none. Needs the catalogue (CARTA_PUBLIC); the gazetteer when it is there.
 * tests/askCatalogueNames.test.mjs holds the bar on a sample. No model is called.
 *
 * The catalogue is not in git, and the test has to hold in CI too. So evals/names/catalogue-names.tsv keeps what a name needs of
 * every place (id, name, country, spot, how well known); `--write-names` makes it again from the catalogue, after a run of the pipeline
 * that adds or renames places.
 */
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { catalogueAvailable, catalogs } from './ask-eval.mjs';
import { readTurn, screenEnv } from './adapters/any-question.mjs';
import { fold } from './any-question-lib.mjs';
import { kmBetween } from '../../src/lib/guidedSearch.js';
import { cityLabel } from '../../src/lib/placeName.js';
import { loadTownNames } from '../../src/lib/townNames.js';
import { buildAskVocab } from '../../src/lib/ask/intent.js';
import { readQuestion } from '../../src/lib/ask/read.js';

export const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
export const FRAMES = {
  en: ['things to do in X', 'how much does a day in X cost', 'when is the best time to visit X', '3 days in X', 'X with kids', 'is X worth it'],
  nl: ['wat is er te doen in X', 'wat kost een dag in X', 'wanneer kan ik het best naar X', '3 dagen X', 'X met kinderen', 'is X de moeite waard'],
  de: ['was kann man in X machen', 'was kostet ein Tag in X', 'beste Reisezeit für X', '3 Tage in X', 'X mit Kindern', 'lohnt sich X'],
  fr: ['que faire à X', 'combien coûte une journée à X', 'quand partir à X', '3 jours à X', 'X avec des enfants', 'est-ce que X vaut le détour'],
  es: ['qué hacer en X', 'cuánto cuesta un día en X', 'mejor época para ir a X', '3 días en X', 'X con niños', 'merece la pena X'],
  it: ['cosa fare a X', 'quanto costa un giorno a X', 'quando andare a X', '3 giorni a X', 'X con i bambini', 'vale la pena X'],
};
/** Words beside the name that nothing reads. */
export const TYPED = {
  en: ['travelodge X late checkout', 'X with 100 euros', 'X festival dates', 'seafood in X for my birthday', 'X in February, is there snow', 'getting around X by bike'],
  nl: ['fletcher hotel X ontbijt', 'X met 100 euro', 'Elfstedentocht X route', 'oesters eten in X voor mijn verjaardag', 'X in februari, ligt er sneeuw', 'X op de racefiets'],
  de: ['motel one X parkplatz', 'X mit 100 Euro', 'Weihnachtsmarkt X termine', 'Austern essen in X zum Geburtstag', 'X im Februar, liegt da Schnee', 'X mit Kinderwagen'],
  fr: ['camping X toboggans', 'X avec 100 euros', 'festival X dates', 'manger des huîtres à X pour mon anniversaire', 'X en février, il y a de la neige ?', 'X à vélo électrique'],
  es: ['parador X desayuno', 'X con 100 euros', 'feria X fechas', 'comer ostras en X por mi cumpleaños', 'X en febrero, hay nieve', 'X en bici eléctrica'],
  it: ['agriturismo X colazione', 'X con 100 euro', 'sagra X date', 'mangiare ostriche a X per il mio compleanno', 'X a febbraio, c\'è la neve', 'X in bici elettrica'],
};
const KINDS = { plain: FRAMES, typed: TYPED };

const bare = (s) => fold(String(s)).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** A place as good as the one that was asked: the same name, or the same town under another record (three airports of Paris). */
const SAME_KM = 15;

/** What a reading made of one name: known | asked | offered | other | list | lacking | none. */
export function outcomeOf(r, p, name, byId) {
  const fits = (id) => { const x = byId.get(id); return !!x && (id === p.id || bare(cityLabel(x.city)) === bare(name) || bare(cityLabel(x.city)) === bare(cityLabel(p.city)) || kmBetween(x, p) <= SAME_KM); };
  if (r.scope?.kind === 'mean') return fits(r.scope.id) ? 'asked' : 'other';
  if (r.scope) return r.scope.kind === 'lacking' ? 'lacking' : 'none';
  const f = r.intent?.facets || {};
  const ids = [r.place, r.kind?.near, f.near, ...(r.intent?.places || []), ...(r.intent?.compare || []), ...(r.intent?.ground?.ids || [])].filter(Boolean);
  if (ids.some(fits)) return 'known';
  // "I have no answer to that yet", with the place only as the next question.
  if (r.lost) return 'offered';
  // Malta and Monaco are a country and a town at once; an island may be read as its region.
  if ((f.country === p.iso2 || r.kind?.state?.cc?.includes(p.iso2)) && f.country) return 'known';
  if (f.area) return 'known';
  if (ids.length) return 'other';
  return r.shape ? 'list' : 'none';
}

const NAMES_FILE = new URL('../../../evals/names/catalogue-names.tsv', import.meta.url);
const APP = new URL('../../public/', import.meta.url);
/** The same reading from what is in git alone: the names of every place, the search index and the filters. */
export async function namesEnv({ now = '2026-12-24' } = {}) {
  const rows = readFileSync(NAMES_FILE, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split('\t')).map(([id, city, iso2, lat, lon, fame]) => (
    { id, city, iso2, country: new Intl.DisplayNames(['en'], { type: 'region' }).of(iso2), lat: +lat, lon: +lon, rating: { fame: +fame } }));
  const json = (f) => JSON.parse(readFileSync(new URL(f, APP), 'utf8'));
  const cat = { rows, guided: json('search/guided.json'), index: json('search_index.json'), lexicon: json('search/ask/lexicon.json'), countries: [...new Map(rows.map((p) => [p.iso2, p.country]))] };
  const texts = await catalogs();
  await Promise.all(LANGS.map(loadTownNames));
  const vocabs = Object.fromEntries(LANGS.map((lang) => [lang, buildAskVocab({ ...cat, lang, t: (k) => String(texts[lang][k] ?? texts.en[k] ?? k) })]));
  return { code: { readQuestion }, kit: { cat, vocabs }, byId: new Map(rows.map((p) => [p.id, p])), today: new Date(`${now}T12:00:00`) };
}

const pick = (id) => { let h = 7; for (const c of id) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; };

/** Every name in every language: rows of { id, lang, name, q, got }. */
export async function checkNames({ each = 2, every = 1, langs = LANGS, kinds = Object.keys(KINDS), only = null, env = null } = {}) {
  const e = env || await screenEnv({ now: '2026-12-24' });
  const { rows } = e.kit.cat;
  const tables = Object.fromEntries(await Promise.all(langs.filter((l) => l !== 'en').map(async (l) => [l, (await import(`../../src/data/town-names/${l}.js`)).default])));
  const out = [];
  for (const p of rows) {
    const h = pick(p.id);
    if (only ? !only.includes(p.id) : h % every) continue;
    for (const lang of langs) {
      const name = tables[lang]?.[p.id] || cityLabel(p.city);
      for (const kind of kinds) for (let k = 0; k < each; k++) {
        const n = h + LANGS.indexOf(lang) + k * 3;
        const said = kind === 'typed' && n % 4 > 1 ? (n % 4 === 2 ? name.toLowerCase() : fold(name).replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase())) : name;
        const q = KINDS[kind][lang][(n + (h >>> 9)) % 6].replace('X', () => said);
        const r = readTurn({ q, at: e.today.getTime() }, { vocab: e.kit.vocabs[lang], lang, rows }, e.code);
        out.push({ id: p.id, kind, lang, name, q, got: outcomeOf(r, p, name, e.byId), shown: r.scope?.place || r.place || r.intent?.places?.[0] || r.intent?.facets?.near || null });
      }
    }
  }
  return out;
}

export const RIGHT = new Set(['known', 'asked']);

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
  if (!catalogueAvailable()) { console.error('no catalogue: set CARTA_PUBLIC. Nothing was checked.'); process.exit(1); }
  if (process.argv.includes('--write-names')) {
    const { kit } = await screenEnv({ now: '2026-12-24' });
    writeFileSync(NAMES_FILE, `${kit.cat.rows.map((p) => [p.id, p.city, p.iso2, p.lat?.toFixed(2), p.lon?.toFixed(2), ((p.rating?.fame ?? 0) + (p.rating?.score ?? 0)).toFixed(1)].join('\t')).join('\n')}\n`);
    console.log(`${kit.cat.rows.length} names written`);
    process.exit(0);
  }
  const t0 = Date.now();
  const list = await checkNames({ each: Number(arg('--each', 2)), every: Number(arg('--every', 1)), langs: arg('--lang', null) ? [arg('--lang')] : LANGS, ...(arg('--kind') ? { kinds: [arg('--kind')] } : {}), env: arg('--root') ? await screenEnv({ now: '2026-12-24', root: arg('--root') }) : null });
  const count = (xs) => { const c = {}; for (const x of xs) c[x.got] = (c[x.got] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n} (${((100 * n) / xs.length).toFixed(1)}%)`).join(', '); };
  console.log(`${list.length} questions, ${new Set(list.map((x) => x.id)).size} places, ${Math.round((Date.now() - t0) / 1000)} s: ${count(list)}`);
  for (const k of Object.keys(KINDS)) for (const l of LANGS) { const xs = list.filter((x) => x.lang === l && x.kind === k); if (xs.length) console.log(`  ${k} ${l}: ${count(xs)}`); }
  const bad = list.filter((x) => !RIGHT.has(x.got));
  for (const x of bad.slice(0, Number(arg('--show', 40)))) console.log(`${x.got}\t${x.lang}\t${x.q}\t${x.id}\t-> ${x.shown || ''}`);
}
