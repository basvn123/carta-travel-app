/*
 * Explore's list for walks, beaches, lakes, mountains and rides (K1, the
 * final round). The same tiles, filter, sort, cards and map as the places
 * (FrontList, FrontMap); only the rows are its own (useOutdoorRows.js).
 *
 *   state, patch   this kind's filter, name search and order (useOutdoorState)
 *   onOpen(kind, row)   a card's page; the tab owns the pages
 *
 * Under the list: the country's page, its regions, days on a bike, the
 * EuroVelo routes, the famous walks without a map, the rows without a score.
 */
import React from 'react';
import { SiteFooter } from '../../../components/SiteFooter.jsx';
import { useSettings, useTravelMonth } from '../../../components/SettingsLine.jsx';
import { useI18n } from '../../../i18n/index.jsx';
import { countryName } from '../../../lib/countryName.js';
import { pointGeo } from '../../../lib/coverageEmpty.js';
import { regionsForLayer } from '../../../lib/exploreLayers.js';
import { stripDashes } from '../../../lib/format.js';
import { loadRegionIndex, scopeForRows } from '../../../lib/regions.js';
import { loadStubs } from '../../../lib/stubs.js';
import { useTrailPhotoPool } from '../../../lib/trailPhotoPool.js';
import { homePoint } from '../../../lib/travelWay.js';
import { openAskChat } from '../../ask/askChatStore.js';
import { CoverageEmpty } from '../../CoverageEmpty.jsx';
import { FilterChips } from '../../filters/FilterChips.jsx';
import { closeFilters, publishFilters, setFilterHandlers, useFilters } from '../../filters/filtersStore.js';
import { activeCount, drop, dropOne, emptyState, tags, warmIndex, writeAddress } from '../../filters/kindFilters.js';
import { FilterSheet } from '../../filters/KindFilterSheet.jsx';
import { useExploreMapView } from '../useExploreMapView.js';
import { FrontDoor, FrontSources, ShareDoor } from './Foot.jsx';
import { FrontList, usePast } from './FrontList.jsx';
import { noteLanding, setFront, setFrontDoors, takeLanding, useFront } from './frontStore.js';
import { frontKind } from './kinds.js';
import { rememberSeen } from './lastSeen.js';
import { FrontMap } from './mapLazy.js';
import { countryOfText, kmTo, useOutdoorRows } from './useOutdoorRows.js';
import { outdoorVm } from './viewModels.js';
import '../../../styles/99-explore-f.css';

const EMPTY_LAYER = { trails: 'trail', beaches: 'beach', lakes: 'lake', mountains: 'mountain', cycling: 'cycling' };
const CREDIT = {
  trails: ['trails.credit'], beaches: ['beach.credit'], lakes: ['lake.credit'], mountains: ['mtn.credit'],
  cycling: ['cycle.sourceNote', 'credit.licence.cycle'],
};
const FIRST_DOORS = 6;

/** A group of doors under its own small title; the rest behind one button. */
function Doors({ title, items }) {
  const { t } = useI18n();
  const [all, setAll] = React.useState(false);
  if (!items.length) return null;
  return (
    <section>
      <h2>{title}</h2>
      <div className="xf-doors">
        {(all ? items : items.slice(0, FIRST_DOORS)).map((d) => <FrontDoor key={d.key} onClick={d.onClick}>{d.label}</FrontDoor>)}
        {!all && items.length > FIRST_DOORS && <FrontDoor icon="down" onClick={() => setAll(true)}>{t('stub.showAll')}</FrontDoor>}
      </div>
    </section>
  );
}

/** Follows one promise; null until it is in and when `key` is empty. */
function useLoaded(key, load) {
  const [got, setGot] = React.useState({ key: '', v: null });
  const run = React.useRef(load);
  run.current = load;
  React.useEffect(() => {
    if (!key) return undefined;
    let live = true;
    run.current().then((v) => { if (live) setGot({ key, v }); }).catch(() => { /* a door less, never an error */ });
    return () => { live = false; };
  }, [key]);
  return key && got.key === key ? got.v : null;
}

export function OutdoorFront({
  kind, state, patch, isActive, pageOver = false, data, towns, geoOf, isFavorite, onToggleFav, onOpen, onOpenNeighbour,
  onPickCategory, onOpenCountry, onOpenRegion, onOpenTour, onOpenFamily, onOpenStub,
}) {
  const { t, lang } = useI18n();
  const scrollRef = React.useRef(null);
  const tilesRef = React.useRef(null);
  const settings = useSettings();
  const month = useTravelMonth();
  const { near, given } = useFront();
  const home = React.useMemo(
    () => homePoint({ drive_home: settings?.fromPlace, origin: settings?.origin }, data),
    [settings?.fromPlace, settings?.origin, data]);
  const { view, setView, pickedId, setPickedId, mapOpened } = useExploreMapView({ isActive });
  const { f, q, listed, local } = state;

  // The list follows a filter as a deferred value, so the control answers at once.
  const late = React.useDeferredValue(state);
  const { index, base, rows, ctx, loading, error, retry, one, more, tours } = useOutdoorRows({
    kind, state: late, near, towns, home, month, t, lang,
  });
  const pending = late !== state;
  React.useEffect(() => (isActive && base ? warmIndex(base, kind, ctx) : undefined), [isActive, base, kind, ctx]);
  const setFilter = React.useCallback((next) => patch({ f: next }), [patch]);

  // A point to measure from orders the list by it, until another order is picked.
  React.useEffect(() => { if (near) patch({ sort: 'near' }); }, [near, kind, patch]);
  // A name that is a country's name is that country (an older link's words).
  React.useEffect(() => {
    const cc = q && index ? countryOfText(q, ctx.countries, lang) : '';
    if (cc) patch((was) => ({ q: '', f: { ...was.f, cc: [cc], not: false } }));
  }, [q, index, ctx.countries, lang, patch]);
  // The guide's "Show all" hands its filter to the kind it is about.
  React.useEffect(() => {
    if (given?.kind !== kind) return;
    patch({ f: { ...emptyState(), ...given.state }, q: '', sort: 'rating', listed: false, local: false });
    setView(given.map ? 'map' : 'grid');
    scrollRef.current?.scrollTo?.(0, 0);
    setFront({ given: null });
  }, [given, kind, patch, setView]);

  // The address holds the kind, its filter, the name, the map and its pin.
  React.useEffect(() => {
    if (!isActive) return;
    const p = new URLSearchParams(window.location.search);
    const put = (k, v) => { if (v) p.set(k, v); else p.delete(k); };
    put('dc', kind);
    p.delete('dn');
    put('dq', q.trim().slice(0, 80));
    writeAddress(kind, f, p);
    put('xw', view === 'map' ? 'map' : '');
    put('xi', pickedId);
    const next = `?${p.toString()}`;
    if (next !== window.location.search) window.history.replaceState(window.history.state, '', `${window.location.pathname}${next}${window.location.hash}`);
  }, [isActive, kind, f, q, view, pickedId]);

  // Another kind starts where the tiles stood; Back leaves the list alone.
  const was = React.useRef(kind);
  React.useLayoutEffect(() => {
    if (!isActive) return;
    const land = takeLanding();
    if (land) { scrollRef.current?.scrollTo?.(0, land.at); setView(land.map ? 'map' : 'grid'); }
    else if (was.current !== kind) { scrollRef.current?.scrollTo?.(0, 0); setView('grid'); }
    if (was.current !== kind) setPickedId(null);
    was.current = kind;
  }, [isActive, kind, setView, setPickedId]);
  usePast(scrollRef, tilesRef, isActive);
  const onKind = React.useCallback((key) => {
    if (key === kind) return;
    noteLanding();
    onPickCategory?.(key, f.cc.length === 1 && !f.not ? f.cc[0] : '');
  }, [kind, f, onPickCategory]);

  // What stands on the list and the pane does not draw.
  const extra = React.useMemo(() => [
    q && { id: 'q', label: `"${q}"`, remove: () => patch({ q: '' }), isSearch: true },
    near && { id: 'near', label: t('gs.near', { place: near.name }), remove: () => setFront({ near: null }) },
    listed && { id: 'listed', label: t('xf.listed'), remove: () => patch({ listed: false, local: false }) },
  ].filter(Boolean), [q, near, listed, t, patch]);
  const count = activeCount(kind, f) + extra.filter((x) => !x.isSearch).length;
  const clearAll = React.useCallback(() => {
    setFront({ near: null });
    patch({ f: emptyState(), q: '', listed: false, local: false });
  }, [patch]);

  const filters = useFilters();
  if (isActive) setFilterHandlers({ clearAll });
  React.useEffect(() => { if (isActive) publishFilters({ count, total: rows?.length ?? null, shortcuts: [] }); }, [isActive, count, rows?.length]);
  React.useEffect(() => (isActive ? () => closeFilters() : undefined), [isActive, kind]);

  // The bar over the list (frontStore.js).
  React.useLayoutEffect(() => {
    if (!isActive) return;
    setFront({ kind, map: view === 'map', count, query: q });
    setFrontDoors({ openMap: () => setView('map'), closeMap: () => setView('grid'), scroller: () => scrollRef.current });
  }, [isActive, kind, view, count, q, setView]);
  React.useEffect(() => { if (view !== 'map') setFront({ lifted: false }); }, [view]);

  const hasLength = kind === 'trails' || kind === 'cycling';
  const startNames = settings?.model?.startNames;
  const sorts = React.useMemo(() => [
    near && { key: 'near', label: t('xf.closest', { place: near.name }) },
    { key: 'rating', label: t('filters.topRated') },
    hasLength && { key: 'short', label: t('xf.short') },
    hasLength && { key: 'long', label: t('xf.long') },
    { key: 'name', label: t('xf.az') },
    home && { key: 'distance', label: t('xf.closest', { place: startNames?.[lang] || home.name }) },
  ].filter(Boolean), [near, hasLength, home, startNames, t, lang]);
  const sort = sorts.some((s) => s.key === state.sort) ? state.sort : 'rating';

  // A walk without its own photo wears a licensed one of a lake, a summit or
  // a coast it passes (lib/trailPhoto.js); nothing further off than that.
  const pool = useTrailPhotoPool(one, isActive && kind === 'trails');
  const waterMonth = f.m || month;
  const vm = React.useCallback((row) => {
    const m = outdoorVm(kind, row, { t, lang, month: waterMonth, pool });
    if (sort !== 'near') return m;
    const km = kmTo(kind, row, near);
    if (!Number.isFinite(km)) return m;
    const away = t('xf.km', { n: new Intl.NumberFormat(lang, { maximumFractionDigits: km < 10 ? 1 : 0 }).format(km) });
    return { ...m, country: [m.country, away].filter(Boolean).join(', ') };
  }, [kind, t, lang, waterMonth, pool, sort, near]);
  const open = React.useCallback((m, row) => {
    rememberSeen(m);
    setPickedId(m.id);
    onOpen(kind, row);
  }, [kind, onOpen, setPickedId]);
  const fav = frontKind(kind).fav;
  const isFav = React.useCallback((m) => !!isFavorite?.(m.id, fav, m.cc), [isFavorite, fav]);
  const toggleFav = React.useCallback((m) => onToggleFav?.(m.id, fav, m.cc), [onToggleFav, fav]);

  // Nothing to show: a country or a corner this kind has nothing in says so
  // and names the nearest ones; else the one filter to drop is named.
  const words = q.trim();
  const bare = !words && activeCount(kind, late.f) === late.f.cc.length;
  const empty = React.useMemo(() => {
    if (!rows || rows.length) return null;
    const land = one && bare;
    if (land || (near && bare && !late.f.cc.length)) {
      return {
        extra: <CoverageEmpty layer={EMPTY_LAYER[kind]} cc={land ? one : near.cc || null} city={land ? null : near.name}
          geo={land ? geoOf(one) : pointGeo(towns, near, near.cc || null)} countryName={(cc) => countryName(cc, cc, lang)}
          onOpen={onOpenNeighbour} onSeeOther={(key) => onPickCategory?.(key, land ? one : '')} onShowAll={clearAll} />,
      };
    }
    const fix = dropOne(base, kind, late.f, ctx);
    const tag = fix && tags(kind, late.f, { t, lang, month: ctx.month }).find((x) => x.id === fix.id);
    return {
      line: t(`xf.none.${kind}`),
      actions: [
        tag && { label: t('kf.fix', { name: tag.label, n: fix.total }), onClick: () => setFilter(drop(kind, f, fix.id)) },
        words && { label: t('kf.remove', { name: `"${words}"` }), onClick: () => patch({ q: '' }) },
        words && { label: t('xf.ask'), onClick: () => openAskChat(null, { text: words }) },
        { label: t('kf.clear'), onClick: clearAll },
      ].filter(Boolean),
    };
  }, [rows, base, kind, late.f, f, ctx, one, near, bare, words, geoOf, towns, t, lang, clearAll, setFilter, patch, onPickCategory, onOpenNeighbour]);

  // Measured from a point with nothing close by, the list says how far it starts.
  const note = React.useMemo(() => {
    if (sort !== 'near' || !rows?.length) return null;
    const s = scopeForRows([{ km: kmTo(kind, rows[0], near), region: rows[0].region || null }]);
    if (s.scope === 'nearby' || s.scope === 'none' || !Number.isFinite(s.km)) return null;
    if (s.scope === 'day_trip') return t('scope.daytripHead', { city: near.name });
    return s.regionName ? t('scope.farRegionHead', { city: near.name, region: s.regionName })
      : t('scope.farHead', { city: near.name, km: Math.floor(s.km) });
  }, [sort, rows, near, kind, t]);

  const regionIndex = useLoaded(isActive && one ? 'regions' : '', loadRegionIndex);
  const stubs = useLoaded(isActive && one && kind === 'trails' ? `stubs:${one}` : '', () => loadStubs(one));
  const mapOn = isActive && view === 'map';

  return (
    <div className="xf-shell" data-fly-front>
      <div className="explore-tab xf-tab" ref={scrollRef}>
        <div className="xf-wrap">
          {isActive && !pageOver && <h1 className="sr-only tab-h1">{t(frontKind(kind).labelKey)}</h1>}
          <FrontList kind={kind} onKind={onKind} scrollRef={scrollRef} tilesRef={tilesRef}
            rows={rows} vm={vm} filtered={count > 0 || !!q}
            chips={<FilterChips kind={kind} state={f} onChange={setFilter} ctx={ctx} extra={extra} />}
            sorts={sorts} sort={sort} onSort={(key) => patch({ sort: key })} sortAsRows={sort !== 'rating'}
            onOpen={open} isFav={isFav} onToggleFav={onToggleFav ? toggleFav : null}
            moveKey={JSON.stringify([kind, late.f, late.q, late.sort, late.listed, late.local, near?.name])} pending={pending}
            onMap={() => setView('map')} loading={loading} error={error} onRetry={retry} empty={empty}
            note={note && <p className="xf-note">{note}</p>}>
            <div className="xf-foots">
              <div className="xf-doors">
                {one && onOpenCountry && <FrontDoor onClick={() => onOpenCountry(one)}>{t('cpage.open', { country: countryName(one, one, lang) })}</FrontDoor>}
                {!listed && more.listed > 0 && <FrontDoor onClick={() => patch({ listed: true })}>{t('xf.listed')}</FrontDoor>}
                {more.local > 0 && <FrontDoor onClick={() => patch({ local: !local })}>{t(local ? 'cycle.hideLocal' : 'cycle.showLocal')}</FrontDoor>}
                <ShareDoor />
              </div>
              {onOpenRegion && (
                <Doors key={`r${one}`} title={t('xf.regions')}
                  items={regionsForLayer(regionIndex, one, kind, 12).map((r) => ({ key: r.id, label: r.name, onClick: () => onOpenRegion(r.id) }))} />
              )}
              <Doors key={`t${one}`} title={t('xf.tours')} items={tours.map((tr) => ({ key: tr.slug, label: stripDashes(tr.title), onClick: () => onOpenTour(tr) }))} />
              {kind === 'cycling' && (
                <Doors title={t('cycle.familiesTitle')}
                  items={(index?.families || []).map((x) => ({ key: x.ref, label: x.name ? `${x.ref} ${x.name}` : x.ref, onClick: () => onOpenFamily(x.ref) }))} />
              )}
              <Doors key={`s${one}`} title={t('stub.listHead')} items={(stubs || []).map((s) => ({ key: s.id, label: stripDashes(s.name), onClick: () => onOpenStub(s) }))} />
              <FrontSources licenceKeys={CREDIT[kind]} />
            </div>
          </FrontList>
        </div>
        <SiteFooter />
      </div>
      {mapOpened && (
        <React.Suspense fallback={null}>
          <FrontMap kind={kind} rows={rows} vm={vm} active={mapOn} fitKey={`${kind}:${late.f.not ? '!' : ''}${late.f.cc.join()}:${near?.name || ''}:${late.q}`}
            pickedId={pickedId} onPick={setPickedId} onOpen={open} onClose={() => setView('grid')} />
        </React.Suspense>
      )}
      {isActive && filters.isOpen && (
        <FilterSheet kind={kind} rows={base || []} ctx={ctx} state={f} onChange={setFilter} onClose={closeFilters} />
      )}
    </div>
  );
}
