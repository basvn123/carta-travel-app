/*
 * Explore's places (K1, the final round; owner notes 90 to 100): the bar in
 * the app's top bar (band/ExploreBand.jsx), then the six tiles, the style
 * cards, the list's name as its sort, and the one card grid (explore/front/).
 * This tab holds the state behind it: the filters, the order, the map, the
 * address, and what the guide's chat hands back.
 */
import React from 'react';
import { SiteFooter } from '../components/SiteFooter.jsx';
import { useSettings, useTravelMonth } from '../components/SettingsLine.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useExploreCatalog } from '../hooks/useExploreCatalog.js';
import { GuidesStrip } from '../community/GuidesStrip.jsx';
import { loadAskLexicon } from '../lib/ask/data.js';
import { countryName } from '../lib/countryName.js';
import { useFirstRun } from '../lib/firstRunContext.js';
import { useGuidedState } from '../lib/guidedData.js';
import { placeLinkingOn } from '../lib/linking/flag.js';
import { MATCH } from '../lib/match.js';
import { shownAvoidHeat } from '../lib/heatRisk.js';
import { overviewScore } from '../lib/placeOverview.js';
import { FULL_RATING_RANGE } from '../lib/rating.js';
import { loadSearchIndex, querySearchIndex } from '../lib/searchIndex.js';
import { forYouOffered, isEmptyTaste, normalizeTaste } from '../lib/taste.js';
import { browseQueryFrom } from '../lib/urlState.js';
import { openAskChat } from './ask/askChatStore.js';
import { useFrozenOrder } from './band/useFrozenOrder.js';
import { FrontDoor, FrontSources, ShareDoor } from './explore/front/Foot.jsx';
import { FrontList, usePast } from './explore/front/FrontList.jsx';
import { noteLanding, setFront, setFrontDoors, takeLanding } from './explore/front/frontStore.js';
import { rememberSeen } from './explore/front/lastSeen.js';
import { FrontMap } from './explore/front/mapLazy.js';
import { placeVm } from './explore/front/viewModels.js';
import { useExploreAsk } from './explore/useExploreAsk.jsx';
import { XF_EMPTY, ownVerdicts, useExploreChips } from './explore/useExploreChips.js';
import { useExploreMapView } from './explore/useExploreMapView.js';
import { isMatched, useExploreRows } from './explore/useExploreRows.js';
import { FilterChips } from './filters/FilterChips.jsx';
import { sortOptionsFor, shortcutOn, shortcutPatch, SHORTCUTS } from './filters/filterModel.js';
import { closeFilters, publishFilters, setFilterHandlers, useFilters } from './filters/filtersStore.js';
import {
  activeCount, drop, dropOne, emptyState, readAddress, stateToXf, tags, warmIndex, writeAddress, xfToState,
} from './filters/kindFilters.js';
import { FilterSheet } from './filters/KindFilterSheet.jsx';
import { useSettingsSheet } from './settings/settingsSheetStore.js';
import { StartDialog, markStartSeen, startMode } from './StartDialog.jsx';
import { useStyleSheet } from './styles/styleSheetStore.js';
import { MatchMonth } from './WhyItMatches.jsx';
import '../styles/99-explore-f.css';

// The sorts that keep the cards; every other one reads as a list of rows.
const CARD_SORTS = new Set(['beauty', 'rating', 'foryou']);
const NOTHING_SAVED = new Set();
const NO_LIST = [];

/** The next time a month comes round, as the settings write one. */
function nextYm(m, now = new Date()) {
  const y = now.getFullYear() + (m < now.getMonth() + 1 ? 1 : 0);
  return `${y}-${String(m).padStart(2, '0')}`;
}

/** What the address says the list holds: the pane's filters through lane G's
 *  reader, and the ones a typed question sets (xe, xa, xn, xd, xm). */
function xfFromAddress(search) {
  const q = new URLSearchParams(search);
  const list = (k) => (q.get(k) ? q.get(k).split(',').filter(Boolean) : []);
  const month = Number(q.get('xm'));
  return {
    ...stateToXf(readAddress('places', q), { ...XF_EMPTY, verdicts: ownVerdicts(list('xv')) }).xf,
    month: month >= 1 && month <= 12 ? month : null,
    vibe: q.get('xe') || null, area: q.get('xa') || null, near: q.get('xn') || null, nb: list('xd'),
  };
}

export function ExploreTab({
  data,
  isActive = true,
  pageOver = false,
  locationQuery, setLocationQuery,
  countryFilter, setCountryFilter, countryNot = false,
  tripKinds, setTripKinds,
  ratingRange, setRatingRange,
  gemOnly, setGemOnly,
  unescoOnly, setUnescoOnly,
  topBeachOnly, setTopBeachOnly,
  bigOnly, setBigOnly,
  topPick, setTopPick,
  reachHours, setReachHours, reachAvailable, reachMinutes,
  sortKey, setSortKey,
  showFavOnly, setShowFavOnly,
  favorites, onToggleFav,
  onSelect,
  indices,
  onOpenGuides,
  // T498 (roadmap 1.3b): the country page is App's (#country=), and the
  // other five kinds hand over to App's one door for a layer.
  onOpenCountry = null,
  onPickCategory = null,
  // T462: a search handed over from the home page, once: { facets } applies
  // a guided question, { open: true } opens the chat on arrival.
  seed = null, onSeedConsumed = null,
  // T558: the guide hands a route to the trip planner (App's openTripInPlanner).
  onPlanTrip = null,
  // T574: the chat, asked from another place, shows its places on Explore.
  onShowExplore = null,
}) {
  const { t, lang } = useI18n();
  const scrollRef = React.useRef(null);
  const tilesRef = React.useRef(null);
  // The guided search data (T439): vibes, areas and distances. Loaded on
  // idle; the hiking and water filters and a typed feel read it.
  const { data: guided } = useGuidedState(isActive);
  const [xf, setXf] = React.useState(() => xfFromAddress(window.location.search));
  const patchXf = React.useCallback((delta) => setXf((v) => ({ ...v, ...delta })), []);
  const travelMonth = useTravelMonth();
  const settings = useSettings();
  const setCountryNot = settings?.setCountryNot;
  const saved = favorites || NOTHING_SAVED;

  // The filter pane's state is these filters in lane G's shape, both ways.
  const state = React.useMemo(
    () => xfToState(xf, { gemOnly, unescoOnly, showFavOnly, countryFilter, countryNot, month: travelMonth }),
    [xf, gemOnly, unescoOnly, showFavOnly, countryFilter, countryNot, travelMonth]);
  const now = React.useRef({});
  now.current = { xf, travelMonth, set: settings?.set, onPickCategory, onShowExplore, isActive };
  const applyState = React.useCallback((next, rest = null) => {
    const c = now.current;
    const { xf: mine, app } = stateToXf(next, rest || c.xf);
    setXf(mine);
    setGemOnly(app.gemOnly);
    setUnescoOnly(app.unescoOnly);
    setShowFavOnly(app.showFavOnly);
    setCountryFilter((was) => (was.join() === app.countryFilter.join() ? was : app.countryFilter));
    setCountryNot?.(app.countryNot);
    // The month is the traveller's own When, so a price follows it too.
    if ((app.month || null) !== (c.travelMonth || null)) {
      if (app.month) c.set?.setMonth?.(nextYm(app.month)); else c.set?.setDateMode?.('any');
    }
  }, [setGemOnly, setUnescoOnly, setShowFavOnly, setCountryFilter, setCountryNot]);
  // V4 (T393): the list follows a filter as a deferred value, so the control
  // answers at once and the cards dim for as long as the new list takes.
  const dstate = React.useDeferredValue(state);
  const dxf = React.useDeferredValue(xf);
  const pending = dstate !== state || dxf !== xf;

  const { view, setView, pickedId, setPickedId, mapOpened } = useExploreMapView({ isActive });

  // B2: the fold-and-alias index answers the search, loaded on the first real
  // query. T1153 (F4): behind the place linking flag, the linker answers
  // instead (typos, exonyms, booking words), in the same shape.
  const [searchHits, setSearchHits] = React.useState(null);
  const linkOn = React.useMemo(() => placeLinkingOn(), []);
  const oneCountry = !countryNot && countryFilter.length === 1 ? countryFilter[0] : null;
  const linkDest = linkOn ? data?.destinations || null : null;
  React.useEffect(() => {
    let live = true;
    if (!locationQuery || locationQuery.length < 3) { setSearchHits(null); return undefined; }
    if (linkOn) {
      // Loaded on demand, so the flag off costs the main bundle nothing.
      Promise.all([loadSearchIndex(), loadAskLexicon().catch(() => null), import('../lib/linking/search.js')]).then(([ix, lex, linking]) => {
        if (!live) return;
        setSearchHits(ix ? linking.linkSearchHits(linking.linkerFor(ix, linkDest, lex), ix, locationQuery, { country: oneCountry }) : querySearchIndex(ix, locationQuery));
      });
    } else {
      loadSearchIndex().then((ix) => {
        if (live) setSearchHits(querySearchIndex(ix, locationQuery));
      });
    }
    return () => { live = false; };
  }, [locationQuery, linkOn, linkDest, oneCountry]);

  // D7: opening a parent found VIA a member search carries ?dm=<member> in
  // the address, so the place's page can put that member in focus, and a
  // shared link keeps the anchor.
  const openWithMember = React.useCallback((id) => {
    const hit = searchHits?.memberHits?.find((h) => h.id === id);
    const q = new URLSearchParams(window.location.search);
    if (hit) q.set('dm', hit.member); else q.delete('dm');
    window.history.replaceState(window.history.state, '',
      `${window.location.pathname}?${q.toString()}${window.location.hash}`);
    onSelect(id);
  }, [searchHits, onSelect]);

  // T765: the personal match. "For you" is a sort the traveller picks; it is
  // the default only once config/rating.json match.for_you_default is on
  // (off while persona gate 7 fails).
  const matchTasteRaw = useFirstRun()?.choices?.taste;
  const matchTaste = React.useMemo(
    () => (isEmptyTaste(matchTasteRaw) ? null : normalizeTaste(matchTasteRaw)), [matchTasteRaw]);
  const matchMonth = dxf.month || travelMonth || null;
  // E-10 (owner default 10): For you is offered, and made the default, only where it can score.
  const canForYou = forYouOffered(matchTaste);
  const catSort = (MATCH.for_you_default && canForYou && (!sortKey || sortKey === 'beauty') && !xf.vibe && !xf.near)
    ? 'foryou' : sortKey;
  const { all: catAllRows, rows: catRows, availableCountries } = useExploreCatalog({
    data, locationQuery, countryFilter: NO_LIST, countryNot: false, tripKinds,
    ratingRange, gemOnly: false, unescoOnly: false, topBeachOnly, bigOnly, topPick,
    reachHours, reachMinutes, sortKey: catSort, showFavOnly: false, favorites,
    indices, searchHits, taste: matchTaste, month: matchMonth, avoidHeat: shownAvoidHeat(settings),
  });
  const { settingsLine, allRows, base, list, nearRow, gLabels, home, ctx } = useExploreRows({
    availableCountries, catAllRows, catRows, data, dstate, dxf, guided, lang, saved, sortKey, t,
    taste: matchTaste, matchMonth, travelMonth, xf,
  });
  // The filter's index is read in spare moments, so its pane opens at once.
  React.useEffect(() => (isActive ? warmIndex(base, 'places', ctx) : undefined), [isActive, base, ctx]);

  // C6: the filters are the address, so a filtered list can be shared and Back
  // means what it says. First, App's own filters are read from it once. This
  // effect is declared BEFORE the writer below on purpose: effects run in
  // order, and the writer's first run (App's filters still at their defaults)
  // would delete the keys this one reads.
  const hydrated = React.useRef(false);
  React.useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    const q = new URLSearchParams(window.location.search);
    const s = readAddress('places', q);
    if (s.on.includes('gem')) setGemOnly(true);
    if (s.on.includes('unesco')) setUnescoOnly(true);
    if (s.cc.length) setCountryFilter(s.cc);
    if (s.not) setCountryNot?.(true);
    if (q.get('xs')) setSortKey(q.get('xs'));
    const words = q.get('dc') ? '' : browseQueryFrom(window.location.search);
    if (words) setLocationQuery(words);
    // App's useState setters, so stable; the ref keeps it to one read anyway.
  }, [setGemOnly, setUnescoOnly, setCountryFilter, setCountryNot, setSortKey, setLocationQuery]);

  // Then the writer: replaceState keeps the hash and never triggers a reload.
  React.useEffect(() => {
    if (!isActive) return;
    const q = new URLSearchParams(window.location.search);
    const put = (k, v) => { if (v) q.set(k, v); else q.delete(k); };
    writeAddress('places', state, q);
    const bands = ownVerdicts(xf.verdicts);
    if (bands.length && !state.on.includes('top')) q.set('xv', bands.join(','));
    else if (!state.on.includes('top')) q.delete('xv');
    put('xm', xf.month);
    put('xe', xf.vibe);
    put('xa', xf.area);
    put('xn', xf.near);
    put('xd', xf.nb.join(','));
    put('dq', locationQuery?.trim());
    put('xw', view === 'map' ? 'map' : '');
    put('xi', pickedId);
    // Keys of older Explores: read above, never written again. The sort is
    // App's own `sort` (lib/urlState.js).
    for (const k of ['xr', 'xbm', 'xfh', 'xs', 'xall', 'dc', 'dn']) q.delete(k);
    const qs = q.toString();
    // The state rides along: it marks the history step a place opened.
    window.history.replaceState(window.history.state, '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  }, [state, xf, locationQuery, view, pickedId, sortKey, isActive]);

  // What stands on the list and the pane does not draw, as chips beside the pane's.
  const extra = useExploreChips({
    gLabels, locationQuery, nearRow, patchXf, reachAvailable, reachHours,
    setLocationQuery, setReachHours, setTripKinds, t, tripKinds, xf,
  });
  const count = activeCount('places', state) + extra.filter((x) => !x.isSearch).length;
  const clearRest = React.useCallback(() => {
    setRatingRange([...FULL_RATING_RANGE]);
    setTopBeachOnly(false);
    setBigOnly(false);
    setTopPick(null);
    setReachHours(null);
    setTripKinds([]);
    setLocationQuery('');
  }, [setRatingRange, setTopBeachOnly, setBigOnly, setTopPick, setReachHours, setTripKinds, setLocationQuery]);
  // Every filter off. The month stays: it is the traveller's own When.
  const clearAll = React.useCallback(() => {
    clearRest();
    applyState({ ...emptyState(), m: now.current.travelMonth }, { ...XF_EMPTY });
  }, [applyState, clearRest]);

  // The guided search (T442) writes Explore's own filters; `replace` starts
  // the question over.
  const applyGuided = React.useCallback((delta, replace = false) => {
    const next = replace ? { ...XF_EMPTY, ...delta } : { ...delta };
    if ('country' in next || replace) {
      setCountryFilter(next.country ? [next.country] : []);
      delete next.country;
    }
    if ('sort' in next || (replace && sortKey === 'cost')) {
      setSortKey(next.sort === 'cost' ? 'cost' : 'beauty');
      delete next.sort;
    }
    patchXf(next);
  }, [patchXf, setCountryFilter, setSortKey, sortKey]);
  // The guide's "Show all": its filter becomes the list of its kind. Places
  // are this tab; another kind's list takes it from the store.
  const onShowList = React.useCallback(({ kind, state: given, map = false }) => {
    const c = now.current;
    if (kind !== 'places') {
      setFront({ given: { kind, state: given, map }, near: null });
      c.onPickCategory?.(kind, given?.cc?.length === 1 && !given.not ? given.cc[0] : '');
      return;
    }
    clearRest();
    applyState({ ...given, m: given.m || c.travelMonth }, { ...XF_EMPTY });
    setView(map ? 'map' : 'grid');
    scrollRef.current?.scrollTo?.(0, 0);
    if (!c.isActive) c.onShowExplore?.();
  }, [applyState, clearRest, setView]);
  const askFilters = React.useMemo(() => ({
    labels: [...tags('places', state, { t, lang, factor: ctx.factor, month: travelMonth }), ...extra].map((x) => x.label),
    rows: list,
  }), [state, extra, list, t, lang, ctx.factor, travelMonth]);
  const { askHost } = useExploreAsk({
    allRows, applyGuided, availableCountries, data, favorites, filters: askFilters, gLabels, guided, isActive,
    lang, onPlanTrip, onSeedConsumed, onShowExplore, onShowList, onToggleFav, openWithMember, seed, settingsLine, t,
  });

  // The list keeps its order while the settings or a style are open: prices
  // change in place and nothing jumps under the finger (G12, "Layout
  // stability"). It takes its new order once they close.
  const settingsOpen = useSettingsSheet().isOpen;
  const styleOpen = useStyleSheet().open;
  const held = useFrozenOrder(isActive && (settingsOpen || styleOpen), React.useMemo(() => ({ list }), [list]));
  const rows = held.list;

  const vm = React.useCallback(
    (p) => placeVm(p, { lang, rating: overviewScore(p, matchMonth) }), [lang, matchMonth]);
  const open = React.useCallback((m) => {
    rememberSeen(m);
    setPickedId(m.id);
    openWithMember(m.id);
  }, [openWithMember, setPickedId]);
  const toggleFav = React.useCallback((m) => onToggleFav(m.id), [onToggleFav]);
  const isFav = React.useCallback((m) => saved.has(m.id), [saved]);

  // The town the traveller leaves from, in the reader's language.
  const startNames = settings?.model?.startNames;
  const sorts = React.useMemo(() => {
    const byKey = new Map(sortOptionsFor(canForYou, home).map((o) => [o.key, o]));
    const matched = isMatched(xf);
    const label = {
      beauty: t(matched ? 'xf.match' : 'filters.topRated'), rating: t('filters.topRated'), foryou: t(byKey.get('foryou')?.labelKey || 'xf.match'),
      cost: t('xf.low'), costDesc: t('xf.high'), gemsFirst: t('xf.gems'), name: t('xf.az'), distance: t('xf.closest', { place: startNames?.[lang] || home?.name || '' }),
    };
    return ['beauty', 'rating', 'foryou', 'cost', 'costDesc', 'gemsFirst', 'name', 'distance']
      .filter((key) => byKey.has(key) && (key !== 'rating' || matched))
      .map((key) => ({ key, label: label[key] }));
  }, [canForYou, home, startNames, xf, t, lang]);
  const sort = sorts.some((s) => s.key === catSort) ? catSort : 'beauty';

  // The bar over the list: its count, its words, its map (front/frontStore.js).
  const mapOn = isActive && view === 'map';
  React.useLayoutEffect(() => {
    if (!isActive) return undefined;
    setFront({ kind: 'places', map: view === 'map', count, query: locationQuery?.trim() || '' });
    setFrontDoors({ openMap: () => setView('map'), closeMap: () => setView('grid'), scroller: () => scrollRef.current });
    return undefined;
  }, [isActive, view, count, locationQuery, setView]);
  React.useEffect(() => { if (view !== 'map') setFront({ lifted: false }); }, [view]);
  const priced = React.useRef(allRows);
  priced.current = allRows;
  React.useEffect(() => { setFrontDoors({ places: () => priced.current }); }, []);
  usePast(scrollRef, tilesRef, isActive);
  // Coming from another kind the list starts where its tiles stood; coming
  // back it is where it was left.
  React.useLayoutEffect(() => {
    if (!isActive) return;
    const land = takeLanding();
    if (!land) return;
    scrollRef.current?.scrollTo?.(0, land.at);
    setView(land.map ? 'map' : 'grid');
  }, [isActive, setView]);
  const onKind = React.useCallback((key) => {
    if (key === 'places') return;
    noteLanding();
    onPickCategory?.(key, oneCountry || '');
  }, [onPickCategory, oneCountry]);

  // The filter pane and the shortcuts (the search screen's ideas).
  const filters = useFilters();
  const applyShortcut = React.useCallback((id, on = true) => {
    setXf((v) => {
      const patch = shortcutPatch(id, on, v);
      return patch.xf ? { ...v, ...patch.xf } : v;
    });
    const g = shortcutPatch(id, on, null);
    if ('gemOnly' in g) setGemOnly(g.gemOnly);
  }, [setGemOnly]);
  const shortcuts = React.useMemo(() => SHORTCUTS.map((s) => ({
    id: s.id, label: t(s.labelKey), on: shortcutOn(s.id, { xf, gemOnly }),
  })), [t, xf, gemOnly]);
  if (isActive) setFilterHandlers({ applyShortcut, clearAll });
  React.useEffect(() => {
    if (isActive) publishFilters({ count, total: list.length, shortcuts });
  }, [isActive, count, list.length, shortcuts]);
  React.useEffect(() => (isActive ? () => closeFilters() : undefined), [isActive]);

  // T585: the start dialog, once per device on a wide screen (T595: on the
  // first visit only). On a phone a first visit with no travel style opens
  // the Style Studio's create flow instead (Style Studio, G12): the style is
  // what every price follows.
  const travelStyles = settings?.travelStyles;
  const stylesRef = React.useRef(travelStyles);
  stylesRef.current = travelStyles;
  const [startOpen, setStartOpen] = React.useState(null);
  // Read when the studio's chunk arrives, which can be seconds later.
  const hereRef = React.useRef(false);
  hereRef.current = isActive && !pageOver;
  React.useEffect(() => {
    if (!isActive || pageOver) return undefined;
    const ts = stylesRef.current;
    const mode = startMode({ noStyle: !ts?.list?.length });
    if (!mode) return undefined;
    if (mode !== 'create') {
      markStartSeen();
      setStartOpen(mode);
      return undefined;
    }
    // G12 (flow-1 m5): the create flow opens only once its chunk is here, and
    // only while the traveller is still on Explore. Seen is marked when it
    // opens: a traveller who left first gets it on the next visit.
    let live = true;
    import('./styles/StyleStudio.jsx').then(() => {
      if (!live || !hereRef.current || stylesRef.current?.list?.length) return;
      markStartSeen();
      stylesRef.current?.setOpen({ view: 'create' });
    }).catch(() => { /* offline: the style cards still open the sheet */ });
    return () => { live = false; };
  }, [isActive, pageOver]);

  // Nothing fits: the one filter to drop is named, then the rest's way out.
  const typed = locationQuery?.trim() || '';
  const empty = React.useMemo(() => {
    if (rows.length || !data) return null;
    const fix = dropOne(base, 'places', dstate, ctx);
    const fixTag = fix && tags('places', dstate, { t, lang, factor: ctx.factor, month: travelMonth }).find((x) => x.id === fix.id);
    const last = extra[extra.length - 1];
    return {
      line: typed ? t('explore.emptySearch', { q: typed }) : t('xf.none.places'),
      actions: [
        fixTag && { label: t('kf.fix', { name: fixTag.label, n: fix.total }), onClick: () => applyState(drop('places', state, fix.id)) },
        !fixTag && last && { label: t('kf.remove', { name: last.label }), onClick: last.remove },
        typed && { label: t('xf.ask'), onClick: () => openAskChat(null, { text: typed }) },
        { label: t('kf.clear'), onClick: clearAll },
      ].filter(Boolean),
    };
  }, [rows.length, data, base, dstate, ctx, t, lang, travelMonth, extra, typed, state, applyState, clearAll]);

  const member = typed && rows.length ? searchHits?.memberHits?.[0] : null;
  const moveKey = JSON.stringify([dstate, ownVerdicts(dxf.verdicts), dxf.month, dxf.vibe, dxf.area, dxf.near, dxf.nb, sort, typed, tripKinds]);

  return (
    <MatchMonth.Provider value={matchMonth}>
      <div className="xf-shell" data-fly-front>
        {askHost}
        <div className="explore-tab xf-tab" ref={scrollRef}>
          <div className="xf-wrap">
            {isActive && !pageOver && <h1 className="sr-only tab-h1">{t('explore.placesTitle')}</h1>}
            <FrontList kind="places" onKind={onKind} scrollRef={scrollRef} tilesRef={tilesRef}
              rows={rows} vm={vm} filtered={count > 0 || !!typed}
              chips={<FilterChips kind="places" state={state} onChange={applyState} ctx={ctx} extra={extra} />}
              sorts={sorts} sort={sort} onSort={setSortKey} sortAsRows={!CARD_SORTS.has(sort)}
              onOpen={open} isFav={isFav} onToggleFav={toggleFav} moveKey={moveKey} pending={pending}
              onMap={() => setView('map')} loading={!data} empty={empty}
              // B2: a member village resolves to its parent, and says so.
              note={member ? (
                <p className="xf-note">{t('explore.inParent', { member: member.member, parent: rows.find((p) => p.id === member.id)?.city || member.id })}</p>
              ) : null}>
              <div className="xf-foots">
                <div className="xf-doors">
                  {oneCountry && onOpenCountry && (
                    <FrontDoor onClick={() => onOpenCountry(oneCountry)}>{t('cpage.open', { country: countryName(oneCountry, '', lang) })}</FrontDoor>
                  )}
                  <ShareDoor />
                </div>
                {/* A real count of what people have published, and one door;
                    absent when nothing is. */}
                <GuidesStrip onOpen={onOpenGuides} />
                <FrontSources />
              </div>
            </FrontList>
          </div>
          <SiteFooter />
        </div>
        {mapOpened && (
          <React.Suspense fallback={null}>
            <FrontMap kind="places" rows={rows} vm={vm} active={mapOn} fitKey={`${countryFilter.join()}:${countryNot}:${typed}:${xf.near || ''}:${xf.area || ''}`}
              pickedId={pickedId} onPick={setPickedId} onOpen={open} onClose={() => setView('grid')} />
          </React.Suspense>
        )}
        {startOpen && <StartDialog t={t} mode={startOpen} onClose={() => setStartOpen(null)} />}
        {isActive && filters.isOpen && (
          <FilterSheet kind="places" rows={base} ctx={ctx} state={state} onChange={applyState} onClose={closeFilters} />
        )}
      </div>
    </MatchMonth.Provider>
  );
}
