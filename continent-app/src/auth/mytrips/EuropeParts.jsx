import React, { useRef, useState } from 'react';
import { MiniRoute } from './atlas/MiniRoute.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HeroImage } from '../../components/HeroImage.jsx';
import { CountryFlag } from '../../components/CountryFlag.jsx';
import { ChevronRightIcon } from '../../components/Icons.jsx';
import { BadgesSheet } from './BadgesSheet.jsx';
import { formatMoney } from '../../lib/money.js';
import { RateTrip } from './TripParts.jsx';
import { activeLocale } from '../../lib/localeState.js';
import { scrollBehavior } from '../../lib/motion.js';
import { EuropeMap } from './atlas/AtlasPlate.jsx';
import { leadYear, travelSeason } from '../../lib/atlasFacts.js';
import { CardMenu } from './parts.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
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
        <div className="mt-chart-hero">
          <p className="mt-chart-big">
            <b>{at.nights}</b>
            <small>{t('mt.nightsInYear', { year: at.year })}{most ? `, ${t('mt.yourMost')}` : ''}</small>
          </p>
          {/* Owner 2026-12-08 ("insightful"): the whole record beside the year, from the same bars. */}
          {data.length > 1 && (
            <p className="mt-chart-sum">
              <b>{t('mt.statTotalNights', { n: data.reduce((n, d) => n + d.nights, 0) })}</b>
              <small>{t('mt.statYears', { n: data.length })}</small>
            </p>
          )}
        </div>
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

const BAR_MAX = 132;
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
  const hi = rows.reduce((m, r) => (!m || r.v > m.v ? r : m), null);
  const lo = rows.reduce((m, r) => (!m || r.v < m.v ? r : m), null);
  const seg = (
    <Frame2 className="mt-cost-seg" label={t('mt.costTitle')} options={[['day', t('mt.costPerDay')], ['trip', t('mt.costPerTrip')]]} value={per} onChange={onPer} />
  );
  return (
    <Sect id="mt-cost-h" full className="mt-cost" title={t('mt.costTitle')} action={rows.length ? seg : null}>
      {!rows.length ? (
        <Pressable className="atlas-softbtn" onClick={onFill}>{t('mt.costFill')}</Pressable>
      ) : (
        <>
          {/* Owner 2026-12-08 ("insightful, a wow feeling"): the average, the
              cheapest and the priciest trip as three figures before the rows. */}
          {rows.length > 1 && (
            <ul className="mt-cost-tiles">
              <li className="is-avg"><span>{t('mt.costAvgLabel')}</span><b>{formatMoney(avg)}</b></li>
              <li><span>{t('mt.costCheapest')}</span><b>{formatMoney(lo.v)}</b><small>{lo.x.title}</small></li>
              <li><span>{t('mt.costPriciest')}</span><b>{formatMoney(hi.v)}</b><small>{hi.x.title}</small></li>
            </ul>
          )}
          <div className="atlas-costkey">
            <span>{t('mt.costKey')}</span>
            {avg != null && <b><i aria-hidden="true" />{t('mt.costAvg', { price: formatMoney(avg) })}</b>}
          </div>
          <ul className="atlas-cost">
            {rows.map((r) => (
              <li key={r.x.id} className={`atlas-crow${r === hi ? ' is-hi' : ''}${r === lo ? ' is-lo' : ''}`}>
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

/**
 * The badges as one door row (K1, reel tabs v2, checkpoint E, P37): the
 * name, how many are earned, "See them"; the sheet holds every badge with
 * its fact line (before: round stamps, a tap showed the line under them).
 */
export function BadgesRow({ items }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  return (
    <>
      <Pressable ref={ref} className="mte-door" data-mte="badges" haptic="tick" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <i className="mte-door-ic" aria-hidden="true"><HouseIcon.medal size={20} /></i>
        <span className="mte-door-t">{t('mte.badges')}<small>{t('mt.nOf', { n: items.filter((b) => b.earned).length, total: items.length })}</small></span>
        <span className="mte-door-end">{t('mte.seeThem')}<ChevronRightIcon size={16} /></span>
      </Pressable>
      {open && <BadgesSheet items={items} anchorRef={ref} onClose={() => { setOpen(false); ref.current?.focus(); }} />}
    </>
  );
}

/** The year card as one row (K1, checkpoint E): "Your {year} card", Adjust
 *  opens the studio, Share shares it. The example card offers Download only
 *  (it is not the traveller's year). The preview lives in the studio. */
export function YearCardRow({ year = null, onEdit, onShare, busy = false, example = '' }) {
  const { t } = useI18n();
  return (
    <div className="mte-door is-yc" data-mte="year-card" role="group" aria-labelledby="mte-yc-t">
      <i className="mte-door-ic" aria-hidden="true"><HouseIcon.picture size={20} /></i>
      <span className="mte-door-t" id="mte-yc-t">{year != null ? t('mte.yearCardN', { year }) : t('mt.yearCard')}</span>
      <span className="mte-door-two">
        <Button variant="secondary" size="sm" className="mte-mini" haptic="tick" onClick={onEdit}>{t('mte.adjust')}</Button>
        <Button variant="secondary" size="sm" className="mte-mini" haptic="tick" onClick={onShare} aria-busy={busy}
          iconStart={example ? null : <HouseIcon.sharePlane size={16} />}>
          {example ? t('mt.download') : t('mt.share')}
        </Button>
      </span>
    </div>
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
 * One year of past trips (owner 2026-12-08: "I want to really be able to
 * swipe"; it replaces the sliver accordion): every trip a full photo card
 * with its name, nights, month and grade (or Give a grade) on the photo, in
 * a row that swipes and snaps, the next card peeking in, dots under it. The
 * card's name and photo open its memory, as the open sliver's did. The rate
 * box, the move against Viantra's estimate and each trip's memory follow
 * under the row, for the card in view. The newest trip comes first.
 */
export function PastYear({
  year, rows, rateId = '', onRateOpen, onRate, onLift = null, geo = null, trips = [], bestGrade = -1,
}) {
  const { t } = useI18n();
  const cards = [...rows].sort((a, b) => String(b.start || '').localeCompare(String(a.start || '')));
  const [at, setAt] = useState(0);
  const track = useRef(null);
  const onScroll = () => {
    const el = track.current;
    const first = el?.firstElementChild;
    if (!el || !first) return;
    const step = first.getBoundingClientRect().width + parseFloat(getComputedStyle(el).columnGap || '0');
    const i = Math.max(0, Math.min(cards.length - 1, Math.round(el.scrollLeft / Math.max(1, step))));
    if (i !== at) setAt(i);
  };
  const go = (i) => {
    const el = track.current?.children[i];
    if (el) el.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest', inline: 'start' });
  };
  const lift = (x) => (onLift ? {
    onMouseEnter: () => onLift(x.id), onMouseLeave: () => onLift(''), onFocus: () => onLift(x.id), onBlur: () => onLift(''),
  } : {});
  const photo = (x) => {
    const trip = trips.find((tr) => tr.id === x.id);
    return !x.img && geo && trip?.stops?.length ? <MiniRoute geo={geo} trip={trip} /> : (
      <HeroImage url={x.img} city={x.title} iso2={x.iso2} className="mt-sliv-imgel" maxWidth={960} ratio={[4, 3]} sizes="(min-width: 768px) 480px, 86vw" />
    );
  };
  const shown = cards[at] || cards[0];
  const rateRow = cards.find((x) => x.id === rateId && x.grade == null);
  const rating = rateRow && onRate;
  const moved = shown.open && shown.vs != null && Math.round(shown.vs) !== 0;
  return (
    <div className="atlas-pyear mt-pyear" data-mte="past-year">
      {/* K1 checkpoint E: no rule under the year. Note 10 on checkpoint F: the year alone. */}
      <h4 className="mte-pyear-h">{year}</h4>
      <div className={`mt-sliv mt-pcar${cards.length === 1 ? ' is-one' : ''}`} ref={track} onScroll={onScroll}>
        {cards.map((x, i) => {
          // One line under the name: nights, the month in full, the grade in words.
          const meta = [
            x.nights > 0 ? t(x.nights === 1 ? 'saved.nights1' : 'saved.nightsN', { n: x.nights }) : '',
            monthLong(x.start),
            x.grade != null ? t('mte.outOf10', { n: x.grade }) : '',
          ].filter(Boolean).join(', ');
          return (
            <div key={x.id} className={`mt-sliv-s is-open${i === at ? ' is-at' : ''}${x.open ? ' is-memory' : ''}${x.grade != null && x.grade === bestGrade ? ' is-best' : ''}`} {...lift(x)}>
              <span className="mt-sliv-img" onClick={x.onOpen} aria-hidden="true">{photo(x)}</span>
              {(x.menuActions?.length > 0 || x.onRemove) && (
                <CardMenu actions={x.menuActions || []} onRemove={x.onRemove} removeLabel={x.removeLabel} />
              )}
              <span className="mt-sliv-info">
                <Pressable className="mt-sliv-name" onClick={x.onOpen} onFocus={() => { if (i !== at) setAt(i); }} aria-expanded={x.open}><span>{x.title}</span></Pressable>
                {meta && <span className="mt-sliv-meta"><span>{meta}</span></span>}
                {x.grade != null ? null : onRate ? (
                  <GradeEmpty>
                    <Pressable className="ink-give" aria-expanded={rateId === x.id} onClick={() => onRateOpen?.(x.id)}>{t('mt.giveGrade')}</Pressable>
                  </GradeEmpty>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
      {/* Where the row is: a dot per trip, the one in view a terracotta bar.
          The cards themselves are the keyboard's way along the row. */}
      {cards.length > 1 && (
        <div className="mt-pcar-dots" aria-hidden="true">
          {cards.map((x, i) => <Pressable tabIndex={-1} key={x.id} className={i === at ? 'is-at' : ''} onClick={() => go(i)} />)}
        </div>
      )}
      {rating && <div className="mt-pgrid-open atlas-ratebox"><RateTrip title={rateRow.title} onRate={onRate} /></div>}
      {moved && (
        <div className="mt-pgrid-open">
          <MoveInk delta={shown.vs} className="mt-past-est">{t(shown.vs < 0 ? 'mt.vsUnder' : 'mt.vsOver', { price: formatMoney(Math.abs(shown.vs)) })}</MoveInk>
        </div>
      )}
      {cards.map((x) => (x.below ? <div key={`b-${x.id}`} className="mt-pgrid-open">{x.below}</div> : null))}
    </div>
  );
}

/** "sep": a trip's start month, short, in the traveller's language. */
const monthShort = (iso) => {
  if (!iso) return '';
  try { return new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString(activeLocale(), { month: 'short', timeZone: 'UTC' }).replace(/\.$/, ''); } catch { return ''; }
};

/** "September": the open trip's month in full, as the picture writes it. */
const monthLong = (iso) => {
  if (!iso) return '';
  try { return new Intl.DateTimeFormat(activeLocale(), { month: 'long', timeZone: 'UTC' }).format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`)); } catch { return ''; }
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
