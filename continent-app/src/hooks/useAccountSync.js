import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchUserSettings, mergeUserSettings, saveUserSettings } from '../auth/tripStorage.js';
import { settingsPush } from '../auth/settingsPush.js';
import { baseForLink } from '../auth/settingsMerge.js';
import { clampRatingRange, rangeFromMinTier } from '../lib/rating.js';
import { readFavList, writeFavList } from '../lib/favorites.js';
import { useI18n, LANG_PICKED_EVENT } from '../i18n/index.jsx';
import { isOn } from '../lib/flags.js';
import { roundHomePoint } from '../lib/shareKeys.js';
import { mergeVisitedCountries, useVisitedCountries } from '../lib/visitedCountries.js';
import { mergeSavedListsIntoDevice, useSavedLists } from '../lib/savedLists.js';
import { loadPassport, mergePassportIntoDevice, passportNeedsWriteBack, usePassport } from '../lib/passport.js';
import { mergeAccountChoices, mergeTaste, tasteNeedsWriteBack } from '../lib/taste.js';
import { mergeStylesForLink } from '../lib/travelStyles.js';
import { langFromPath, langToPull, langToPush } from '../lib/langPath.js';

/** Keeps a signed-in user's filter/lifestyle preferences synced with their
 *  account: pulls saved settings once right after login (never when someone
 *  else's link is driving the view: `cameFromUrl` is lib/urlState.js
 *  isForeignLink with flag E9 new, any query with old), and pushes local changes back
 *  (debounced) so they carry over to the next visit/device. Also exposes the
 *  "save this trip" / "load a saved trip" actions used by the detail panel
 *  and account panel.
 */
export function useAccountSync({
  user, cameFromUrl, hasLocalOrigin,
  choices, setChoices,
  priceMode, setPriceMode,
  countryFilter, setCountryFilter,
  tripKinds, setTripKinds,
  ratingRange, setRatingRange,
  gemOnly, setGemOnly,
  unescoOnly, setUnescoOnly,
  topBeachOnly, setTopBeachOnly,
  sortKey, setSortKey,
  favorites, setFavorites,
  selectedId, setSelectedId,
  departDate, setDepartDate,
  returnDate, setReturnDate,
  setAccountOpen, setAuthModalOpen,
}) {
  // The app language rides in the same settings blob (T390, row T379-d), so a
  // traveller who chose Nederlands on the phone reads Nederlands on the laptop
  // too. Origin, party, stay tier and Lifestyle already sync inside `choices`.
  const { lang, setLang, languages } = useI18n();
  // G-16: the language the address named when this visit began (/nl/...), kept here
  // because the prefix is rewritten as soon as the language changes.
  const addressLangRef = useRef(typeof location === 'undefined' ? null : langFromPath(location.pathname));
  // G-16, J-13 (E9): the push carries the language only once the traveller picked
  // one; until then the account's own (pulled, or none) stays.
  const langPickedRef = useRef(false);
  const accountLangRef = useRef(null);
  useEffect(() => {
    const onPick = () => { langPickedRef.current = true; };
    window.addEventListener(LANG_PICKED_EVENT, onPick);
    return () => window.removeEventListener(LANG_PICKED_EVENT, onPick);
  }, []);
  // Countries marked visited by hand on My trips (T434), synced with the rest.
  const visitedCountries = useVisitedCountries();
  // T925: the traveller's saved lists and the price each save was made at,
  // carried the same way (lib/savedLists.js).
  const savedLists = useSavedLists();
  // The passport group (K1, account round), the later answer of the two wins.
  const passport = usePassport();
  // The account id we've already pulled settings for (keyed by id, not a bare
  // boolean, so a second sign-in in the same page session re-hydrates for the
  // new account instead of being short-circuited by the first pull).
  const appliedForRef = useRef(null);
  // Whether the initial pull for the current account has finished. The push
  // effect must NOT fire before this, or a debounced save races the pull and
  // overwrites the account's saved preferences with local defaults.
  const hydratedRef = useRef(false);
  // T764: the taste profile merges on sign-in (lib/taste.js mergeTaste: a
  // local answer the account does not have is kept, the account wins key by
  // key) and the merged taste is written back. The tick makes the push run
  // once hydration is done, whatever order React renders the merge in.
  const choicesRef = useRef(choices);
  choicesRef.current = choices;
  const [writeBack, setWriteBack] = useState(0);
  // J-10: only what changed on this device goes up (auth/settingsPush.js). `settingsRef` is the blob as it stands.
  const settingsRef = useRef({});
  const langRef = useRef(lang);
  langRef.current = lang;
  const pushRef = useRef(null);
  if (!pushRef.current) pushRef.current = settingsPush({ merge: mergeUserSettings, read: fetchUserSettings, save: saveUserSettings });

  // Pull the signed-in user's saved settings once, right after login (never
  // when a shared link is already driving the view, see cameFromUrl above).
  useEffect(() => {
    if (!user) {
      // Signed out: reset so the next sign-in hydrates from that account.
      appliedForRef.current = null;
      hydratedRef.current = false;
      return;
    }
    if (appliedForRef.current === user.id) return;
    appliedForRef.current = user.id;
    // An answer that comes in after a sign-out, or for the account before this one, writes nothing on this device.
    const current = () => appliedForRef.current === user.id;
    const hydrated = () => { if (current()) hydratedRef.current = true; };
    if (cameFromUrl) {
      // A shared link is driving the view; skip the pull (it would fight the
      // link) but treat the account as hydrated so deliberate later edits save.
      // T764: the taste is the traveller's, not the view's, so it still
      // merges; hydration waits for it so the push cannot overwrite the
      // account's taste with this device's.
      // The link's view is in sync with nothing and is not the traveller's own: only what they change from here is sent.
      const opened = { ...settingsRef.current, lang: langRef.current };
      pushRef.current.start(opened);
      fetchUserSettings(user.id).then((settings) => {
        if (!current()) return;
        pushRef.current.start(baseForLink(opened, settings, { e9: isOn('E9') }));
        const accountTaste = settings?.choices?.taste;
        const localTaste = choicesRef.current?.taste;
        // The travel styles are the traveller's too: merged by id, so the
        // push that follows never drops the account's other styles.
        // G-2 (E9): a link drives the view, but the account's active style is the
        // traveller's (see mergeStylesForLink).
        setChoices((prev) => ({
          ...prev,
          taste: mergeTaste(prev.taste, accountTaste),
          ...mergeStylesForLink(prev, settings?.choices?.travel_styles, { e9: isOn('E9') }),
        }));
        // So is the passport: without this the push below would clear the account's.
        if (passportNeedsWriteBack(loadPassport(), settings?.passport)) setWriteBack((n) => n + 1);
        mergePassportIntoDevice(settings?.passport);
        if (tasteNeedsWriteBack(localTaste, accountTaste)) setWriteBack((n) => n + 1);
      }).catch(() => {}).finally(hydrated);
      return;
    }
    pushRef.current.start(settingsRef.current);
    fetchUserSettings(user.id).then((settings) => {
      if (!current()) return;
      pushRef.current.start(settings);
      const localTaste = choicesRef.current?.taste;
      if (tasteNeedsWriteBack(localTaste, settings?.choices?.taste)) setWriteBack((n) => n + 1);
      if (passportNeedsWriteBack(loadPassport(), settings?.passport)) setWriteBack((n) => n + 1);
      if (!settings) return;
      if (settings.choices) {
        // The departure airport chosen on THIS device wins over the one in the
        // account snapshot, otherwise changing "flying from" didn't survive a
        // fresh open (the older synced origin silently clobbered it).
        const incoming = { ...settings.choices };
        if (hasLocalOrigin) {
          delete incoming.origin;
          delete incoming.home;
        }
        // G-4: a home point saved before wave 0a holds 4 decimals; read it at 0.01 degree.
        const dh = incoming.drive_home;
        if (dh && Number.isFinite(dh.lat) && Number.isFinite(dh.lon)) incoming.drive_home = { ...dh, ...roundHomePoint(dh.lat, dh.lon) };
        // G-19 (E9): choices that differ from the account's are held, not overwritten.
        setChoices((prev) => mergeAccountChoices(prev, incoming, { hold: isOn('E9') }));
      }
      if (settings.priceMode) setPriceMode(settings.priceMode);
      // Older accounts synced a single country string; normalize to the array shape.
      if (settings.countryFilter != null) {
        setCountryFilter(Array.isArray(settings.countryFilter)
          ? settings.countryFilter
          : (settings.countryFilter !== 'all' ? [settings.countryFilter] : []));
      }
      if (settings.tripKinds) setTripKinds(settings.tripKinds);
      // Current shape: a rating band. Legacy accounts synced a minimum tier
      // ('minTier', 1-3) or an even older min-gems beauty floor ('minBeauty',
      // 1-5); both migrate onto the equivalent [cutoff, 10] band once, until
      // the next save overwrites them.
      // E-3, V-6 (E9): the rating band and top beach have no chip on screen, so an
      // account's copy of them is not applied (and not written back, below).
      const legacyFilters = isOn('E9');
      if (legacyFilters) { /* retired: see above */ }
      else if (settings.ratingRange != null) setRatingRange(clampRatingRange(settings.ratingRange));
      else if (settings.minTier != null) setRatingRange(rangeFromMinTier(settings.minTier));
      else if (settings.minBeauty) {
        const mb = settings.minBeauty;
        setRatingRange(rangeFromMinTier(mb >= 5 ? 3 : mb >= 4 ? 2 : mb >= 2 ? 1 : 0));
      }
      if (settings.gemOnly != null) setGemOnly(settings.gemOnly);
      if (settings.unescoOnly != null) setUnescoOnly(settings.unescoOnly);
      if (settings.topBeachOnly != null && !legacyFilters) setTopBeachOnly(settings.topBeachOnly);
      if (settings.sortKey) setSortKey(settings.sortKey);
      // Only a language the app ships, and never over one the address named.
      accountLangRef.current = settings.lang || null;
      const pulled = langToPull(settings.lang, languages, addressLangRef.current);
      if (pulled) setLang(pulled, { fromAccount: true });
      // The shortlist MERGES rather than replaces. Every other setting here
      // is a single current value, so the account's copy can simply win; a
      // shortlist is an accumulating list, and letting the account's copy win
      // would silently drop anything starred on this device before signing
      // in. Union keeps both, and readFavList migrates an account saved
      // before the shortlist grew past destinations.
      if (Array.isArray(settings.favorites) && setFavorites) {
        const incoming = readFavList(settings.favorites);
        if (incoming.size) setFavorites((prev) => new Set([...prev, ...incoming]));
      }
      // Countries marked visited by hand (T434) merge the same way: a list
      // that only grows, so a union loses nothing marked on either side.
      if (Array.isArray(settings.visitedCountries)) mergeVisitedCountries(settings.visitedCountries);
      if (settings.savedLists && typeof settings.savedLists === 'object') mergeSavedListsIntoDevice(settings.savedLists);
      mergePassportIntoDevice(settings.passport);
    }).catch(() => {}).finally(hydrated);
    // The setters are App's useState setters, stable for the page's life, so
    // listing them never re-runs the pull; appliedForRef guards it regardless.
  }, [user, cameFromUrl, hasLocalOrigin, setChoices, setPriceMode, setCountryFilter, setTripKinds,
    setRatingRange, setGemOnly, setUnescoOnly, setTopBeachOnly, setSortKey, setFavorites, languages, setLang]);

  // Keep the signed-in user's settings synced (debounced) so they carry over
  // to their next visit/device. Gated on hydratedRef so it never runs before
  // the initial pull, which would clobber the account's saved preferences.
  settingsRef.current = {
    choices, priceMode, countryFilter, tripKinds, gemOnly, unescoOnly, sortKey,
    // E-3, V-6 (E9): filters with no chip are never written back.
    ...(isOn('E9') ? {} : { ratingRange, topBeachOnly }),
    // The shortlist rides in the same settings blob rather than a table
    // of its own: it is small and per user, so it needs no RLS surface.
    //
    // The push sends the stars set and taken away here (auth/settingsMerge.js),
    // while the pull unions. That asymmetry is deliberate but not free: a
    // star removed on one device stays on a second one that had it, until it
    // is removed there too. The alternative, letting the account replace the
    // local list, loses stars that were never anywhere else, which is worse.
    favorites: writeFavList(favorites),
    visitedCountries,
    savedLists,
    passport,
  };
  useEffect(() => {
    if (!user || !hydratedRef.current) return;
    const t = setTimeout(() => {
      pushRef.current.push(user.id, {
        ...settingsRef.current,
        // G-16, J-13 (E9): the language only after the picker was used.
        lang: langToPush({ lang, picked: langPickedRef.current, accountLang: accountLangRef.current, e9: isOn('E9') }),
      }).catch(() => {});
    }, 1200);
    return () => clearTimeout(t);
    // writeBack (T764): one push after a sign-in merge that added to the account's taste.
  }, [user, choices, priceMode, countryFilter, tripKinds, ratingRange, gemOnly, unescoOnly, topBeachOnly, sortKey, favorites, lang, visitedCountries, savedLists, passport, writeBack]);

  const handleLoadTrip = useCallback((trip) => {
    setSelectedId(trip.destination_id);
    if (trip.depart_date) setDepartDate(trip.depart_date);
    if (trip.return_date) setReturnDate(trip.return_date);
    // A saved trip's choices replace the live ones and hold the travel style
    // (hooks/useTravelStyles.js rule 1), so the style never quietly takes the
    // trip's bed and party as its own; the header then says "changed".
    if (trip.choices) {
      setChoices((prev) => {
        const { travel_styles: _drop, ...rest } = trip.choices;
        return { ...prev, ...rest, style_held: Boolean(prev.travel_styles?.active), style_held_for: '' };
      });
    }
    setAccountOpen(false);
  }, [setSelectedId, setDepartDate, setReturnDate, setChoices, setAccountOpen]);

  return { handleLoadTrip };
}
