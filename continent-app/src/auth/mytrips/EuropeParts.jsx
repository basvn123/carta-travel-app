import React, { useEffect, useRef, useState } from 'react';
import { stampTilt } from './atlas/pastBeside.js';
import { MiniRoute } from './atlas/MiniRoute.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import {
  CalendarIcon, ChevronRightIcon, GlobeIcon, MountainIcon, PencilIcon, ShareIcon, TrainIcon,
} from '../../components/Icons.jsx';
import { formatMoney } from '../../lib/money.js';
import { RateTrip } from './TripParts.jsx';
import { activeLocale } from '../../lib/localeState.js';
import { EuropeMap } from './atlas/AtlasPlate.jsx';
import { leadYear, travelSeason } from '../../lib/atlasFacts.js';
import { CardMenu } from './parts.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { YearCard } from './YearStudio.jsx';
import { SectHead, Frame2, MoveInk, GradeCells, GradeEmpty, Silhouette } from './atlas/Ink.jsx';
import { Button } from '../../components/ui/index.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';

/**
 * The parts of Your Europe with a record (G12 Phase E), drawn as the
 * approved reference: the year bars, the months, what the trips cost, the
 * four extremes, the trip log, the milestone badges, the year card preview
 * and the past trips. Charts are SVG at the column's real width (measured),
 * so text never scales; every colour comes from tokens in 72-atlas.css.
 * K1 round 2 redrew the two charts as paper cards in HTML and SVG at a
 * fixed size (73-mytrips-reel.css).
 */

const nf = (n, d = 0) => Number(n).toLocaleString(activeLocale(), { minimumFractionDigits: d, maximumFractionDigits: d });

export function Sect({ title, count = null, action = null, full = false, children, id, className = '' }) {
  return (
    <section className={`atlas-sect${full ? ' is-full' : ''}${className ? ` ${className}` : ''}`} aria-labelledby={id}>
      <SectHead id={id} title={title} count={count} action={action} />
      {children}
    </section>
  );
}

/**
 * Nights per year (K1 round 2, owner approved 2026-11-28): a paper card with
 * the lead year's figure big (the picked year, else the latest full year),
 * the change on the year before when both exist, labelled bars and a dashed
 * average. Each bar is a button: a tap filters the map and the charts as the
 * year tap always did, a second tap clears it.
 */
export function YearBars({ data, year, onYear }) {
  const { t } = useI18n();
  const lead = leadYear(data, year);
  const at = data.find((d) => d.year === lead);
  const prev = data.find((d) => d.year === lead - 1);
  const max = Math.max(1, ...data.map((d) => d.nights));
  const diff = at && prev ? at.nights - prev.nights : 0;
  const most = data.length > 1 && at && at.nights === max;
  const avg = data.length > 1 ? data.reduce((s, d) => s + d.nights, 0) / data.length : null;
  const px = (v) => Math.max(4, Math.round((v / max) * BAR_MAX));
  const cols = { gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))` };
  const chip = diff !== 0 ? (
    <span className="mt-chart-chip">{t(diff > 0 ? 'mt.deltaUp' : 'mt.deltaDown', { n: Math.abs(diff), year: prev.year })}</span>
  ) : null;
  const all = year != null ? <Pressable className="atlas-lnk" onClick={() => onYear?.(null)}>{t('mt.allYears')}</Pressable> : null;
  return (
    <Sect id="mt-npy-h" className="mt-chart" title={t('mt.nightsPerYear')} action={chip || all ? <>{chip}{all}</> : null}>
      {at && (
        <p className="mt-chart-big">
          <b>{at.nights}</b>
          <small>{t('mt.nightsInYear', { year: at.year })}{most ? `, ${t('mt.yourMost')}` : ''}</small>
        </p>
      )}
      <div className="mt-ybars" style={cols} role="group" aria-label={t('mt.nightsPerYear')}>
        {avg != null && (
          <span className="mt-ybars-avg" style={{ bottom: `${px(avg)}px` }} aria-hidden="true">
            <span>{t('mt.avgN', { n: Math.round(avg) })}</span>
          </span>
        )}
        {data.map((d) => (
          <Pressable
            key={d.year}
            className={`mt-ybar${d.year === lead ? ' is-lead' : ''}`}
            aria-pressed={year === d.year}
            aria-label={t('mt.yearBarAria', { year: d.year, n: d.nights })}
            onClick={() => onYear?.(year === d.year ? null : d.year)}
          >
            <em>{d.nights}</em>
            <i style={{ height: `${px(d.nights)}px` }} />
          </Pressable>
        ))}
      </div>
      {/* The years under the bars; each bar's name already says its year. */}
      <div className="mt-ylab" style={cols} aria-hidden="true">
        {data.map((d) => <span key={d.year} className={d.year === lead ? 'is-lead' : ''}>{d.year}</span>)}
      </div>
    </Sect>
  );
}

const BAR_MAX = 86;
const CLOCK = { c: 75, r0: 36, r1: 66 };

/** One month's wedge on the clock, January at the top, clockwise. */
function wedge(i, v, max) {
  const { c, r0, r1 } = CLOCK;
  const a0 = ((i * 30 - 90 + 2) * Math.PI) / 180;
  const a1 = (((i + 1) * 30 - 90 - 2) * Math.PI) / 180;
  const r = r0 + (r1 - r0) * (v ? v / max : 0.08);
  const P = (a, rr) => `${(c + rr * Math.cos(a)).toFixed(1)} ${(c + rr * Math.sin(a)).toFixed(1)}`;
  return `M${P(a0, r0)} L${P(a0, r)} A${r} ${r} 0 0 1 ${P(a1, r)} L${P(a1, r0)} A${r0} ${r0} 0 0 0 ${P(a0, r0)}Z`;
}

/**
 * When you travel (K1 round 2): a month clock of trips by the month they
 * started, the top month in terracotta, empty months a pale sliver; beside
 * it up to three facts the record holds: the top month, the months never
 * travelled (left out when there are none) and the furthest north. A season
 * chip only when the trips cluster there (lib/atlasFacts.travelSeason).
 */
export function MonthsChart({ months, ex = null }) {
  const { t } = useI18n();
  const loc = activeLocale();
  const fmt = (style) => new Intl.DateTimeFormat(loc, { month: style, timeZone: 'UTC' });
  const [narrow, short, long] = [fmt('narrow'), fmt('short'), fmt('long')];
  const m = (f, i) => f.format(Date.UTC(2020, i, 1)).replace(/\.$/, '');
  const total = months.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const max = Math.max(...months);
  const top = months.indexOf(max);
  const trips = (n) => t(n === 1 ? 'mt.trips1' : 'mt.tripsN', { n });
  const never = months.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  let neverText = '';
  if (never.length) {
    const names = never.map((i) => m(never.length > 3 ? short : long, i));
    try { neverText = new Intl.ListFormat(loc, { type: 'conjunction' }).format(names); } catch { neverText = names.join(', '); }
  }
  const season = travelSeason(months);
  const list = months.map((v, i) => `${m(long, i)} ${v}`).join(', ');
  const { c, r1 } = CLOCK;
  return (
    <Sect id="mt-months-h" className="mt-chart" title={t('mt.whenYouTravel')} action={season ? <span className="mt-chart-chip">{t(`ask.q.season.${season}`)}</span> : null}>
      <div className="mt-clock-wrap">
        <svg className="mt-clock" viewBox="-12 -12 174 174" role="img" aria-label={t('mt.clockAria', { month: m(long, top), list })}>
          {months.map((v, i) => (
            <path key={i} className={i === top ? 'is-top' : v ? 'is-on' : 'is-zero'} d={wedge(i, v, max)} />
          ))}
          {months.map((_, i) => {
            const a = ((i * 30 - 75) * Math.PI) / 180;
            return <text key={i} x={(c + (r1 + 10) * Math.cos(a)).toFixed(1)} y={(c + (r1 + 10) * Math.sin(a) + 4).toFixed(1)} textAnchor="middle">{m(narrow, i)}</text>;
          })}
          <text className="is-c1" x={c} y={c + 3} textAnchor="middle">{m(short, top)}</text>
          <text className="is-c2" x={c} y={c + 18} textAnchor="middle">{trips(max)}</text>
        </svg>
        <div className="mt-clock-facts">
          <div><b>{m(long, top)}</b><span>{t('mt.yourMonth')}, {trips(max)}</span></div>
          {neverText && <div><b>{neverText}</b><span>{t('mt.neverAway')}</span></div>}
          {ex?.n && <div><b>{t('mt.badgeNorth')}</b><span>{ex.n.city}, {t('mt.degN', { n: nf(Math.abs(ex.n.lat), 1) })}</span></div>}
        </div>
      </div>
    </Sect>
  );
}

/**
 * Wat je reizen kostten: what the traveller logged per person, a day or a
 * trip. Only the logged figure is drawn: the memory's spend holds every
 * category (flights too) while Viantra's estimate is a bed and a day, so a
 * tick beside it would not be like for like (build spec, honest numbers).
 */
export function CostChart({ trips, per, onPer, missing = 0, onFill }) {
  const { t } = useI18n();
  const rows = trips.map((x) => ({ x, v: per === 'day' ? x.spendPP / Math.max(1, x.nights) : x.spendPP }));
  const max = Math.max(1, ...rows.map((r) => r.v));
  const avg = rows.length ? rows.reduce((s, r) => s + r.v, 0) / rows.length : null;
  const seg = (
    <Frame2 label={t('mt.costTitle')} options={[['day', t('mt.costPerDay')], ['trip', t('mt.costPerTrip')]]} value={per} onChange={onPer} />
  );
  return (
    <Sect id="mt-cost-h" full title={t('mt.costTitle')} action={rows.length ? seg : null}>
      {!rows.length ? (
        <Pressable className="atlas-softbtn" onClick={onFill}>{t('mt.costFill')}</Pressable>
      ) : (
        <>
          <div className="atlas-costkey">
            <span>{t('mt.costKey')}</span>
            {avg != null && <b><i aria-hidden="true" />{t('mt.costAvg', { price: formatMoney(avg) })}</b>}
          </div>
          <ul className="atlas-cost">
            {rows.map((r) => (
              <li key={r.x.id} className="atlas-crow">
                <span className="atlas-cname">{r.x.title} <small>{r.x.year}</small></span>
                <span className="atlas-cval">{formatMoney(r.v)}</span>
                <span className="atlas-ctrack" aria-hidden="true">
                  <span className="atlas-cbar" style={{ width: `${((r.v / max) * 100).toFixed(1)}%` }} />
                  {avg != null && <i className="atlas-cavg" style={{ left: `${((avg / max) * 100).toFixed(1)}%` }} />}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {missing > 0 && rows.length > 0 && (
        <Pressable className="atlas-lnk is-start" onClick={onFill}>{t(missing === 1 ? 'mt.costMissing1' : 'mt.costMissingN', { n: missing })}</Pressable>
      )}
    </Sect>
  );
}

/** Je uitersten: the furthest north, south, east and west stop, with degrees. */
export function Extremes({ ex }) {
  const { t } = useI18n();
  const cells = [
    ['n', 'N', ex.n, t('mt.degN', { n: nf(Math.abs(ex.n.lat), 1) })],
    ['e', t('mt.compassE'), ex.e, t(ex.e.lon < 0 ? 'mt.degW' : 'mt.degE', { n: nf(Math.abs(ex.e.lon), 1) })],
    ['s', t('mt.compassS'), ex.s, t(ex.s.lat < 0 ? 'mt.degS' : 'mt.degN', { n: nf(Math.abs(ex.s.lat), 1) })],
    ['w', t('mt.compassW'), ex.w, t(ex.w.lon < 0 ? 'mt.degW' : 'mt.degE', { n: nf(Math.abs(ex.w.lon), 1) })],
  ];
  return (
    <Sect id="mt-ext-h" title={t('mt.extremes')}>
      <div className="atlas-extremes">
        {/* G16 (owner 2026-11-23): the house style bans a compass rose, so
            the four extremes are ruled rows, N, E, S, W, each a framed
            letter tile, the place and its degrees. */}
        {cells.map(([k, letter, s, deg]) => (
          <div className={`atlas-ext is-${k}`} key={k}>
            <b><i aria-hidden="true">{letter}</i>{s.city}</b>
            <span>{deg}</span>
          </div>
        ))}
      </div>
    </Sect>
  );
}

/** The traveller's own grade (owner review): "8" and a small "/10" on one
 *  baseline, a blaze-style meter under it painted to the grade; the best
 *  trip's number in umber 700 and its meter in umber 800. No pill, so it
 *  reads as Viantra's mark and not a stock badge. */
export function GradeBadge({ n, top = false, stamp = '' }) {
  const { t } = useI18n();
  // In a past row the grade is an ink stamp (G12 atlas): a stable tilt from the trip's id, a 10 filled.
  if (stamp) {
    return (
      <span className={`atlas-gstamp${n >= 10 ? ' is-ten' : ''}`} role="img" aria-label={t('mt.gradeAria', { n })}
        style={{ '--tilt': `${stampTilt(stamp)}deg` }}>
        <b aria-hidden="true">{n}</b>
      </span>
    );
  }
  return (
    <span className={`atlas-grade${top ? ' is-top' : ''}`} role="img" aria-label={t('mt.gradeAria', { n })}>
      <span className="atlas-grade-n" aria-hidden="true"><b>{n}</b><small>/10</small></span>
      <span className="atlas-grade-m" aria-hidden="true"><i style={{ width: top ? '100%' : `${Math.max(0, Math.min(10, n)) * 10}%` }} /></span>
    </span>
  );
}

const BADGE_ICON = { region: GlobeIcon, next: GlobeIcon, nightTrain: TrainIcon, longest: CalendarIcon, north: MountainIcon, ten: GlobeIcon };

/** Mijlpalen as round badges: earned in umber, the ones still ahead outlined.
 *  A tap shows the badge's fact line under the row. */
export function Badges({ items }) {
  const { t } = useI18n();
  const [open, setOpen] = useState('');
  const picked = items.find((b) => b.id === open);
  return (
    <Sect id="mt-badges-h" full title={t('mt.milestones')} count={t('mt.nOf', { n: items.filter((b) => b.earned).length, total: items.length })}>
      <div className="atlas-badges">
        {items.map((b) => {
          const Icon = BADGE_ICON[b.key] || GlobeIcon;
          return (
            <Pressable
              key={b.id}
              className={`atlas-badge${b.earned ? '' : ' is-locked'}`}
              // An earned stamp sits at a fixed tilt from its id, like ink pressed by hand.
              style={b.earned ? { '--tilt': `${stampTilt(b.id)}deg` } : undefined}
              aria-label={b.earned ? b.label : t('mt.badgeNotYet', { name: b.label })}
              aria-pressed={open === b.id}
              onClick={() => setOpen(open === b.id ? '' : b.id)}
            >
              <i aria-hidden="true"><Icon size={24} /></i><span className="atlas-badge-l">{b.label}</span>
            </Pressable>
          );
        })}
      </div>
      {picked?.sub && <p className="atlas-badge-sub" role="status">{picked.sub}</p>}
    </Sect>
  );
}

/** Jouw jaarkaart: the studio's card as a live preview, Aanpassen and Delen.
 *  The example card offers Download only (it is not the traveller's year). */
export function YearCardSection({ model, geo, onEdit, onShare, busy = false, example = '' }) {
  const { t } = useI18n();
  return (
    <Sect id="mt-yc-h" full title={t('mt.yearCard')}>
      <div className="atlas-yc-wrap">
        {/* The preview is a mouse and touch shortcut to Aanpassen, which is the named control beside it;
            hidden from the keyboard and screen readers so the card's many words never have to fit a name. */}
        <Pressable className="atlas-ycbtn" tabIndex={-1} aria-hidden="true" onClick={onEdit}>
          <YearCard model={model} geo={geo} width={210} example={example} />
        </Pressable>
        <div className="atlas-yc-acts">
          <Pressable className="atlas-btn is-soft" onClick={onEdit}><PencilIcon size={16} />{t('mt.adjust')}</Pressable>
          <Pressable className="atlas-btn is-primary" onClick={onShare} aria-busy={busy}>
            {example ? t('mt.download') : <><ShareIcon size={16} />{t('mt.share')}</>}
          </Pressable>
        </div>
      </div>
    </Sect>
  );
}

/** One past trip as the Saved photo card (decision 0016): the photo (or its
 *  route on the plate) with the menu as a paper disc, the name, the flags and
 *  "{n} nachten, {month}", the grade as ten cells (the best trip in umber
 *  800), or dashed empty cells and "Geef een cijfer", which opens the ten taps
 *  across the grid under the card. A tap opens its memory there, with the
 *  move against Viantra's estimate in ink above it. */
export function PastRow({ x, top = false, withYear = false, rating = false, onRateOpen, onRate, onLift = null, geo = null, trip = null }) {
  const { t } = useI18n();
  const month = monthShort(x.start);
  const meta = [
    x.nights > 0 ? t(x.nights === 1 ? 'saved.nights1' : 'saved.nightsN', { n: x.nights }) : '',
    // Ranked by grade the year headings are gone, so the card says its year.
    withYear && x.year ? [month, x.year].filter(Boolean).join(' ') : month,
  ].filter(Boolean).join(', ');
  const moved = x.vs != null && Math.round(x.vs) !== 0;
  return (
    <>
      <div
        className={`mt-pcard is-past${x.open ? ' is-open' : ''}`}
        // G12 atlas: pointing at a past trip lifts its route on the map.
        onMouseEnter={onLift ? () => onLift(x.id) : undefined}
        onMouseLeave={onLift ? () => onLift('') : undefined}
        onFocus={onLift ? () => onLift(x.id) : undefined}
        onBlur={onLift ? () => onLift('') : undefined}
      >
        <span className="mt-pcard-ph">
          <span className="mt-pcard-img" onClick={x.onOpen} aria-hidden="true">
            {!x.img && geo && trip?.stops?.length ? <MiniRoute geo={geo} trip={trip} /> : (
              <HeroImage url={x.img} city={x.title} iso2={x.iso2} className="mt-pcard-imgel" maxWidth={480} ratio={[4, 3]} sizes="(min-width: 768px) 240px, 50vw" />
            )}
          </span>
          {(x.menuActions?.length > 0 || x.onRemove) && (
            <CardMenu actions={x.menuActions || []} onRemove={x.onRemove} removeLabel={x.removeLabel} />
          )}
        </span>
        <Pressable className="mt-pcard-name is-past" onClick={x.onOpen} aria-expanded={x.open}><span>{x.title}</span></Pressable>
        <span className="mt-pcard-pm">
          {(x.flags || []).map((c) => <CountryFlag key={c} country={c} size={14} />)}
          <span>{meta}</span>
        </span>
        {x.grade != null ? <GradeCells n={x.grade} top={top} label={t('mt.gradeAria', { n: x.grade })} /> : onRate ? (
          <GradeEmpty>
            <Pressable className="ink-give" aria-expanded={rating} onClick={onRateOpen}>{t('mt.giveGrade')}</Pressable>
          </GradeEmpty>
        ) : null}
      </div>
      {rating && x.grade == null && onRate && (
        <div className="mt-pgrid-open atlas-ratebox"><RateTrip title={x.title} onRate={onRate} /></div>
      )}
      {/* Open, the trip shows its move against Viantra's estimate above its memory
          (on the card it repeated on almost every trip). */}
      {(x.below || (x.open && moved)) && (
        <div className="mt-pgrid-open">
          {x.open && moved && (
            <MoveInk delta={x.vs} className="mt-past-est">{t(x.vs < 0 ? 'mt.vsUnder' : 'mt.vsOver', { price: formatMoney(Math.abs(x.vs)) })}</MoveInk>
          )}
          {x.below}
        </div>
      )}
    </>
  );
}

/**
 * One year of past trips as photo slivers (K1, the approved comp after
 * zeepalm's month accordion): one trip open wide with its name, nights,
 * month and grade (or Give a grade) on the photo; the others thin, the name
 * written up the photo. A tap on a thin sliver opens it wide; the open one's
 * name and photo open its memory, as the card did. The rate taps, the move
 * against Viantra's estimate and each trip's memory and panels follow under
 * the row. The newest trip of the year starts open.
 */
export function PastYear({
  year, rows, rateId = '', onRateOpen, onRate, onLift = null, geo = null, trips = [], bestGrade = -1,
}) {
  const { t } = useI18n();
  const newest = rows.reduce((a, b) => (String(b.start || '') > String(a.start || '') ? b : a), rows[0]);
  const [pick, setPick] = useState('');
  const wide = rows.find((x) => x.id === pick) || rows.find((x) => x.open) || newest;
  const nameRef = useRef(null);
  const moved = useRef(false);
  useEffect(() => { if (moved.current) { moved.current = false; nameRef.current?.focus(); } }, [pick]);
  const nights = rows.reduce((n, x) => n + (x.nights > 0 ? x.nights : 0), 0);
  const lift = (x) => (onLift ? {
    onMouseEnter: () => onLift(x.id), onMouseLeave: () => onLift(''), onFocus: () => onLift(x.id), onBlur: () => onLift(''),
  } : {});
  const photo = (x) => {
    const trip = trips.find((tr) => tr.id === x.id);
    return !x.img && geo && trip?.stops?.length ? <MiniRoute geo={geo} trip={trip} /> : (
      <HeroImage url={x.img} city={x.title} iso2={x.iso2} className="mt-sliv-imgel" maxWidth={640} ratio={[3, 4]} sizes="(min-width: 768px) 320px, 70vw" />
    );
  };
  const rating = rateId === wide.id && wide.grade == null && onRate;
  const wideMoved = wide.open && wide.vs != null && Math.round(wide.vs) !== 0;
  return (
    <div className="atlas-pyear mt-pyear">
      <h4 className="atlas-pyear-h">
        {year}
        <span>{[t(rows.length === 1 ? 'mt.trips1' : 'mt.tripsN', { n: rows.length }), nights > 0 ? t(nights === 1 ? 'saved.nights1' : 'saved.nightsN', { n: nights }) : ''].filter(Boolean).join(', ')}</span>
      </h4>
      <div className="mt-sliv">
        {rows.map((x) => {
          const month = monthShort(x.start);
          if (x.id !== wide.id) {
            const words = [x.title, month].filter(Boolean).join(', ');
            return (
              <Pressable key={x.id} className="mt-sliv-s" aria-label={words} onClick={() => { moved.current = true; setPick(x.id); }} {...lift(x)}>
                <span className="mt-sliv-img" aria-hidden="true">{photo(x)}</span>
                <span className="mt-sliv-v" aria-hidden="true">{words}</span>
              </Pressable>
            );
          }
          const meta = [x.nights > 0 ? t(x.nights === 1 ? 'saved.nights1' : 'saved.nightsN', { n: x.nights }) : '', month].filter(Boolean).join(', ');
          return (
            <div key={x.id} className={`mt-sliv-s is-open${x.open ? ' is-memory' : ''}`} {...lift(x)}>
              <span className="mt-sliv-img" onClick={x.onOpen} aria-hidden="true">{photo(x)}</span>
              {(x.menuActions?.length > 0 || x.onRemove) && (
                <CardMenu actions={x.menuActions || []} onRemove={x.onRemove} removeLabel={x.removeLabel} />
              )}
              <span className="mt-sliv-info">
                <Pressable ref={nameRef} className="mt-sliv-name" onClick={x.onOpen} aria-expanded={x.open}><span>{x.title}</span></Pressable>
                <span className="mt-sliv-meta">
                  {(x.flags || []).map((c) => <CountryFlag key={c} country={c} size={14} />)}
                  <span>{meta}</span>
                </span>
                {x.grade != null ? (
                  <GradeCells n={x.grade} top={x.grade === bestGrade} label={t('mt.gradeAria', { n: x.grade })} />
                ) : onRate ? (
                  <GradeEmpty>
                    <Pressable className="ink-give" aria-expanded={rating} onClick={() => onRateOpen?.(wide.id)}>{t('mt.giveGrade')}</Pressable>
                  </GradeEmpty>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
      {rating && <div className="mt-pgrid-open atlas-ratebox"><RateTrip title={wide.title} onRate={onRate} /></div>}
      {wideMoved && (
        <div className="mt-pgrid-open">
          <MoveInk delta={wide.vs} className="mt-past-est">{t(wide.vs < 0 ? 'mt.vsUnder' : 'mt.vsOver', { price: formatMoney(Math.abs(wide.vs)) })}</MoveInk>
        </div>
      )}
      {rows.map((x) => (x.below ? <div key={`b-${x.id}`} className="mt-pgrid-open">{x.below}</div> : null))}
    </div>
  );
}

/** "sep": a trip's start month, short, in the traveller's language. */
const monthShort = (iso) => {
  if (!iso) return '';
  try { return new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString(activeLocale(), { month: 'short', timeZone: 'UTC' }).replace(/\.$/, ''); } catch { return ''; }
};

/**
 * The country sheet (K1 commit 9, `mytrips-country.png`; a tap on a country
 * on Your Europe's map, or its name in Countries as a list): the shape in
 * its year's tone, the flag, the name and the last year there; three
 * figures (trips, nights, saved places); a day as the traveller logged it
 * and as Viantra prices it now, each "Not yet" when unknown; Plan a trip
 * to it as the one pill, Show my saved places as the quiet line. A hand
 * mark is set or taken off here too, unless a trip put the country on the map.
 *   info { cc, name, years, trips, nights, hand, saved, dayYou, dayNow, canToggle, been, tone }
 */
export function CountrySheet({ info, geo = null, onClose, onToggle, onShowSaved, onPlan }) {
  const { t } = useI18n();
  const shape = geo?.countries?.find((c) => c.cc === info.cc)?.d || '';
  const last = info.years.length ? t('mte.lastThere', { year: info.years[info.years.length - 1] }) : info.hand ? t('mt.ctyByHand') : '';
  const perDay = (v) => (Number.isFinite(v) ? `${formatMoney(v)} ${t('mt.aPerson')}` : t('mt.ctyNotYet'));
  const fig = (v, one, many, key) => (
    <div className="mte-cty-f" data-mte={key}><b>{v}</b><small>{t(v === 1 ? one : many)}</small></div>
  );
  return (
    <SheetShell
      title={(
        <>
          {shape && <Silhouette d={shape} className={`mte-cty-shape${info.tone ? ` ${info.tone}` : ''}`} />}
          <CountryFlag country={info.cc} size={40} className="mte-cty-flag" />
          <span className="mte-cty-name">{info.name}</span>
          {last && <small className="mte-cty-last">{last}</small>}
        </>
      )}
      onClose={onClose}
      labelId="mt-cty-title"
      width={480}
      className="mte-menu-sheet mte-cty"
    >
      <div className="mte-cty-f3">
        {fig(info.trips, 'mte.fTrip1', 'mte.fTripN', 'trips')}
        {fig(info.nights, 'mte.fNight1', 'mte.fNightN', 'nights')}
        {fig(info.saved, 'mte.fSaved1', 'mte.fSavedN', 'saved')}
      </div>
      <div className="mte-cty-facts">
        <div className="mte-cty-row">
          <span className="mte-cty-disc" aria-hidden="true"><HouseIcon.coin size={20} /></span>
          <span>{t('mte.dayThere')}</span><b>{perDay(info.dayYou)}</b>
        </div>
        <div className="mte-cty-row">
          <span className="mte-cty-disc" aria-hidden="true"><HouseIcon.wayFly size={20} /></span>
          <span>{t('mte.dayNow')}</span><b>{perDay(info.dayNow)}</b>
        </div>
      </div>
      <Button variant="primary" go block haptic="confirm" className="mte-cty-plan" onClick={onPlan}>{t('mte.planTo', { country: info.name })}</Button>
      <Pressable className="mte-quiet mte-cty-saved" haptic="tick" onClick={onShowSaved}>
        {info.saved > 0 ? t(info.saved === 1 ? 'mte.showSaved1' : 'mte.showSavedN', { n: info.saved }) : t('mt.ctyShowSaved')}
      </Pressable>
      {info.canToggle && (
        <Pressable className="mte-quiet mte-cty-mark" haptic="tick" onClick={() => onToggle?.(info.cc)}>
          {t(info.been ? 'mt.ctyUnmark' : 'mt.ctyMark')}
        </Pressable>
      )}
    </SheetShell>
  );
}
