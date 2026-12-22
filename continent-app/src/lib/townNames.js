/**
 * A town's name in the reader's language (K1, owner note 86: "Lissabon", not
 * "Lisbon", on every card). The catalogue names towns in English and those
 * names are its keys: this changes what is shown, never what is stored,
 * searched, linked or sent.
 *
 * The names sit in one table a language (src/data/town-names/, about 2 KB
 * each, built by scripts/build-town-names.mjs), loaded together with the
 * language itself (i18n/index.jsx), so a card's first paint already has them
 * and needs no hook. English needs no table.
 */
import { cityLabel } from './placeName.js';

const LOADERS = {
  nl: () => import('../data/town-names/nl.js'),
  de: () => import('../data/town-names/de.js'),
  fr: () => import('../data/town-names/fr.js'),
  es: () => import('../data/town-names/es.js'),
  it: () => import('../data/town-names/it.js'),
};
const tables = new Map();

/** Fetches one language's names; without them the English names stay, never an error. */
export function loadTownNames(lang) {
  if (tables.has(lang) || !LOADERS[lang]) return Promise.resolve();
  return LOADERS[lang]().then((m) => { tables.set(lang, m.default); }).catch(() => {});
}

/** The table's name for a place: a string, null (the English one stands), or
 *  undefined while the table is not here. */
export function townNameIn(id, lang) {
  if (!id || !lang || lang === 'en') return null;
  const table = tables.get(lang);
  if (!table) return undefined;
  return Object.hasOwn(table, id) ? table[id] : null;
}

/** What to show for a place: its name in `lang`, else the English one as a
 *  traveller says it ("Rome (Fiumicino)" is "Rome"). */
export function localTownName(id, englishName, lang) {
  return townNameIn(id, lang) || cityLabel(englishName);
}
