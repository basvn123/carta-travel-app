/*
 * The trip library behind the address ?cat=trips (T474, T498): the styles and
 * their weeks (JourneysSection), the composed trips, and the drawn one-day
 * city walks. None of Explore's six kinds, so it keeps its own list; Plan's
 * trips are the library's everyday home (T1030), this is where its links land.
 */
import React from 'react';
import { ArrowLeftIcon } from '../../components/Icons.jsx';
import { Button, Field } from '../../components/ui/index.js';
import { associateTrip, tripKindKey, tripThemes } from '../../lib/trailCards.js';
import { loadTrails, loadTrailsIndex } from '../../lib/trails.js';
import { loadTopTrips, loadTrips } from '../../lib/trips.js';
import CreditFold from '../CreditFold.jsx';
import { EmptyResult } from '../EmptyResult.jsx';
import { JourneysSection } from '../JourneysSection.jsx';
import { CityWalkList } from './CityWalkList.jsx';
import { ItineraryList } from './ItineraryList.jsx';
import { PAGE, SORTS, TRIP_DAYS, TRIP_PACES, TRIP_SCALES, norm } from './destTabConsts.js';
import { useItineraryLayer } from './useItineraryLayer.js';

/** One published file, asked for while `name` is set: undefined while loading. */
function useWire(name, load) {
  const [got, setGot] = React.useState({});
  const [failed, setFailed] = React.useState('');
  const [tries, setTries] = React.useState(0);
  const run = React.useRef(load);
  run.current = load;
  React.useEffect(() => {
    if (!name) return undefined;
    let live = true;
    run.current().then((v) => { if (live) setGot({ name, v: v || null }); }).catch((e) => {
      // Only a file that did not load is a failure; anything else is a bug.
      if (e?.name !== 'LayerFetchError') throw e;
      if (live) setFailed(name);
    });
    return () => { live = false; };
  }, [name, tries]);
  return [name && got.name === name ? got.v : undefined, !!name && failed === name, () => { setFailed(''); setTries((n) => n + 1); }];
}

function Choice({ label, value, onChange, any = '', options, ...rest }) {
  return (
    <Field as="select" className="dtab-length" label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} {...rest}>
      {any && <option value="">{any}</option>}
      {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
    </Field>
  );
}

export function TripsLibrary({
  q, setQuery, country, setCountry, view, onView, scrollRef, isDesktop, data, destIndex, priceById,
  countryName, countryEmpty, geoOf, onOpenWeek, onOpenItin, onOpenWalk, onBack, t, lang,
}) {
  const [days, setDays] = React.useState(null);      // 1 is the drawn city walk, more a composed trip
  const [pace, setPace] = React.useState(null);
  const [scale, setScale] = React.useState(null);
  const [sort, setSort] = React.useState('rating');
  const [visible, setVisible] = React.useState(PAGE);
  const composed = view === 'composed';
  const walking = composed && days === 1;
  const trips = composed && !walking;
  const words = norm(q);

  const [top, topFailed, topRetry] = useWire(trips ? 'top' : '', loadTopTrips);
  const [ofCountry, ccFailed, ccRetry] = useWire(trips && country ? `trips:${country}` : '', () => loadTrips(country));
  const { itinRows, itinFacets } = useItineraryLayer({
    isItinCat: trips, itinCountry: country, itinCountryRows: ofCountry === undefined ? null : ofCountry || [],
    itinDays: days, itinPace: pace, itinScale: scale, itinTop: top === undefined ? null : top || [], q: words,
  });

  const [walkIndex, , walkIndexRetry] = useWire(walking ? 'walks' : '', loadTrailsIndex);
  const [walkFile, walksFailed, walksRetry] = useWire(walking && country ? `walks:${country}` : '', () => loadTrails(country));
  const walks = React.useMemo(() => {
    if (!walking || !country || walkFile === undefined) return null;
    const rows = (walkFile || []).filter((tr) => tr.category === 'citytrip' && (!words || norm(tr.name).includes(words))).map((tr) => {
      const assoc = associateTrip(tr, data.destinations, destIndex);
      return { tr, assoc, kindKey: tripKindKey(tr, assoc.dest), themes: tripThemes(tr, assoc.dest), price: priceById.get(assoc.destId) || null };
    });
    const by = {
      rating: (a, b) => (b.assoc.dest?.rating?.score ?? -1) - (a.assoc.dest?.rating?.score ?? -1),
      price: (a, b) => (a.price?.pp ?? Infinity) - (b.price?.pp ?? Infinity),
      az: (a, b) => a.tr.name.localeCompare(b.tr.name, lang),
    }[sort];
    return rows.sort(by);
  }, [walking, country, walkFile, words, data, destIndex, priceById, sort, lang]);
  const walkCountries = React.useMemo(() => (walkIndex?.countries || [])
    .filter((c) => (c.counts?.citytrip || 0) > 0)
    .map((c) => ({ cc: c.country, name: countryName(c.country) }))
    .sort((a, b) => a.name.localeCompare(b.name, lang)), [walkIndex, countryName, lang]);

  // A new answer starts at its head, a page at a time.
  const total = (trips ? itinRows : walks)?.length ?? 0;
  React.useEffect(() => {
    setVisible(PAGE);
    scrollRef.current?.scrollTo?.(0, 0);
  }, [view, country, words, days, pace, scale, sort, scrollRef]);
  const end = React.useRef(null);
  React.useEffect(() => {
    const el = end.current;
    if (!el || visible >= total) return undefined;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) setVisible((n) => n + PAGE); },
      { root: scrollRef.current, rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [visible, total, scrollRef]);

  if (!composed) {
    return (
      <>
        <JourneysSection q={q} country={country} view={view} onView={onView} onOpen={onOpenWeek} onComposed={() => onView('composed')}
          countryName={countryName} geoOf={geoOf} onAllCountries={() => { setCountry(''); setQuery(''); }} onClearSearch={() => setQuery('')}
          onBack={onBack} backLabel={t('nav.explore')} isDesktop={isDesktop} t={t} lang={lang} />
        <CreditFold t={t} licenceKeys={['journey.credit']} />
      </>
    );
  }
  const clear = () => { setDays(null); setPace(null); setScale(null); };
  const chipsEmpty = (line, onClear, label) => <EmptyResult line={t(line)} action={{ label: t(label), onClick: onClear }} />;
  const offered = (list, counts, on) => list.filter((x) => counts.get(x.key) || x.key === on).map((x) => ({ key: x.key, label: t(x.labelKey) }));
  return (
    <>
      <Button variant="quiet" size="sm" className="jsec-back jsec-back-solo" iconStart={<ArrowLeftIcon size={14} />}
        onClick={() => { clear(); onView(null); }}>{t('journey.backStyles')}</Button>
      <div className="dtab-refine is-length">
        {/* data-n is the whole result, for the trips harness: the list shows a page at a time. */}
        <Choice label={t('trip.lengthLabel')} data-n={itinRows ? itinRows.length : 0} value={days} onChange={(v) => setDays(v ? Number(v) : null)}
          any={t('trip.anyLength')} options={TRIP_DAYS.map((n) => ({ key: n, label: t(n === 1 ? 'trip.oneDay' : 'trip.nDays', { n }) }))} />
        {trips && <Choice label={t('trip.askPace')} value={pace} onChange={setPace} any={t('gs.any')} options={offered(TRIP_PACES, itinFacets.pace, pace)} />}
        {trips && <Choice label={t('trip.askScale')} value={scale} onChange={setScale} any={t('gs.any')} options={offered(TRIP_SCALES, itinFacets.scale, scale)} />}
        {walking && country && <Choice label={t('xf.sort')} value={sort} onChange={setSort} options={SORTS.map((s) => ({ key: s.key, label: t(s.labelKey) }))} />}
      </div>
      {trips ? (
        <ItineraryList chipsEmpty={chipsEmpty} countryEmpty={countryEmpty} itinCountry={country} itinCountryRows={ofCountry || []}
          itinDays={days} itinPace={pace} itinRows={itinRows} itinScale={scale} itinTop={top || []} failed={topFailed || ccFailed}
          onRetry={() => { topRetry(); ccRetry(); }} q={words} sentinelRef={end} setItinDays={setDays} setItinPace={setPace}
          setItinScale={setScale} setPageItin={onOpenItin} setQuery={setQuery} t={t} visible={visible} />
      ) : (
        <CityWalkList rows={walks} visible={visible} sentinelRef={end} countries={country ? null : walkCountries} onCountry={setCountry}
          failed={walksFailed} onRetry={() => { walkIndexRetry(); walksRetry(); }} onOpen={onOpenWalk} countryName={countryName} t={t}
          empty={words
            ? chipsEmpty('places.noneFilters', () => setQuery(''), 'empty.clearSearch')
            : <EmptyResult line={t('places.cityWalksEmpty', { country: countryName(country) })} action={{ label: t('cov.showAll'), onClick: () => setCountry('') }} />} />
      )}
      <CreditFold t={t} licenceKeys={['trip.credit']} />
    </>
  );
}
