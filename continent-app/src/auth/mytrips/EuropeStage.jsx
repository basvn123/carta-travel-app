import React, { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { haptic } from '../../lib/haptics.js';
import { EuropeMap } from './atlas/AtlasPlate.jsx';
import { plateColours } from './atlas/plateData.js';
import { fillStep, stampTilt } from './atlas/pastBeside.js';
import { landShare, NAME_OF } from './atlas/plateData.js';
import { REGIONS } from '../../lib/myTrips.js';
import { activeLocale } from '../../lib/localeState.js';
import { countryName } from '../../lib/countryName.js';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { ChevronRightIcon } from '../../components/Icons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';

// Below 1024 px Your Europe's record is one summary row and the map opens in
// a sheet (owner 2026-12-10, head comp v1 B); from 1024 px the map keeps its
// own pane beside the trips.
const WIDE = '(min-width: 1024px)';
function useWide() {
  const read = () => { try { return window.matchMedia(WIDE).matches; } catch { return true; } };
  const [on, setOn] = useState(read);
  useEffect(() => {
    let mq;
    try { mq = window.matchMedia(WIDE); } catch { return undefined; }
    const change = () => setOn(mq.matches);
    change();
    mq.addEventListener('change', change);
    return () => mq.removeEventListener('change', change);
  }, []);
  return on;
}

// The comp's frame of europe_map.json (`comp/e/e1.js` VB0): all of the
// catalogue with sea to the east, where the ring stands.
// K1 (the Fable judge of My trips, fix 6): the frame is a step wider than the
// comp's (1130 by 995), so the ring stands east of Finland on clear ground
// and no country cuts it.
// The owner's note 8 on checkpoint F ("the map feels cut off"): the frame
// starts above Norway's north cape, so Europe shows to its natural extent.
// Owner 2026-12-09: with the ring gone the frame ends just east of Cyprus,
// the catalogue's easternmost country, so no empty sea shows.
const VB = [-20, 10, 1035, 1100];
// The land around Europe (Russia, Africa, Turkey) fades out before the
// plate's edges: no straight cut at the east and the bottom (note 8).
// Owner 2026-12-09: the ring of countries left the map (half hidden behind
// the sheet, it said little); the count stands above the map as a counter.
const SOFT = { inset: 56, blur: 28 };
const FILL_KEY = 'mt-eu-filled';
const EMPTY = new Set();
const NO_LAYER = {};

/**
 * The countries counter (owner approved 2026-12-09, comp "landen en
 * landblad"): the count large with the catalogue's total, the countries new
 * in the latest year as a chip, one strip with a part per catalogue country
 * (lit in the tone of the year you were last there, as on the map), the
 * share of Europe's land and how many are left, and the nearest region one
 * or two countries from complete. The whole counter opens the countries list.
 */
function Counter({ geo, L, been, total, year, n, onList, listRef }) {
  const { t } = useI18n();
  const ramp = L.ramp || {};
  const last = L.lastYear || {};
  const years = L.years || [];
  // New in the latest year: countries whose first trip falls in it.
  const latest = years.length ? years[years.length - 1] : null;
  const fresh = latest == null ? 0 : Object.entries(L.visits || {})
    .filter(([cc, ys]) => been.has(cc) && Math.min(...ys) === latest).length;
  // The lit parts, oldest year first, the hand marks last.
  const lit = [...been].sort((a, b) => (last[a] ?? 9999) - (last[b] ?? 9999));
  const share = Math.round(landShare(geo, been));
  let pct = `${share}%`;
  try { pct = new Intl.NumberFormat(activeLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(share / 100); } catch { /* the plain figure */ }
  // The nearest region to complete: one you have started, fewest left.
  const goal = REGIONS
    .map((r) => ({ r, left: r.cc.filter((c) => !been.has(c)), on: r.cc.some((c) => been.has(c)) }))
    .filter((g) => g.on && g.left.length > 0 && g.left.length <= 2)
    .sort((a, b) => a.left.length - b.left.length)[0];
  const names = goal ? goal.left.map((c) => countryName(c, NAME_OF[c] || c)).join(', ') : '';
  return (
    <Pressable ref={listRef} className="mte-cnt" data-mte="countries-list" haptic="tick" onClick={onList}>
      <span className="mte-cnt-top">
        <span className="mte-cnt-big"><b>{n}</b><span>{t('mte.ofCountries', { n: total })}</span></span>
        {year == null && fresh > 0 && <span className="mte-cnt-new">{t('mte.newIn', { n: fresh, year: latest })}</span>}
      </span>
      <span className="mte-cnt-strip" aria-hidden="true" style={{ '--n': total }}>
        {Array.from({ length: total }, (_, i) => {
          const cc = lit[i];
          if (!cc) return <i key={i} />;
          const y = last[cc];
          const tone = y == null ? 'is-hand' : `is-r${ramp[y] ?? 0}`;
          const off = year != null && y !== year;
          return <i key={i} className={`${tone}${off ? ' is-off' : ''}`} style={{ '--i': i }} />;
        })}
      </span>
      <span className="mte-cnt-sub">
        <span><b>{pct}</b> {t('mt.ofEuropeLand')}</span>
        {total > been.size && <span>{t('mte.toGo', { n: total - been.size })}</span>}
      </span>
      {goal && (
        <span className="mte-cnt-goal">
          <CountryFlag country={goal.left[0]} size={18} />
          <span>{t(goal.left.length === 1 ? 'mte.goal1' : 'mte.goalN', { n: goal.left.length, region: t(`mt.region.${goal.r.key}`) })} <b>{names}</b></span>
        </span>
      )}
      <span className="sr-only">{t('mt.countriesList')}</span>
    </Pressable>
  );
}

// A stamp is centred on its place but kept whole inside the stage (Lagos sits on the west edge).
const at = (x, y) => ({
  left: `clamp(calc(var(--mt-stamp-w) / 2 + 4px), ${(((x - VB[0]) / VB[2]) * 100).toFixed(2)}%, calc(100% - var(--mt-stamp-w) / 2 - 4px))`,
  top: `${(((y - VB[1]) / VB[3]) * 100).toFixed(2)}%`,
});

/**
 * Your Europe's map (K1 commit 9, `mytrips-europe.png`, decision 6a): the
 * real map of Europe, each country in the tone of the year of its first
 * visit (decision 3), a ring of the catalogue's countries with the figure
 * in it standing in the sea and cut by the land, up to three of the newest
 * past trips and the next trip as photo stamps, the years as one line, and
 * "Countries as a list" under it.
 *
 * A tap on a country does what the old map stage's tap did: with an
 * empty record it marks the country by hand; with a record it opens the
 * country's sheet (which marks and unmarks). The list is the keyboard's and
 * the small countries' way to the same sheets and marks.
 *
 *   layer     europeLayer() output: lastYear, ramp, hand, visits, years
 *   been, next, total
 *   year, onYear      the year filter (the ring and figure follow it)
 *   picked            the country whose sheet is open
 *   onCountry(iso)    a tap with a record; onToggle(iso) a tap on an empty record
 *   stamps            [{ key, img, name, x, y }] in the frame's units
 */
export const EuropeStage = forwardRef(function EuropeStage({
  geo, layer, been = EMPTY, next = EMPTY, total = 0, year = null, onYear, picked = '', onCountry, onToggle, onList,
  stamps = [], nextLine = '',
}, listRef) {
  const { t } = useI18n();
  const L = layer || NO_LAYER;
  const empty = been.size === 0;
  // Marking the first countries on an empty map: the map stays for this
  // visit, so it does not fold into the row under the first tap.
  const [marking] = useState(empty);
  const wide = useWide();
  const [open, setOpen] = useState(false);
  const sumRef = useRef(null);
  // The fill by year plays once a session, the first time the tab shows.
  const [fill] = useState(() => {
    if (empty) return false;
    try { const play = !sessionStorage.getItem(FILL_KEY); sessionStorage.setItem(FILL_KEY, '1'); return play; } catch { return false; }
  });
  const ramp = L.ramp || {};
  const fillYears = useMemo(() => [...new Set(Object.values(L.lastYear || {}))].sort((a, b) => a - b), [L]);
  const classOf = (cc) => {
    if (L.hand?.has(cc)) return 'is-hand';
    const y = L.lastYear?.[cc];
    if (y == null) return '';
    if (year != null && y !== year) return 'is-off';
    return `is-r${ramp[y] ?? 0}${fill ? ` is-f${Math.min(9, fillYears.indexOf(y))}` : ''}`;
  };
  // The ring and its figure follow the year: the countries you were last in
  // that year (owner's answer 6, as the map's colour).
  const n = year == null ? been.size : Object.values(L.lastYear || {}).filter((y) => y === year).length;
  const onPick = (cc) => {
    if (!cc) return;
    haptic('tick');
    if (empty) onToggle?.(cc);
    else onCountry?.(cc);
  };
  const years = L.years || [];
  const counter = !empty && total > 0
    ? <Counter geo={geo} L={L} been={been} total={total} year={year} n={n} onList={onList} listRef={listRef} />
    : null;
  const plate = (
    <div className={`mte-eu-stage atlas-plate${fill ? ' is-fill' : ''}`} style={{ ...plateColours(), ...(fill ? { '--fill-step': `${fillStep(fillYears.length)}ms` } : {}) }}>
      <EuropeMap
        geo={geo}
        been={been}
        next={next}
        saved={EMPTY}
        showSaved={false}
        label={t('mt.mapEurope', { n, total })}
        picked={picked}
        onPick={onPick}
        viewBox={VB.join(' ')}
        classOf={classOf}
        hatchW={9}
        dotR={11}
        className="is-tappable"
        soft={SOFT}
      />
      {geo && stamps.length > 0 && (
        <div className="mte-eu-stamps" aria-hidden="true">
          {stamps.map((s) => (
            <span key={s.key} className={`mte-eu-stamp${s.next ? ' is-next' : ''}`} style={{ ...at(s.x, s.y), '--r': `${stampTilt(s.key)}deg` }}>
              <HeroImage url={s.img} city={s.name} className="mte-eu-stamp-img" maxWidth={160} ratio={[1, 1]} sizes="54px" />
              <span className="mte-eu-stamp-n">{s.name}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
  const yearLine = years.length > 0 ? (
    <div className="mte-yline" role="group" aria-label={t('mt.yearFilter')}>
      <span className="mte-yline-trk" aria-hidden="true" />
      <Pressable className="mte-yline-y is-all" haptic="tick" aria-pressed={year == null} onClick={() => onYear?.(null)}>
        <i aria-hidden="true" />{t('mt.allYears')}
      </Pressable>
      {years.map((y) => (
        <Pressable key={y} className="mte-yline-y" haptic="tick" aria-pressed={year === y} onClick={() => onYear?.(year === y ? null : y)}>
          <i className={`is-r${ramp[y] ?? 0}`} aria-hidden="true" />{y}
        </Pressable>
      ))}
    </div>
  ) : null;

  // Phone and tablet with a record: one row (the map small, the count, how
  // far along) and the years; the row opens the whole map with its counter
  // and the region goal in a sheet (owner 2026-12-10, head comp v1 B: "I like
  // B, but just remove nog 1: Ierland" from the row).
  // Hand marks alone get the same row (owner 2026-12-11, round 2 L10: without
  // the example the big page came back); the sheet's map is still where you
  // tap them, and the year line simply stays away with no dated trip.
  // The year line lives in the sheet only, beside the map it filters (owner
  // 2026-12-10: "does this still have value?" on the page); the row always
  // counts every year, and closing the sheet drops a picked year so nothing
  // stays filtered without its control in sight.
  if (!empty && !wide && !marking) {
    const all = been.size;
    const share = total > 0 ? Math.round((100 * all) / total) : 0;
    return (
      <section className="mte-eu is-compact" data-mte="europe-stage" aria-label={t('mt.mapEurope', { n: been.size, total })}>
        <Pressable ref={sumRef} className="mte-sum" data-mte="europe-open" haptic="tick" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <span className="mte-sum-th atlas-plate" style={plateColours()} aria-hidden="true">
            <EuropeMap geo={geo} been={been} next={next} saved={EMPTY} showSaved={false} label="" viewBox={VB.join(' ')} classOf={classOf} hatchW={9} dotR={0} />
          </span>
          <span className="mte-sum-tx">
            <span className="mte-sum-big"><b>{all}</b><span>{t('mte.ofCountries', { n: total })}</span></span>
            <span className="mte-sum-bar" aria-hidden="true"><i style={{ width: `${share}%` }} /></span>
          </span>
          <ChevronRightIcon size={20} />
          <span className="sr-only">{t('mte.openMap')}</span>
        </Pressable>
        {open && (
          <SheetShell
            title={t('mte.yourEurope')}
            labelId="mte-map-title"
            width={640}
            className="mte-menu-sheet mte-mapsheet"
            onClose={() => { setOpen(false); if (year != null) onYear?.(null); sumRef.current?.focus(); }}
          >
            {counter}
            {plate}
            {yearLine}
          </SheetShell>
        )}
      </section>
    );
  }

  return (
    <section className="mte-eu" data-mte="europe-stage" aria-label={t('mt.mapEurope', { n: been.size, total })}>
      {counter}
      {plate}
      {empty && <p className="mte-eu-hint">{nextLine || t('mt.tapCountries')}</p>}
      {yearLine}
      {/* With an empty record there is no counter; the list stays the keyboard's way in. */}
      {empty && <Pressable ref={listRef} className="mte-eu-list" data-mte="countries-list" haptic="tick" onClick={onList}>{t('mt.countriesList')}</Pressable>}
    </section>
  );
});
