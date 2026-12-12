import React, { useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { Button } from '../../components/ui/index.js';
import { ExamplePill } from '../../components/ExamplePill.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { countryName } from '../../lib/countryName.js';
import { nightsPerYear, tripLogOrder, tripYear } from '../../lib/atlasFacts.js';
import { NAME_OF } from './atlas/plateData.js';
import { REGIONS } from '../../lib/myTrips.js';
import { ExampleBar, RateTrip } from './TripParts.jsx';
import { Frame2 } from './atlas/Ink.jsx';
import {
  BadgesRow, PastCard, PastYear, Sect,
} from './EuropeParts.jsx';
import { StatsRow, StatsSheet } from './StatsSheet.jsx';
import '../../styles/78-trip-kit.css';

/** One milestone as a badge label and its fact line, from lib/myTrips.europeMilestones(). */
function badgeOf(t, m, fmtMonth) {
  if (m.key === 'region') return { label: t(`mt.region.${m.region}`), sub: t('mt.msRegion', { region: t(`mt.region.${m.region}`) }), earned: true };
  if (m.key === 'next') {
    return {
      label: t(`mt.region.${m.region}`),
      sub: t('mt.msNextSub', { countries: m.cc.map((c) => countryName(c, NAME_OF[c] || c)).join(', ') }),
      earned: false,
    };
  }
  if (m.key === 'nightTrain') return { label: t('mt.badgeNightTrain'), sub: t('mt.msNightTrain'), earned: true };
  if (m.key === 'longest') {
    return { label: t('mt.badgeLongest'), sub: [t('mt.msLongest', { n: m.n }), m.title, m.when ? fmtMonth(m.when) : ''].filter(Boolean).join(', '), earned: true };
  }
  return { label: t('mt.badgeNorth'), sub: t('mt.msNorth', { city: m.city }), earned: true };
}

/**
 * Your Europe (T926; G12 Phase E, the "your atlas" reference). The map, the
 * ring of countries, the year line and Countries as a list are `stage`
 * (EuropeStage.jsx, K1 commit 9), on top of the tab in every state.
 *
 * Empty: Add a past trip and See an example. With a record, in the
 * reference's order: the past trips, by year or by grade (the one list is
 * also the trip log), the milestone badges, then the Statistics row: the
 * busiest year's stamp with the nights and the average a day, opening the
 * Statistics sheet (nights per year as stamps, what the trips cost on their
 * photos; owner 2026-12-10, comp v2 B). When you travel went on 2026-12-09.
 *
 *   trips      past trips in lib/atlasFacts' plain shape (examples only in example mode)
 *   year, onYear   the year filter, shared with the map
 *   past       [{ id, year, title, img, iso2, flags, nights, grade, vs, onOpen, open, below, menuActions, onRemove, removeLabel }]
 *   onGrade(id, n)  a grade given in place (memory.rating)
 *   onFill(id) opens the memory form for a trip without spend
 */
export function YourEurope({
  trips = [], year = null, onYear, geo, milestones = [], been = [], countries = 0, past = [],
  onGrade, onFill, onAddPast, pastForm, error, fmtMonth,
  example = false, onExample, onExampleClose, onLift = null, stage = null,
}) {
  const { t } = useI18n();
  const [per, setPer] = useState('day');
  const [askId, setAskId] = useState('');
  // The past trip whose ten taps are open in its row (G12 polish).
  const [rowRate, setRowRate] = useState('');
  // Past trips by year or by the traveller's own grade: the one list that
  // also is the trip log (owner review 2026-11-22: the log repeated the list).
  const [order, setOrder] = useState('year');
  // Statistics opens as a sheet from its row (owner 2026-12-10, comp v2 B).
  const [stats, setStats] = useState(false);
  const statsRef = useRef(null);
  const has = trips.length > 0;
  const tv = useMemo(() => (year == null ? trips : trips.filter((x) => tripYear(x) === year)), [trips, year]);
  const bars = useMemo(() => nightsPerYear(trips), [trips]);
  const log = useMemo(() => tripLogOrder(trips), [trips]);

  // Phone and tablet: one add for the tab, pinned over the dock like Friends'
  // New (owner 2026-12-10, head comp v1 B); from 1024 px the Add in Past
  // trips' head and the empty state's pill are that door.
  const pin = !example && !pastForm && onAddPast ? (
    <div className="fr-fab-wrap mte-fab-wrap">
      <Pressable className="fr-fab" data-mte="add-past-pin" haptic="tick" onClick={onAddPast}>
        <HouseIcon.plus size={20} /><span aria-hidden="true">{t('mte.addPast')}</span><span className="sr-only">{t('saved.addPastTrip')}</span>
      </Pressable>
    </div>
  ) : null;

  if (!has && !pastForm && !error) {
    return (
      <div className="mt-europe atlas-eu mte-europe is-empty">
        {stage}
        {/* K1 round 2 (L10, comp `Europa.dc.html`): under the record, the
            same "Eerdere reizen" head as with the example on, the passport
            with its stamps, the title, "+ Eerdere reis" (the pinned add is
            not shown twice) and a quiet "Bekijk een voorbeeld". */}
        <section className="eu-none" data-mte="europe-empty" aria-labelledby="eu-none-h">
          <h2 className="eu-none-h" id="eu-none-h">{t('mt.pastTrips')}</h2>
          <div className="eu-none-mid">
            <svg className="kit-pic eu-none-pic" viewBox="0 0 200 140" aria-hidden="true">
              <ellipse className="kp-shade" cx="100" cy="128" rx="74" ry="8" />
              <rect className="kp-cover" x="52" y="14" width="96" height="110" rx="10" />
              <rect className="kp-cover-edge" x="58" y="20" width="84" height="98" rx="6" />
              <circle className="kp-globe" cx="100" cy="58" r="16" />
              <path className="kp-globe" d="M84 58h32M100 42c6 6 6 26 0 32M100 42c-6 6-6 26 0 32" />
              <rect className="kp-bubble-line" x="80" y="88" width="40" height="5" rx="2.5" />
              <g transform="rotate(-12 150 46)">
                <circle className="kp-stamp is-round" cx="150" cy="46" r="22" />
                <text className="kp-stamp-tx" x="150" y="51" textAnchor="middle">{new Date().getFullYear()}</text>
              </g>
              <g transform="rotate(10 42 92)">
                <rect className="kp-stamp" x="22" y="76" width="42" height="32" rx="6" />
                <text className="kp-stamp-tx" x="43" y="97" textAnchor="middle">LIS</text>
              </g>
            </svg>
            <h3 className="eu-none-t">{t('kit.noPastYet')}</h3>
          </div>
          <div className="eu-none-acts">
            <Button variant="primary" block haptic="confirm" className="eu-none-go" iconStart={<HouseIcon.plus size={20} />}
              aria-label={t('saved.addPastTrip')} onClick={onAddPast} data-mte="add-past-empty">{t('mte.addPast')}</Button>
            {onExample && <ExamplePill className="eu-none-ex" onClick={onExample} />}
          </div>
        </section>
      </div>
    );
  }

  // Each trip with what it cost, and the past row's photo for its column.
  const rowOf = new Map(past.map((x) => [x.id, x]));
  // A past row may carry its record's id in another form (a plan's row is
  // `p<id>`): the same title and start date is the same trip.
  const rowFor = (x) => rowOf.get(x.id) || past.find((r) => r.title === x.title && r.start && r.start === x.start) || null;
  // Every year's trips go to the chart, the picked year with them: the chart
  // quiets the other years instead of dropping them (owner 2026-12-10, "when
  // I filter on one year everything breaks").
  const spent = trips.filter((x) => Number.isFinite(x.spendPP) && x.spendPP > 0 && x.nights > 0)
    .map((x) => ({ ...x, year: tripYear(x), img: rowFor(x)?.img || null, iso2: rowFor(x)?.iso2 || x.countries?.[0] || '' }));
  const missing = tv.length - spent.filter((x) => year == null || x.year === year).length;
  const ask = log.unrated.find((x) => x.id === askId) || (trips.length < 3 ? log.unrated[0] : null);
  const rate = ask ? (
    <RateTrip title={ask.title} onRate={(n) => { onGrade?.(ask.id, n); setAskId(''); }} />
  ) : null;
  // Owner 2026-12-09: the badges are one fixed set of ten wherever they show
  // (the six regions, ten countries, a night train, the longest trip, the far
  // north), earned or still ahead, so the count never changes with the data;
  // each says how it is earned, and a region or ten countries how far along.
  const beenSet = new Set(been);
  const ms = (key, region) => milestones.find((m) => m.key === key && (!region || m.region === region));
  const names = (cc) => cc.map((c) => countryName(c, NAME_OF[c] || c)).join(', ');
  const items = [
    ...REGIONS.map((r) => {
      const got = ms('region', r.key);
      const next = ms('next', r.key);
      const have = r.cc.filter((c) => beenSet.has(c)).length;
      return {
        id: `region-${r.key}`, key: 'region',
        label: t('mt.msRegion', { region: t(`mt.region.${r.key}`) }),
        sub: got ? names(r.cc) : next ? t('mt.msNext', { region: t(`mt.region.${r.key}`) }) : t('mt.badgeHowRegion', { countries: names(r.cc) }),
        earned: !!got, have, need: r.cc.length,
        // The badge's own countries, for its stamps: each filled once you were there.
        stamps: r.cc.map((c) => ({ cc: c, got: beenSet.has(c) })),
      };
    }),
    {
      id: 'ten', key: 'ten', label: t('mt.badge10'), sub: countries >= 10 ? '' : t('mt.badgeHowTen'), earned: countries >= 10, have: Math.min(countries, 10), need: 10,
      // Your countries as stamps, then an empty, numbered stamp for each one still to come.
      stamps: [...[...beenSet].slice(0, 10).map((c) => ({ cc: c, got: true })), ...Array.from({ length: Math.max(0, 10 - beenSet.size) }, (_, i) => ({ n: beenSet.size + i + 1, got: false }))],
    },
    ms('nightTrain') ? { id: 'train', key: 'nightTrain', ...badgeOf(t, ms('nightTrain'), fmtMonth) } : { id: 'train', key: 'nightTrain', label: t('mt.badgeNightTrain'), sub: t('mt.badgeHowTrain'), earned: false },
    ms('longest') ? { id: 'longest', key: 'longest', ...badgeOf(t, ms('longest'), fmtMonth) } : { id: 'longest', key: 'longest', label: t('mt.badgeLongest'), sub: t('mt.badgeHowLongest'), earned: false },
    ms('north') ? { id: 'north', key: 'north', ...badgeOf(t, ms('north'), fmtMonth) } : { id: 'north', key: 'north', label: t('mt.badgeNorth'), sub: t('mt.badgeHowNorth'), earned: false },
  ];
  // The best trip's badge takes the umber fill; ties share it.
  const bestGrade = past.reduce((m, x) => (x.grade != null && x.grade > m ? x.grade : m), -1);
  const inYear = past.filter((x) => year == null || x.year === year);
  const years = [...new Set(inYear.map((x) => x.year))].sort((a, b) => b - a);
  const graded = inYear.some((x) => x.grade != null);
  const byGrade = order === 'grade' && graded;
  const row = (x, withYear = false) => (
    <div role="listitem" className="mte-lcards-li" key={x.id}>
      <PastCard
        x={x}
        top={x.grade != null && x.grade === bestGrade}
        withYear={withYear}
        rateOpen={rowRate === x.id}
        onRateOpen={() => setRowRate((v) => (v === x.id ? '' : x.id))}
        onRate={onGrade ? (n) => { onGrade(x.id, n); setRowRate(''); } : undefined}
        onLift={onLift}
        geo={geo}
        trip={trips.find((tr) => tr.id === x.id) || null}
      />
    </div>
  );
  // By grade: the best first, a tie by the newest; trips without a grade last.
  const ranked = byGrade ? [...inYear].sort((p, q) => ((q.grade ?? -1) - (p.grade ?? -1)) || (q.year - p.year)) : [];
  // K1 checkpoint E: By year or By grade as a small switch under the head.
  const sortSeg = graded && inYear.length > 1 ? (
    <Frame2 className="mte-sort" label={t('mt.pastSort')} options={[['year', t('mt.pastByYear')], ['grade', t('mt.pastByGrade')]]} value={byGrade ? 'grade' : 'year'} onChange={setOrder} />
  ) : null;
  const pastSect = (
    <Sect
      id="mt-past-h"
      full
      className="mte-past"
      title={t('mt.pastTrips')}
      // Owner 2026-12-09 (comp round 8, A): the title shows with Add at its
      // right, like a head with its action; By year or By grade under it.
      action={!example && !pastForm ? (
        <Pressable className="mte-add" data-mte="add-past" haptic="tick" onClick={onAddPast}>
          <HouseIcon.plus size={16} /><span aria-hidden="true">{t('mt.pastAdd')}</span><span className="sr-only">{t('saved.addPastTrip')}</span>
        </Pressable>
      ) : null}
    >
      {sortSeg && <div className="mte-past-tools">{sortSeg}</div>}
      {pastForm}
      {error && <p className="mt-error" role="alert">{error}</p>}
      {rate}
      {byGrade ? (
        <div className="mte-lcards is-ranked" role="list">{ranked.map((x) => row(x, true))}</div>
      ) : years.map((y) => (
        // K1: each year a row of photo slivers, the newest trip open wide.
        <PastYear
          key={y}
          year={y}
          rows={inYear.filter((x) => x.year === y)}
          rateId={rowRate}
          onRateOpen={(id) => setRowRate((v) => (v === id ? '' : id))}
          onRate={onGrade ? (n) => { onGrade(rowRate, n); setRowRate(''); } : undefined}
          onLift={onLift}
          geo={geo}
          trips={trips}
          bestGrade={bestGrade}
        />
      ))}
    </Sect>
  );
  // Owner 2026-12-09: with no trip's spending known there is no cost part;
  // what a trip cost is filled in on that trip. The row still shows the nights.
  const fill = () => { setStats(false); onFill?.(tv.find((x) => !(x.spendPP > 0))?.id); };
  // K1 checkpoint E (`mytrips-europe.png`): the map, then the past trips, the
  // Badges row and the Statistics row. From 1024 px the past trips and rows
  // sit in the left pane beside the map.
  return (
    <div className="mt-europe atlas-eu mte-europe">
      {example && <ExampleBar onClose={onExampleClose} />}
      {stage}
      <div className="mte-eu-main" data-mte="europe-main">
        {pastSect}
        <div className="mte-doors">
          {/* Owner 2026-12-09: the year card row went ("not convinced yet"); the studio code stays for later. */}
          <BadgesRow items={items} />
          {bars.length > 0 && <StatsRow bars={bars} year={year} spent={spent} onOpen={() => setStats(true)} btnRef={statsRef} />}
        </div>
      </div>
      {stats && (
        <StatsSheet
          bars={bars}
          year={year}
          onYear={onYear}
          spent={spent}
          per={per}
          onPer={setPer}
          missing={example ? 0 : missing}
          onFill={fill}
          fmtMonth={fmtMonth}
          onClose={() => { setStats(false); statsRef.current?.focus(); }}
        />
      )}
      {pin}
    </div>
  );
}
