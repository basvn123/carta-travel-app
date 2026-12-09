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
import { leadYear } from '../../lib/atlasFacts.js';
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
 * Nights per year (owner 2026-12-09, the approved comp): the whole record as
 * one big figure, each year a soft column on its own track with its nights
 * over the fill, the lead year (the picked one, else the latest full year) in
 * terracotta. No record line, no change chip, no average line. Each column is
 * a button: a tap filters the map and the other charts by that year, a
 * second tap clears it, All years too.
 */
export function YearBars({ data, year, onYear }) {
  const { t } = useI18n();
  const lead = leadYear(data, year);
  const max = Math.max(1, ...data.map((d) => d.nights));
  const total = data.reduce((n, d) => n + d.nights, 0);
  const cols = { gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))` };
  const all = year != null ? <Pressable className="atlas-lnk" onClick={() => onYear?.(null)}>{t('mt.allYears')}</Pressable> : null;
  return (
    <Sect id="mt-npy-h" className="mt-chart mte-nights" title={t('mt.nightsPerYear')} action={all}>
      <p className="mte-big">
        <b>{nf(total)}</b>
        <small>{t(data.length === 1 ? 'mt.nightsYears1' : 'mt.nightsYearsN', { n: data.length })}</small>
      </p>
      <div className="mte-nbars" style={cols} role="group" aria-label={t('mt.nightsPerYear')}>
        {data.map((d) => {
          // Room over the tallest fill for its figure.
          const h = Math.max(8, Math.round((d.nights / max) * 82));
          return (
            <Pressable
              key={d.year}
              className={`mte-nbar${d.year === lead ? ' is-lead' : ''}`}
              haptic="tick"
              aria-pressed={year === d.year}
              aria-label={t('mt.yearBarAria', { year: d.year, n: d.nights })}
              onClick={() => onYear?.(year === d.year ? null : d.year)}
            >
              <span className="mte-nbar-trk" aria-hidden="true">
                <i style={{ height: `${h}%` }} />
                <em style={{ bottom: `${h}%` }}>{d.nights}</em>
              </span>
              <span className="mte-nbar-y" aria-hidden="true">{d.year}</span>
            </Pressable>
          );
        })}
      </div>
    </Sect>
  );
}

/** The categories a memory and the road ledger hold; anything else is Other. */
const COST_CATS = ['flights', 'stay', 'food', 'transport', 'activities', 'other'];

/** Whole euros that add up to `total` exactly: each part rounded, the euro
 *  left over goes to the largest part (honest numbers, no rounding line). */
function wholeParts(parts, total) {
  const out = parts.map((p) => ({ ...p, e: Math.round(p.v) }));
  const left = total - out.reduce((n, p) => n + p.e, 0);
  if (out.length && left) out.reduce((m, p) => (p.v > m.v ? p : m), out[0]).e += left;
  return out;
}

/**
 * What your trips cost (owner 2026-12-09, the approved comp, round 5): on the
 * page's own ground, no card. One big figure, the average a day or a trip.
 * One soft column per trip, dearest first, the trip's photo under it in
 * place of a name; the chosen column (the dearest at first) is lit, its
 * largest part dark and the rest light, with its figure in a dark label over
 * it. Under the photos the chosen trip: its name, how far over or under the
 * average, then its two largest parts (any further ones as Other) and its
 * nights, each part with its difference from the average's same part.
 * Only what the traveller logged is drawn (build spec, honest numbers).
 */
export function CostChart({ trips, per, onPer, missing = 0, onFill }) {
  const { t } = useI18n();
  const [pick, setPick] = useState('');
  const rows = trips.map((x) => {
    const d = per === 'day' ? Math.max(1, x.nights) : 1;
    const by = {};
    Object.entries(x.spendByCat || {}).forEach(([k, v]) => {
      const cat = COST_CATS.includes(k) ? k : 'other';
      if (Number(v) > 0) by[cat] = (by[cat] || 0) + Number(v) / d;
    });
    return { x, v: x.spendPP / d, by };
  }).sort((a, b) => b.v - a.v);
  const seg = (
    <Frame2 className="mt-cost-seg" label={t('mt.costTitle')} options={[['day', t('mt.costPerDay')], ['trip', t('mt.costPerTrip')]]} value={per} onChange={onPer} />
  );
  if (!rows.length) {
    return (
      <Sect id="mt-cost-h" full className="mt-cost mte-cost" title={t('mt.costTitle')}>
        <Pressable className="atlas-softbtn" onClick={onFill}>{t('mt.costFill')}</Pressable>
      </Sect>
    );
  }
  const max = rows[0].v;
  const avg = rows.reduce((s, r) => s + r.v, 0) / rows.length;
  const avgE = Math.round(avg);
  const sel = rows.find((r) => r.x.id === pick) || rows[0];
  const selE = Math.round(sel.v);
  const dv = selE - avgE;
  // The chosen trip's parts, at most three: up to three as they are, else
  // the two largest named ones and the rest as Other. Whole euros that add
  // up to its figure.
  const ranked = Object.entries(sel.by).map(([cat, v]) => ({ cat, v })).sort((a, b) => b.v - a.v);
  let groups = ranked;
  if (ranked.length > 3) {
    const top = ranked.filter((p) => p.cat !== 'other').slice(0, 2);
    const rest = ranked.filter((p) => !top.includes(p));
    groups = [...top, { cat: 'other', v: rest.reduce((s, p) => s + p.v, 0), rest: rest.map((p) => p.cat) }];
  }
  const parts = wholeParts(groups, selE);
  // The average trip's same part, for the small difference beside each figure.
  const avgOf = (p) => {
    const cats = p.rest || [p.cat];
    return Math.round(rows.reduce((n, r) => n + cats.reduce((m, c) => m + (r.by[c] || 0), 0), 0) / rows.length);
  };
  const share = sel.v > 0 && ranked.length ? Math.round(((ranked[0].v / sel.v) * 100)) : 100;
  const n = rows.length;
  return (
    <Sect id="mt-cost-h" full className="mt-cost mte-cost" title={t('mt.costTitle')} action={seg}>
      <p className="mte-big">
        <b>{formatMoney(avg)}</b>
        <small>{t(per === 'day' ? 'mt.costAvgDay' : 'mt.costAvgTrip')}</small>
      </p>
      <div className="mte-ccols" role="group" aria-label={t('mt.costTitle')} style={{ '--n': n }}>
        {rows.map((r, i) => {
          const on = r === sel;
          return (
            <Pressable
              key={r.x.id}
              className={`mte-ccol${on ? ' is-on' : ''}${i === 0 ? ' is-start' : ''}${i === n - 1 && n > 1 ? ' is-end' : ''}`}
              haptic="tick"
              aria-pressed={on}
              aria-label={t('mt.costColAria', { title: r.x.title, price: formatMoney(r.v) })}
              onClick={() => setPick(r.x.id)}
            >
              <span className="mte-ccol-trk" aria-hidden="true">
                <i style={{ height: `${Math.max(14, Math.round((r.v / max) * 100))}%`, ...(on ? { '--s': `${share}%` } : null) }}>
                  {on && <b className="mte-ccol-tip">{formatMoney(r.v)}</b>}
                </i>
              </span>
              <span className="mte-ccol-ph" aria-hidden="true">
                <HeroImage url={r.x.img} city={r.x.title} iso2={r.x.iso2} className="mte-ccol-img" maxWidth={120} ratio={[1, 1]} sizes="32px" />
              </span>
            </Pressable>
          );
        })}
      </div>
      <div className="mte-cdet" aria-live="polite">
        <div className="mte-cdet-h">
          <b>{sel.x.title}</b>
          <span className={`mte-cdet-chip${dv > 0 ? ' is-up' : ''}`}>
            {dv === 0 ? t('mt.costOnAvg') : t(dv > 0 ? 'mt.costAbove' : 'mt.costBelow', { price: formatMoney(Math.abs(dv)) })}
          </span>
        </div>
        <dl className="mte-cdet-f">
          {parts.map((p) => {
            const d = p.e - avgOf(p);
            return (
              <div key={p.cat}>
                <dt>{t(`mt.cat_${p.cat}`)}{d !== 0 && <small className={d < 0 ? 'is-lo' : ''}>{`${d > 0 ? '+' : '−'}${Math.abs(d)}`}</small>}</dt>
                <dd><b>{formatMoney(p.e)}</b></dd>
              </div>
            );
          })}
          <div>
            <dt>{sel.x.year}</dt>
            <dd><b>{sel.x.nights}</b><small>{t(sel.x.nights === 1 ? 'mt.nightsWord1' : 'mt.nightsWord')}</small></dd>
          </div>
        </dl>
      </div>
      {missing > 0 && (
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
      {/* Owner 2026-12-09: trips, nights and your day there as the three
          figures; the saved count moved to its button. */}
      <div className="mte-cty-f3">
        {fig(info.trips, 'mte.fTrip1', 'mte.fTripN', 'trips')}
        {fig(info.nights, 'mte.fNight1', 'mte.fNightN', 'nights')}
        <div className="mte-cty-f" data-mte="day">
          {Number.isFinite(info.dayYou) ? <b>{formatMoney(info.dayYou)}</b> : <b className="is-ny">{t('mt.ctyNotYet')}</b>}
          <small>{t('mte.fDayYou')}</small>
        </div>
      </div>
      <div className="mte-cty-now">
        <span>{t('mte.dayNow')}</span><b>{perDay(info.dayNow)}</b>
      </div>
      <Button variant="primary" go block haptic="confirm" className="mte-cty-plan" onClick={onPlan}>{t('mte.planTo', { country: info.name })}</Button>
      {/* Two real buttons that say what they do (owner 2026-12-09): the map
          mark (fixed when a trip put the country there), and the saved
          places here, shown only when there are some. */}
      {(info.canToggle || info.been || info.saved > 0) && (
        <div className="mte-cty-acts">
          {info.canToggle ? (
            <Pressable
              className={`mte-cty-act${info.been ? ' is-on' : ''}`}
              haptic="tick"
              aria-pressed={info.been}
              onClick={() => onToggle?.(info.cc)}
            >
              {info.been ? <HouseIcon.check size={18} /> : <HouseIcon.pin size={18} />}
              {t(info.been ? 'mte.onMap' : 'mte.beenHere')}
            </Pressable>
          ) : info.been ? (
            <span className="mte-cty-act is-fixed"><HouseIcon.check size={18} />{t('mte.onMapTrip')}</span>
          ) : null}
          {info.saved > 0 && (
            <Pressable className="mte-cty-act" haptic="tick" onClick={onShowSaved} aria-label={t(info.saved === 1 ? 'mte.showSaved1' : 'mte.showSavedN', { n: info.saved })}>
              <HouseIcon.bookmark size={18} />{t('mte.savedHere')} <em>{info.saved}</em>
            </Pressable>
          )}
        </div>
      )}
    </SheetShell>
  );
}
