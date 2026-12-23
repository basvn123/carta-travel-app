/**
 * flowHooks.js (T655): the hooks and small helpers the planner flow's
 * screens share, kept apart from the component files (fast refresh).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { plannerStore, usePlannerStore } from '../plannerStore.js';
import { fromDraft, draftPatch, normalizeSettings } from './tripSettings.js';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { tripVocab } from '../../lib/plan/parseTrip.js';
import { loadSearchIndex } from '../../lib/searchIndex.js';
import { loadAskLexicon } from '../../lib/ask/data.js';
import { usePaywall } from '../../hooks/usePaywall.jsx';
import { filesToPayload, requestBookingImport } from '../bookingImport.js';

/**
 * The trip settings, read from the planner draft and written back to it on
 * every change, so a reload, a tab hop, the settings sheet and the planning
 * engine all see the same answers.
 */
export function useTripSettings() {
  const draft = usePlannerStore();
  const settings = useMemo(() => fromDraft(draft), [draft]);
  const save = useCallback((next) => {
    const s = normalizeSettings(next);
    plannerStore.set(draftPatch(s, plannerStore.getState()));
  }, []);
  return [settings, save];
}

/**
 * What parseTrip reads a typed line against (T858; shared by Tell and Plan
 * home's typed sheet, K1): the catalogue's towns and countries at once, the
 * search index's aliases ("Roma") and the lexicon's exonyms when they arrive.
 *   -> { vocab, lang, destinations, origins }, stable until one of them changes
 */
export function useTripVocab() {
  const { lang } = useI18n();
  const ctx = useFirstRun();
  const destinations = ctx?.data?.destinations;
  const origins = ctx?.data?.meta?.origins;
  const [extra, setExtra] = useState({ index: null, lexicon: null });
  useEffect(() => {
    let live = true;
    Promise.all([loadSearchIndex(), loadAskLexicon()]).then(([index, lexicon]) => {
      if (live) setExtra({ index: index || null, lexicon: lexicon || null });
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  const vocab = useMemo(
    () => (destinations ? tripVocab({ destinations, lang, index: extra.index, lexicon: extra.lexicon }) : null),
    [destinations, lang, extra],
  );
  return useMemo(() => ({ vocab, lang, destinations, origins }), [vocab, lang, destinations, origins]);
}

/** The language's BCP 47 tag, for Intl dates and month names. */
export function useBcp47() {
  const { lang, languages } = useI18n();
  return (languages.find((l) => l.code === lang) || languages[0]).bcp47;
}

/** Twelve months from this one, as numbers 1 to 12 with their names. */
export function useMonths() {
  const bcp47 = useBcp47();
  return useMemo(() => {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat(bcp47, { month: 'long' });
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      return { m: d.getMonth() + 1, label: fmt.format(d) };
    });
  }, [bcp47]);
}

/** The two halves of the dates card, from the When answer. */
export function whenText(t, w, months, bcp47) {
  const fmt = (iso) => new Intl.DateTimeFormat(bcp47, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T12:00:00`));
  if (w.mode === 'exact' && w.start) return { start: fmt(w.start), end: w.end ? fmt(w.end) : '' };
  if (w.mode === 'months' && w.months.length) {
    const names = months.filter((x) => w.months.includes(x.m)).map((x) => x.label);
    return { start: names.join(', '), end: t('pf.nightsN', { n: w.nights }) };
  }
  if (w.mode === 'any') return { start: t('pf.when.any'), end: t('pf.nightsN', { n: w.nights }) };
  return { start: '', end: '' };
}

/**
 * Reading a booking confirmation (K1, reel tabs v2: lifted from Tell's
 * upload unchanged, so Tell and "What have you booked already?" share it).
 * The pass is asked the moment a file lands, before a byte is read
 * (MagicImportZone's rule, T488-h); parse-booking reads the files.
 *
 *   onRead(bookings)   the bookings read (may be none)
 *   -> { state: { phase: 'idle' | 'busy' | 'done' | 'error', n }, onFiles(fileList), error }
 */
export function useBookingRead(onRead) {
  const { t, lang } = useI18n();
  const paywall = usePaywall();
  const [state, setState] = useState({ phase: 'idle' });
  const onFiles = async (fileList) => {
    if (!fileList?.length || state.phase === 'busy') return;
    if (!paywall.require('import')) return;
    setState({ phase: 'busy' });
    const payload = await filesToPayload(fileList);
    if (payload.error) { setState({ phase: 'error', code: `file_${payload.error}`, name: payload.name || '' }); return; }
    const res = await requestBookingImport({ files: payload.files, text: '', context: {}, lang });
    if (!res.ok) { setState({ phase: 'error', code: res.code }); return; }
    const bookings = res.result?.bookings || [];
    onRead(bookings);
    setState({ phase: 'done', n: bookings.length });
  };
  const errorText = (code, name) => {
    if (code === 'file_type') return t('extras.importBadType', { name });
    if (code === 'file_size' || code === 'file_total') return t('extras.importTooBig', { name: name || '' });
    if (code === 'auth') return t('extras.importSignIn');
    if (code === 'nothing_found' || code === 'nothing_to_parse') return t('extras.importNothing');
    return t('extras.importError');
  };
  return { state, onFiles, error: state.phase === 'error' ? errorText(state.code, state.name) : '' };
}
