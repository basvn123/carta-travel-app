/*
 * Explore's walks, beaches, lakes, mountains and rides (K1, the final round):
 * the list is explore/front/OutdoorFront.jsx, one screen for all five. This
 * tab holds what stands around it: which kind is on, what other screens ask
 * it to open, the page of one item, its history step and its address, and
 * the trip library behind ?cat=trips (destinations/TripsLibrary.jsx).
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HeroPreload } from '../components/LayerPhoto.jsx';
import { useSettings } from '../components/SettingsLine.jsx';
import { SiteFooter } from '../components/SiteFooter.jsx';
import { useIsDesktop } from '../hooks/useIsDesktop.js';
import { useI18n } from '../i18n/index.jsx';
import { loadBeachIndex, loadBeaches, loadListedBeaches } from '../lib/beaches.js';
import { countryName as localCountryName } from '../lib/countryName.js';
import { countryGeo } from '../lib/coverageEmpty.js';
import { needsCountry } from '../lib/favorites.js';
import { dropJourneyHash, loadAllJourneyCards } from '../lib/journeys.js';
import { loadLakeIndex, loadLakes, loadListedLakes } from '../lib/lakes.js';
import { loadListedMountains, loadMountains } from '../lib/mountains.js';
import { journeySeed } from '../lib/plan/seedWriters.js';
import { railOrigin } from '../lib/railAlternative.js';
import { pageHash } from '../lib/routeLinks.js';
import { offeredStayTiers } from '../lib/runtime_pricing.js';
import { associateTrip, tripKindKey, tripThemes } from '../lib/trailCards.js';
import { useTrailPhotoPool } from '../lib/trailPhotoPool.js';
import { loadListedTrails, loadTrails } from '../lib/trails.js';
import { browseQueryFrom } from '../lib/urlState.js';
import { CoverageEmpty } from './CoverageEmpty.jsx';
import { TripsLibrary } from './destinations/TripsLibrary.jsx';
import { readMemory, readUrlBrowse, writeMemory } from './destinations/browseMemory.js';
import { CATS } from './destinations/destTabConsts.js';
import { BeachPage, CycleFamilyPage, CyclePage, JourneyPage, LakePage, MountainPage, StubPage, TrailPage, TripPage } from './destinations/lazyPages.js';
import { usePast } from './explore/front/FrontList.jsx';
import { frontState, noteLanding, setFront, setFrontDoors, takeLanding, useFront } from './explore/front/frontStore.js';
import { OutdoorFront } from './explore/front/OutdoorFront.jsx';
import { FrontTiles } from './explore/front/Tiles.jsx';
import { OUTDOOR, useOutdoorState } from './explore/front/useOutdoorRows.js';

const PAGE_OF = { trails: 'trail', beaches: 'beach', lakes: 'lake', mountains: 'peak', cycling: 'cycle' };
const isOutdoor = (key) => OUTDOOR.includes(key);

export function DestinationsTab({
  data, pricedAll, availableCountries = [], onSelectDest,
  stayTier = 'home', origin = null,
  // Sets the Lifestyle panel's "Where you sleep" answer, for the trip
  // page's Lifestyle slider (T173).
  onChangeStayTier = null,
  openTrail = null, onOpenTrailConsumed,
  openBeach = null, onOpenBeachConsumed,
  openLake = null, onOpenLakeConsumed,
  openMountain = null, onOpenMountainConsumed,
  openCycle = null, onOpenCycleConsumed,
  openTrip = null, onOpenTripConsumed, onOpenTripInPlanner, onPlanSeed = null,
  // One country, handed over with a kind or asked for from somewhere else in
  // the app: '' is every country, null is "nothing asked".
  openCountry = null, onOpenCountryConsumed,
  // One category (a CATS key): a tile, the landing page, the browser's Back.
  openCategory = null, onOpenCategoryConsumed,
  // One week from the journeys library, { id, fromLink }: a shared link or a
  // starred week (T474). It opens over whatever the tab shows.
  openJourney = null, onOpenJourneyConsumed, onJourneyClosed = null,
  // The shortlist, as the pair-aware pair App keeps: isFavorite(id, kind)
  // and onToggleFav(id, kind). Every card and page wears the same mark, so a
  // walk is kept exactly the way a city is.
  isFavorite = null, onToggleFav = null,
  // "Add to a day plan" on the four feature pages: (kind, { id, cc, name, lat, lon }).
  onAddToDay = null,
  // T428: whether this tab is the one on screen (both browse tabs stay mounted).
  isActive = true,
  // App's one door to a kind: onPickCategory(key, cc). A country and a region
  // open their pages; a page opened from one of those returns there.
  onPickCategory = null,
  onOpenCountryPage = null,
  onOpenRegion = null,
  openStyle = null, onOpenStyleConsumed,
  returnTo = null,
}) {
  const { t, lang } = useI18n();
  const isDesktop = useIsDesktop();
  const scrollRef = useRef(null);
  const tilesRef = useRef(null);
  const stayTiers = useMemo(() => offeredStayTiers(data?.meta), [data?.meta]);

  // The address wins over the memory of the last visit (T384, T428).
  const [boot] = useState(() => ({ memory: readMemory(), url: readUrlBrowse() }));
  const [cat, setCat] = useState(() => {
    const want = boot.url.cat || boot.memory?.cat;
    return CATS.some((c) => c.key === want) ? want : 'trails';
  });
  const [stateOf, patchKind] = useOutdoorState(boot.url.cat);
  // The trip library's own words and country.
  const [query, setQuery] = useState(() => boot.url.q || '');
  const [country, setCountry] = useState(() => boot.url.country || (boot.url.cat ? '' : boot.memory?.country) || '');
  const [journeyView, setJourneyView] = useState(null);   // null the styles, 'composed', or one style
  const { near } = useFront();
  useEffect(() => {
    if (boot.memory?.near && !boot.url.cat && !frontState().near) {
      const { name, lat, lon, iso2 } = boot.memory.near;
      setFront({ near: { name, lat, lon, cc: iso2 || '' } });
    }
  }, [boot]);
  useEffect(() => {
    writeMemory({ cat, country, near: near && { name: near.name, lat: near.lat, lon: near.lon, iso2: near.cc || null } });
  }, [cat, country, near]);

  const outdoor = isOutdoor(cat);
  const patch = useCallback((delta) => patchKind(cat, delta), [patchKind, cat]);
  // The trip library writes its own address; a kind's list writes its own
  // (OutdoorFront). The hash and history.state stay: Back reads them.
  useEffect(() => {
    if (!isActive || outdoor) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('dc', cat);
      if (country) url.searchParams.set('dn', country); else url.searchParams.delete('dn');
      const dq = query.trim();
      if (dq) url.searchParams.set('dq', dq.slice(0, 80)); else url.searchParams.delete('dq');
      if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
    } catch { /* sandboxed: the tab still works, the address just does not follow */ }
  }, [cat, country, isActive, outdoor, query]);

  // The open page: one at a time, over whatever the tab shows.
  const [pageTrail, setPageTrail] = useState(null);
  const [pageItin, setPageItin] = useState(null);
  const [pageBeach, setPageBeach] = useState(null);
  const [pageLake, setPageLake] = useState(null);
  const [pageMountain, setPageMountain] = useState(null);
  const [pageCycle, setPageCycle] = useState(null);
  const [pageStub, setPageStub] = useState(null);
  const [pageJourney, setPageJourney] = useState(null);   // { id, gw } or null

  const openCountryNow = openCountry;
  const catNow = useRef(cat);
  catNow.current = cat;
  // A kind asked for. The kind already on screen keeps its filter, its order
  // and its place in the list: the browser's Back asks for it too.
  useEffect(() => {
    if (!openCategory) return;
    if (CATS.some((c) => c.key === openCategory)) {
      const handed = browseQueryFrom(typeof window !== 'undefined' ? window.location.search : '');
      const same = openCategory === catNow.current;
      setCat(openCategory);
      if (isOutdoor(openCategory)) {
        patchKind(openCategory, (was) => (was.q === handed ? {} : { q: handed }));
      } else {
        setQuery(handed);
        // A search on the library stays in the style on screen (G12).
        if (!same || !handed) setJourneyView(null);
      }
    }
    onOpenCategoryConsumed?.();
  }, [openCategory, onOpenCategoryConsumed, patchKind]);
  useEffect(() => {
    if (openCountryNow == null) return;
    const kind = isOutdoor(openCategory) ? openCategory : catNow.current;
    if (isOutdoor(kind)) {
      patchKind(kind, (was) => (was.f.cc.join() === openCountryNow && !was.f.not ? {} : { f: { ...was.f, cc: openCountryNow ? [openCountryNow] : [], not: false } }));
      // A country asked for is a list of that country, not one measured from a town.
      if (openCountryNow) setFront({ near: null });
    }
    setCountry(openCountryNow);
    onOpenCountryConsumed?.();
  }, [openCountryNow, openCategory, onOpenCountryConsumed, patchKind]);

  // T602: one country in the settings' Countries is this list's country too.
  // Applied when that choice changes, so taking the country off here sticks;
  // a country that came from the settings leaves with it.
  const settings = useSettings();
  const settingsCc = settings && !settings.countryNot && (settings.countryFilter || []).length === 1
    ? settings.countryFilter[0] : '';
  const fromSettings = useRef(null);
  useEffect(() => {
    if (!isActive || fromSettings.current === settingsCc) return;
    const was = fromSettings.current;
    fromSettings.current = settingsCc;
    if (was == null && (boot.url.cat || !settingsCc)) return;
    if (isOutdoor(cat)) {
      patchKind(cat, (s) => (settingsCc || s.f.cc.join() === was ? { f: { ...s.f, cc: settingsCc ? [settingsCc] : [], not: false } } : {}));
    }
    setCountry((cur) => (settingsCc || cur === was ? settingsCc : cur));
  }, [isActive, settingsCc, cat, patchKind, boot]);

  // The trip library opened from a style tile or a country's weeks (T498).
  useEffect(() => {
    if (!openStyle) return;
    setCat('trips');
    setQuery('');
    setJourneyView(openStyle.slug || null);
    scrollRef.current?.scrollTo?.(0, 0);
    onOpenStyleConsumed?.();
  }, [openStyle, onOpenStyleConsumed]);

  // One week to open, asked for from outside the list (T474, row T435-a): a
  // shared #journey=<id> link or a starred week in My trips. App keeps the id
  // until this says the page is open, so a doubled effect only reads the
  // cached library twice. A link's own history entry becomes the list, so
  // Back from the week lands on Trips rather than reopening the week.
  const journeyConsumed = useRef(onOpenJourneyConsumed);
  journeyConsumed.current = onOpenJourneyConsumed;
  useEffect(() => {
    if (!openJourney?.id) return undefined;
    let live = true;
    const { id, fromLink } = openJourney;
    loadAllJourneyCards().catch(() => []).then((all) => {
      if (!live) return;
      const card = (all || []).find((c) => c.id === id);
      if (fromLink) dropJourneyHash();
      setPageJourney({ id, gw: card?.gw || null });
      journeyConsumed.current?.();
    });
    return () => { live = false; };
  }, [openJourney]);

  // T1030: a trip's page that closes, by its own back control or the
  // browser's, hands back to Plan's Viantra's own trips (the one trip list).
  const hadJourney = useRef(false);
  const journeyClosed = useRef(onJourneyClosed);
  journeyClosed.current = onJourneyClosed;
  useEffect(() => {
    const was = hadJourney.current;
    hadJourney.current = Boolean(pageJourney);
    if (was && !pageJourney) journeyClosed.current?.();
  }, [pageJourney]);

  // A shared #itin= link: TripPage loads the whole trip by its id.
  useEffect(() => {
    if (!openTrip) return;
    setCat('trips');
    setJourneyView('composed');
    setPageItin({ id: openTrip.id });
    onOpenTripConsumed?.();
  }, [openTrip, onOpenTripConsumed]);

  // One country's name in the reader's language (T451); a code the engine
  // refuses is shown as itself (row T375-a).
  const countryName = useMemo(() => {
    const map = new Map(availableCountries);
    return (cc) => {
      if (!cc) return '';
      try { return localCountryName(cc, map.get(cc) || cc, lang); } catch { return map.get(cc) || cc; }
    };
  }, [availableCountries, lang]);

  // The catalogue's towns once each (London's four gateways are one London).
  const destIndex = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const [id, d] of Object.entries(data.destinations)) {
      const key = `${d.city}|${d.iso2}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ id, city: d.city, country: d.country, iso2: d.iso2, lat: d.city_lat ?? d.lat, lon: d.city_lon ?? d.lon });
    }
    return out;
  }, [data]);
  const priceById = useMemo(() => new Map(pricedAll.map((p) => [p.id, p])), [pricedAll]);

  // Where a country sits and which countries it borders, for the empty states.
  const geoCache = useRef({ towns: null, byCc: new Map() });
  const geoOf = useCallback((cc) => {
    if (!cc) return null;
    const cache = geoCache.current;
    if (cache.towns !== destIndex) { cache.towns = destIndex; cache.byCc = new Map(); }
    if (!cache.byCc.has(cc)) cache.byCc.set(cc, countryGeo(destIndex, cc));
    return cache.byCc.get(cc);
  }, [destIndex]);

  /** The save props of one page: {fav, onFav}, or none where nothing can be
   *  kept (no shortlist, or a kind that needs a country without one). */
  const favProps = (kind, id, cc = '') => {
    if (!isFavorite || !onToggleFav || id == null || id === '') return {};
    if (needsCountry(kind) && !/^[A-Za-z]{2}$/.test(String(cc || ''))) return {};
    return { fav: isFavorite(String(id), kind, cc), onFav: () => onToggleFav(String(id), kind, cc) };
  };

  // One page at a time: opening a neighbour closes the page it was found on,
  // so Escape and Back keep one meaning.
  const openNeighbour = useCallback((layer, row) => {
    setPageTrail(layer === 'trail' ? row : null);
    setPageBeach(layer === 'beach' ? row : null);
    setPageLake(layer === 'lake' ? row : null);
    setPageMountain(layer === 'peak' ? row : null);
    setPageCycle(layer === 'cycle' || layer === 'cycling' ? { routeId: row.id, country: row.cc || '' } : null);
  }, []);
  const openRow = useCallback((kind, row) => openNeighbour(PAGE_OF[kind], row), [openNeighbour]);

  // A walk's page draws its card: its nearest town, its price, and where it
  // has no photo of its own a licensed one of what it passes (G8).
  const trailPhotoPool = useTrailPhotoPool(pageTrail?.country || '', !!pageTrail);
  const pageCard = useMemo(() => {
    if (!pageTrail) return null;
    const assoc = associateTrip(pageTrail, data.destinations, destIndex, trailPhotoPool);
    return {
      tr: pageTrail, assoc, kindKey: tripKindKey(pageTrail, assoc.dest), themes: tripThemes(pageTrail, assoc.dest),
      price: assoc.destId ? priceById.get(assoc.destId) || null : null,
    };
  }, [pageTrail, data, destIndex, trailPhotoPool, priceById]);

  // One item asked for by its id: a shared link, the search screen, another
  // page. Its country file holds it, scored or not; the list under the page
  // changes its kind and nothing else.
  const openById = useCallback((kind, layer, ref, loads) => {
    setCat(kind);
    const cc = ref.cc || ref.country;
    Promise.all(loads.map((load) => load(cc))).then((parts) => {
      const hit = parts.flatMap((p) => p || []).find((r) => String(r.id) === String(ref.id));
      if (hit) openNeighbour(layer, hit);
    }).catch((e) => {
      // The list under it says its own failure and offers the retry.
      if (e?.name !== 'LayerFetchError') throw e;
    });
  }, [openNeighbour]);
  useEffect(() => {
    if (!openTrail) return;
    openById('trails', 'trail', openTrail, [loadTrails, loadListedTrails]);
    onOpenTrailConsumed?.();
  }, [openTrail, onOpenTrailConsumed, openById]);
  useEffect(() => {
    if (!openBeach) return;
    openById('beaches', 'beach', openBeach, [loadBeaches, loadListedBeaches]);
    onOpenBeachConsumed?.();
  }, [openBeach, onOpenBeachConsumed, openById]);
  useEffect(() => {
    if (!openLake) return;
    openById('lakes', 'lake', openLake, [loadLakes, loadListedLakes]);
    onOpenLakeConsumed?.();
  }, [openLake, onOpenLakeConsumed, openById]);
  useEffect(() => {
    if (!openMountain) return;
    openById('mountains', 'peak', openMountain, [loadMountains, loadListedMountains]);
    onOpenMountainConsumed?.();
  }, [openMountain, onOpenMountainConsumed, openById]);
  // A ride's page loads the route or the tour by its id itself.
  useEffect(() => {
    if (!openCycle) return;
    setCat('cycling');
    if (openCycle.kind === 'tour' && openCycle.slug) setPageCycle({ tourSlug: openCycle.slug });
    else if (openCycle.id) setPageCycle({ routeId: openCycle.id, country: openCycle.country });
    onOpenCycleConsumed?.();
  }, [openCycle, onOpenCycleConsumed]);

  // What a beach's and a lake's page read from their layer's index.
  const [beachModel, setBeachModel] = useState(null);
  const [warmC, setWarmC] = useState(18);
  useEffect(() => {
    if (pageBeach) loadBeachIndex().then((ix) => setBeachModel(ix?.model || null)).catch(() => {});
    if (pageLake) loadLakeIndex().then((ix) => setWarmC(ix?.model?.warm_c ?? 18)).catch(() => {});
  }, [pageBeach, pageLake]);

  // Back steps out of the tab's own layers (T451, the navigation rule T381
  // set and T444 gave Explore): a style's list, then a page over it, each
  // push one history entry, so Back and a phone's swipe back close the top
  // layer onto the one beneath instead of leaving Viantra. The trip page
  // (JourneyPage) and the destination page (#dest=) push their own.
  const placesLevel = (journeyView ? 1 : 0)
    + ((pageCard || pageItin || pageBeach || pageLake || pageMountain || pageCycle || pageStub) ? 1 : 0);
  const pushedLevel = useRef(0);
  // A page opened from a country or region page (T498, owner note on
  // T489-a: back paths land where you came from): once it closes, by its
  // own back control or the browser's, that page opens again.
  const anyPage = !!(pageCard || pageStub || pageJourney || pageItin || pageBeach
    || pageLake || pageMountain || pageCycle);
  const hadPage = useRef(anyPage);
  const returnRef = useRef(returnTo);
  returnRef.current = returnTo;
  useEffect(() => {
    const was = hadPage.current;
    hadPage.current = anyPage;
    if (was && !anyPage && returnRef.current) returnRef.current.onReturn();
  }, [anyPage]);
  useEffect(() => {
    if (!isActive) return;
    try {
      if (placesLevel > pushedLevel.current) {
        for (let l = pushedLevel.current + 1; l <= placesLevel; l++) {
          window.history.pushState({ ...(window.history.state || {}), cartaPlaces: l }, '', window.location.href);
        }
      } else if (placesLevel < pushedLevel.current) {
        // Closed by its own control: step back over the entries the layer
        // pushed, but only while they are still the top of the history (a
        // place opened from the page has pushed its own on top).
        const st = window.history.state || {};
        if (st.cartaPlaces === pushedLevel.current && !st.cartaDest && !st.journey) {
          window.history.go(placesLevel - pushedLevel.current);
        }
      }
    } catch { /* sandboxed: the layers still open and close */ }
    pushedLevel.current = placesLevel;
  }, [placesLevel, isActive]);
  useEffect(() => {
    const onPop = (e) => {
      const st = e.state || {};
      const l = st.cartaPlaces ?? (st.journey ? pushedLevel.current : 0);
      if (l >= pushedLevel.current) return;
      if (l < 2) {
        setPageTrail(null); setPageItin(null); setPageBeach(null); setPageLake(null);
        setPageMountain(null); setPageCycle(null); setPageStub(null);
      }
      if (l < 1) setJourneyView(null);
      pushedLevel.current = l;
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // An open page keeps its own address (G13 for walks, K1 for the others):
  // written on the step the effect above pushed, so a reload stays on it and
  // the address can be shared. A city day has no page address of its own.
  const pageRef = useMemo(() => {
    if (pageTrail) return pageTrail.category === 'citytrip' ? null : { layer: 'trail', id: pageTrail.id, cc: pageTrail.country || pageTrail.cc };
    if (pageBeach) return { layer: 'beach', id: pageBeach.id, cc: pageBeach.cc };
    if (pageLake) return { layer: 'lake', id: pageLake.id, cc: pageLake.cc };
    if (pageMountain) return { layer: 'mountain', id: pageMountain.id, cc: pageMountain.cc };
    if (pageCycle?.tourSlug) return { layer: 'tour', id: pageCycle.tourSlug };
    if (pageCycle?.routeId) return { layer: 'cycle', id: pageCycle.routeId, cc: pageCycle.country };
    return null;
  }, [pageTrail, pageBeach, pageLake, pageMountain, pageCycle]);
  const hadRef = useRef(false);
  useEffect(() => {
    if (!isActive || (!pageRef && !hadRef.current)) return;
    hadRef.current = !!pageRef;
    try {
      const next = pageHash(window.location.hash, pageRef);
      if (next === window.location.hash) return;
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + next);
    } catch { /* sandboxed: the page still opens */ }
  }, [pageRef, isActive]);

  // The trip library is none of the six kinds: the bar shows no kind and no
  // filter over it, and its tiles lead back to them.
  useEffect(() => {
    if (!isActive || outdoor) return;
    setFront({ kind: cat, map: false, count: 0, query });
    setFrontDoors({ openMap: null, closeMap: null, scroller: () => scrollRef.current });
    takeLanding();
  }, [isActive, outdoor, cat, query]);
  usePast(scrollRef, tilesRef, isActive && !outdoor);
  const pickKind = useCallback((key) => { noteLanding(); onPickCategory?.(key, country || ''); }, [onPickCategory, country]);

  return (
    <div className="places-shell">
      {outdoor ? (
        <OutdoorFront kind={cat} state={stateOf(cat)} patch={patch} isActive={isActive} pageOver={anyPage} data={data} towns={destIndex}
          geoOf={geoOf} isFavorite={isFavorite} onToggleFav={onToggleFav} onOpen={openRow} onOpenNeighbour={openNeighbour}
          onPickCategory={onPickCategory} onOpenCountry={onOpenCountryPage} onOpenRegion={onOpenRegion}
          onOpenTour={(tr) => setPageCycle({ tourSlug: tr.slug, country: tr.cc || '' })}
          onOpenFamily={(familyRef) => setPageCycle({ familyRef })} onOpenStub={setPageStub} />
      ) : (
        <div className="explore-tab xf-tab" ref={scrollRef}>
          <div className="xf-wrap">
            {isActive && !anyPage && <h1 className="sr-only tab-h1">{t('places.catTrips')}</h1>}
            <FrontTiles current="" onPick={pickKind} ref={tilesRef} />
            <TripsLibrary q={query} setQuery={setQuery} country={country} setCountry={setCountry} view={journeyView} onView={setJourneyView}
              scrollRef={scrollRef} isDesktop={isDesktop} data={data} destIndex={destIndex} priceById={priceById} countryName={countryName}
              geoOf={geoOf} onOpenWeek={(card) => setPageJourney({ id: card.id, gw: card.gw || null })} onOpenItin={setPageItin}
              onOpenWalk={(card) => setPageTrail(card.tr)} onBack={onPickCategory ? () => pickKind('places') : null} t={t} lang={lang}
              countryEmpty={(layer, cc, onOpen) => (
                <CoverageEmpty layer={layer} cc={cc} geo={geoOf(cc)} countryName={countryName} onOpen={onOpen}
                  onSeeOther={(key) => onPickCategory?.(key, cc)} onShowAll={() => { setQuery(''); setCountry(''); }} />
              )} />
          </div>
          <SiteFooter />
        </div>
      )}

      {pageCard && (
        <Suspense fallback={null}>
          <TrailPage
            card={pageCard}
            backLabel={returnTo?.label || ''}
            {...favProps('trail', pageCard.tr?.id, pageCard.tr?.cc || pageCard.tr?.country)}
            onAddToDay={onAddToDay ? (f) => onAddToDay('trail', f) : null}
            dests={data?.destinations}
            onOpenNeighbour={openNeighbour}
            onClose={() => setPageTrail(null)}
            onSelectDest={(id) => { setPageTrail(null); onSelectDest(id); }}
          />
        </Suspense>
      )}

      {pageStub && (
        <Suspense fallback={null}>
          <StubPage stub={pageStub} countryName={countryName} onClose={() => setPageStub(null)} />
        </Suspense>
      )}

      {pageJourney && (
        <Suspense fallback={null}>
          <JourneyPage
            id={pageJourney.id}
            backLabel={returnTo?.label || ''}
            {...favProps('journey', pageJourney.id)}
            railFrom={railOrigin(data, origin)}
            stayTier={stayTier}
            stayTiers={stayTiers}
            onChangeStayTier={onChangeStayTier}
            gatewayDest={(() => {
              // The gateway airport code doubles as a catalogue id (BCN,
              // VIE...), which is what lets the page end on a priced CTA.
              const d = pageJourney.gw ? data.destinations[pageJourney.gw] : null;
              // T431: with its position, so the page offers the town's day
              // prices only when the trip starts within 30 km of it.
              return d ? { id: pageJourney.gw, city: d.city, lat: d.city_lat ?? d.lat, lon: d.city_lon ?? d.lon } : null;
            })()}
            onClose={() => setPageJourney(null)}
            onSelectDest={(id) => { setPageJourney(null); onSelectDest(id); }}
            onOpenJourney={(card) => setPageJourney({ id: card.id, gw: card.gw || null })}
            onPlanTrip={onPlanSeed ? (trip, stops) => {
              const seed = journeySeed(trip, stops, data.destinations);
              if (seed) { setPageJourney(null); onPlanSeed(seed); }
            } : null}
          />
        </Suspense>
      )}

      {pageItin && (
        <Suspense fallback={null}>
          <TripPage
            trip={pageItin}
            {...favProps('trip', pageItin.id)}
            data={data}
            onClose={() => setPageItin(null)}
            onOpenInPlanner={onOpenTripInPlanner}
            onSelectDest={(id) => { setPageItin(null); onSelectDest(id); }}
          />
        </Suspense>
      )}

      {pageBeach && (
        <>
          {/* Starts the hero's download while the page chunk is still in
              flight (T052); renders nothing when the layer's flag is off. */}
          <HeroPreload layer="beaches" image={pageBeach.images?.[0]} />
          <Suspense fallback={null}>
            <BeachPage
              beach={pageBeach}
              backLabel={returnTo?.label || ''}
              {...favProps('beach', pageBeach.id, pageBeach.cc)}
              onAddToDay={onAddToDay ? (f) => onAddToDay('beach', f) : null}
              onOpenNeighbour={openNeighbour}
              countryName={countryName(pageBeach.cc)}
              model={beachModel}
              onClose={() => setPageBeach(null)}
              onSelectDest={(id) => { setPageBeach(null); onSelectDest(id); }}
            />
          </Suspense>
        </>
      )}

      {pageLake && (
        <>
          {/* Starts the hero's download while the page chunk is still in
              flight (T052); renders nothing when the layer's flag is off. */}
          <HeroPreload layer="lakes" image={pageLake.images?.[0]} />
          <Suspense fallback={null}>
            <LakePage
              lake={pageLake}
              backLabel={returnTo?.label || ''}
              {...favProps('lake', pageLake.id, pageLake.cc)}
              onAddToDay={onAddToDay ? (f) => onAddToDay('lake', f) : null}
              onOpenNeighbour={openNeighbour}
              countryName={countryName(pageLake.cc)}
              warmC={warmC}
              onClose={() => setPageLake(null)}
              onSelectDest={(id) => { setPageLake(null); onSelectDest(id); }}
            />
          </Suspense>
        </>
      )}

      {pageCycle && pageCycle.familyRef && (
        <Suspense fallback={null}>
          <CycleFamilyPage
            familyRef={pageCycle.familyRef}
            onClose={() => setPageCycle(null)}
            onOpenRoute={(sec) => setPageCycle({ routeId: sec.id, country: sec.cc })}
          />
        </Suspense>
      )}

      {pageCycle && !pageCycle.familyRef && (
        <Suspense fallback={null}>
          <CyclePage
            routeId={pageCycle.routeId}
            backLabel={returnTo?.label || ''}
            {...favProps('cycle', pageCycle.routeId ?? pageCycle.tourSlug, pageCycle.country)}
            onAddToDay={onAddToDay ? (f) => onAddToDay('cycle', f) : null}
            onSelectDest={(id) => { setPageCycle(null); onSelectDest(id); }}
            onOpenNeighbour={openNeighbour}
            tourSlug={pageCycle.tourSlug}
            country={pageCycle.country}
            countryName={countryName(pageCycle.country)}
            onClose={() => setPageCycle(null)}
          />
        </Suspense>
      )}

      {pageMountain && (
        <>
          {/* Starts the hero's download while the page chunk is still in
              flight (T052); renders nothing when the layer's flag is off. */}
          <HeroPreload layer="mountains" image={pageMountain.images?.[0]} />
          <Suspense fallback={null}>
            <MountainPage
              mountain={pageMountain}
              backLabel={returnTo?.label || ''}
              {...favProps('mountain', pageMountain.id, pageMountain.cc)}
              onAddToDay={onAddToDay ? (f) => onAddToDay('mountain', f) : null}
              onOpenNeighbour={openNeighbour}
              countryName={countryName(pageMountain.cc)}
              onClose={() => setPageMountain(null)}
              onSelectDest={(id) => { setPageMountain(null); onSelectDest(id); }}
            />
          </Suspense>
        </>
      )}
    </div>
  );
}
