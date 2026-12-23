/**
 * i18n, the app's language layer.
 *
 * What translates and what deliberately does NOT:
 *   - UI chrome (buttons, labels, wizard questions, notices) -> t() catalogs.
 *   - Sight/POI NAMES stay in their language of origin: they must match what
 *     is written on street signs and inside Google Maps, or the traveller
 *     can't find the place. ("Maison du Cygne" is findable; a translated
 *     "Swan House" is not.)
 *   - Sight DESCRIPTIONS, city taglines and area guides are English editorial
 *     data from the pipeline, they follow the data, not the UI language.
 *   - City names are English in the data, where they are lookup keys; what is
 *     shown goes through localTownName (lib/townNames.js), whose table loads
 *     with the language. Countries go through countryName (lib/countryName.js).
 *
 * Catalogs are flat key -> string maps with {var} interpolation. English is
 * the source of truth; any missing key falls back to English, then to the
 * key itself, so a partially-translated catalog never breaks the UI.
 */
import React, {
  createContext, useContext, useMemo, useState, useCallback, useEffect,
} from 'react';
import { detectBrowserLang } from './detect.js';
import { langFromPath, withLang } from '../lib/langPath.js';
import { setActiveLocale } from '../lib/localeState.js';
import { loadTownNames } from '../lib/townNames.js';
import { enEager, enWhole } from 'virtual:carta-en';

/* T480: English itself arrives in two parts. en.js stays the one source file;
 * the build (scripts/i18n/enSplit.mjs) cuts it into the keys the first paint
 * can reach, bundled here, and the rest, a lazy chunk fetched after the first
 * commit that adds itself through addEnglish(). Every lazy chunk that names a
 * key imports that rest statically, so it is always in before such a chunk
 * runs. The dev server serves en.js whole (enWhole) and none of this happens.
 *
 * `en` is the one English object every lookup reads; the rest is merged into
 * it in place, so CATALOGS.en and the fallbacks below see it the moment it
 * lands. */
const en = enEager;
let enDone = enWhole;
const enListeners = new Set();
let enRest = null;

/** Called by the rest chunk as it evaluates. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function addEnglish(strings) {
  Object.assign(en, strings);
  enDone = true;
  enListeners.forEach((fn) => fn());
}

function loadEnglishRest() {
  if (enDone || enRest) return;
  // A failed fetch (offline, stale deploy) settles English as it is, so a
  // missing key falls back to the key itself, the same last resort as before.
  enRest = import('virtual:carta-en-rest').catch(() => addEnglish({}));
}

/* A key not in English yet resolves to '' while the rest is on its way,
 * never to the raw key: the provider re-renders the moment it lands. Only a
 * key English truly lacks falls back to itself. */
const english = (key) => en[key] ?? (enDone ? key : '');

/* Only English is bundled into the entry chunk. The other five catalogs are
 * ~190 KB of source each (~960 KB together, roughly 38% of the main JS bundle
 * pre-split) and the app defaults to English, so every visitor used to
 * download and parse five languages they had not asked for. Each one is now
 * its own chunk, fetched the first time that language is actually selected.
 *
 * The first-paint part of English stays static because it is the fallback
 * for every missing key (see the t() below) and the catalog the app opens on. */
const LOADERS = {
  nl: () => withTowns('nl', import('./nl.js').then((m) => m.nl)),
  de: () => withTowns('de', import('./de.js').then((m) => m.de)),
  fr: () => withTowns('fr', import('./fr.js').then((m) => m.fr)),
  es: () => withTowns('es', import('./es.js').then((m) => m.es)),
  it: () => withTowns('it', import('./it.js').then((m) => m.it)),
};
/** The catalog once the town names are in too, so both change in one paint. */
function withTowns(code, catalog) {
  return Promise.all([catalog, loadTownNames(code)]).then(([c]) => c);
}

/* Catalogs resolved so far this session, English seeded. A language already in
 * here renders synchronously, so switching back and forth never re-fetches and
 * never flashes English. */
const CATALOGS = { en };

/** true for every language the picker offers, loaded or not. */
const isLang = (code) => code === 'en' || Object.hasOwn(LOADERS, code);

/** Languages offered in the picker. `flag` is an ISO2 country code for
 *  CountryFlag (the app's SVG flags, no emoji). Labels are endonyms so
 *  everyone can find their own language regardless of the active one. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export const LANGUAGES = [
  { code: 'en', flag: 'GB', label: 'English', bcp47: 'en-GB' },
  { code: 'nl', flag: 'NL', label: 'Nederlands', bcp47: 'nl-NL' },
  { code: 'de', flag: 'DE', label: 'Deutsch', bcp47: 'de-DE' },
  { code: 'fr', flag: 'FR', label: 'Français', bcp47: 'fr-FR' },
  { code: 'es', flag: 'ES', label: 'Español', bcp47: 'es-ES' },
  { code: 'it', flag: 'IT', label: 'Italiano', bcp47: 'it-IT' },
];

const LANG_KEY = 'continent.lang.v1';
/** Fired by setLang when the traveller (not the account pull) chose the language. */
export const LANG_PICKED_EVENT = 'carta:lang-picked';

function initialLang() {
  // T1212 (I12): a language prefix in the address (/nl/...) names the
  // language of this visit and wins over a stored or detected one, so a link
  // shared in Dutch opens in Dutch. The root (English) says nothing.
  try {
    const fromPath = typeof window !== 'undefined' ? langFromPath(window.location.pathname) : null;
    if (fromPath && isLang(fromPath)) return fromPath;
  } catch { /* no address */ }
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored && isLang(stored)) return stored;
  } catch { /* storage unavailable */ }
  // First visit (T1170, I8): the first browser language we ship, else English.
  // A choice made in the picker is stored above and wins from then on.
  return detectBrowserLang();
}

const interpolate = (msg, vars) => (vars
  ? msg.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m))
  : msg);

const I18nContext = createContext(null);

/** Translate without the provider: for the crash screen, which sits above it.
 *  Uses the language stored on the device when its catalogue was loaded this
 *  session, and English otherwise, so it never waits on a download. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function tOutsideProvider(key, vars) {
  const catalog = CATALOGS[initialLang()] || en;
  return interpolate(catalog[key] ?? english(key), vars);
}
// The language this t speaks, so a formatter that only receives t (month
// names in fmtMonthRanges, T507) can name months in it.
Object.defineProperty(tOutsideProvider, 'lang', { get: () => initialLang() });

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(initialLang);
  // Bumped when a catalog finishes downloading, so the tree re-renders with
  // the real strings. Until then t() falls through to English, which is the
  // same fallback a partially-translated catalog already relied on - so a
  // stored non-English choice paints in English for one frame rather than
  // holding the whole app on a blank screen.
  const [loaded, setLoaded] = useState(0);
  // Mirror into the plain-JS holder so non-React formatters (lib/format.js
  // number/date grouping) follow the active language too.
  setActiveLocale((LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0]).bcp47);

  useEffect(() => {
    if (CATALOGS[lang] || !LOADERS[lang]) return undefined;
    let live = true;
    LOADERS[lang]()
      .then((catalog) => {
        CATALOGS[lang] = catalog;
        if (live) setLoaded((n) => n + 1);
      })
      // A failed chunk fetch (offline, stale deploy) leaves the language on
      // English rather than taking the app down: every key resolves.
      .catch(() => {});
    return () => { live = false; };
  }, [lang]);

  // After the first commit, fetch the rest of English and re-render with it.
  useEffect(() => {
    if (enWhole) return undefined;
    const done = () => setLoaded((n) => n + 1);
    // A lazy chunk may have pulled the rest in before this effect ran.
    if (enDone) { done(); return undefined; }
    enListeners.add(done);
    loadEnglishRest();
    return () => { enListeners.delete(done); };
  }, []);

  // T1212 (I12): the address and the document follow the language. The
  // prefix is written with replaceState (a language change is not a step
  // Back should undo); query and hash are kept as they are.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try { document.documentElement.lang = lang; } catch { /* no document */ }
    try {
      const { pathname, search, hash } = window.location;
      const next = withLang(pathname, lang);
      if (next !== pathname) window.history.replaceState(window.history.state, '', `${next}${search}${hash}`);
    } catch { /* sandboxed */ }
  }, [lang]);

  // `opts.fromAccount`: the account's saved language applied at sign-in. Anything
  // else is the traveller picking a language, which the account sync pushes
  // (E9, G-16); it hears it as this event.
  const setLang = useCallback((code, opts) => {
    if (!isLang(code)) return;
    if (!opts?.fromAccount) { try { window.dispatchEvent(new Event(LANG_PICKED_EVENT)); } catch { /* no window */ } }
    try { localStorage.setItem(LANG_KEY, code); } catch { /* storage unavailable */ }
    // Start the download on the click rather than waiting for the effect, so
    // the catalog is usually in hand by the time React commits.
    if (!CATALOGS[code] && LOADERS[code]) LOADERS[code]().then((c) => { CATALOGS[code] = c; }).catch(() => {});
    setLangState(code);
  }, []);

  const value = useMemo(() => {
    const catalog = CATALOGS[lang] || en;
    const t = (key, vars) => {
      const msg = catalog[key] ?? english(key);
      return interpolate(msg, vars);
    };
    t.lang = lang;
    return { lang, setLang, t, languages: LANGUAGES };
    // `loaded` is in the deps on purpose: it is the signal that CATALOGS[lang]
    // just became real, and it is what rebuilds t() around it.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `loaded` is a deliberate trigger, not a value read inside the memo
  }, [lang, setLang, loaded]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** { lang, setLang, t, languages }, t(key, vars) with {var} interpolation. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    // Render outside the provider (tests, isolated mounts): plain English.
    return { lang: 'en', setLang: () => {}, t: (key, vars) => interpolate(english(key), vars), languages: LANGUAGES };
  }
  return ctx;
}
